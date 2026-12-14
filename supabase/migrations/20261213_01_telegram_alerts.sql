-- Message alerts move from WhatsApp to a Telegram bot.
-- (Startups contacts still use wa.me links; that is a plain link, not an alert channel.)

alter table public.whatsapp_deliveries rename to telegram_deliveries;
alter table public.whatsapp_attempts rename to telegram_attempts;
alter table public.telegram_deliveries rename column to_phone to chat_id;

do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.telegram_deliveries'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%' loop
    execute format('alter table public.telegram_deliveries drop constraint %I', c);
  end loop;
end $$;
update public.telegram_deliveries set status = 'sent' where status in ('delivered','read');
update public.telegram_deliveries set status = 'skipped_not_linked' where status = 'skipped_no_optin';
alter table public.telegram_deliveries add constraint telegram_deliveries_status_check
  check (status in ('queued','sending','retrying','sent','failed','skipped_not_linked'));

alter table public.project_accounts
  add column if not exists telegram_chat_id text,
  add column if not exists telegram_username text,
  add column if not exists telegram_linked_at timestamptz,
  drop column if exists whatsapp_opt_in,
  drop column if exists whatsapp_opt_in_at;

create table if not exists public.telegram_link_tokens (
  token_hash text primary key,
  project_id uuid not null references public.project_accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.telegram_link_tokens enable row level security; -- no policies: reachable only through definer functions

drop function if exists public.wa_claim_due(text, integer);
drop function if exists public.wa_report(text, uuid, boolean, text, text, boolean);
drop function if exists public.wa_status(text, text, text, text);
drop function if exists public.set_whatsapp_opt_in(boolean);
drop function if exists public.admin_retry_whatsapp(uuid);

-- ───────── project side ─────────
create or replace function public.my_telegram_link() returns text
language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  perform private.require_project();
  delete from public.telegram_link_tokens where project_id = auth.uid() or expires_at < now();
  tok := encode(extensions.gen_random_bytes(18), 'hex');
  insert into public.telegram_link_tokens (token_hash, project_id, expires_at)
  values (encode(extensions.digest(tok, 'sha256'), 'hex'), auth.uid(), now() + interval '30 minutes');
  return tok;
end $$;

create or replace function public.unlink_my_telegram() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_project();
  update public.project_accounts set telegram_chat_id = null, telegram_username = null, telegram_linked_at = null where id = auth.uid();
  insert into public.audit_logs (actor_id, action, target_type, target_id) values (auth.uid(), 'project.telegram_unlink', 'project', auth.uid()::text);
end $$;

create or replace function public.my_project() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return (select jsonb_build_object(
    'id', pa.id, 'registration_id', pa.registration_id, 'project_name', pa.project_name, 'username', pr.username,
    'leader_name', pa.leader_name, 'leader_email', pa.leader_email, 'leader_phone', pa.leader_phone,
    'payload', pa.payload, 'created_at', pa.created_at,
    'telegram_linked', pa.telegram_chat_id is not null, 'telegram_username', pa.telegram_username,
    'contact', (select jsonb_build_object('name', c.name, 'whatsapp', c.whatsapp, 'title', c.role_title)
                from public.project_assignments a join public.startups_contacts c on c.id = a.contact_id
                where a.project_id = pa.id and c.active),
    'unread_messages', (select count(*) from public.project_messages pm join public.announcements an on an.id = pm.announcement_id
                        where pm.project_id = pa.id and pm.read_at is null and an.deleted_at is null),
    'unread_notifications', (select count(*) from public.notifications n where n.project_id = pa.id and n.read_at is null))
    from public.project_accounts pa join public.profiles pr on pr.id = pa.id where pa.id = auth.uid());
end $$;

-- ───────── bot side (guarded by the worker secret; no user session) ─────────
create or replace function public.tg_link(p_secret text, p_token text, p_chat text, p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare t public.telegram_link_tokens; pname text;
begin
  perform private.check_worker(p_secret);
  select * into t from public.telegram_link_tokens where token_hash = encode(extensions.digest(coalesce(p_token,''), 'sha256'), 'hex') and expires_at > now();
  if t.token_hash is null then return null; end if;
  update public.project_accounts set telegram_chat_id = p_chat, telegram_username = nullif(left(p_username, 64), ''), telegram_linked_at = now()
   where id = t.project_id returning project_name into pname;
  delete from public.telegram_link_tokens where project_id = t.project_id;
  update public.telegram_deliveries set status = 'queued', chat_id = p_chat, next_attempt_at = now(), updated_at = now()
   where project_id = t.project_id and status = 'skipped_not_linked' and created_at > now() - interval '7 days';
  insert into public.audit_logs (actor_id, action, target_type, target_id) values (null, 'project.telegram_link', 'project', t.project_id::text);
  return pname;
end $$;

create or replace function public.tg_unlink_chat(p_secret text, p_chat text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.check_worker(p_secret);
  update public.project_accounts set telegram_chat_id = null, telegram_username = null, telegram_linked_at = null where telegram_chat_id = p_chat;
  get diagnostics n = row_count;
  return n;
end $$;

create or replace function public.tg_claim_due(p_secret text, p_limit integer default 20)
returns table(id uuid, chat_id text, project_name text, title text, body text, attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_worker(p_secret);
  return query
  with due as (
    select d.id from public.telegram_deliveries d
     where d.next_attempt_at <= now() and (d.status in ('queued','retrying') or (d.status = 'sending' and d.updated_at < now() - interval '5 minutes'))
     order by d.created_at limit greatest(1, least(p_limit, 100)) for update skip locked),
  c as (update public.telegram_deliveries d set status = 'sending', attempts = d.attempts + 1, updated_at = now()
        from due where d.id = due.id returning d.id, d.chat_id, d.attempts, d.project_id, d.message_id)
  select c.id, c.chat_id, pa.project_name, an.title, left(an.body, 800), c.attempts
  from c join public.project_accounts pa on pa.id = c.project_id
  join public.project_messages pm on pm.id = c.message_id join public.announcements an on an.id = pm.announcement_id;
end $$;

create or replace function public.tg_report(p_secret text, p_id uuid, p_ok boolean, p_provider_id text, p_error text, p_permanent boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.telegram_deliveries;
begin
  perform private.check_worker(p_secret);
  select * into d from public.telegram_deliveries where id = p_id;
  if d.id is null then return; end if;
  insert into public.telegram_attempts (delivery_id, attempt, ok, error) values (d.id, d.attempts, p_ok, left(p_error, 500));
  if p_ok then
    update public.telegram_deliveries set status = 'sent', provider_message_id = p_provider_id, last_error = null, updated_at = now() where id = d.id;
  elsif p_permanent or d.attempts >= 5 then
    update public.telegram_deliveries set status = 'failed', last_error = left(p_error, 500), updated_at = now() where id = d.id;
    -- the user blocked the bot or deleted the chat: stop sending until they link again
    if p_permanent then update public.project_accounts set telegram_chat_id = null where id = d.project_id and telegram_chat_id = d.chat_id; end if;
  else
    update public.telegram_deliveries set status = 'retrying', last_error = left(p_error, 500), updated_at = now(),
      next_attempt_at = now() + (case d.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes' when 3 then interval '15 minutes' else interval '60 minutes' end)
    where id = d.id;
  end if;
end $$;

-- ───────── admin side ─────────
create or replace function public.admin_retry_telegram(p_delivery uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  update public.telegram_deliveries d set status = 'queued', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now(),
         chat_id = coalesce((select pa.telegram_chat_id from public.project_accounts pa where pa.id = d.project_id), d.chat_id)
   where d.id = p_delivery and d.status in ('failed','skipped_not_linked','retrying')
     and exists (select 1 from public.project_accounts pa where pa.id = d.project_id and pa.telegram_chat_id is not null);
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'telegram.retry', 'delivery', p_delivery::text, '{}');
end $$;

create or replace function public.admin_publish(p_kind text, p_title text, p_body text, p_audience text, p_projects uuid[], p_important boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare aid uuid; n int; want int;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_audience in ('selected','single') then
    select count(distinct x) into want from unnest(coalesce(p_projects,'{}')) x;
    if want = 0 or (p_audience = 'single' and want <> 1) then raise exception 'invalid_audience' using errcode='P0001'; end if;
    if (select count(*) from public.project_accounts where id = any(p_projects)) <> want then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  insert into public.announcements (kind, title, body, audience, important, created_by)
  values (p_kind, trim(p_title), p_body, p_audience, coalesce(p_important,false), auth.uid()) returning id into aid;
  with recips as (
    select pa.id, pa.telegram_chat_id from public.project_accounts pa join public.profiles pr on pr.id = pa.id
    where pr.status = 'active' and (p_audience = 'all' or pa.id = any(p_projects))),
  ins as (insert into public.project_messages (announcement_id, project_id) select aid, r.id from recips r returning id, project_id),
  nt as (insert into public.notifications (project_id, message_id, title) select i.project_id, i.id, trim(p_title) from ins i)
  insert into public.telegram_deliveries (message_id, project_id, chat_id, status)
  select i.id, i.project_id, r.telegram_chat_id, case when r.telegram_chat_id is not null then 'queued' else 'skipped_not_linked' end
  from ins i join recips r on r.id = i.project_id;
  select count(*) into n from public.project_messages where announcement_id = aid;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'announcement.create', 'announcement', aid::text, jsonb_build_object('kind', p_kind, 'audience', p_audience, 'recipients', n));
  return jsonb_build_object('id', aid, 'recipients', n);
end $$;

create or replace function public.admin_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  return jsonb_build_object(
    'users', (select count(*) from public.profiles where role not in ('admin','project')),
    'pending_users', (select count(*) from public.profiles where status = 'pending' and role <> 'project'),
    'working', (select count(*) from public.activity_sessions where ended_at is null),
    'sessions', (select count(*) from public.activity_sessions),
    'seconds', (select coalesce(sum(extract(epoch from coalesce(ended_at, now()) - started_at)),0)::int from public.activity_sessions),
    'registrations', (select count(*) from public.registration_submissions where status = 'succeeded'),
    'failed', (select count(*) from public.registration_submissions where status = 'failed'),
    'today', (select count(*) from public.registration_submissions where status = 'succeeded' and confirmed_at >= date_trunc('day', now() at time zone 'Africa/Cairo') at time zone 'Africa/Cairo'),
    'projects', (select count(*) from public.project_accounts),
    'missing_accounts', (select count(*) from public.registration_submissions s where s.status = 'succeeded' and not exists (select 1 from public.project_accounts pa where pa.submission_id = s.id)),
    'tg_failed', (select count(*) from public.telegram_deliveries where status = 'failed')
  );
end $$;

-- privileges
revoke execute on function public.my_telegram_link(), public.unlink_my_telegram() from public, anon;
grant execute on function public.my_telegram_link(), public.unlink_my_telegram() to authenticated;
revoke execute on function public.admin_retry_telegram(uuid) from public, anon;
grant execute on function public.admin_retry_telegram(uuid) to authenticated;
revoke execute on function public.tg_link(text,text,text,text), public.tg_unlink_chat(text,text), public.tg_claim_due(text,integer), public.tg_report(text,uuid,boolean,text,text,boolean) from public;
grant execute on function public.tg_link(text,text,text,text), public.tg_unlink_chat(text,text), public.tg_claim_due(text,integer), public.tg_report(text,uuid,boolean,text,text,boolean) to anon, authenticated;
