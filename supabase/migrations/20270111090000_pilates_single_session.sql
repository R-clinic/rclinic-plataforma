-- Aula só num dia (sem turma): criada a partir da agenda do Pilates
-- («Aula só neste dia» no menu da hora livre). Fica como as aulas das turmas,
-- mas com template_id vazio: não tem lugares fixos (ninguém é inscrito sozinho)
-- e o nome é o do serviço. As mesmas regras das outras aulas aplicam-se pelos
-- triggers de class_sessions: instrutor faz o serviço, lotação ≤ sala, dia
-- fechado recusado, instrutor e estúdio ocupados (occupancy → 23P01).

create function public.pilates_session_create(
  p_service  uuid,
  p_staff    uuid,
  p_resource uuid,
  p_starts   timestamptz,
  p_duration smallint,
  p_capacity smallint
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform private.require_permission('pilates.manage');
  if p_starts is null or p_starts <= now() then
    perform private.pilates_error('session_past', 'Escolhe uma hora que ainda não passou.');
  end if;
  if p_duration is null or p_duration not between 15 and 240 then
    perform private.pilates_error('session_duration', 'Duração entre 15 e 240 minutos.');
  end if;
  if p_capacity is null or p_capacity not between 1 and 50 then
    perform private.pilates_error('session_capacity', 'Lotação entre 1 e 50.');
  end if;
  if not exists (select 1 from public.services
                  where id = p_service and discipline_id = 'pilates' and is_active) then
    perform private.pilates_error('session_service', 'Escolhe um serviço de Pilates.');
  end if;

  insert into public.class_sessions (template_id, service_id, staff_id, resource_id,
                                     starts_at, ends_at, capacity)
  values (null, p_service, p_staff, p_resource, p_starts,
          p_starts + make_interval(mins => p_duration), p_capacity)
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.pilates_session_create(uuid, uuid, uuid, timestamptz, smallint, smallint)
  from public, anon;
grant execute on function public.pilates_session_create(uuid, uuid, uuid, timestamptz, smallint, smallint)
  to authenticated, service_role;
