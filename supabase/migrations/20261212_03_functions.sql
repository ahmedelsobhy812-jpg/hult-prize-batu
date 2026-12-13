-- ───────── helpers ─────────
create or replace function private.require_internal() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  p := private.require_active();
  if p.role not in ('admin','head','vice_head') then raise exception 'forbidden' using errcode='42501'; end if;
  return p;
end $$;

create or replace function private.verify_sig(p_msg text, p_sig text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare secret text;
begin
  select value into secret from private.secrets where name = 'sheets_hmac';
  return p_sig is not null and secret is not null and p_sig = encode(extensions.hmac(p_msg, secret, 'sha256'), 'hex');
end $$;

create or replace function private.norm_phone(p text) returns text
language plpgsql immutable set search_path = '' as $$
declare ph text := regexp_replace(coalesce(p,''), '[\s\-()]', '', 'g');
begin
  if ph = '' then return null; end if;
  if ph ~ '^01[0125][0-9]{8}$' then return '+20' || substr(ph, 2); end if;
  if ph ~ '^201[0125][0-9]{8}$' then return '+' || ph; end if;
  if ph ~ '^\+[1-9][0-9]{7,14}$' then return ph; end if;
  raise exception 'invalid_phone' using errcode='P0001';
end $$;

create or replace function private.require_project() returns public.profiles
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  p := private.require_active();
  if p.role <> 'project' then raise exception 'forbidden' using errcode='42501'; end if;
  return p;
end $$;

-- ───────── existing functions: keep behaviour, keep project accounts out of internal flows ─────────
create or replace function public.begin_submission(p_key uuid, p_project text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare p public.profiles; st public.app_settings; s public.registration_submissions;
begin
  p := private.require_internal();
  select * into st from public.app_settings where id = 1;
  if p.role <> 'admin' then
    if not st.registration_open then raise exception 'form_closed' using errcode='P0001'; end if;
    if not p.can_register then raise exception 'no_permission' using errcode='P0001'; end if;
  end if;
  select * into s from public.registration_submissions where idempotency_key = p_key;
  if s.id is not null then
    if s.created_by <> p.id then raise exception 'forbidden' using errcode='42501'; end if;
    update public.registration_submissions set attempts = attempts + 1 where id = s.id returning * into s;
  else
    insert into public.registration_submissions (idempotency_key, created_by, created_by_name, created_by_role, project_name, attempts)
    values (p_key, p.id, trim(p.first_name || ' ' || p.last_name), p.role, left(p_project, 200), 1) returning * into s;
    insert into public.activity_events (user_id, type, metadata) values (p.id, 'registration_submitted', jsonb_build_object('key', p_key));
  end if;
  return jsonb_build_object('status', s.status, 'registration_id', s.registration_id,
    'created_by', s.created_by, 'created_by_name', s.created_by_name, 'created_by_role', s.created_by_role,
    'min_team_size', st.min_team_size, 'max_team_size', st.max_team_size);
end $$;

create or replace function public.start_session() returns public.activity_sessions
language plpgsql security definer set search_path = '' as $$
declare s public.activity_sessions;
begin
  perform private.require_internal();
  perform public.close_stale_sessions();
  select * into s from public.activity_sessions where user_id = auth.uid() and ended_at is null;
  if s.id is not null then return s; end if;
  insert into public.activity_sessions (user_id) values (auth.uid()) returning * into s;
  insert into public.activity_events (user_id, type, metadata) values (auth.uid(), 'activity_started', jsonb_build_object('session_id', s.id));
  return s;
end $$;

create or replace function public.touch_login() returns void
language plpgsql security definer set search_path = '' as $$
declare r public.user_role;
begin
  select role into r from public.profiles where id = auth.uid();
  update public.profiles set last_login_at = now(), last_seen_at = now() where id = auth.uid();
  if r <> 'project' then insert into public.activity_events (user_id, type) values (auth.uid(), 'login'); end if;
end $$;

create or replace function public.log_event(p_type text, p_meta jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_type not in ('logout','registration_page_opened') then raise exception 'invalid_event' using errcode='P0001'; end if;
  if (select role from public.profiles where id = auth.uid()) = 'project' then return; end if;
  insert into public.activity_events (user_id, type, metadata) values (auth.uid(), p_type, coalesce(p_meta,'{}'));
  if p_type = 'logout' then
    update public.activity_sessions set ended_at = now(), end_reason = 'logout' where user_id = auth.uid() and ended_at is null;
  end if;
end $$;

drop function if exists public.update_my_profile(text, text, text);
create or replace function public.update_my_profile(p_first text, p_last text, p_locale text, p_phone text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare ph text;
begin
  if p_phone is not null then ph := private.norm_phone(p_phone); end if;
  update public.profiles set first_name = trim(p_first), last_name = trim(p_last),
    locale = case when p_locale in ('ar','en') then p_locale else locale end,
    whatsapp_phone = case when p_phone is null then whatsapp_phone else ph end
  where id = auth.uid();
end $$;

create or replace function public.admin_user_stats()
returns table(user_id uuid, registrations bigint, failed bigint, sessions bigint, seconds integer, open_session_started timestamptz, last_event timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  return query
  select p.id,
    (select count(*) from public.registration_submissions r where r.created_by = p.id and r.status = 'succeeded'),
    (select count(*) from public.registration_submissions r where r.created_by = p.id and r.status = 'failed'),
    (select count(*) from public.activity_sessions s where s.user_id = p.id),
    (select coalesce(sum(extract(epoch from coalesce(s.ended_at, now()) - s.started_at)),0)::int from public.activity_sessions s where s.user_id = p.id),
    (select s.started_at from public.activity_sessions s where s.user_id = p.id and s.ended_at is null),
    (select max(e.created_at) from public.activity_events e where e.user_id = p.id)
  from public.profiles p where p.role <> 'project';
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
    'wa_failed', (select count(*) from public.whatsapp_deliveries where status = 'failed')
  );
end $$;

create or replace function public.admin_create_user(p_first text, p_last text, p_email text, p_username text, p_password text, p_role public.user_role, p_can_register boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_role = 'project' then raise exception 'forbidden_role' using errcode='P0001'; end if;
  if p_email !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'invalid_email' using errcode='P0001'; end if;
  if p_username !~ '^[A-Za-z0-9_.]{3,24}$' then raise exception 'invalid_username' using errcode='P0001'; end if;
  perform private.check_password(p_password);
  if exists (select 1 from public.profiles where username = p_username::extensions.citext) then raise exception 'username_taken' using errcode='P0001'; end if;
  if exists (select 1 from auth.users where lower(email) = lower(p_email)) then raise exception 'email_taken' using errcode='P0001'; end if;
  uid := private.create_auth_user(p_email, p_password, jsonb_build_object(
    'first_name', trim(p_first), 'last_name', trim(p_last), 'username', p_username,
    'role', p_role, 'status', 'active', 'can_register', p_can_register, 'created_by', auth.uid()));
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'user.create', 'user', uid::text, jsonb_build_object('role', p_role, 'can_register', p_can_register));
  return uid;
end $$;

create or replace function public.admin_update_user(p_id uuid, p_first text, p_last text, p_role public.user_role, p_status public.account_status, p_can_register boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare old public.profiles;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select * into old from public.profiles where id = p_id;
  if old.id is null then raise exception 'not_found' using errcode='P0001'; end if;
  if old.role = 'project' or p_role = 'project' then raise exception 'forbidden_role' using errcode='P0001'; end if;
  if p_id = auth.uid() and (p_role <> 'admin' or p_status <> 'active') then raise exception 'cannot_demote_self' using errcode='P0001'; end if;
  update public.profiles set first_name = trim(p_first), last_name = trim(p_last), role = p_role,
    status = p_status, can_register = p_can_register where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'user.update', 'user', p_id::text, jsonb_strip_nulls(jsonb_build_object(
    'role', case when old.role <> p_role then jsonb_build_array(old.role, p_role) end,
    'status', case when old.status <> p_status then jsonb_build_array(old.status, p_status) end,
    'can_register', case when old.can_register <> p_can_register then jsonb_build_array(old.can_register, p_can_register) end,
    'name', case when old.first_name <> trim(p_first) or old.last_name <> trim(p_last) then true end)));
  if old.can_register <> p_can_register then
    insert into public.activity_events (user_id, type, metadata)
    values (p_id, 'permission_changed', jsonb_build_object('can_register', p_can_register, 'by', auth.uid()));
  end if;
  if p_status <> 'active' then
    update public.activity_sessions set ended_at = now(), end_reason = 'admin' where user_id = p_id and ended_at is null;
  end if;
end $$;

create or replace function public.admin_delete_user(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare old public.profiles;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select * into old from public.profiles where id = p_id;
  if old.id is null then raise exception 'not_found' using errcode='P0001'; end if;
  if old.role in ('admin','project') then raise exception 'forbidden_role' using errcode='P0001'; end if;
  if exists (select 1 from public.registration_submissions where created_by = p_id) then
    raise exception 'has_registrations' using errcode='P0001';
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'user.delete', 'user', p_id::text, jsonb_build_object('username', old.username, 'email', old.email, 'role', old.role));
  delete from public.monitoring_sessions where target_user_id = p_id or admin_id = p_id;
  delete from public.activity_events where user_id = p_id;
  delete from public.activity_sessions where user_id = p_id;
  update public.profiles set created_by = null where created_by = p_id;
  delete from public.profiles where id = p_id;
  delete from auth.users where id = p_id;
end $$;

-- ───────── project account creation (only after the Sheet confirmed the registration) ─────────
-- The server signs (key|username|password|ciphertext|payload) with the shared HMAC secret, so a user calling
-- this RPC directly cannot forge a payload or mismatched credentials.
create or replace function public.create_project_account(p_key uuid, p_username text, p_password text, p_ciphertext text, p_payload text, p_sig text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles; s public.registration_submissions; pid uuid; ex uuid; pl jsonb; lead jsonb;
begin
  me := private.require_internal();
  select * into s from public.registration_submissions where idempotency_key = p_key;
  if s.id is null then raise exception 'not_found' using errcode='P0001'; end if;
  if s.created_by <> me.id and me.role <> 'admin' then raise exception 'forbidden' using errcode='42501'; end if;
  if s.status <> 'succeeded' or s.registration_id is null or s.confirmed_at is null then
    raise exception 'not_confirmed' using errcode='P0001';
  end if;
  select id into ex from public.project_accounts where submission_id = s.id;
  if ex is not null then return jsonb_build_object('project_id', ex, 'existing', true); end if;
  if not private.verify_sig(p_key::text || '|' || p_username || '|' || p_password || '|' || p_ciphertext || '|' || p_payload, p_sig) then
    raise exception 'invalid_signature' using errcode='42501';
  end if;
  if p_username !~ '^[A-Za-z0-9_.]{3,24}$' then raise exception 'invalid_username' using errcode='P0001'; end if;
  perform private.check_password(p_password);
  if exists (select 1 from public.profiles where username = p_username::extensions.citext) then raise exception 'username_taken' using errcode='P0001'; end if;
  pl := p_payload::jsonb;
  lead := coalesce(pl->'members'->0, '{}'::jsonb);
  pid := private.create_auth_user(lower(p_username) || '@project.hultprize-batu.local', p_password, jsonb_build_object(
    'first_name', coalesce(lead->>'firstName',''), 'last_name', coalesce(lead->>'lastName',''), 'username', p_username,
    'role', 'project', 'status', 'active', 'can_register', false, 'created_by', s.created_by));
  insert into public.project_accounts (id, submission_id, registration_id, project_name, leader_name, leader_email, leader_phone, payload, created_by)
  values (pid, s.id, s.registration_id, coalesce(nullif(pl->>'projectName',''), s.project_name, ''),
    trim(coalesce(lead->>'firstName','') || ' ' || coalesce(lead->>'lastName','')), lead->>'email', lead->>'phone', pl, s.created_by);
  insert into public.credential_vault (project_id, ciphertext) values (pid, p_ciphertext);
  -- the submitter's "latest credentials" pointer moves to this project unless a newer confirmed registration already owns it
  insert into public.user_latest_credentials (user_id, project_id) values (s.created_by, pid)
  on conflict (user_id) do update set project_id = excluded.project_id, updated_at = now()
  where not exists (select 1 from public.project_accounts pa join public.registration_submissions rs on rs.id = pa.submission_id
                    where pa.id = public.user_latest_credentials.project_id and rs.confirmed_at > s.confirmed_at);
  -- announcements sent to "all projects" before this project existed
  insert into public.project_messages (announcement_id, project_id)
  select a.id, pid from public.announcements a where a.audience = 'all' and a.deleted_at is null on conflict do nothing;
  insert into public.notifications (project_id, message_id, title)
  select pid, pm.id, a.title from public.project_messages pm join public.announcements a on a.id = pm.announcement_id
  where pm.project_id = pid;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.account_create', 'project', pid::text, jsonb_build_object('registration_id', s.registration_id, 'username', p_username, 'submitted_by', s.created_by));
  insert into public.activity_events (user_id, type, metadata) values (s.created_by, 'project_account_created', jsonb_build_object('project_id', pid));
  return jsonb_build_object('project_id', pid, 'existing', false);
end $$;

create or replace function public.save_submission_payload(p_key uuid, p_payload text, p_sig text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.registration_submissions;
begin
  perform private.require_internal();
  select * into s from public.registration_submissions where idempotency_key = p_key;
  if s.id is null or (s.created_by <> auth.uid() and not public.is_admin()) then raise exception 'forbidden' using errcode='42501'; end if;
  if s.status <> 'succeeded' then raise exception 'not_confirmed' using errcode='P0001'; end if;
  if not private.verify_sig(p_key::text || '|' || p_payload, p_sig) then raise exception 'invalid_signature' using errcode='42501'; end if;
  update public.registration_submissions set payload = p_payload::jsonb where id = s.id;
end $$;

create or replace function public.missing_project_accounts()
returns table(idempotency_key uuid, registration_id text, project_name text, created_by uuid, confirmed_at timestamptz, has_payload boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return query select s.idempotency_key, s.registration_id, s.project_name, s.created_by, s.confirmed_at, s.payload is not null
    from public.registration_submissions s
   where s.status = 'succeeded' and not exists (select 1 from public.project_accounts pa where pa.submission_id = s.id)
     and (public.is_admin() or s.created_by = auth.uid())
   order by s.confirmed_at;
end $$;

create or replace function public.submission_payload(p_key uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.registration_submissions;
begin
  perform private.require_internal();
  select * into s from public.registration_submissions where idempotency_key = p_key;
  if s.id is null or (s.created_by <> auth.uid() and not public.is_admin()) then raise exception 'forbidden' using errcode='42501'; end if;
  return s.payload;
end $$;

-- ───────── credentials: submitter + admin only ─────────
create or replace function public.my_latest_credentials() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return (select jsonb_build_object('project_id', pa.id, 'project_name', pa.project_name, 'registration_id', pa.registration_id,
            'username', pr.username, 'ciphertext', v.ciphertext, 'created_at', pa.created_at)
          from public.user_latest_credentials u
          join public.project_accounts pa on pa.id = u.project_id
          join public.profiles pr on pr.id = pa.id
          join public.credential_vault v on v.project_id = pa.id
          where u.user_id = auth.uid());
end $$;

-- audit row is written in the same call that releases the ciphertext: no retrieval without a log entry
create or replace function public.admin_get_credentials(p_project uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select jsonb_build_object('username', pr.username, 'project_name', pa.project_name, 'ciphertext', v.ciphertext)
    into r from public.project_accounts pa join public.profiles pr on pr.id = pa.id
    join public.credential_vault v on v.project_id = pa.id where pa.id = p_project;
  if r is null then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.credentials_view', 'project', p_project::text, jsonb_build_object('username', r->>'username'));
  return r;
end $$;

create or replace function public.admin_reset_project_password(p_project uuid, p_password text, p_ciphertext text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if not exists (select 1 from public.project_accounts where id = p_project) then raise exception 'not_found' using errcode='P0001'; end if;
  perform private.check_password(p_password);
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_project;
  update public.credential_vault set ciphertext = p_ciphertext, updated_at = now() where project_id = p_project;
  delete from auth.sessions where user_id = p_project;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.password_reset', 'project', p_project::text, '{}');
end $$;

create or replace function public.admin_set_project_status(p_project uuid, p_status public.account_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if not exists (select 1 from public.project_accounts where id = p_project) then raise exception 'not_found' using errcode='P0001'; end if;
  update public.profiles set status = p_status where id = p_project;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.status', 'project', p_project::text, jsonb_build_object('status', p_status));
end $$;

-- ───────── project dashboard reads (each project only ever sees its own rows) ─────────
create or replace function public.my_project() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return (select jsonb_build_object(
    'id', pa.id, 'registration_id', pa.registration_id, 'project_name', pa.project_name, 'username', pr.username,
    'leader_name', pa.leader_name, 'leader_email', pa.leader_email, 'leader_phone', pa.leader_phone,
    'payload', pa.payload, 'created_at', pa.created_at, 'whatsapp_opt_in', pa.whatsapp_opt_in,
    'contact', (select jsonb_build_object('name', c.name, 'whatsapp', c.whatsapp, 'title', c.role_title)
                from public.project_assignments a join public.startups_contacts c on c.id = a.contact_id
                where a.project_id = pa.id and c.active),
    'unread_messages', (select count(*) from public.project_messages pm join public.announcements an on an.id = pm.announcement_id
                        where pm.project_id = pa.id and pm.read_at is null and an.deleted_at is null),
    'unread_notifications', (select count(*) from public.notifications n where n.project_id = pa.id and n.read_at is null))
    from public.project_accounts pa join public.profiles pr on pr.id = pa.id where pa.id = auth.uid());
end $$;

create or replace function public.my_messages(p_kinds text[] default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return coalesce((select jsonb_agg(jsonb_build_object('id', pm.id, 'kind', an.kind, 'title', an.title, 'body', an.body,
            'important', an.important, 'created_at', an.created_at, 'updated_at', an.updated_at, 'read_at', pm.read_at)
            order by an.created_at desc)
          from public.project_messages pm join public.announcements an on an.id = pm.announcement_id
          where pm.project_id = auth.uid() and an.deleted_at is null and (p_kinds is null or an.kind = any(p_kinds))), '[]'::jsonb);
end $$;

create or replace function public.my_notifications() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object('id', n.id, 'title', n.title, 'message_id', n.message_id, 'kind', an.kind,
            'read_at', n.read_at, 'created_at', n.created_at) x
    from public.notifications n
    left join public.project_messages pm on pm.id = n.message_id
    left join public.announcements an on an.id = pm.announcement_id
    where n.project_id = auth.uid() and (an.id is null or an.deleted_at is null)
    order by n.created_at desc limit 100) t), '[]'::jsonb);
end $$;

create or replace function public.mark_messages_read(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_project();
  update public.project_messages set read_at = now() where project_id = auth.uid() and id = any(p_ids) and read_at is null;
  update public.notifications set read_at = now() where project_id = auth.uid() and message_id = any(p_ids) and read_at is null;
end $$;

create or replace function public.mark_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_project();
  update public.notifications set read_at = now() where project_id = auth.uid() and read_at is null;
end $$;

create or replace function public.my_schedule() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return coalesce((select jsonb_agg(to_jsonb(s) - 'created_by' - 'created_at' order by s.starts_at) from public.schedule_items s), '[]'::jsonb);
end $$;

create or replace function public.set_whatsapp_opt_in(p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_project();
  update public.project_accounts set whatsapp_opt_in = p_value, whatsapp_opt_in_at = case when p_value then now() end where id = auth.uid();
  if p_value then
    update public.whatsapp_deliveries set status = 'queued', next_attempt_at = now(), updated_at = now()
     where project_id = auth.uid() and status = 'skipped_no_optin' and created_at > now() - interval '7 days';
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.whatsapp_opt_in', 'project', auth.uid()::text, jsonb_build_object('value', p_value));
end $$;

-- ───────── admin: startups contacts, assignment, announcements, schedule ─────────
create or replace function public.admin_save_contact(p_id uuid, p_name text, p_whatsapp text, p_title text, p_active boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare cid uuid := p_id; ph text;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  ph := private.norm_phone(p_whatsapp);
  if ph is null then raise exception 'invalid_phone' using errcode='P0001'; end if;
  if cid is null then
    insert into public.startups_contacts (name, whatsapp, role_title, active) values (trim(p_name), ph, nullif(trim(p_title),''), coalesce(p_active,true)) returning id into cid;
  else
    update public.startups_contacts set name = trim(p_name), whatsapp = ph, role_title = nullif(trim(p_title),''), active = coalesce(p_active,true) where id = cid;
    if not found then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), case when p_id is null then 'contact.create' else 'contact.update' end, 'contact', cid::text, jsonb_build_object('name', trim(p_name)));
  return cid;
end $$;

create or replace function public.admin_delete_contact(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if exists (select 1 from public.project_assignments where contact_id = p_id) then raise exception 'in_use' using errcode='P0001'; end if;
  delete from public.startups_contacts where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'contact.delete', 'contact', p_id::text, '{}');
end $$;

create or replace function public.admin_assign_contact(p_project uuid, p_contact uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare before uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if not exists (select 1 from public.project_accounts where id = p_project) then raise exception 'not_found' using errcode='P0001'; end if;
  select contact_id into before from public.project_assignments where project_id = p_project;
  if p_contact is null then
    delete from public.project_assignments where project_id = p_project;
  else
    if not exists (select 1 from public.startups_contacts where id = p_contact and active) then raise exception 'not_found' using errcode='P0001'; end if;
    insert into public.project_assignments (project_id, contact_id, assigned_by) values (p_project, p_contact, auth.uid())
    on conflict (project_id) do update set contact_id = excluded.contact_id, assigned_by = excluded.assigned_by, assigned_at = now();
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'contact.assign', 'project', p_project::text, jsonb_build_object('from', before, 'to', p_contact));
end $$;

create or replace function public.admin_publish(p_kind text, p_title text, p_body text, p_audience text, p_projects uuid[], p_important boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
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
    select pa.id, pa.whatsapp_opt_in, pa.leader_phone from public.project_accounts pa join public.profiles pr on pr.id = pa.id
    where pr.status = 'active' and (p_audience = 'all' or pa.id = any(p_projects))),
  ins as (insert into public.project_messages (announcement_id, project_id) select aid, r.id from recips r returning id, project_id),
  nt as (insert into public.notifications (project_id, message_id, title) select i.project_id, i.id, trim(p_title) from ins i)
  insert into public.whatsapp_deliveries (message_id, project_id, to_phone, status)
  select i.id, i.project_id, r.leader_phone, case when r.whatsapp_opt_in and r.leader_phone is not null then 'queued' else 'skipped_no_optin' end
  from ins i join recips r on r.id = i.project_id;
  select count(*) into n from public.project_messages where announcement_id = aid;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'announcement.create', 'announcement', aid::text, jsonb_build_object('kind', p_kind, 'audience', p_audience, 'recipients', n));
  return jsonb_build_object('id', aid, 'recipients', n);
end $$;

create or replace function public.admin_update_announcement(p_id uuid, p_title text, p_body text, p_important boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  update public.announcements set title = trim(p_title), body = p_body, important = coalesce(p_important, important), updated_at = now()
   where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'announcement.update', 'announcement', p_id::text, '{}');
end $$;

create or replace function public.admin_delete_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  update public.announcements set deleted_at = now() where id = p_id and deleted_at is null;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'announcement.delete', 'announcement', p_id::text, '{}');
end $$;

create or replace function public.admin_save_schedule(p_id uuid, p_title text, p_details text, p_starts timestamptz, p_ends timestamptz, p_location text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare sid uuid := p_id;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'invalid_range' using errcode='P0001'; end if;
  if sid is null then
    insert into public.schedule_items (title, details, starts_at, ends_at, location, created_by)
    values (trim(p_title), nullif(trim(p_details),''), p_starts, p_ends, nullif(trim(p_location),''), auth.uid()) returning id into sid;
  else
    update public.schedule_items set title = trim(p_title), details = nullif(trim(p_details),''), starts_at = p_starts, ends_at = p_ends, location = nullif(trim(p_location),'') where id = sid;
    if not found then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), case when p_id is null then 'schedule.create' else 'schedule.update' end, 'schedule', sid::text, jsonb_build_object('title', trim(p_title)));
  return sid;
end $$;

create or replace function public.admin_delete_schedule(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  delete from public.schedule_items where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'schedule.delete', 'schedule', p_id::text, '{}');
end $$;

create or replace function public.admin_retry_whatsapp(p_delivery uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  update public.whatsapp_deliveries set status = 'queued', attempts = 0, next_attempt_at = now(), last_error = null, updated_at = now()
   where id = p_delivery and status in ('failed','skipped_no_optin','retrying');
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'whatsapp.retry', 'delivery', p_delivery::text, '{}');
end $$;

-- a registration removed from the Sheet by the admin disables its project account
create or replace function public.admin_project_registration_deleted(p_registration_id text) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select id into pid from public.project_accounts where registration_id = p_registration_id;
  if pid is null then return; end if;
  update public.profiles set status = 'disabled' where id = pid;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.status', 'project', pid::text, jsonb_build_object('status', 'disabled', 'reason', 'registration_deleted'));
end $$;

-- ───────── WhatsApp worker (called by our server with the worker secret; no user session) ─────────
create or replace function private.check_worker(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare s text;
begin
  select value into s from private.secrets where name = 'worker_secret';
  if p_secret is null or s is null or p_secret <> s then raise exception 'forbidden' using errcode='42501'; end if;
end $$;

create or replace function public.wa_claim_due(p_secret text, p_limit int default 20)
returns table(id uuid, to_phone text, project_name text, title text, attempts int)
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_worker(p_secret);
  return query
  with due as (
    select d.id from public.whatsapp_deliveries d
     where d.next_attempt_at <= now() and (d.status in ('queued','retrying') or (d.status = 'sending' and d.updated_at < now() - interval '5 minutes'))
     order by d.created_at limit greatest(1, least(p_limit, 100)) for update skip locked),
  c as (update public.whatsapp_deliveries d set status = 'sending', attempts = d.attempts + 1, updated_at = now()
        from due where d.id = due.id returning d.id, d.to_phone, d.attempts, d.project_id, d.message_id)
  select c.id, c.to_phone, pa.project_name, an.title, c.attempts
  from c join public.project_accounts pa on pa.id = c.project_id
  join public.project_messages pm on pm.id = c.message_id join public.announcements an on an.id = pm.announcement_id;
end $$;

create or replace function public.wa_report(p_secret text, p_id uuid, p_ok boolean, p_provider_id text, p_error text, p_permanent boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.whatsapp_deliveries;
begin
  perform private.check_worker(p_secret);
  select * into d from public.whatsapp_deliveries where id = p_id;
  if d.id is null then return; end if;
  insert into public.whatsapp_attempts (delivery_id, attempt, ok, error) values (d.id, d.attempts, p_ok, left(p_error, 500));
  if p_ok then
    update public.whatsapp_deliveries set status = 'sent', provider_message_id = p_provider_id, last_error = null, updated_at = now() where id = d.id;
  elsif p_permanent or d.attempts >= 5 then
    update public.whatsapp_deliveries set status = 'failed', last_error = left(p_error, 500), updated_at = now() where id = d.id;
  else
    update public.whatsapp_deliveries set status = 'retrying', last_error = left(p_error, 500), updated_at = now(),
      next_attempt_at = now() + (case d.attempts when 1 then interval '1 minute' when 2 then interval '5 minutes' when 3 then interval '15 minutes' else interval '60 minutes' end)
    where id = d.id;
  end if;
end $$;

create or replace function public.wa_status(p_secret text, p_provider_id text, p_status text, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_worker(p_secret);
  update public.whatsapp_deliveries set updated_at = now(),
    status = case when p_status = 'read' then 'read' when p_status = 'delivered' and status in ('sent','sending') then 'delivered'
                  when p_status = 'failed' and status in ('sent','sending','delivered') then 'failed' else status end,
    last_error = case when p_status = 'failed' then left(p_error, 500) else last_error end
  where provider_message_id = p_provider_id;
end $$;

-- ───────── execute privileges ─────────
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in (
             'create_project_account','save_submission_payload','missing_project_accounts','submission_payload','my_latest_credentials',
             'admin_get_credentials','admin_reset_project_password','admin_set_project_status','my_project','my_messages','my_notifications',
             'mark_messages_read','mark_notifications_read','my_schedule','set_whatsapp_opt_in','admin_save_contact','admin_delete_contact',
             'admin_assign_contact','admin_publish','admin_update_announcement','admin_delete_announcement','admin_save_schedule',
             'admin_delete_schedule','admin_retry_whatsapp','admin_project_registration_deleted','admin_delete_user')
  loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
  end loop;
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('wa_claim_due','wa_report','wa_status')
  loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;
