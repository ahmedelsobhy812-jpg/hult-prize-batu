-- 1) Deleting users / projects  2) Internal users publish to their own projects (or to everyone with a flag)

-- registrations must survive deleting the user who made them
do $$ declare c text; begin
  for c in select conname from pg_constraint where conrelid = 'public.registration_submissions'::regclass and contype = 'f'
           and conkey = (select array_agg(attnum) from pg_attribute where attrelid = 'public.registration_submissions'::regclass and attname = 'created_by') loop
    execute format('alter table public.registration_submissions drop constraint %I', c);
  end loop;
end $$;
alter table public.registration_submissions alter column created_by drop not null;
alter table public.registration_submissions add constraint registration_submissions_created_by_fkey
  foreign key (created_by) references public.profiles(id) on delete set null;
alter table public.registration_submissions add column if not exists account_deleted_at timestamptz;

alter table public.profiles add column if not exists can_broadcast boolean not null default false;
alter table public.announcements add column if not exists created_by_name text;
alter table public.schedule_items add column if not exists project_ids uuid[]; -- null = every project

-- accounts deleted on purpose are not "missing"
create or replace function public.missing_project_accounts()
returns table(idempotency_key uuid, registration_id text, project_name text, created_by uuid, confirmed_at timestamptz, has_payload boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return query select s.idempotency_key, s.registration_id, s.project_name, s.created_by, s.confirmed_at, s.payload is not null
    from public.registration_submissions s
   where s.status = 'succeeded' and s.account_deleted_at is null
     and not exists (select 1 from public.project_accounts pa where pa.submission_id = s.id)
     and (public.is_admin() or s.created_by = auth.uid())
   order by s.confirmed_at;
end $$;

create or replace function private.delete_project(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare rid text; sid uuid; pname text;
begin
  select registration_id, submission_id, project_name into rid, sid, pname from public.project_accounts where id = p_project;
  if sid is null then return null; end if;
  update public.registration_submissions set account_deleted_at = now() where id = sid;
  delete from public.user_latest_credentials where project_id = p_project;
  delete from public.credential_vault where project_id = p_project;
  delete from public.telegram_deliveries where project_id = p_project;
  delete from public.notifications where project_id = p_project;
  delete from public.project_messages where project_id = p_project;
  delete from public.project_assignments where project_id = p_project;
  delete from public.telegram_link_tokens where project_id = p_project;
  delete from public.project_accounts where id = p_project;
  delete from public.profiles where id = p_project;
  delete from auth.users where id = p_project;
  update public.schedule_items set project_ids = array_remove(project_ids, p_project) where p_project = any(project_ids);
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'project.delete', 'project', p_project::text, jsonb_build_object('registration_id', rid, 'project', pname));
  return rid;
end $$;

create or replace function public.admin_delete_project(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if not exists (select 1 from public.project_accounts where id = p_project) then raise exception 'not_found' using errcode='P0001'; end if;
  return private.delete_project(p_project);
end $$;

-- every registration this user made (with or without a project account), so the Sheet rows can be removed first
create or replace function public.admin_user_projects(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('registration_id', s.registration_id, 'project', s.project_name, 'has_account', pa.id is not null) order by s.confirmed_at)
    from public.registration_submissions s left join public.project_accounts pa on pa.submission_id = s.id
    where s.created_by = p_id and s.status = 'succeeded' and s.registration_id is not null), '[]'::jsonb);
end $$;

drop function if exists public.admin_delete_user(uuid);
create or replace function public.admin_delete_user(p_id uuid, p_with_projects boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare old public.profiles; pid uuid;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  select * into old from public.profiles where id = p_id;
  if old.id is null then raise exception 'not_found' using errcode='P0001'; end if;
  if old.role in ('admin','project') then raise exception 'forbidden_role' using errcode='P0001'; end if;
  if p_with_projects then
    for pid in select pa.id from public.project_accounts pa join public.registration_submissions s on s.id = pa.submission_id where s.created_by = p_id loop
      perform private.delete_project(pid);
    end loop;
    delete from public.registration_submissions where created_by = p_id;
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), 'user.delete', 'user', p_id::text, jsonb_build_object('username', old.username, 'email', old.email, 'role', old.role, 'with_projects', p_with_projects));
  delete from public.user_latest_credentials where user_id = p_id;
  delete from public.monitoring_sessions where target_user_id = p_id or admin_id = p_id;
  delete from public.activity_events where user_id = p_id;
  delete from public.activity_sessions where user_id = p_id;
  update public.profiles set created_by = null where created_by = p_id;
  delete from public.profiles where id = p_id;
  delete from auth.users where id = p_id;
end $$;

