-- =============================================================================
-- Proteções para o ecrã de Definições: ninguém fica trancado fora da plataforma.
--
-- 1. Tem de ficar sempre pelo menos UM administrador ativo com conta de acesso.
-- 2. O perfil "Administrador" tem sempre todas as permissões (não se tiram).
-- 3. Exceções pessoais não se aplicam a administradores (já têm tudo).
-- =============================================================================

-- 1. Último administrador -----------------------------------------------------
create function private.keep_one_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Proteção para quem usa a app; o servidor e a manutenção (sem sessão) podem.
  if auth.uid() is null then
    return null;
  end if;
  -- Só interessa quando a linha ERA um administrador ativo com conta…
  if not (old.role_id = 'admin' and old.is_active and old.user_id is not null) then
    return null;
  end if;
  -- …e deixou de o ser.
  if tg_op = 'UPDATE'
     and new.role_id = 'admin' and new.is_active and new.user_id is not null then
    return null;
  end if;
  if not exists (
    select 1 from public.staff_members
     where role_id = 'admin' and is_active and user_id is not null
  ) then
    raise exception 'tem de ficar pelo menos um administrador ativo'
      using errcode = 'check_violation', hint = 'last_admin';
  end if;
  return null;
end;
$$;
revoke all on function private.keep_one_admin() from public, anon, authenticated;

create trigger staff_members_keep_one_admin
  after update or delete on public.staff_members
  for each row execute function private.keep_one_admin();

-- 2. O perfil Administrador não perde permissões --------------------------------
create function private.protect_admin_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.role_id = 'admin' then
    raise exception 'o administrador tem sempre todas as permissões'
      using errcode = 'check_violation', hint = 'admin_role_locked';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.protect_admin_role() from public, anon, authenticated;

create trigger role_permissions_protect_admin
  before update or delete on public.role_permissions
  for each row execute function private.protect_admin_role();

-- Perfis de sistema não se apagam nem mudam de identificador.
create function private.protect_system_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_system and (tg_op = 'DELETE' or new.id <> old.id or not new.is_system) then
    raise exception 'perfil de sistema não pode ser apagado'
      using errcode = 'check_violation', hint = 'system_role';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.protect_system_roles() from public, anon, authenticated;

create trigger roles_protect_system
  before update or delete on public.roles
  for each row execute function private.protect_system_roles();

-- 3. Sem exceções pessoais para administradores --------------------------------
create function private.no_overrides_for_admin()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.staff_members where id = new.staff_id and role_id = 'admin') then
    raise exception 'o administrador já tem todas as permissões'
      using errcode = 'check_violation', hint = 'admin_no_overrides';
  end if;
  return new;
end;
$$;
revoke all on function private.no_overrides_for_admin() from public, anon, authenticated;

create trigger overrides_no_admin
  before insert or update on public.staff_permission_overrides
  for each row execute function private.no_overrides_for_admin();

-- Quem passa a administrador perde as exceções antigas (deixam de fazer sentido).
create function private.clear_overrides_on_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.role_id = 'admin' and old.role_id <> 'admin' then
    delete from public.staff_permission_overrides where staff_id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function private.clear_overrides_on_admin() from public, anon, authenticated;

create trigger staff_members_clear_admin_overrides
  after update of role_id on public.staff_members
  for each row execute function private.clear_overrides_on_admin();

