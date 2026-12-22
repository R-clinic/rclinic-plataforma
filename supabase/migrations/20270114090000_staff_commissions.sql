-- =============================================================================
-- Comissões por profissional — pedido do Rodrigo, 2026-12-22
--
-- Terceiro tipo de custo em `staff_costs`: «percent» = comissão, uma percentagem do valor
-- das consultas realizadas (preço do preçário − desconto, estado «Chegou»/«Concluída»),
-- **mesmo as que ainda estão por pagar** (escolha do Rodrigo). As aulas de Pilates não
-- contam. Nos custos «percent», `amount_cents` guarda a percentagem em centésimas
-- (4000 = 40 %, de 0,01 % a 100 %). Mesmas regras de sempre: histórico por meses, um só em
-- aberto por pessoa, nada se apaga, só `finance.manage`. As contas (total do mês por
-- profissional) fazem-se em src/lib/reports/margins.ts a partir de `report_margins`.
-- =============================================================================

alter table public.staff_costs drop constraint staff_costs_kind_check;
alter table public.staff_costs add constraint staff_costs_kind_check
  check (kind in ('monthly', 'per_session', 'percent'));
alter table public.staff_costs add constraint staff_costs_percent_range
  check (kind <> 'percent' or amount_cents <= 10000);
comment on column public.staff_costs.amount_cents is
  'Cêntimos (monthly/per_session) ou percentagem em centésimas (percent: 4000 = 40 %).';

create or replace function public.staff_cost_set(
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
  if p_kind is null or p_kind not in ('monthly', 'per_session', 'percent') then
    perform private.finance_error('cost_kind', 'tipo de custo inválido');
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 or p_amount_cents > 10000000 then
    perform private.finance_error('expense_amount', 'valor inválido');
  end if;
  if p_kind = 'percent' and p_amount_cents > 10000 then
    perform private.finance_error('cost_percent', 'a percentagem vai de 0,01 % a 100 %');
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
