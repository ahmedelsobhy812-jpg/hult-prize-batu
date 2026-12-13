-- ───────── SECURITY FIX ─────────
-- handle_new_user used to trust role/status/can_register/created_by from raw_user_meta_data,
-- which any visitor can set through the public signUp API. Only users created by our own
-- server-side helper (flagged in raw_app_meta_data, which clients cannot write) may carry them.
create or replace function private.create_auth_user(p_email text, p_password text, p_meta jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid();
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, reauthentication_token, phone_change, phone_change_token)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', lower(p_email),
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"],"hp_trusted":true}', p_meta, now(), now(),
    '', '', '', '', '', '', '', '');
  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid, uid::text,
    jsonb_build_object('sub', uid::text, 'email', lower(p_email), 'email_verified', true), 'email', now(), now(), now());
  return uid;
end $$;

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  meta jsonb := coalesce(new.raw_user_meta_data, '{}');
  trusted boolean := coalesce(new.raw_app_meta_data->>'hp_trusted', '') = 'true';
  uname text := meta->>'username';
  is_oauth boolean := coalesce(new.raw_app_meta_data->>'provider', 'email') <> 'email';
  approval boolean;
  full_name text := coalesce(meta->>'full_name', meta->>'name', '');
begin
  select require_account_approval into approval from public.app_settings where id = 1;
  if uname is null or uname = '' or uname !~ '^[A-Za-z0-9_.]{3,24}$' then
    uname := 'user_' || substr(replace(new.id::text, '-', ''), 1, 10);
  end if;
  insert into public.profiles (id, first_name, last_name, username, email, role, status, can_register, onboarded, created_by)
  values (
    new.id,
    coalesce(nullif(meta->>'first_name',''), nullif(split_part(full_name, ' ', 1),''), ''),
    coalesce(nullif(meta->>'last_name',''), nullif(substr(full_name, length(split_part(full_name,' ',1)) + 2),''), ''),
    uname, new.email,
    case when trusted then coalesce((meta->>'role')::public.user_role, 'head') else 'head' end,
    case when trusted then coalesce((meta->>'status')::public.account_status, case when approval then 'pending' else 'active' end::public.account_status)
         else case when approval then 'pending' else 'active' end::public.account_status end,
    case when trusted then coalesce((meta->>'can_register')::boolean, false) else false end,
    not is_oauth,
    case when trusted then nullif(meta->>'created_by','')::uuid else null end
  );
  return new;
end $$;

alter table private.secrets enable row level security;
alter table private.login_attempts enable row level security;

-- ───────── columns ─────────
alter table public.profiles add column if not exists whatsapp_phone text;
alter table public.registration_submissions add column if not exists payload jsonb;

-- ───────── project accounts & credential vault ─────────
create table public.project_accounts (
  id uuid primary key references public.profiles(id) on delete cascade,
  submission_id uuid not null unique references public.registration_submissions(id),
  registration_id text not null unique,
  project_name text not null,
  leader_name text not null default '',
  leader_email text,
  leader_phone text,
  payload jsonb not null default '{}',
  created_by uuid references public.profiles(id) on delete set null,
  whatsapp_opt_in boolean not null default false,
  whatsapp_opt_in_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.project_accounts (created_by);

-- AES-256-GCM ciphertext only; the key lives in the server environment, never in the database.
create table public.credential_vault (
  project_id uuid primary key references public.project_accounts(id) on delete cascade,
  ciphertext text not null,
  key_version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.user_latest_credentials (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  project_id uuid not null references public.project_accounts(id) on delete cascade,
  updated_at timestamptz not null default now()
);

-- ───────── startups contacts ─────────
create table public.startups_contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 120),
  whatsapp text not null check (whatsapp ~ '^\+[1-9][0-9]{7,14}$'),
  role_title text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.project_assignments (
  project_id uuid primary key references public.project_accounts(id) on delete cascade,
  contact_id uuid not null references public.startups_contacts(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete set null,
  assigned_at timestamptz not null default now()
);
create index on public.project_assignments (contact_id);

-- ───────── announcements, messages, notifications, schedule ─────────
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('announcement','update','message','requirement')),
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null check (length(body) between 1 and 5000),
  audience text not null check (audience in ('all','selected','single')),
  important boolean not null default false,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table public.project_messages (
  id uuid primary key default gen_random_uuid(),
  announcement_id uuid not null references public.announcements(id) on delete cascade,
  project_id uuid not null references public.project_accounts(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (announcement_id, project_id)
);
create index on public.project_messages (project_id, created_at desc);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.project_accounts(id) on delete cascade,
  message_id uuid references public.project_messages(id) on delete cascade,
  title text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.notifications (project_id, created_at desc);
create table public.schedule_items (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 200),
  details text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  location text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ───────── WhatsApp delivery queue ─────────
create table public.whatsapp_deliveries (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.project_messages(id) on delete cascade,
  project_id uuid not null references public.project_accounts(id) on delete cascade,
  to_phone text,
  status text not null default 'queued' check (status in ('queued','sending','retrying','sent','delivered','read','failed','skipped_no_optin')),
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_error text,
  provider_message_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.whatsapp_deliveries (status, next_attempt_at);
create index on public.whatsapp_deliveries (provider_message_id);
create table public.whatsapp_attempts (
  id bigint generated always as identity primary key,
  delivery_id uuid not null references public.whatsapp_deliveries(id) on delete cascade,
  attempt int not null,
  ok boolean not null,
  error text,
  created_at timestamptz not null default now()
);

-- ───────── RLS: reads only; every write goes through security-definer functions ─────────
alter table public.project_accounts enable row level security;
alter table public.credential_vault enable row level security;
alter table public.user_latest_credentials enable row level security;
alter table public.startups_contacts enable row level security;
alter table public.project_assignments enable row level security;
alter table public.announcements enable row level security;
alter table public.project_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.schedule_items enable row level security;
alter table public.whatsapp_deliveries enable row level security;
alter table public.whatsapp_attempts enable row level security;
-- credential_vault and user_latest_credentials intentionally have NO policies: unreachable from the API.

create policy pa_read on public.project_accounts for select using (id = auth.uid() or public.is_admin());
create policy sc_read on public.startups_contacts for select using (public.is_admin());
create policy pas_read on public.project_assignments for select using (public.is_admin());
create policy ann_read on public.announcements for select using (public.is_admin());
create policy pm_read on public.project_messages for select using (project_id = auth.uid() or public.is_admin());
create policy nt_read on public.notifications for select using (project_id = auth.uid());
create policy sch_read on public.schedule_items for select using (
  public.is_admin() or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'project'));
create policy wa_read on public.whatsapp_deliveries for select using (public.is_admin());
create policy wat_read on public.whatsapp_attempts for select using (public.is_admin());

alter publication supabase_realtime add table public.notifications, public.project_messages;

insert into private.secrets (name, value) values ('worker_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (name) do nothing;
