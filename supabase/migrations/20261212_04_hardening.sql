-- admin_set_password must not be usable on project accounts: their password also lives in the encrypted vault
-- and is reset only through admin_reset_project_password, which keeps the two in sync.
create or replace function public.admin_set_password(p_id uuid, p_password text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode='42501'; end if;
  if exists (select 1 from public.profiles where id = p_id and role = 'project') then raise exception 'forbidden_role'; end if;
  perform private.check_password(p_password);
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now() where id = p_id;
  insert into public.audit_logs (actor_id, action, target_type, target_id) values (auth.uid(), 'user.password_reset', 'user', p_id::text);
end $$;

revoke execute on function public.update_my_profile(text, text, text, text) from public, anon;
grant execute on function public.update_my_profile(text, text, text, text) to authenticated;
