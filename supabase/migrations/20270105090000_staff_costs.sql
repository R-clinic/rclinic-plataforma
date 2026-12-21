-- =============================================================================
-- Margem por especialidade e por profissional — pedido do Rodrigo, 2026-12-21 (opção C)
--
--  * staff_costs: custo de cada profissional para a empresa, por mês ("monthly", ex.: salário
--    com encargos) ou por sessão ("per_session", ex.: prestador a recibo verde). Histórico:
--    mudar = a linha antiga termina no mês anterior e começa outra; nada se apaga (uma linha
--    que começava no mesmo mês fica anulada). Só quem tem `finance.manage` (o administrador)
--    lê ou muda — são valores pessoais.
--  * report_margins(de, até): o que cada profissional fez por especialidade e por mês
--    (consultas realizadas com o valor do preçário, aulas de Pilates dadas), o Pilates
--    recebido, os custos e as outras despesas. As contas fazem-se em
--    src/lib/reports/margins.ts. Nunca nomes de clientes nem dados clínicos.
-- =============================================================================

create table public.staff_costs (
  id           uuid primary key default gen_random_uuid(),
  staff_id     uuid not null references public.staff_members (id),
  kind         text not null check (kind in ('monthly', 'per_session')),
  amount_cents integer not null check (amount_cents > 0 and amount_cents <= 10000000),
  starts_on    date not null check (starts_on = date_trunc('month', starts_on::timestamp)::date),
  ends_on      date check (ends_on = date_trunc('month', ends_on::timestamp)::date),
  note         text check (length(note) <= 200),
  voided_at    timestamptz,
  void_reason  text check (length(void_reason) <= 200),
  created_by   uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at   timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on),
  check ((voided_at is null) = (void_reason is null))
);
comment on table public.staff_costs is
  'Custo de cada profissional (por mês ou por sessão), de starts_on até ends_on (meses incluídos). Só finance.manage.';
-- Um só custo em aberto por pessoa.
create unique index staff_costs_open on public.staff_costs (staff_id)
  where ends_on is null and voided_at is null;
create index staff_costs_staff on public.staff_costs (staff_id, starts_on);

alter table public.staff_costs enable row level security;
create policy staff_costs_read on public.staff_costs
  for select to authenticated using (rls.has_permission('finance.manage'));
grant select on public.staff_costs to authenticated;
select audit.track('public.staff_costs');

-- Linhas não se apagam.
create function private.staff_costs_no_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'os custos não se apagam' using errcode = 'insufficient_privilege';
end;
$$;
create trigger staff_costs_no_delete before delete on public.staff_costs
  for each row execute function private.staff_costs_no_delete();

