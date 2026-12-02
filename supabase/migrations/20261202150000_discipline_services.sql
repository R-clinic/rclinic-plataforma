-- Especialidade ↔ serviços (bug: colaborador novo aparecia na agenda sem se poder marcar).
--
-- Antes, escolher a especialidade de um profissional não lhe dava serviços: era preciso ir
-- também a "Serviços e salas". Sem serviços, a agenda mostra a coluna mas não deixa marcar.
-- Agora:
--   * dar uma especialidade a alguém liga-o a todos os serviços ativos dessa especialidade;
--   * tirar a especialidade desliga-o desses serviços.
-- (Serviço novo: o formulário já traz marcados os profissionais da especialidade.)
-- "Serviços e salas" continua a servir para afinar (ex.: alguém que não faz um serviço).

create function private.staff_discipline_services()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.staff_services (staff_id, service_id)
    select new.staff_id, s.id
      from public.services s
     where s.discipline_id = new.discipline_id and s.is_active
    on conflict do nothing;
    return new;
  end if;
  delete from public.staff_services ss
   using public.services s
   where ss.staff_id = old.staff_id
     and ss.service_id = s.id
     and s.discipline_id = old.discipline_id;
  return old;
end;
$$;

create trigger staff_disciplines_services
  after insert or delete on public.staff_disciplines
  for each row execute function private.staff_discipline_services();

-- Acertar quem já existe: profissionais com especialidade e nenhum serviço.
insert into public.staff_services (staff_id, service_id)
select sd.staff_id, s.id
  from public.staff_disciplines sd
  join public.services s on s.discipline_id = sd.discipline_id and s.is_active
 where not exists (select 1 from public.staff_services x where x.staff_id = sd.staff_id)
on conflict do nothing;

-- Gravar listas inteiras ignora pessoas/serviços que entretanto deixaram de existir
-- (o ecrã pode estar aberto há algum tempo), em vez de falhar a gravação toda.
create or replace function public.set_service_links(p_service_id uuid, p_rooms uuid[], p_staff uuid[])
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
  select distinct p_service_id, r from unnest(p_rooms) as r
   where exists (select 1 from public.resources x where x.id = r);

  if p_staff is not null then
    if not rls.has_permission('staff.manage') then
      raise exception 'sem permissão' using errcode = 'insufficient_privilege';
    end if;
    delete from public.staff_services where service_id = p_service_id;
    insert into public.staff_services (staff_id, service_id)
    select distinct s, p_service_id from unnest(p_staff) as s
     where exists (select 1 from public.staff_members m where m.id = s);
  end if;
end;
$$;

create or replace function public.set_staff_services_rooms(p_staff_id uuid, p_services uuid[], p_rooms uuid[])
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
  select distinct p_staff_id, s from unnest(p_services) as s
   where exists (select 1 from public.services x where x.id = s);

  delete from public.staff_resource_preferences where staff_id = p_staff_id;
  insert into public.staff_resource_preferences (staff_id, resource_id, rank)
  select p_staff_id, r, ord::smallint from unnest(p_rooms) with ordinality as t (r, ord)
   where exists (select 1 from public.resources x where x.id = r);
end;
$$;
