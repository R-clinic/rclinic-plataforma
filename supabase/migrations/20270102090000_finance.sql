-- =============================================================================
-- Despesas e relatório financeiro (EBITDA) — pedido do Rodrigo, 2026-12-21
--
-- A plataforma já sabe o que entra (pagamentos). Aqui guarda-se o que sai, para os
-- Relatórios → Financeiro calcularem o EBITDA, a margem e alguns indicadores.
--  * expenses: cada despesa (data, categoria, descrição, valor pago com IVA). Só de
--    acrescentar: corrigir = anular com motivo e registar outra.
--  * expense_recurring: despesas fixas (renda, salários…) que se repetem todos os meses;
--    `expenses_sync()` cria a linha de cada mês uma só vez (anulada, não volta).
--  * expense_imports: importações do Excel do contabilista (só números). Ao importar,
--    pode anular-se o que estava registado nesses meses (os números dele passam a valer).
--  * report_finance(de, até): receita recebida e despesas por mês, atividade e packs por gastar.
-- Tudo só com a permissão nova `finance.manage` (por omissão só o administrador).
-- Valores de gestão, não são as contas oficiais (essas são do contabilista).
-- =============================================================================

insert into public.permissions (code, description) values
  ('finance.manage', 'Despesas e relatório financeiro (EBITDA, margem, ponto de equilíbrio)');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'finance.manage');