create or replace function public.admin_set_broadcast(p_id uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  update public.profiles set can_broadcast = coalesce(p_value,false) where id = p_id and role in ('head','vice_head');
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (auth.uid(), 'user.broadcast', 'user', p_id::text, jsonb_build_object('value', p_value));
end $$;

-- ───────── publishing (shared core) ─────────
create or replace function private.publish_core(p_actor uuid, p_kind text, p_title text, p_body text, p_audience text, p_projects uuid[], p_important boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare aid uuid; n int; want int; nm text;
begin
  if p_kind not in ('announcement','update','message','requirement') or length(trim(coalesce(p_title,''))) = 0 or length(coalesce(p_body,'')) = 0 then
    raise exception 'invalid' using errcode='P0001';
  end if;
  if p_audience in ('selected','single') then
    select count(distinct x) into want from unnest(coalesce(p_projects,'{}')) x;
    if want = 0 or (p_audience = 'single' and want <> 1) then raise exception 'invalid_audience' using errcode='P0001'; end if;
    if (select count(*) from public.project_accounts where id = any(p_projects)) <> want then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  select trim(first_name || ' ' || last_name) into nm from public.profiles where id = p_actor;
  insert into public.announcements (kind, title, body, audience, important, created_by, created_by_name)
  values (p_kind, trim(p_title), p_body, p_audience, coalesce(p_important,false), p_actor, nm) returning id into aid;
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
  values (p_actor, 'announcement.create', 'announcement', aid::text, jsonb_build_object('kind', p_kind, 'audience', p_audience, 'recipients', n));
  return jsonb_build_object('id', aid, 'recipients', n);
end $$;

create or replace function public.admin_publish(p_kind text, p_title text, p_body text, p_audience text, p_projects uuid[], p_important boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  return private.publish_core(auth.uid(), p_kind, p_title, p_body, p_audience, p_projects, p_important);
end $$;

-- audience: 'mine' (all projects I registered), 'selected'/'single' (must be mine), 'all' (needs can_broadcast)
create or replace function public.internal_publish(p_kind text, p_title text, p_body text, p_audience text, p_projects uuid[], p_important boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me public.profiles; mine uuid[]; aud text := p_audience; sel uuid[] := p_projects;
begin
  me := private.require_internal();
  select coalesce(array_agg(id), '{}') into mine from public.project_accounts where created_by = me.id;
  if aud = 'all' then
    if not (me.role = 'admin' or me.can_broadcast) then raise exception 'forbidden' using errcode='42501'; end if;
  elsif aud = 'mine' then
    if cardinality(mine) = 0 then raise exception 'invalid_audience' using errcode='P0001'; end if;
    aud := 'selected'; sel := mine;
  elsif aud in ('selected','single') then
    if me.role <> 'admin' and exists (select 1 from unnest(coalesce(sel,'{}')) x where x <> all(mine)) then raise exception 'forbidden_project' using errcode='42501'; end if;
  else raise exception 'invalid_audience' using errcode='P0001'; end if;
  return private.publish_core(me.id, p_kind, p_title, p_body, aud, sel, p_important);
end $$;

create or replace function public.internal_update_announcement(p_id uuid, p_title text, p_body text, p_important boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.require_internal();
  update public.announcements set title = trim(p_title), body = p_body, important = coalesce(p_important, important), updated_at = now()
   where id = p_id and deleted_at is null and created_by = me.id;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (me.id, 'announcement.update', 'announcement', p_id::text, '{}');
end $$;

create or replace function public.internal_delete_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.require_internal();
  update public.announcements set deleted_at = now() where id = p_id and deleted_at is null and created_by = me.id;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (me.id, 'announcement.delete', 'announcement', p_id::text, '{}');
end $$;

create or replace function public.my_projects() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return coalesce((select jsonb_agg(jsonb_build_object('id', pa.id, 'name', pa.project_name, 'registration_id', pa.registration_id) order by pa.created_at desc)
                   from public.project_accounts pa where pa.created_by = auth.uid()), '[]'::jsonb);
end $$;

create or replace function public.my_published() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return coalesce((select jsonb_agg(x order by x->>'created_at' desc) from (
    select jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'body', a.body, 'audience', a.audience, 'important', a.important, 'created_at', a.created_at,
      'recipients', (select count(*) from public.project_messages pm where pm.announcement_id = a.id),
      'read', (select count(*) from public.project_messages pm where pm.announcement_id = a.id and pm.read_at is not null),
      'tg', coalesce((select jsonb_object_agg(s, c) from (select d.status s, count(*) c from public.telegram_deliveries d join public.project_messages pm on pm.id = d.message_id
                       where pm.announcement_id = a.id group by d.status) q), '{}'::jsonb)) x
    from public.announcements a where a.created_by = auth.uid() and a.deleted_at is null order by a.created_at desc limit 100) t), '[]'::jsonb);
end $$;

-- ───────── schedule with audience ─────────
drop function if exists public.admin_save_schedule(uuid, text, text, timestamptz, timestamptz, text);
create or replace function public.admin_save_schedule(p_id uuid, p_title text, p_details text, p_starts timestamptz, p_ends timestamptz, p_location text, p_projects uuid[] default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid := p_id; sel uuid[] := case when p_projects is null or cardinality(p_projects) = 0 then null else p_projects end;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'invalid_range' using errcode='P0001'; end if;
  if sel is not null and (select count(*) from public.project_accounts where id = any(sel)) <> (select count(distinct x) from unnest(sel) x) then raise exception 'not_found' using errcode='P0001'; end if;
  if sid is null then
    insert into public.schedule_items (title, details, starts_at, ends_at, location, created_by, project_ids)
    values (trim(p_title), nullif(trim(p_details),''), p_starts, p_ends, nullif(trim(p_location),''), auth.uid(), sel) returning id into sid;
  else
    update public.schedule_items set title = trim(p_title), details = nullif(trim(p_details),''), starts_at = p_starts, ends_at = p_ends, location = nullif(trim(p_location),''), project_ids = sel where id = sid;
    if not found then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (auth.uid(), case when p_id is null then 'schedule.create' else 'schedule.update' end, 'schedule', sid::text, jsonb_build_object('title', trim(p_title)));
  return sid;
end $$;

create or replace function public.internal_save_schedule(p_id uuid, p_title text, p_details text, p_starts timestamptz, p_ends timestamptz, p_location text, p_projects uuid[])
returns uuid language plpgsql security definer set search_path = '' as $$
declare me public.profiles; mine uuid[]; sel uuid[]; sid uuid := p_id;
begin
  me := private.require_internal();
  select coalesce(array_agg(id), '{}') into mine from public.project_accounts where created_by = me.id;
  sel := case when p_projects is null or cardinality(p_projects) = 0 then null else p_projects end;
  if sel is null then
    if not (me.role = 'admin' or me.can_broadcast) then raise exception 'forbidden' using errcode='42501'; end if;
  elsif me.role <> 'admin' and exists (select 1 from unnest(sel) x where x <> all(mine)) then raise exception 'forbidden_project' using errcode='42501'; end if;
  if p_ends is not null and p_ends < p_starts then raise exception 'invalid_range' using errcode='P0001'; end if;
  if sid is null then
    insert into public.schedule_items (title, details, starts_at, ends_at, location, created_by, project_ids)
    values (trim(p_title), nullif(trim(p_details),''), p_starts, p_ends, nullif(trim(p_location),''), me.id, sel) returning id into sid;
  else
    update public.schedule_items set title = trim(p_title), details = nullif(trim(p_details),''), starts_at = p_starts, ends_at = p_ends, location = nullif(trim(p_location),''), project_ids = sel
     where id = sid and created_by = me.id;
    if not found then raise exception 'not_found' using errcode='P0001'; end if;
  end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes)
  values (me.id, case when p_id is null then 'schedule.create' else 'schedule.update' end, 'schedule', sid::text, jsonb_build_object('title', trim(p_title)));
  return sid;
end $$;

create or replace function public.internal_delete_schedule(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me public.profiles;
begin
  me := private.require_internal();
  delete from public.schedule_items where id = p_id and created_by = me.id;
  if not found then raise exception 'not_found' using errcode='P0001'; end if;
  insert into public.audit_logs (actor_id, action, target_type, target_id, changes) values (me.id, 'schedule.delete', 'schedule', p_id::text, '{}');
end $$;

create or replace function public.my_schedule_items() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_internal();
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'details', s.details, 'starts_at', s.starts_at, 'ends_at', s.ends_at, 'location', s.location, 'project_ids', s.project_ids) order by s.starts_at)
                   from public.schedule_items s where s.created_by = auth.uid()), '[]'::jsonb);
end $$;

create or replace function public.my_schedule() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_project();
  return coalesce((select jsonb_agg(to_jsonb(s) - 'created_by' - 'created_at' - 'project_ids' order by s.starts_at)
                   from public.schedule_items s where s.project_ids is null or auth.uid() = any(s.project_ids)), '[]'::jsonb);
end $$;

-- privileges: signed-in only (each function checks its own role)
do $$ declare f text; begin
  foreach f in array array[
    'public.admin_delete_project(uuid)','public.admin_user_projects(uuid)','public.admin_delete_user(uuid,boolean)','public.admin_set_broadcast(uuid,boolean)',
    'public.internal_publish(text,text,text,text,uuid[],boolean)','public.internal_update_announcement(uuid,text,text,boolean)','public.internal_delete_announcement(uuid)',
    'public.my_projects()','public.my_published()','public.admin_save_schedule(uuid,text,text,timestamptz,timestamptz,text,uuid[])',
    'public.internal_save_schedule(uuid,text,text,timestamptz,timestamptz,text,uuid[])','public.internal_delete_schedule(uuid)','public.my_schedule_items()','public.my_schedule()']
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  revoke execute on function private.publish_core(uuid,text,text,text,text,uuid[],boolean) from public, anon, authenticated;
  revoke execute on function private.delete_project(uuid) from public, anon, authenticated;
end $$;
