-- =============================================================================
-- Pilates: artigos do preçário, pagamentos ligados ao artigo e mensalidade que
-- nasce do lugar fixo (pedido do Rodrigo, 2026-12-04).
--
--   * Artigos (`pilates_products`): Mensalidade 1×/2×/3× por semana, Aula avulsa,
--     Aula experimental e Acerto anual (valor calculado). Preços de exemplo, editáveis
--     em Definições → Preçário → Pilates.
--   * Cada pagamento do Pilates guarda o artigo e uma cópia do nome (`item_name`), para a
--     Caixa mostrar "Mensalidade 2×/semana · dezembro". Continua "Por faturar" até se
--     registar a fatura-recibo.
--   * Mensalidade: vezes por semana = n.º de lugares fixos; preço da tabela. Preço
--     diferente = "preço especial" com motivo.
--       - Primeiro lugar fixo sem mensalidade → a mensalidade cria-se sozinha.
--       - Mudar o n.º de lugares → a app propõe a mudança e a receção confirma
--         (por omissão a partir do dia 1 do mês seguinte).
--       - Deixar o último lugar fixo → a mensalidade termina no fim desse mês.
--   * IVA: todos os serviços (incluindo Pilates) isentos pelo artigo 9.º do CIVA
--     (confirmado pelo contabilista, 2026-11-28). Os campos de IVA por artigo chegam com
--     a ligação à Moloni; aqui não se guarda nada fiscal.
-- =============================================================================

create type public.pilates_product_kind as enum ('monthly', 'single', 'trial', 'adjustment');

create table public.pilates_products (
  id               uuid primary key default gen_random_uuid(),
  kind             public.pilates_product_kind not null,
  classes_per_week smallint check (classes_per_week between 1 and 5),
  name             text not null check (length(btrim(name)) between 2 and 100),
  -- Vazio só no acerto anual (o valor é calculado no fim do ano).
  price_cents      integer check (price_cents >= 0),
  is_active        boolean not null default true,
  sort             smallint not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check ((kind = 'monthly') = (classes_per_week is not null)),
  check (kind = 'adjustment' or price_cents is not null)
);
comment on table public.pilates_products is
  'Artigos do Pilates (preçário): mensalidades por vezes/semana, aula avulsa, experimental, acerto anual.';
create unique index pilates_products_name_key on public.pilates_products (lower(name));
-- Um só preço ativo por frequência e um só artigo ativo de cada outro tipo.
create unique index pilates_products_one_monthly on public.pilates_products (classes_per_week)
  where kind = 'monthly' and is_active;
create unique index pilates_products_one_kind on public.pilates_products (kind)
  where kind <> 'monthly' and is_active;
create trigger pilates_products_updated_at before update on public.pilates_products
  for each row execute function private.set_updated_at();

-- Preços de exemplo (o Rodrigo muda-os nas Definições).
insert into public.pilates_products (kind, classes_per_week, name, price_cents, sort) values
  ('monthly', 1, 'Mensalidade 1×/semana', 4000, 1),
  ('monthly', 2, 'Mensalidade 2×/semana', 6000, 2),
  ('monthly', 3, 'Mensalidade 3×/semana', 7500, 3),
  ('single', null, 'Aula avulsa', 1500, 10),
  ('trial', null, 'Aula experimental', 1000, 11),
  ('adjustment', null, 'Acerto anual', null, 12);

alter table public.pilates_products enable row level security;
create policy pilates_products_select on public.pilates_products
  for select to authenticated using (rls.is_staff());
create policy pilates_products_insert on public.pilates_products
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy pilates_products_update on public.pilates_products
  for update to authenticated
  using (rls.has_permission('catalog.manage')) with check (rls.has_permission('catalog.manage'));
revoke all on public.pilates_products from anon, authenticated;
grant select, insert, update on public.pilates_products to authenticated;
select audit.track('public.pilates_products');

