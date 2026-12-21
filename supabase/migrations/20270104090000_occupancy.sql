-- =============================================================================
-- Relatório de ocupação (melhoria 6 de 8, pedido do Rodrigo a 19/12).
--
-- Que parte do horário de cada profissional ficou marcada, num período (dias em
-- hora de Lisboa), e a taxa de faltas. Conta-se em meias horas:
--   * horário   = meias horas do horário semanal (working_hours), sem os dias
--                 fechados (clinic_closures), as ausências (time_off) e os
--                 bloqueios da agenda (agenda_blocks: almoço, reuniões…);
--   * ocupado   = dessas meias horas, as que têm uma marcação não cancelada
--                 (faltas incluídas: a hora esteve reservada) ou uma aula de
--                 Pilates do instrutor;
--   * fora do horário não conta (nem para cima nem para baixo).
-- Só números agregados: nunca nomes de clientes nem dados clínicos.
-- Mesma permissão dos outros relatórios (`reports.view`, só o administrador).
-- =============================================================================

create function public.report_occupancy(p_from date, p_to date, p_staff uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_from timestamptz := p_from::timestamp at time zone 'Europe/Lisbon';
  v_to   timestamptz := (p_to + 1)::timestamp at time zone 'Europe/Lisbon';
begin
  if not rls.has_permission('reports.view') then
    raise exception 'sem permissão para ver relatórios'
      using errcode = 'insufficient_privilege';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 366 then
    raise exception 'período inválido' using errcode = 'check_violation', hint = 'bad_period';
  end if;

  return (
    with slots as (
      -- Uma linha por profissional × meia hora do horário (hora local → instante).
      select w.staff_id, d::date as day, w.weekday,
             (t at time zone 'Europe/Lisbon') as s_at,
             ((t + interval '30 minutes') at time zone 'Europe/Lisbon') as e_at,
             extract(hour from t)::int as hour
        from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
        join public.working_hours w on w.weekday = extract(isodow from d)::int
        join public.staff_members m on m.id = w.staff_id and m.is_active
        cross join lateral generate_series(
          d::date + w.start_time, d::date + w.end_time - interval '30 minutes',
          interval '30 minutes') t
       where not exists (select 1 from public.clinic_closures c where c.day = d::date)
         and (p_staff is null or w.staff_id = p_staff)
    ),
    marked as (
      select s.*,
             (exists (select 1 from public.time_off o
                       where o.staff_id = s.staff_id
                         and o.period && tstzrange(s.s_at, s.e_at))
              or exists (select 1 from public.agenda_blocks b
                          where b.staff_id = s.staff_id
                            and b.period && tstzrange(s.s_at, s.e_at))) as off,
             (exists (select 1 from public.appointments a
                       where a.staff_id = s.staff_id
                         and a.status not in ('cancelled_on_time', 'cancelled_late')
                         and a.starts_at < s.e_at and a.ends_at > s.s_at)
              or exists (select 1 from public.class_sessions cs
                          where cs.staff_id = s.staff_id and cs.status = 'scheduled'
                            and cs.starts_at < s.e_at and cs.ends_at > s.s_at)) as busy
        from slots s
    ),
    avail as (select * from marked where not off),
    appts as (
      select a.staff_id,
             count(*) filter (where a.status in ('arrived', 'completed', 'no_show'))::int as due,
             count(*) filter (where a.status = 'no_show')::int as no_show,
             count(*) filter (where a.status = 'cancelled_late')::int as cancelled_late,
             count(*)::int as total
        from public.appointments a
       where a.starts_at >= v_from and a.starts_at < v_to and a.starts_at < now()
         and (p_staff is null or a.staff_id = p_staff)
       group by a.staff_id
    )
    select jsonb_build_object(
      'staff', coalesce((
        select jsonb_agg(r order by r.sort, r.staff_name)
          from (
            select m.id as staff_id, m.display_name as staff_name, m.calendar_color as color,
                   m.agenda_sort as sort,
                   coalesce(x.slots, 0) as slots,
                   coalesce(x.busy, 0) as busy,
                   coalesce(x.off, 0) as off,
                   coalesce(ap.due, 0) as due,
                   coalesce(ap.no_show, 0) as no_show,
                   coalesce(ap.cancelled_late, 0) as cancelled_late
              from public.staff_members m
              left join (
                select staff_id,
                       count(*) filter (where not off)::int as slots,
                       count(*) filter (where not off and busy)::int as busy,
                       count(*) filter (where off)::int as off
                  from marked group by staff_id
              ) x on x.staff_id = m.id
              left join appts ap on ap.staff_id = m.id
             where x.staff_id is not null or ap.staff_id is not null
          ) r), '[]'::jsonb),
      -- Por dia da semana × hora (todos, ou só o profissional escolhido): onde sobra e onde falta.
      'grid', coalesce((
        select jsonb_agg(r order by r.weekday, r.hour)
          from (
            select weekday, hour,
                   count(*)::int as slots,
                   count(*) filter (where busy)::int as busy
              from avail group by weekday, hour
          ) r), '[]'::jsonb),
      -- Por semana (segunda-feira de cada semana): para ver a tendência.
      'weeks', coalesce((
        select jsonb_agg(r order by r.week)
          from (
            select date_trunc('week', day)::date as week,
                   count(*)::int as slots,
                   count(*) filter (where busy)::int as busy
              from avail group by 1
          ) r), '[]'::jsonb)
    )
  );
end;
$$;

comment on function public.report_occupancy(date, date, uuid) is
  'Ocupação do horário por profissional, por dia da semana × hora e por semana, e faltas (só números).';
revoke all on function public.report_occupancy(date, date, uuid) from public, anon;
grant execute on function public.report_occupancy(date, date, uuid) to authenticated, service_role;