-- Definir o custo de um profissional a partir de um mês. O custo em aberto termina no mês
-- anterior (ou fica anulado, se começava nesse mesmo mês).
create function public.staff_cost_set(
  p_staff uuid, p_kind text, p_amount_cents integer, p_from date, p_note text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_from date := date_trunc('month', p_from::timestamp)::date;
  r public.staff_costs;
  v_id uuid;
begin
  perform private.finance_guard();
  if not exists (select 1 from public.staff_members where id = p_staff) then
    perform private.finance_error('cost_staff', 'profissional não encontrado');
  end if;
  if p_kind is null or p_kind not in ('monthly', 'per_session') then
    perform private.finance_error('cost_kind', 'tipo de custo inválido');
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 10000000 then
    perform private.finance_error('expense_amount', 'valor inválido');
  end if;
  if v_from is null or v_from < date '2000-01-01' or v_from > private.lisbon_month() + interval '24 months' then
    perform private.finance_error('expense_date', 'mês inválido');
  end if;
  -- Um custo já terminado que apanhe este mês: tem de se mudar a partir de depois dele.
  if exists (select 1 from public.staff_costs
              where staff_id = p_staff and voided_at is null
                and ends_on is not null and ends_on >= v_from) then
    perform private.finance_error('cost_overlap', 'já há um custo registado nesse mês');
  end if;

  select * into r from public.staff_costs
   where staff_id = p_staff and ends_on is null and voided_at is null
   for update;
  if r.id is not null then
    if r.starts_on > v_from then
      perform private.finance_error('cost_overlap', 'o custo atual começa depois desse mês');
    elsif r.starts_on = v_from then
      update public.staff_costs
         set voided_at = now(), void_reason = 'Substituído por outro valor'
       where id = r.id;
    else
      update public.staff_costs
         set ends_on = (v_from - interval '1 month')::date
       where id = r.id;
    end if;
  end if;

  insert into public.staff_costs (staff_id, kind, amount_cents, starts_on, note)
  values (p_staff, p_kind, p_amount_cents, v_from, nullif(btrim(coalesce(p_note, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- Deixar de contar o custo depois de um mês (ex.: saiu da clínica).
create function public.staff_cost_stop(p_staff uuid, p_last_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.staff_costs;
  v_last date := date_trunc('month', p_last_month::timestamp)::date;
begin
  perform private.finance_guard();
  select * into r from public.staff_costs
   where staff_id = p_staff and ends_on is null and voided_at is null
   for update;
  if r.id is null then
    perform private.finance_error('expense_missing', 'sem custo em aberto');
  end if;
  if v_last is null or v_last < r.starts_on then
    perform private.finance_error('expense_date', 'o último mês não pode ser antes do início');
  end if;
  update public.staff_costs set ends_on = v_last where id = r.id;
end;
$$;

create function public.report_margins(p_from date, p_to date)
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
  perform private.finance_guard();
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 1110 then
    perform private.finance_error('bad_period', 'período inválido');
  end if;

  return jsonb_build_object(
    -- Trabalho por profissional × especialidade × mês.
    'work', coalesce((
      select jsonb_agg(w order by w.month, w.staff_name, w.discipline)
        from (
          select x.staff_id, m.display_name as staff_name, x.discipline, x.month,
                 sum(x.appts)::int as appts, sum(x.appt_minutes)::int as appt_minutes,
                 sum(x.value_cents)::bigint as value_cents,
                 sum(x.classes)::int as classes, sum(x.class_minutes)::int as class_minutes
            from (
              select a.staff_id, coalesce(d.name, '—') as discipline,
                     date_trunc('month', a.starts_at at time zone 'Europe/Lisbon')::date as month,
                     count(*) as appts,
                     sum(extract(epoch from (a.ends_at - a.starts_at)) / 60) as appt_minutes,
                     sum(greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)) as value_cents,
                     0 as classes, 0 as class_minutes
                from public.appointments a
                left join public.services s on s.id = a.service_id
                left join public.disciplines d on d.id = s.discipline_id
               where a.starts_at >= v_from and a.starts_at < v_to
                 and a.status in ('arrived', 'completed')
               group by 1, 2, 3
              union all
              select cs.staff_id, coalesce(d.name, '—'),
                     date_trunc('month', cs.starts_at at time zone 'Europe/Lisbon')::date,
                     0, 0, 0,
                     count(*), sum(extract(epoch from (cs.ends_at - cs.starts_at)) / 60)
                from public.class_sessions cs
                left join public.services s on s.id = cs.service_id
                left join public.disciplines d on d.id = s.discipline_id
               where cs.starts_at >= v_from and cs.starts_at < v_to
                 and cs.status = 'scheduled' and cs.starts_at < now()
               group by 1, 2, 3
            ) x
            join public.staff_members m on m.id = x.staff_id
           group by x.staff_id, m.display_name, x.discipline, x.month
        ) w), '[]'::jsonb),

    -- Pilates recebido por mês (mensalidades, avulsas, acertos).
    'pilates_revenue', coalesce((
      select jsonb_agg(r order by r.month)
        from (
          select date_trunc('month', p.paid_on::timestamp)::date as month,
                 sum(p.amount_cents)::bigint as amount_cents
            from public.manual_payments p
           where p.voided_at is null and p.paid_on between p_from and p_to
             and p.kind in ('pilates_monthly', 'pilates_single', 'pilates_adjustment')
           group by 1
        ) r), '[]'::jsonb),

    -- Custos que apanham o período.
    'costs', coalesce((
      select jsonb_agg(c order by c.staff_name, c.starts_on)
        from (
          select sc.staff_id, m.display_name as staff_name, sc.kind, sc.amount_cents,
                 sc.starts_on, sc.ends_on
            from public.staff_costs sc
            join public.staff_members m on m.id = sc.staff_id
           where sc.voided_at is null
             and sc.starts_on <= p_to
             and (sc.ends_on is null or sc.ends_on >= date_trunc('month', p_from::timestamp)::date)
        ) c), '[]'::jsonb),

    -- Despesas por mês: pessoal/prestadores (para comparar) e as outras do EBITDA.
    'expenses', coalesce((
      select jsonb_agg(e order by e.month)
        from (
          select x.month,
                 coalesce(sum(x.amount_cents) filter (where x.category in ('staff', 'contractors')), 0)::bigint
                   as staff_cents,
                 coalesce(sum(x.amount_cents) filter (where x.category not in
                   ('staff', 'contractors', 'depreciation', 'interest', 'income_tax')), 0)::bigint
                   as other_cents
            from public.expenses x
           where x.voided_at is null and x.expense_date between p_from and p_to
           group by x.month
        ) e), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.staff_cost_set(uuid, text, integer, date, text) from public, anon;
revoke all on function public.staff_cost_stop(uuid, date) from public, anon;
revoke all on function public.report_margins(date, date) from public, anon;
grant execute on function public.staff_cost_set(uuid, text, integer, date, text) to authenticated;
grant execute on function public.staff_cost_stop(uuid, date) to authenticated;
grant execute on function public.report_margins(date, date) to authenticated;
revoke all on function private.staff_costs_no_delete() from public;