-- -----------------------------------------------------------------------------
-- Mensalidades: artigo e motivo do preço especial
-- -----------------------------------------------------------------------------
alter table public.pilates_plans
  add column product_id   uuid references public.pilates_products (id),
  add column price_reason text check (length(price_reason) <= 200),
  -- Mensalidade marcada para o futuro que nunca chegou a começar (o cliente saiu antes).
  add column cancelled_at timestamptz;
-- Mensalidades anuladas não contam para as sobreposições.
alter table public.pilates_plans drop constraint pilates_plans_no_overlap;
alter table public.pilates_plans add constraint pilates_plans_no_overlap
  exclude using gist (client_id with =, daterange(starts_on, ends_on, '[]') with &&)
  where (cancelled_at is null);
create index pilates_plans_product_idx on public.pilates_plans (product_id) where product_id is not null;
comment on column public.pilates_plans.price_reason is 'Motivo do preço especial (preço diferente da tabela).';

-- A mensalidade bate certo com o artigo: mesmas vezes por semana; preço diferente da
-- tabela só com motivo.
create function private.pilates_plan_product_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.pilates_products%rowtype;
begin
  new.price_reason := nullif(btrim(coalesce(new.price_reason, '')), '');
  if new.product_id is null then
    return new;
  end if;
  select * into v from public.pilates_products where id = new.product_id;
  if v.kind is distinct from 'monthly' then
    perform private.pilates_error('product_kind', 'Escolhe uma mensalidade do preçário.');
  end if;
  if v.classes_per_week <> new.classes_per_week then
    perform private.pilates_error('product_kind', 'A mensalidade escolhida é de outras vezes por semana.');
  end if;
  if new.monthly_price_cents <> v.price_cents and length(coalesce(new.price_reason, '')) < 3 then
    perform private.pilates_error('price_reason', 'Preço diferente da tabela: escreve o motivo do preço especial.');
  end if;
  return new;
end;
$$;
create trigger pilates_plans_product_check
  before insert or update of product_id, monthly_price_cents, classes_per_week, price_reason
  on public.pilates_plans
  for each row execute function private.pilates_plan_product_check();

-- -----------------------------------------------------------------------------
-- Pagamentos: artigo (com cópia do nome)
-- -----------------------------------------------------------------------------
alter table public.manual_payments
  add column pilates_product_id uuid references public.pilates_products (id),
  add column item_name          text check (length(item_name) <= 120);
create index manual_payments_product_idx on public.manual_payments (pilates_product_id)
  where pilates_product_id is not null;

-- O nome do artigo é copiado do preçário (nunca escrito por quem regista); a mensalidade
-- tem de ser do mesmo cliente e o artigo do tipo certo.
create function private.payments_pilates_item()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.pilates_plans%rowtype;
  v      public.pilates_products%rowtype;
begin
  new.item_name := null;
  if new.plan_id is not null then
    select * into v_plan from public.pilates_plans where id = new.plan_id;
    if v_plan.client_id is distinct from new.client_id then
      perform private.billing_error('payment_client', 'A mensalidade não é deste cliente.');
    end if;
    if new.kind = 'pilates_monthly' and new.pilates_product_id is null then
      new.pilates_product_id := v_plan.product_id;
    end if;
  end if;
  if new.pilates_product_id is null then
    return new;
  end if;
  select * into v from public.pilates_products where id = new.pilates_product_id;
  if not found or not (
       (v.kind = 'monthly' and new.kind = 'pilates_monthly')
    or (v.kind in ('single', 'trial') and new.kind = 'pilates_single')
    or (v.kind = 'adjustment' and new.kind = 'pilates_adjustment')) then
    perform private.pilates_error('product_kind', 'O artigo não corresponde ao tipo de pagamento.');
  end if;
  new.item_name := v.name;
  return new;
end;
$$;
create trigger manual_payments_pilates_item
  before insert on public.manual_payments
  for each row execute function private.payments_pilates_item();

