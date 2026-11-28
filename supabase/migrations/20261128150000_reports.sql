-- =============================================================================
-- Relatórios da clínica (só o administrador, ou quem ele autorizar).
--
-- Uma função devolve tudo o que aconteceu num período (dias em hora de Lisboa):
-- marcações por profissional/especialidade/estado, aulas de Pilates, pagamentos
-- registados e clientes novos. Só números: nunca dados clínicos nem nomes de clientes.
-- =============================================================================

insert into public.permissions (code, description) values
  ('reports.view', 'Ver os relatórios da clínica (atividade e valores, por área e profissional)');
insert into public.role_permissions (role_id, permission_code) values ('admin', 'reports.view');

create function public.report_activity(p_from date, p_to date)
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
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 731 then
    raise exception 'período inválido' using errcode = 'check_violation', hint = 'bad_period';
  end if;

  return jsonb_build_object(
    -- Marcações: uma linha por profissional × especialidade × estado × origem.
    'appointments', coalesce((
      select jsonb_agg(r order by r.staff_name, r.discipline, r.status)
        from (
          select a.staff_id, m.display_name as staff_name,
                 coalesce(d.name, '—') as discipline, a.status::text as status,
                 a.source::text as source,
                 count(*)::int as n,
                 sum(extract(epoch from (a.ends_at - a.starts_at)) / 60)::int as minutes,
                 sum(greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0))::bigint
                   as value_cents
            from public.appointments a
            join public.staff_members m on m.id = a.staff_id
            left join public.services s on s.id = a.service_id
            left join public.disciplines d on d.id = s.discipline_id
           where a.starts_at >= v_from and a.starts_at < v_to
           group by a.staff_id, m.display_name, d.name, a.status, a.source
        ) r), '[]'::jsonb),

    -- Pilates: aulas e presenças por instrutor.
    'pilates', coalesce((
      select jsonb_agg(r order by r.staff_name)
        from (
          select cs.staff_id, m.display_name as staff_name,
                 count(*) filter (where cs.status = 'scheduled')::int as sessions,
                 count(*) filter (where cs.status = 'cancelled')::int as cancelled,
                 coalesce(sum(e.attended), 0)::int as attended,
                 coalesce(sum(e.no_show), 0)::int as no_show,
                 coalesce(sum(e.booked), 0)::int as booked
            from public.class_sessions cs
            join public.staff_members m on m.id = cs.staff_id
            left join lateral (
              select count(*) filter (where ce.status = 'attended') as attended,
                     count(*) filter (where ce.status = 'no_show') as no_show,
                     count(*) filter (where ce.status in ('booked', 'attended', 'no_show')) as booked
                from public.class_enrollments ce
               where ce.session_id = cs.id
            ) e on true
           where cs.starts_at >= v_from and cs.starts_at < v_to
           group by cs.staff_id, m.display_name
        ) r), '[]'::jsonb),

    -- Pagamentos registados na receção (os anulados não contam).
    'payments', coalesce((
      select jsonb_agg(r order by r.kind, r.method)
        from (
          select p.kind::text as kind, p.method::text as method,
                 count(*)::int as n, sum(p.amount_cents)::bigint as amount_cents
            from public.manual_payments p
           where p.voided_at is null and p.paid_on between p_from and p_to
           group by p.kind, p.method
        ) r), '[]'::jsonb),

    'new_clients', (
      select count(*)::int from public.clients c
       where c.created_at >= v_from and c.created_at < v_to),

    -- Por dia: marcações (sem as canceladas) e valor das realizadas.
    'days', coalesce((
      select jsonb_agg(r order by r.day)
        from (
          select (a.starts_at at time zone 'Europe/Lisbon')::date as day,
                 count(*) filter (where a.status not in ('cancelled_on_time', 'cancelled_late'))::int as n,
                 coalesce(sum(greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0))
                          filter (where a.status in ('arrived', 'completed')), 0)::bigint as value_cents
            from public.appointments a
           where a.starts_at >= v_from and a.starts_at < v_to
           group by 1
        ) r), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.report_activity(date, date) from public, anon;
grant execute on function public.report_activity(date, date) to authenticated, service_role;
