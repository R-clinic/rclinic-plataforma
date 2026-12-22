-- «Próxima vaga» na nova marcação (revisão de 22/12): as primeiras horas livres para um
-- serviço, com um profissional ou com qualquer um que o faça, a partir de agora.
-- Regras como as do portal (horário semanal, dias fechados, ocupação — marcações, aulas,
-- ausências e bloqueios — e sala livre quando o serviço precisa), mas para a equipa:
-- sem antecedência mínima nem limite de dias do portal, e sem exigir «marcações online».
-- Só sugere: a marcação continua a passar por todas as regras da BD.

create function public.agenda_next_slots(
  p_service uuid,
  p_staff uuid default null,
  p_limit int default 6
)
returns table (starts_at timestamptz, staff_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_svc   public.services%rowtype;
  v_now   timestamptz := now();
  v_day   date := (now() at time zone 'Europe/Lisbon')::date;
  v_last  date := (now() at time zone 'Europe/Lisbon')::date + 60;
  v_all   boolean := rls.has_permission('agenda.manage');
  v_own   uuid := rls.current_staff_id();
  v_found int := 0;
  r       record;
begin
  if not v_all and not (rls.has_permission('agenda.manage_own') and v_own is not null) then
    raise exception 'Sem permissão para marcar.' using errcode = '42501';
  end if;
  -- Quem só marca na própria agenda só vê as suas horas.
  if not v_all then
    if p_staff is not null and p_staff <> v_own then
      raise exception 'Só podes ver as tuas horas.' using errcode = '42501';
    end if;
    p_staff := v_own;
  end if;

  select * into v_svc from public.services where id = p_service and is_active;
  if v_svc.id is null then
    return;
  end if;
  p_limit := least(greatest(coalesce(p_limit, 6), 1), 20);

  while v_day <= v_last and v_found < p_limit loop
    if not exists (select 1 from public.clinic_closures c where c.day = v_day) then
      for r in
        with staff as (
          select m.id
            from public.staff_services ss
            join public.staff_members m
              on m.id = ss.staff_id and m.is_active and m.has_agenda
           where ss.service_id = p_service
             and (p_staff is null or m.id = p_staff)
        ),
        candidates as (
          select st.id as sid,
                 t at time zone 'Europe/Lisbon' as s
            from staff st
            join public.working_hours w
              on w.staff_id = st.id and w.weekday = extract(isodow from v_day)
            cross join lateral generate_series(
              v_day + w.start_time,
              v_day + w.end_time - make_interval(mins => v_svc.duration_min),
              interval '15 minutes') as t
        )
        select c.s, c.sid
          from candidates c
         where c.s >= v_now
           and private.portal_staff_free(
                 c.sid,
                 tstzrange(c.s, c.s + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)'))
           and (select (not pr.needs_room) or pr.room is not null
                  from private.portal_pick_room(
                         p_service, c.sid,
                         tstzrange(c.s, c.s + make_interval(mins => v_svc.duration_min + v_svc.buffer_min), '[)')) pr)
         order by c.s, c.sid
         limit p_limit - v_found
      loop
        starts_at := r.s;
        staff_id := r.sid;
        v_found := v_found + 1;
        return next;
      end loop;
    end if;
    v_day := v_day + 1;
  end loop;
end;
$$;

revoke all on function public.agenda_next_slots(uuid, uuid, int) from public, anon;
grant execute on function public.agenda_next_slots(uuid, uuid, int) to authenticated;