-- A Caixa e a conta do cliente passam a ver o artigo e o mês.
create or replace function private.payment_json(p public.manual_payments)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', p.id, 'client_id', p.client_id, 'kind', p.kind, 'amount_cents', p.amount_cents,
    'method', p.method, 'paid_on', p.paid_on, 'note', p.note,
    'appointment_id', p.appointment_id, 'client_pack_id', p.client_pack_id,
    'item_name', p.item_name, 'period_month', p.period_month,
    'voided', p.voided_at is not null, 'void_reason', p.void_reason,
    'invoice', (select jsonb_build_object('id', i.id, 'number', i.number,
                                          'issued_on', i.issued_on, 'nif', i.nif)
                  from public.payment_invoices i
                 where i.payment_id = p.id and i.voided_at is null),
    'state', case when p.voided_at is not null then 'voided' else private.invoice_state(p.id) end);
$$;
revoke all on function private.payment_json(public.manual_payments) from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Mensalidade a partir dos lugares fixos
-- -----------------------------------------------------------------------------

-- Lugares fixos do cliente que ainda estão de pé nesse dia (começados ou a começar).
create function private.pilates_spots(p_client uuid, p_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::int
    from public.class_memberships m
    join public.class_templates t on t.id = m.template_id
   where m.client_id = p_client and t.is_active
     and (m.ends_on is null or m.ends_on >= p_day);
$$;
revoke all on function private.pilates_spots(uuid, date) from public, anon, authenticated;

create function private.month_end(p_day date)
returns date
language sql
immutable
set search_path = ''
as $$ select (date_trunc('month', p_day) + interval '1 month - 1 day')::date; $$;
revoke all on function private.month_end(date) from public, anon, authenticated;

-- Novo lugar fixo: sem mensalidade em vigor → cria-a com o preço da tabela.
-- Deixar o último lugar fixo → a mensalidade termina no fim desse mês.
create function private.class_memberships_plan()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prod public.pilates_products%rowtype;
  v_n    integer;
  v_end  date;
begin
  if tg_op = 'INSERT' then
    if not exists (select 1 from public.pilates_plans p
                    where p.client_id = new.client_id and p.cancelled_at is null
                      and (p.ends_on is null or p.ends_on >= new.starts_on)) then
      v_n := private.pilates_spots(new.client_id, new.starts_on);
      select * into v_prod from public.pilates_products
       where kind = 'monthly' and is_active and classes_per_week = v_n;
      if found then
        insert into public.pilates_plans
          (client_id, classes_per_week, monthly_price_cents, starts_on, product_id)
        values (new.client_id, v_n, v_prod.price_cents, new.starts_on, v_prod.id);
      end if;
    end if;
  elsif new.ends_on is not null and new.ends_on is distinct from old.ends_on then
    if not exists (select 1 from public.class_memberships m
                    where m.client_id = new.client_id
                      and (m.ends_on is null or m.ends_on > new.ends_on)) then
      v_end := private.month_end(new.ends_on);
      update public.pilates_plans p
         set ends_on = v_end
       where p.client_id = new.client_id and p.cancelled_at is null
         and p.starts_on <= v_end
         and (p.ends_on is null or p.ends_on > v_end);
      -- Mudança marcada para depois (ex.: 2× a partir do mês seguinte) que já não acontece.
      update public.pilates_plans p
         set cancelled_at = now()
       where p.client_id = new.client_id and p.cancelled_at is null
         and p.starts_on > v_end
         and not exists (select 1 from public.manual_payments mp
                          where mp.plan_id = p.id and mp.voided_at is null);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.class_memberships_plan() from public, anon, authenticated;
create trigger class_memberships_plan
  after insert or update of ends_on on public.class_memberships
  for each row execute function private.class_memberships_plan();

-- O que a mensalidade devia ser, segundo os lugares fixos (para a app propor).
--   action: 'none' (está certa), 'create' (há lugares e não há mensalidade),
--           'change' (vezes por semana diferentes), 'end' (já não tem lugares).
create function public.pilates_plan_check(p_client uuid)
returns table (spots integer, plan_id uuid, plan_classes smallint, plan_price_cents integer,
               plan_ends_on date, product_id uuid, product_name text, product_price_cents integer,
               suggest_from date, action text)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_today date := private.lisbon_today();
  v_next  date := (private.month_end(private.lisbon_today()) + 1);
  v_n     integer;
  v_plan  public.pilates_plans%rowtype;
  v_prod  public.pilates_products%rowtype;
begin
  if not (rls.has_permission('pilates.manage') or rls.has_permission('payments.manage'))
     and auth.role() <> 'service_role' then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege', hint = 'no_permission';
  end if;
  -- Conta-se o que fica de pé no início do mês seguinte (o que termina este mês já não conta).
  v_n := private.pilates_spots(p_client, v_next);
  -- Mensalidade em vigor no mês seguinte; senão a que ainda está aberta hoje.
  select * into v_plan from public.pilates_plans p
   where p.client_id = p_client and p.cancelled_at is null and p.starts_on <= v_next
     and (p.ends_on is null or p.ends_on >= v_next)
   order by p.starts_on desc limit 1;
  if v_plan.id is null then
    select * into v_plan from public.pilates_plans p
     where p.client_id = p_client and p.cancelled_at is null
       and (p.ends_on is null or p.ends_on >= v_today)
     order by p.starts_on desc limit 1;
  end if;
  if v_n > 0 then
    select * into v_prod from public.pilates_products pr
     where pr.kind = 'monthly' and pr.is_active and pr.classes_per_week = v_n;
  end if;

  spots := v_n;
  plan_id := v_plan.id;
  plan_classes := v_plan.classes_per_week;
  plan_price_cents := v_plan.monthly_price_cents;
  plan_ends_on := v_plan.ends_on;
  product_id := v_prod.id;
  product_name := v_prod.name;
  product_price_cents := v_prod.price_cents;
  if v_n = 0 then
    action := case when v_plan.id is not null
                    and (v_plan.ends_on is null or v_plan.ends_on > private.month_end(v_today))
                   then 'end' else 'none' end;
    suggest_from := case when action = 'end' then private.month_end(v_today) end;
  elsif v_plan.id is null or (v_plan.ends_on is not null and v_plan.ends_on < v_next) then
    action := 'create';
    suggest_from := case when v_plan.id is null then v_today else v_plan.ends_on + 1 end;
  elsif v_plan.classes_per_week <> v_n then
    action := 'change';
    suggest_from := v_next;
  else
    action := 'none';
  end if;
  return next;
end;
$$;

-- Mudar (ou criar) a mensalidade a partir de um dia: a anterior termina na véspera.
-- Uma mensalidade que só começa nesse dia ou depois é corrigida (não se apaga).
create function public.pilates_plan_set(p_client uuid, p_product uuid, p_price_cents integer,
                                        p_reason text, p_from date)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prod public.pilates_products%rowtype;
  v_id   uuid;
begin
  perform private.require_permission('pilates.manage');
  select * into v_prod from public.pilates_products
   where id = p_product and kind = 'monthly' and is_active;
  if not found then
    perform private.pilates_error('product_kind', 'Escolhe uma mensalidade do preçário.');
  end if;
  if p_from is null or p_price_cents is null or p_price_cents < 0 then
    perform private.pilates_error('bad_date', 'Preço ou data inválidos.');
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    perform private.pilates_error('not_found', 'Cliente não encontrado.');
  end if;

  update public.pilates_plans
     set ends_on = p_from - 1
   where client_id = p_client and cancelled_at is null and starts_on < p_from
     and (ends_on is null or ends_on >= p_from);

  select id into v_id from public.pilates_plans
   where client_id = p_client and cancelled_at is null and starts_on >= p_from
   order by starts_on limit 1;
  if v_id is not null then
    update public.pilates_plans
       set starts_on = p_from, classes_per_week = v_prod.classes_per_week,
           monthly_price_cents = p_price_cents, product_id = v_prod.id, price_reason = p_reason
     where id = v_id;
  else
    insert into public.pilates_plans
      (client_id, classes_per_week, monthly_price_cents, starts_on, product_id, price_reason)
    values (p_client, v_prod.classes_per_week, p_price_cents, p_from, v_prod.id, p_reason)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- Mensalidades do mês, agora com o artigo e o motivo do preço especial.
drop function public.pilates_monthly_status(date);
create function public.pilates_monthly_status(p_month date)
returns table (plan_id uuid, client_id uuid, client_name text, classes_per_week smallint,
               monthly_price_cents integer, paid_cents integer, payment_id uuid,
               product_name text, price_reason text, starts_on date, ends_on date)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_first date := date_trunc('month', p_month)::date;
  v_last  date := private.month_end(p_month);
begin
  perform private.require_permission('payments.manage');
  return query
    select p.id, p.client_id, c.full_name, p.classes_per_week, p.monthly_price_cents,
           mp.amount_cents, mp.id, pr.name, p.price_reason, p.starts_on, p.ends_on
      from public.pilates_plans p
      join public.clients c on c.id = p.client_id
      left join public.pilates_products pr on pr.id = p.product_id
      left join public.manual_payments mp
        on mp.plan_id = p.id and mp.period_month = v_first
       and mp.kind = 'pilates_monthly' and mp.voided_at is null
     where p.cancelled_at is null
       and p.starts_on <= v_last and (p.ends_on is null or p.ends_on >= v_first)
     order by c.full_name;
end;
$$;

-- Acerto anual (igual ao anterior, sem as mensalidades anuladas): aulas que houve (lugares fixos) vs incluídas na mensalidade.
-- Conta, por mês, as aulas fixas do cliente (inscrito, veio, faltou, desmarcou —
-- só não contam as que a clínica cancelou ou depois de deixar o lugar) e compara com
-- vezes_por_semana × semanas_por_mês. Sugestão de valor = aulas a mais × preço por aula.
create or replace function public.pilates_annual_adjustment(p_year integer)
returns table (client_id uuid, client_name text, included integer, scheduled integer,
               extra integer, suggested_cents integer, paid_cents integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_wpm smallint;
begin
  perform private.require_permission('payments.manage');
  select weeks_per_month into v_wpm from public.pilates_settings;
  return query
    with months as (
      select generate_series(make_date(p_year, 1, 1), make_date(p_year, 12, 1), interval '1 month')::date as m
    ),
    plan_months as (
      select p.client_id, mo.m, p.classes_per_week, p.monthly_price_cents
        from public.pilates_plans p
        join months mo
          on p.starts_on <= (mo.m + interval '1 month - 1 day')::date
         and (p.ends_on is null or p.ends_on >= mo.m)
       where p.cancelled_at is null
    ),
    had as (
      select e.client_id, date_trunc('month', s.starts_at at time zone 'Europe/Lisbon')::date as m,
             count(*)::int as n
        from public.class_enrollments e
        join public.class_sessions s on s.id = e.session_id
       where e.kind = 'fixed'
         and e.status not in ('session_cancelled', 'withdrawn')
         and extract(year from s.starts_at at time zone 'Europe/Lisbon') = p_year
       group by 1, 2
    ),
    per_month as (
      select pm.client_id, pm.classes_per_week * v_wpm as inc, coalesce(h.n, 0) as got,
             pm.monthly_price_cents::numeric / (pm.classes_per_week * v_wpm) as per_class
        from plan_months pm
        left join had h on h.client_id = pm.client_id and h.m = pm.m
    ),
    agg as (
      select pmn.client_id, sum(inc)::int as inc, sum(got)::int as got,
             round(sum((got - inc) * per_class))::int as cents
        from per_month pmn group by pmn.client_id
    )
    select a.client_id, c.full_name, a.inc, a.got, a.got - a.inc, greatest(a.cents, 0),
           (select coalesce(sum(mp.amount_cents), 0)::int from public.manual_payments mp
             where mp.client_id = a.client_id and mp.kind = 'pilates_adjustment'
               and mp.voided_at is null and extract(year from mp.paid_on) in (p_year, p_year + 1))
      from agg a join public.clients c on c.id = a.client_id
     order by c.full_name;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.pilates_plan_check(uuid)',
    'public.pilates_plan_set(uuid, uuid, integer, text, date)',
    'public.pilates_monthly_status(date)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end;
$$;
revoke all on function private.pilates_plan_product_check() from public, anon, authenticated;
revoke all on function private.payments_pilates_item() from public, anon, authenticated;