-- 4. Ligar o membro da equipa à conta de acesso com o mesmo email ----------------
-- Usada pelo servidor (chave secreta) depois de enviar o convite.
create function public.link_staff_account(p_staff_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
begin
  select u.id into v_user
    from auth.users u
    join public.staff_members s on lower(s.email) = lower(u.email)
   where s.id = p_staff_id;
  if v_user is null then
    raise exception 'sem conta com este email' using errcode = 'no_data_found';
  end if;
  update public.staff_members set user_id = v_user
   where id = p_staff_id and (user_id is null or user_id = v_user);
  return v_user;
end;
$$;
revoke all on function public.link_staff_account(uuid) from public, anon, authenticated;
grant execute on function public.link_staff_account(uuid) to service_role;

-- =============================================================================
-- Gravar de uma vez (tudo ou nada) as listas de um membro da equipa.
-- SECURITY INVOKER: as regras de acesso (RLS, staff.manage) aplicam-se.
-- =============================================================================

-- Horário semanal: [{"weekday":1,"start":"09:00","end":"13:00"}, …]
create function public.set_working_hours(p_staff_id uuid, p_hours jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not rls.has_permission('staff.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_hours) <> 'array' or jsonb_array_length(p_hours) > 50 then
    raise exception 'horário inválido' using errcode = 'invalid_parameter_value';
  end if;
  delete from public.working_hours where staff_id = p_staff_id;
  insert into public.working_hours (staff_id, weekday, start_time, end_time)
  select p_staff_id, (h ->> 'weekday')::smallint, (h ->> 'start')::time, (h ->> 'end')::time
    from jsonb_array_elements(p_hours) as h;
  -- Intervalos do mesmo dia não se podem sobrepor.
  if exists (
    select 1
      from public.working_hours a
      join public.working_hours b
        on a.staff_id = b.staff_id and a.weekday = b.weekday and a.id < b.id
       and a.start_time < b.end_time and b.start_time < a.end_time
     where a.staff_id = p_staff_id
  ) then
    raise exception 'intervalos sobrepostos' using errcode = 'check_violation', hint = 'hours_overlap';
  end if;
end;
$$;

-- Serviços que faz e salas preferidas (por ordem).
create function public.set_staff_services_rooms(p_staff_id uuid, p_services uuid[], p_rooms uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not rls.has_permission('staff.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if cardinality(p_rooms) > 20 then
    raise exception 'demasiadas salas' using errcode = 'invalid_parameter_value';
  end if;
  delete from public.staff_services where staff_id = p_staff_id;
  insert into public.staff_services (staff_id, service_id)
  select distinct p_staff_id, s from unnest(p_services) as s;

  delete from public.staff_resource_preferences where staff_id = p_staff_id;
  insert into public.staff_resource_preferences (staff_id, resource_id, rank)
  select p_staff_id, r, ord::smallint from unnest(p_rooms) with ordinality as t (r, ord);
end;
$$;

-- Exceções de permissões: {"agenda.view_all": true, "clients.manage": false}
create function public.set_staff_overrides(p_staff_id uuid, p_overrides jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not rls.has_permission('staff.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if jsonb_typeof(p_overrides) <> 'object' then
    raise exception 'formato inválido' using errcode = 'invalid_parameter_value';
  end if;
  delete from public.staff_permission_overrides where staff_id = p_staff_id;
  insert into public.staff_permission_overrides (staff_id, permission_code, granted)
  select p_staff_id, key, value::boolean from jsonb_each_text(p_overrides);
end;
$$;

revoke all on function public.set_working_hours(uuid, jsonb) from public, anon;
revoke all on function public.set_staff_services_rooms(uuid, uuid[], uuid[]) from public, anon;
revoke all on function public.set_staff_overrides(uuid, jsonb) from public, anon;
grant execute on function public.set_working_hours(uuid, jsonb) to authenticated;
grant execute on function public.set_staff_services_rooms(uuid, uuid[], uuid[]) to authenticated;
grant execute on function public.set_staff_overrides(uuid, jsonb) to authenticated;

-- Salas onde um serviço pode ser feito e (se p_staff não for null) quem o faz.
-- Quem o faz pertence à gestão da equipa: exige também staff.manage (RLS).
create function public.set_service_links(p_service_id uuid, p_rooms uuid[], p_staff uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not rls.has_permission('catalog.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  delete from public.service_resources where service_id = p_service_id;
  insert into public.service_resources (service_id, resource_id)
  select distinct p_service_id, r from unnest(p_rooms) as r;

  if p_staff is not null then
    if not rls.has_permission('staff.manage') then
      raise exception 'sem permissão' using errcode = 'insufficient_privilege';
    end if;
    delete from public.staff_services where service_id = p_service_id;
    insert into public.staff_services (staff_id, service_id)
    select distinct s, p_service_id from unnest(p_staff) as s;
  end if;
end;
$$;
revoke all on function public.set_service_links(uuid, uuid[], uuid[]) from public, anon;
grant execute on function public.set_service_links(uuid, uuid[], uuid[]) to authenticated;