-- Categorias (nomes em src/lib/reports/finance.ts; a mesma lista nas checks das tabelas).
-- depreciation, interest e income_tax ficam abaixo do EBITDA.
create function private.expense_category_ok(p text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p in ('staff', 'contractors', 'rent', 'utilities', 'supplies', 'accounting',
               'maintenance', 'software', 'marketing', 'insurance', 'bank_fees', 'other',
               'depreciation', 'interest', 'income_tax');
$$;

create table public.expense_imports (
  id           uuid primary key default gen_random_uuid(),
  rows_count   integer not null check (rows_count >= 0),
  total_cents  bigint not null check (total_cents >= 0),
  months       date[] not null,
  replaced     integer not null default 0,
  created_by   uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at   timestamptz not null default now()
);
comment on table public.expense_imports is
  'Importações de despesas do Excel do contabilista (só números, o ficheiro não se guarda).';

create table public.expense_recurring (
  id           uuid primary key default gen_random_uuid(),
  category     text not null check (category in ('staff', 'contractors', 'rent', 'utilities', 'supplies',
                                      'accounting', 'maintenance', 'software', 'marketing', 'insurance',
                                      'bank_fees', 'other', 'depreciation', 'interest', 'income_tax')),
  description  text not null check (length(btrim(description)) between 1 and 120),
  amount_cents integer not null check (amount_cents > 0),
  day          smallint not null default 1 check (day between 1 and 28),
  starts_on    date not null check (starts_on = date_trunc('month', starts_on::timestamp)::date),
  ends_on      date check (ends_on = date_trunc('month', ends_on::timestamp)::date),
  created_by   uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at   timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
comment on table public.expense_recurring is
  'Despesas fixas: uma linha em expenses por mês, de starts_on até ends_on (meses incluídos).';

create table public.expenses (
  id            uuid primary key default gen_random_uuid(),
  expense_date  date not null,
  month         date generated always as (date_trunc('month', expense_date::timestamp)::date) stored,
  category      text not null check (category in ('staff', 'contractors', 'rent', 'utilities', 'supplies',
                                      'accounting', 'maintenance', 'software', 'marketing', 'insurance',
                                      'bank_fees', 'other', 'depreciation', 'interest', 'income_tax')),
  description   text not null check (length(btrim(description)) between 1 and 120),
  amount_cents  integer not null check (amount_cents > 0),
  note          text check (length(note) <= 200),
  source        text not null default 'manual' check (source in ('manual', 'recurring', 'import')),
  recurring_id  uuid references public.expense_recurring (id),
  import_id     uuid references public.expense_imports (id),
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  voided_at     timestamptz,
  voided_by     uuid references public.staff_members (id),
  void_reason   text check (length(void_reason) <= 200),
  check ((voided_at is null) = (void_reason is null)),
  check ((source = 'recurring') = (recurring_id is not null)),
  check ((source = 'import') = (import_id is not null))
);
comment on table public.expenses is
  'Despesas da clínica (valor pago, com IVA). Só se acrescentam; correções = anular com motivo.';
create index expenses_month_idx on public.expenses (month) where voided_at is null;
-- Cada despesa fixa gera no máximo uma linha por mês (mesmo que seja anulada depois).
create unique index expenses_recurring_month on public.expenses (recurring_id, month)
  where recurring_id is not null;

-- Só se pode anular (uma vez); o resto nunca muda.
create function private.expense_only_void()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'as despesas não se apagam (anular com motivo)' using errcode = 'check_violation';
  end if;
  if old.voided_at is not null
     or (to_jsonb(new) - array['voided_at', 'voided_by', 'void_reason', 'month'])
        is distinct from (to_jsonb(old) - array['voided_at', 'voided_by', 'void_reason', 'month']) then
    raise exception 'uma despesa só se anula' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger expenses_only_void before update or delete on public.expenses
  for each row execute function private.expense_only_void();

alter table public.expenses enable row level security;
alter table public.expense_recurring enable row level security;
alter table public.expense_imports enable row level security;
create policy expenses_read on public.expenses for select to authenticated
  using (rls.has_permission('finance.manage'));
create policy expense_recurring_read on public.expense_recurring for select to authenticated
  using (rls.has_permission('finance.manage'));
create policy expense_imports_read on public.expense_imports for select to authenticated
  using (rls.has_permission('finance.manage'));
grant select on public.expenses, public.expense_recurring, public.expense_imports to authenticated;

select audit.track('public.expenses');
select audit.track('public.expense_recurring');
select audit.track('public.expense_imports');

create function private.finance_guard()
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if not rls.has_permission('finance.manage') then
    raise exception 'sem permissão para as despesas' using errcode = 'insufficient_privilege';
  end if;
end;
$$;

create function private.finance_error(p_hint text, p_message text)
returns void
language plpgsql
set search_path = ''
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;

create function private.lisbon_month()
returns date
language sql
stable
set search_path = ''
as $$
  select date_trunc('month', (now() at time zone 'Europe/Lisbon'))::date;
$$;

-- Cria as linhas das despesas fixas que faltam, até ao mês atual. Devolve quantas criou.
create function private.expenses_fill_recurring()
returns integer
language plpgsql
set search_path = ''
as $$
declare
  n integer;
begin
  insert into public.expenses (expense_date, category, description, amount_cents, source,
                               recurring_id, created_by)
  select m.month + (r.day - 1), r.category, r.description, r.amount_cents, 'recurring', r.id,
         r.created_by
    from public.expense_recurring r
   cross join lateral generate_series(
           r.starts_on::timestamp,
           least(coalesce(r.ends_on, private.lisbon_month()), private.lisbon_month())::timestamp,
           interval '1 month') as g(m)
   cross join lateral (select g.m::date as month) m
  on conflict (recurring_id, month) where recurring_id is not null do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;

create function public.expenses_sync()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.finance_guard();
  return private.expenses_fill_recurring();
end;
$$;
comment on function public.expenses_sync() is
  'Cria as despesas fixas que faltam até ao mês atual (só finance.manage).';

create function public.expense_add(
  p_date date, p_category text, p_description text, p_amount_cents integer,
  p_note text, p_repeat boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_rec uuid;
begin
  perform private.finance_guard();
  if p_date is null or p_date > (now() at time zone 'Europe/Lisbon')::date + 31 then
    perform private.finance_error('expense_date', 'data inválida');
  end if;
  if not private.expense_category_ok(p_category) then
    perform private.finance_error('expense_category', 'categoria inválida');
  end if;
  if p_amount_cents is null or p_amount_cents <= 0 then
    perform private.finance_error('expense_amount', 'valor inválido');
  end if;
  if coalesce(p_repeat, false) then
    insert into public.expense_recurring (category, description, amount_cents, day, starts_on)
    values (p_category, btrim(p_description), p_amount_cents, least(extract(day from p_date)::int, 28),
            date_trunc('month', p_date::timestamp)::date)
    returning id into v_rec;
    perform private.expenses_fill_recurring();
    -- A primeira linha é a do mês escolhido (com a data verdadeira, para não mudar o dia).
    select id into v_id from public.expenses
     where recurring_id = v_rec and month = date_trunc('month', p_date::timestamp)::date;
    if v_id is null then
      -- Data no mês seguinte: a linha aparece quando chegar o mês. As fixas não levam nota.
      return null;
    end if;
    return v_id;
  end if;
  insert into public.expenses (expense_date, category, description, amount_cents, note)
  values (p_date, p_category, btrim(p_description), p_amount_cents, nullif(btrim(p_note), ''))
  returning id into v_id;
  return v_id;
end;
$$;
comment on function public.expense_add(date, text, text, integer, text, boolean) is
  'Regista uma despesa; com p_repeat cria uma despesa fixa (todos os meses a partir desse).';

create function public.expense_void(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.finance_guard();
  if p_reason is null or length(btrim(p_reason)) < 3 then
    perform private.finance_error('void_reason', 'motivo em falta');
  end if;
  update public.expenses
     set voided_at = now(), voided_by = rls.current_staff_id(), void_reason = left(btrim(p_reason), 200)
   where id = p_id and voided_at is null;
  if not found then
    perform private.finance_error('expense_missing', 'despesa não encontrada ou já anulada');
  end if;
end;
$$;

-- Parar uma despesa fixa: o último mês que conta é p_last_month. As linhas dos meses
-- seguintes já criadas são anuladas.
create function public.expense_recurring_stop(p_id uuid, p_last_month date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.expense_recurring;
  v_last date := date_trunc('month', p_last_month::timestamp)::date;
begin
  perform private.finance_guard();
  select * into r from public.expense_recurring where id = p_id for update;
  if r.id is null or r.ends_on is not null then
    perform private.finance_error('expense_missing', 'despesa fixa não encontrada ou já parada');
  end if;
  if v_last is null or v_last < r.starts_on then
    perform private.finance_error('expense_date', 'o último mês não pode ser antes do início');
  end if;
  update public.expense_recurring set ends_on = v_last where id = p_id;
  update public.expenses
     set voided_at = now(), voided_by = rls.current_staff_id(), void_reason = 'Despesa fixa parada'
   where recurring_id = p_id and month > v_last and voided_at is null;
end;
$$;

-- Mudar o valor de uma despesa fixa a partir de um mês (ex.: aumento da renda): a antiga
-- termina no mês anterior e começa uma nova com o valor novo.
create function public.expense_recurring_change(p_id uuid, p_amount_cents integer, p_from date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.expense_recurring;
  v_from date := date_trunc('month', p_from::timestamp)::date;
  v_new uuid;
begin
  perform private.finance_guard();
  if p_amount_cents is null or p_amount_cents <= 0 then
    perform private.finance_error('expense_amount', 'valor inválido');
  end if;
  select * into r from public.expense_recurring where id = p_id for update;
  if r.id is null or r.ends_on is not null then
    perform private.finance_error('expense_missing', 'despesa fixa não encontrada ou já parada');
  end if;
  if v_from is null or v_from <= r.starts_on then
    perform private.finance_error('expense_date', 'a mudança tem de começar depois do 1.º mês');
  end if;
  perform public.expense_recurring_stop(p_id, (v_from - interval '1 month')::date);
  insert into public.expense_recurring (category, description, amount_cents, day, starts_on)
  values (r.category, r.description, p_amount_cents, r.day, v_from)
  returning id into v_new;
  perform private.expenses_fill_recurring();
  return v_new;
end;
$$;

-- Importação do Excel do contabilista. p_rows = [{date, category, description, amount_cents}]
-- (até 2000). Com p_replace, anula o que estava registado nos meses importados.
create function public.expenses_import(p_rows jsonb, p_replace boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_months date[];
  v_replaced integer := 0;
  v_bad integer;
begin
  perform private.finance_guard();
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0
     or jsonb_array_length(p_rows) > 2000 then
    perform private.finance_error('import_rows', 'linhas inválidas (1 a 2000)');
  end if;
  select count(*) into v_bad
    from jsonb_array_elements(p_rows) e
   where (e ->> 'date') is null
      or not private.expense_category_ok(e ->> 'category')
      or coalesce((e ->> 'amount_cents')::bigint, 0) <= 0
      or length(btrim(coalesce(e ->> 'description', ''))) = 0;
  if v_bad > 0 then
    perform private.finance_error('import_rows', 'há linhas sem data, categoria, descrição ou valor');
  end if;
  select array_agg(m order by m) into v_months
    from (select distinct date_trunc('month', (e ->> 'date')::date::timestamp)::date as m
            from jsonb_array_elements(p_rows) e) x;

  if coalesce(p_replace, false) then
    update public.expenses
       set voided_at = now(), voided_by = rls.current_staff_id(),
           void_reason = 'Substituída pela importação do contabilista'
     where month = any (v_months) and voided_at is null;
    get diagnostics v_replaced = row_count;
  end if;

  insert into public.expense_imports (rows_count, total_cents, months, replaced)
  select count(*), sum((e ->> 'amount_cents')::bigint), v_months, v_replaced
    from jsonb_array_elements(p_rows) e
  returning id into v_id;

  insert into public.expenses (expense_date, category, description, amount_cents, source, import_id)
  select (e ->> 'date')::date, e ->> 'category', left(btrim(e ->> 'description'), 120),
         (e ->> 'amount_cents')::integer, 'import', v_id
    from jsonb_array_elements(p_rows) e;
  return v_id;
end;
$$;

-- Números do relatório financeiro, por mês de Lisboa entre p_from e p_to (≤ 36 meses).
create function public.report_finance(p_from date, p_to date)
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
    raise exception 'período inválido' using errcode = 'check_violation', hint = 'bad_period';
  end if;
  return jsonb_build_object(
    -- Receita = pagamentos recebidos (não anulados), pelo dia do pagamento.
    'revenue', coalesce((
      select jsonb_agg(r order by r.month)
        from (select date_trunc('month', p.paid_on::timestamp)::date as month,
                     sum(p.amount_cents)::bigint as amount_cents
                from public.manual_payments p
               where p.voided_at is null and p.paid_on between p_from and p_to
               group by 1) r), '[]'::jsonb),
    'expenses', coalesce((
      select jsonb_agg(r order by r.month, r.category)
        from (select e.month, e.category, sum(e.amount_cents)::bigint as amount_cents
                from public.expenses e
               where e.voided_at is null and e.expense_date between p_from and p_to
               group by 1, 2) r), '[]'::jsonb),
    -- Consultas realizadas (chegou/concluída): número, minutos e valor pelo preçário.
    'activity', coalesce((
      select jsonb_agg(r order by r.month)
        from (select date_trunc('month', a.starts_at at time zone 'Europe/Lisbon')::date as month,
                     count(*)::int as n,
                     sum(extract(epoch from (a.ends_at - a.starts_at)) / 60)::int as minutes,
                     sum(greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0))::bigint
                       as value_cents
                from public.appointments a
               where a.starts_at >= v_from and a.starts_at < v_to
                 and a.status in ('arrived', 'completed')
               group by 1) r), '[]'::jsonb),
    -- Packs pagos e ainda por gastar (hoje): parte do que já se recebeu que corresponde
    -- às sessões que faltam marcar.
    'packs_unused_cents', (
      select coalesce(sum(round(least(paid.v, cp.price_cents)::numeric
                                * greatest(cp.sessions_total - used.n, 0) / cp.sessions_total)), 0)::bigint
        from public.client_packs cp
        cross join lateral (
          select coalesce(sum(p.amount_cents), 0) as v from public.manual_payments p
           where p.client_pack_id = cp.id and p.voided_at is null) paid
        cross join lateral (
          select count(*) as n from public.appointments a
           where a.client_pack_id = cp.id and private.is_active_status(a.status)) used
       where cp.cancelled_at is null
         and (cp.expires_on is null or cp.expires_on >= (now() at time zone 'Europe/Lisbon')::date)
         and paid.v > 0)
  );
end;
$$;
comment on function public.report_finance(date, date) is
  'Receita recebida e despesas por mês, consultas realizadas e packs por gastar (só finance.manage).';

revoke all on function public.expenses_sync() from public, anon;
revoke all on function public.expense_add(date, text, text, integer, text, boolean) from public, anon;
revoke all on function public.expense_void(uuid, text) from public, anon;
revoke all on function public.expense_recurring_stop(uuid, date) from public, anon;
revoke all on function public.expense_recurring_change(uuid, integer, date) from public, anon;
revoke all on function public.expenses_import(jsonb, boolean) from public, anon;
revoke all on function public.report_finance(date, date) from public, anon;
grant execute on function public.expenses_sync() to authenticated;
grant execute on function public.expense_add(date, text, text, integer, text, boolean) to authenticated;
grant execute on function public.expense_void(uuid, text) to authenticated;
grant execute on function public.expense_recurring_stop(uuid, date) to authenticated;
grant execute on function public.expense_recurring_change(uuid, integer, date) to authenticated;
grant execute on function public.expenses_import(jsonb, boolean) to authenticated;
grant execute on function public.report_finance(date, date) to authenticated;

revoke all on function private.expense_category_ok(text) from public, anon, authenticated;
revoke all on function private.expense_only_void() from public, anon, authenticated;
revoke all on function private.finance_guard() from public, anon, authenticated;
revoke all on function private.finance_error(text, text) from public, anon, authenticated;
revoke all on function private.lisbon_month() from public, anon, authenticated;
revoke all on function private.expenses_fill_recurring() from public, anon, authenticated;
