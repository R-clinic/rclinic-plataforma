-- Fecho de caixa do dia: no fim do dia a receção conta o dinheiro da gaveta e compara-o com o que devia lá
-- estar (fundo de caixa do início + pagamentos em dinheiro registados nesse dia). Uma diferença fica guardada
-- com o motivo. Só de acrescentar: corrigir = fazer outro fecho do mesmo dia (vale o mais recente).
--   * public.cash_closings            (lê payments.manage ou reports.billing; escreve só a função)
--   * public.cash_close(dia, fundo, contado, fica, motivo)      → payments.manage
--   * public.cash_closing_info(dia)   → totais do dia por forma de pagamento, fundo sugerido, fechos do dia
--                                       e os últimos fechos (para a lista)

create table public.cash_closings (
  id               uuid primary key default gen_random_uuid(),
  day              date not null,
  opening_cents    int not null check (opening_cents between 0 and 10000000),   -- fundo no início do dia
  cash_in_cents    int not null,                                               -- dinheiro registado (no momento)
  counted_cents    int not null check (counted_cents between 0 and 10000000),  -- dinheiro contado
  kept_cents       int not null check (kept_cents >= 0),                        -- fica na gaveta (fundo de amanhã)
  difference_cents int not null,                                               -- contado − (fundo + registado)
  totals           jsonb not null default '{}' check (jsonb_typeof(totals) = 'object'), -- por forma, no momento
  reason           text check (length(reason) <= 300),
  created_by       uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at       timestamptz not null default clock_timestamp(),
  check (kept_cents <= counted_cents),
  check (difference_cents = 0 or length(btrim(coalesce(reason, ''))) >= 3)
);
comment on table public.cash_closings is
  'Fecho de caixa (só de acrescentar; vale o mais recente de cada dia). Escrito só por cash_close.';
create index cash_closings_day_idx on public.cash_closings (day desc, created_at desc);

alter table public.cash_closings enable row level security;
create policy cash_closings_select on public.cash_closings
  for select to authenticated
  using (rls.has_permission('payments.manage') or rls.has_permission('reports.billing'));
revoke insert, update, delete on public.cash_closings from authenticated;

create trigger cash_closings_append_only
  before update or delete on public.cash_closings
  for each row execute function private.append_only();

select audit.track('public.cash_closings');

-- Totais de um dia por forma de pagamento (pagamentos não anulados com essa data).
create function private.cash_day_totals(p_day date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_object_agg(method, cents), '{}'::jsonb)
    from (select p.method::text as method, sum(p.amount_cents)::int as cents
            from public.manual_payments p
           where p.paid_on = p_day and p.voided_at is null
           group by p.method) t;
$$;

create function public.cash_close(
  p_day     date,
  p_opening int,
  p_counted int,
  p_kept    int default null,
  p_reason  text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_totals jsonb;
  v_cash   int;
  v_diff   int;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id     uuid;
begin
  if not rls.has_permission('payments.manage') then
    raise exception 'Sem permissão para fechar a caixa' using errcode = 'insufficient_privilege';
  end if;
  if p_day is null or p_day > private.lisbon_today() then
    raise exception 'Só se fecha a caixa de hoje ou de dias passados'
      using errcode = 'check_violation', hint = 'cash_close_day';
  end if;
  if p_opening is null or p_counted is null or p_opening < 0 or p_counted < 0 then
    raise exception 'Valores inválidos' using errcode = 'check_violation', hint = 'cash_close_amount';
  end if;
  if coalesce(p_kept, p_opening) > p_counted then
    raise exception 'Não pode ficar na caixa mais do que o contado'
      using errcode = 'check_violation', hint = 'cash_close_kept';
  end if;
  v_totals := private.cash_day_totals(p_day);
  v_cash := coalesce((v_totals ->> 'cash')::int, 0);
  v_diff := p_counted - (p_opening + v_cash);
  if v_diff <> 0 and (v_reason is null or length(v_reason) < 3) then
    raise exception 'Há uma diferença: escreva o motivo'
      using errcode = 'check_violation', hint = 'cash_close_reason';
  end if;
  insert into public.cash_closings
    (day, opening_cents, cash_in_cents, counted_cents, kept_cents, difference_cents, totals, reason)
  values
    (p_day, p_opening, v_cash, p_counted, least(coalesce(p_kept, p_opening), p_counted), v_diff, v_totals,
     v_reason)
  returning id into v_id;
  return v_id;
end;
$$;

create function public.cash_closing_info(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_totals jsonb;
begin
  if not (rls.has_permission('payments.manage') or rls.has_permission('reports.billing')) then
    raise exception 'Sem permissão' using errcode = 'insufficient_privilege';
  end if;
  v_totals := private.cash_day_totals(p_day);
  return jsonb_build_object(
    'day', p_day,
    'totals', v_totals,
    'cash_in', coalesce((v_totals ->> 'cash')::int, 0),
    -- Fundo sugerido: o que ficou na gaveta no último fecho antes deste dia.
    'suggested_opening', coalesce((
      select c.kept_cents from public.cash_closings c
       where c.day < p_day order by c.day desc, c.created_at desc limit 1), 0),
    'closings', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'opening', c.opening_cents, 'cash_in', c.cash_in_cents,
               'counted', c.counted_cents, 'kept', c.kept_cents, 'difference', c.difference_cents,
               'reason', c.reason, 'by', s.display_name, 'at', c.created_at)
             order by c.created_at desc)
        from public.cash_closings c
        left join public.staff_members s on s.id = c.created_by
       where c.day = p_day), '[]'::jsonb),
    'recent', coalesce((
      select jsonb_agg(r order by r ->> 'day' desc)
        from (select distinct on (c.day) jsonb_build_object(
                     'day', c.day, 'difference', c.difference_cents, 'counted', c.counted_cents,
                     'by', s.display_name,
                     -- Pagamentos em dinheiro mudaram depois do fecho (registados ou anulados).
                     'changed', c.cash_in_cents <> coalesce((private.cash_day_totals(c.day) ->> 'cash')::int, 0)) r
                from public.cash_closings c
                left join public.staff_members s on s.id = c.created_by
               where c.day between p_day - 30 and p_day
               order by c.day desc, c.created_at desc) x), '[]'::jsonb)
  );
end;
$$;

comment on function public.cash_close(date, int, int, int, text) is
  'Fecho de caixa do dia (payments.manage): diferença = contado − (fundo + dinheiro registado); diferença exige motivo.';
comment on function public.cash_closing_info(date) is
  'Fecho de caixa: totais do dia, fundo sugerido, fechos do dia e últimos 30 dias.';

revoke all on function public.cash_close(date, int, int, int, text) from public, anon;
revoke all on function public.cash_closing_info(date) from public, anon;
revoke all on function private.cash_day_totals(date) from public, anon, authenticated;
grant execute on function public.cash_close(date, int, int, int, text) to authenticated;
grant execute on function public.cash_closing_info(date) to authenticated;
