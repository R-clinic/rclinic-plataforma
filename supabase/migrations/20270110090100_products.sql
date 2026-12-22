-- =============================================================================
-- Produtos vendidos na receção, com stock (pedido do Rodrigo, 2026-12-22)
--
--  * products: artigos (nome, referência, preço de venda já com IVA, IVA, stock mínimo).
--    O IVA escolhe-se em cada artigo (taxa OU isenção com o código da AT): nada é assumido
--    — os produtos não são serviços de saúde (dúvida 35 ao contabilista).
--  * product_stock_moves: movimentos do stock, só de acrescentar (entrada, venda, venda
--    anulada, acerto com motivo). Stock = soma das quantidades.
--  * Venda na Caixa da agenda (sale_checkout, linha `product`) → manual_payments com
--    kind 'product', product_id e quantity; o stock baixa sozinho e volta ao anular.
--  * stock_settings.block_without_stock: sem stock, recusa a venda (desligado por omissão:
--    vende e o stock fica negativo, com aviso «Conferir stock»).
-- Gerir produtos e stock: permissão nova `stock.manage` (administrador e gerente; a receção vende pela Caixa
-- e pode receber a permissão por pessoa — por omissão não vê as definições).
-- =============================================================================

insert into public.permissions (code, description) values
  ('stock.manage', 'Produtos vendidos na receção e o seu stock');
insert into public.role_permissions (role_id, permission_code)
select r.id, 'stock.manage' from public.roles r where r.id in ('admin', 'manager');

create table public.products (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (length(btrim(name)) between 2 and 120),
  reference       text check (length(btrim(reference)) between 1 and 40),
  price_cents     integer not null check (price_cents between 1 and 1000000),
  vat_percent     smallint check (vat_percent in (6, 13, 23)),
  exemption_code  text check (exemption_code ~ '^M[0-9]{2}$'),
  min_stock       integer not null default 0 check (min_stock between 0 and 100000),
  is_active       boolean not null default true,
  created_by      uuid references public.staff_members (id) on delete set null default rls.current_staff_id(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  -- IVA: ou uma taxa, ou isento com o código do motivo (nunca os dois, nunca nenhum).
  check ((vat_percent is null) <> (exemption_code is null))
);
comment on table public.products is
  'Produtos vendidos na receção. price_cents = preço de venda ao público (com IVA, se houver).';
create unique index products_name_key on public.products (lower(btrim(name)));
create trigger products_updated_at
  before update on public.products
  for each row execute function private.set_updated_at();
alter table public.products enable row level security;
create policy products_select on public.products
  for select to authenticated using (rls.is_staff());
create policy products_insert on public.products
  for insert to authenticated with check (rls.has_permission('stock.manage'));
create policy products_update on public.products
  for update to authenticated
  using (rls.has_permission('stock.manage')) with check (rls.has_permission('stock.manage'));
select audit.track('public.products');

create table public.stock_settings (
  id                   boolean primary key default true check (id),
  block_without_stock  boolean not null default false,
  updated_at           timestamptz not null default now()
);
insert into public.stock_settings default values;
create trigger stock_settings_updated_at
  before update on public.stock_settings
  for each row execute function private.set_updated_at();
alter table public.stock_settings enable row level security;
create policy stock_settings_select on public.stock_settings
  for select to authenticated using (rls.is_staff());
create policy stock_settings_update on public.stock_settings
  for update to authenticated
  using (rls.has_permission('stock.manage')) with check (rls.has_permission('stock.manage'));
select audit.track('public.stock_settings');

alter table public.manual_payments
  add column product_id uuid references public.products (id),
  add column quantity   smallint check (quantity between 1 and 99),
  add constraint manual_payments_product
    check ((kind = 'product') = (product_id is not null) and (product_id is null) = (quantity is null));
create index manual_payments_stock_product_idx on public.manual_payments (product_id) where product_id is not null;

create table public.product_stock_moves (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.products (id),
  kind             text not null check (kind in ('in', 'sale', 'sale_void', 'adjust')),
  qty              integer not null check (qty <> 0 and qty between -100000 and 100000),
  unit_cost_cents  integer check (unit_cost_cents between 0 and 1000000),
  reason           text check (length(btrim(reason)) between 3 and 200),
  payment_id       uuid references public.manual_payments (id),
  created_by       uuid references public.staff_members (id) on delete set null default rls.current_staff_id(),
  created_at       timestamptz not null default now(),
  check (kind <> 'in' or qty > 0),
  check (kind <> 'sale' or (qty < 0 and payment_id is not null)),
  check (kind <> 'sale_void' or (qty > 0 and payment_id is not null)),
  check (kind <> 'adjust' or reason is not null),
  check (kind = 'in' or unit_cost_cents is null)
);
comment on table public.product_stock_moves is
  'Movimentos do stock (só de acrescentar). Stock de um produto = soma de qty.';
create index product_stock_moves_product on public.product_stock_moves (product_id, created_at desc);
create unique index product_stock_moves_one_sale
  on public.product_stock_moves (payment_id, kind) where payment_id is not null;
alter table public.product_stock_moves enable row level security;
create policy product_stock_moves_select on public.product_stock_moves
  for select to authenticated using (rls.is_staff());
create function private.stock_moves_append_only()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'os movimentos do stock não se mudam nem se apagam (faz um acerto)'
    using errcode = 'insufficient_privilege';
end;
$$;
create trigger product_stock_moves_append_only
  before update or delete on public.product_stock_moves
  for each row execute function private.stock_moves_append_only();
select audit.track('public.product_stock_moves');

-- Produtos com o stock atual (lê pelo RLS de quem chama).
create function public.products_stock()
returns table (id uuid, name text, reference text, price_cents integer, vat_percent smallint,
               exemption_code text, min_stock integer, is_active boolean, stock integer,
               last_move_at timestamptz)
language sql
stable
security invoker
set search_path = ''
as $$
  select p.id, p.name, p.reference, p.price_cents, p.vat_percent, p.exemption_code,
         p.min_stock, p.is_active,
         coalesce((select sum(m.qty) from public.product_stock_moves m where m.product_id = p.id), 0)::integer,
         (select max(m.created_at) from public.product_stock_moves m where m.product_id = p.id)
    from public.products p
   order by lower(p.name);
$$;
revoke all on function public.products_stock() from public, anon;
grant execute on function public.products_stock() to authenticated;

-- Entrada de mercadoria ou acerto (contagem, partido, oferta…), sempre com quem e quando.
create function public.product_stock_add(
  p_product uuid, p_kind text, p_qty integer, p_reason text default null,
  p_unit_cost_cents integer default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  perform private.require_permission('stock.manage');
  if not exists (select 1 from public.products where id = p_product) then
    perform private.billing_error('stock_product', 'Produto não encontrado.');
  end if;
  if p_kind = 'in' then
    if p_qty is null or p_qty not between 1 and 100000 then
      perform private.billing_error('stock_qty', 'Quantidade que entrou: 1 ou mais.');
    end if;
  elsif p_kind = 'adjust' then
    if p_qty is null or p_qty = 0 or p_qty not between -100000 and 100000 then
      perform private.billing_error('stock_qty', 'Acerto: quantas unidades a mais (+) ou a menos (−).');
    end if;
    if length(btrim(coalesce(p_reason, ''))) < 3 then
      perform private.billing_error('stock_reason', 'Escreve o motivo do acerto.');
    end if;
  else
    perform private.billing_error('stock_kind', 'Movimento inválido.');
  end if;
  insert into public.product_stock_moves (product_id, kind, qty, unit_cost_cents, reason)
  values (p_product, p_kind, p_qty,
          case when p_kind = 'in' then p_unit_cost_cents end,
          nullif(left(btrim(coalesce(p_reason, '')), 200), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.product_stock_add(uuid, text, integer, text, integer) from public, anon;
grant execute on function public.product_stock_add(uuid, text, integer, text, integer) to authenticated;

-- Venda de um produto: o stock baixa (ou recusa, se a definição o pedir).
create function private.payments_product_stock()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_stock integer;
begin
  if tg_op = 'INSERT' and new.product_id is not null then
    perform 1 from public.products where id = new.product_id for update;
    if (select block_without_stock from public.stock_settings) then
      select coalesce(sum(qty), 0) into v_stock from public.product_stock_moves
       where product_id = new.product_id;
      if v_stock < new.quantity then
        perform private.billing_error('sale_no_stock',
          'Não há stock suficiente deste produto (há ' || greatest(v_stock, 0) || ').');
      end if;
    end if;
    insert into public.product_stock_moves (product_id, kind, qty, payment_id, created_by)
    values (new.product_id, 'sale', -new.quantity, new.id, new.created_by);
  elsif tg_op = 'UPDATE' and new.product_id is not null
        and old.voided_at is null and new.voided_at is not null then
    -- Pagamento anulado: o produto volta ao stock.
    insert into public.product_stock_moves (product_id, kind, qty, payment_id, reason, created_by)
    values (new.product_id, 'sale_void', new.quantity, new.id, left(new.void_reason, 200), new.voided_by);
  end if;
  return null;
end;
$$;
create trigger manual_payments_product_stock
  after insert or update of voided_at on public.manual_payments
  for each row execute function private.payments_product_stock();

-- O tipo de recebimento novo também tem artigo no Moloni (referência PRODUTO).
alter table public.invoicing_settings alter column product_refs set default
  '{"appointment": "CONSULTA", "pack": "PACK", "pilates": "PILATES", "other": "OUTRO", "product": "PRODUTO"}'::jsonb;
update public.invoicing_settings
   set product_refs = product_refs || '{"product": "PRODUTO"}'::jsonb
 where not product_refs ? 'product';

-- Caixa da agenda: produtos ativos com o stock.
create or replace function public.sale_context(p_client uuid, p_appt uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.clients%rowtype;
  v_today date := private.lisbon_today();
begin
  perform private.require_permission('payments.manage');
  select * into c from public.clients where id = p_client;
  if c.id is null then raise exception 'cliente não encontrado' using errcode = 'no_data_found'; end if;
  return jsonb_build_object(
    -- NIF válido da ficha (vai na fatura; sem ele, consumidor final) e se há email
    -- (o endereço não sai daqui: só quem vê contactos o vê).
    'client', jsonb_build_object('id', c.id, 'name', c.full_name, 'nif', c.nif,
                                 'invoice_nif', private.client_invoice_nif(c.id),
                                 'has_email', nullif(btrim(coalesce(c.email, '')), '') is not null),
    -- Marcações com valor por pagar: até hoje (últimos 180 dias) e a marcação aberta,
    -- mesmo que seja no futuro (pagamento adiantado).
    'due', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'starts_at', x.starts_at, 'status', x.status,
               'service', x.service, 'due_cents', x.due) order by x.starts_at desc)
        from (
          select a.id, a.starts_at, a.status, s.name as service,
                 greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)
                 - coalesce((select sum(p.amount_cents) from public.manual_payments p
                              where p.appointment_id = a.id and p.voided_at is null), 0) as due
            from public.appointments a
            join public.services s on s.id = a.service_id
           where a.client_id = c.id
             and a.client_pack_id is null
             and a.status in ('pending', 'confirmed', 'arrived', 'completed')
             and (a.id = p_appt
                  or (a.starts_at at time zone 'Europe/Lisbon')::date between v_today - 180 and v_today)
          ) x
       where x.due > 0), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'discipline', d.name, 'price_cents', s.price_cents)
             order by d.sort, d.name, s.name)
        from public.services s
        join public.disciplines d on d.id = s.discipline_id
       where s.is_active), '[]'::jsonb),
    'packs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'sessions', t.sessions, 'price_cents', t.price_cents)
             order by t.name)
        from public.pack_types t where t.is_active), '[]'::jsonb),
    'products', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', p.id, 'name', p.name, 'price_cents', p.price_cents, 'stock', p.stock,
               'vat_percent', p.vat_percent)
             order by p.name)
        from public.products_stock() p where p.is_active), '[]'::jsonb),
    'debt_cents', private.client_debt(c.id),
    'invoicing', (select jsonb_build_object(
                    'enabled', s.moloni_enabled, 'auto_issue', s.auto_issue,
                    'final_consumer_max_cents', s.final_consumer_max_cents)
                    from public.invoicing_settings s));
end;
$$;

-- Venda: linha `product` (produto ativo, quantidade 1–99, valor até preço × quantidade).
create or replace function public.sale_checkout(p_client uuid, p_lines jsonb, p_method text,
                                     p_paid_on date, p_invoice boolean, p_delivery text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l jsonb;
  v_kind text;
  v_amount integer;
  v_due integer;
  v_note text;
  v_appt public.appointments%rowtype;
  v_pack_type public.pack_types%rowtype;
  v_pack uuid;
  v_payment uuid;
  v_payments uuid[] := '{}';
  v_packs uuid[] := '{}';
  v_appts uuid[] := '{}';
  v_job uuid;
  v_product public.products%rowtype;
  v_qty integer;
  v_paid_on date := coalesce(p_paid_on, private.lisbon_today());
begin
  perform private.require_permission('payments.manage');
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  if p_method is null or p_method not in ('cash', 'mbway', 'card', 'transfer', 'other', 'debt') then
    perform private.billing_error('sale_method', 'Escolhe a forma de pagamento.');
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    perform private.billing_error('sale_lines', 'Junta pelo menos uma linha (máximo 20).');
  end if;
  if p_invoice and (p_delivery is null or p_delivery not in ('print', 'email')) then
    perform private.billing_error('sale_delivery', 'Escolhe se a fatura é impressa ou enviada por email.');
  end if;
  if p_invoice and p_delivery = 'email' and not exists (
       select 1 from public.clients c where c.id = p_client and nullif(btrim(coalesce(c.email, '')), '') is not null) then
    perform private.billing_error('sale_no_email', 'O cliente não tem email na ficha: escolhe imprimir.');
  end if;
  if v_paid_on > private.lisbon_today() or v_paid_on < private.lisbon_today() - 366 then
    perform private.billing_error('sale_date', 'Data do pagamento inválida.');
  end if;

  -- A venda decide sozinha se pede a fatura (a emissão automática não entra aqui).
  perform set_config('rclinic.sale_checkout', 'on', true);

  for l in select * from jsonb_array_elements(p_lines) loop
    v_kind := l ->> 'kind';
    v_amount := nullif(l ->> 'amount_cents', '')::integer;
    v_note := null;
    v_pack := null;
    v_appt := null;
    v_product := null;
    v_qty := null;

    if v_kind = 'appointment' then
      select * into v_appt from public.appointments
       where id = (l ->> 'appointment_id')::uuid and client_id = p_client
       for update;
      if v_appt.id is null or v_appt.status in ('cancelled_on_time', 'cancelled_late', 'no_show') then
        perform private.billing_error('sale_appointment', 'Marcação não encontrada ou cancelada.');
      end if;
      if v_appt.client_pack_id is not null then
        perform private.billing_error('sale_appointment', 'Esta marcação já é paga com um pack.');
      end if;
      if v_appt.id = any(v_appts) then
        perform private.billing_error('sale_lines', 'A mesma marcação está duas vezes.');
      end if;
      v_appts := v_appts || v_appt.id;
      v_due := greatest(coalesce(v_appt.price_cents, 0) - coalesce(v_appt.discount_cents, 0), 0)
               - coalesce((select sum(p.amount_cents) from public.manual_payments p
                            where p.appointment_id = v_appt.id and p.voided_at is null), 0);
      if p_method = 'debt' then continue; end if;
      if v_amount is null or v_amount < 1 or v_amount > v_due then
        perform private.billing_error('sale_amount', 'O valor não pode passar o que falta pagar da marcação.');
      end if;
    elsif v_kind = 'pack' then
      select * into v_pack_type from public.pack_types
       where id = (l ->> 'pack_type_id')::uuid and is_active;
      if v_pack_type.id is null then
        perform private.billing_error('pack_inactive', 'Este pack não está disponível.');
      end if;
      v_pack := public.pack_sell(p_client, v_pack_type.id, null);
      v_packs := v_packs || v_pack;
      if p_method = 'debt' or v_pack_type.price_cents = 0 then continue; end if;
      if v_amount is null or v_amount < 1 or v_amount > v_pack_type.price_cents then
        perform private.billing_error('sale_amount', 'O valor não pode passar o preço do pack.');
      end if;
    elsif v_kind = 'product' then
      if p_method = 'debt' then
        perform private.billing_error('sale_debt', 'Só marcações e packs podem ficar em dívida.');
      end if;
      select * into v_product from public.products
       where id = nullif(l ->> 'product_id', '')::uuid and is_active;
      if v_product.id is null then
        perform private.billing_error('sale_product', 'Este produto não está disponível.');
      end if;
      v_qty := nullif(l ->> 'quantity', '')::integer;
      if v_qty is null or v_qty not between 1 and 99 then
        perform private.billing_error('sale_quantity', 'Quantidade de 1 a 99.');
      end if;
      if v_amount is null or v_amount < 1 or v_amount > v_product.price_cents * v_qty then
        perform private.billing_error('sale_amount', 'O valor não pode passar o preço do produto × quantidade.');
      end if;
      v_note := left(v_product.name || case when v_qty > 1 then ' × ' || v_qty else '' end, 200);
    elsif v_kind in ('service', 'other') then
      if p_method = 'debt' then
        perform private.billing_error('sale_debt', 'Só marcações e packs podem ficar em dívida.');
      end if;
      if v_kind = 'service' then
        select s.name into v_note from public.services s where s.id = (l ->> 'service_id')::uuid;
        if v_note is null then
          perform private.billing_error('sale_lines', 'Serviço não encontrado.');
        end if;
      else
        v_note := btrim(coalesce(l ->> 'note', ''));
        if length(v_note) not between 3 and 200 then
          perform private.billing_error('sale_note', 'Escreve a que se refere o pagamento.');
        end if;
      end if;
      if v_amount is null or v_amount < 1 then
        perform private.billing_error('sale_amount', 'Valor em euros (ex.: 40,00).');
      end if;
    else
      perform private.billing_error('sale_lines', 'Linha da venda inválida.');
    end if;

    if v_amount > 1000000 then
      perform private.billing_error('sale_amount', 'Valor demasiado alto.');
    end if;
    insert into public.manual_payments (client_id, kind, appointment_id, client_pack_id,
                                        product_id, quantity,
                                        amount_cents, method, paid_on, note)
    values (p_client,
            (case v_kind when 'appointment' then 'appointment' when 'pack' then 'pack'
                         when 'product' then 'product' else 'other' end)::public.payment_kind,
            v_appt.id, v_pack, v_product.id, v_qty,
            v_amount, p_method::public.payment_method, v_paid_on, v_note)
    returning id into v_payment;
    v_payments := v_payments || v_payment;
  end loop;

  perform set_config('rclinic.sale_checkout', '', true);
  -- "Emitir fatura-recibo agora": um só pedido para a venda toda, com o NIF da ficha
  -- (sem NIF = consumidor final), impressa na receção ou enviada por email.
  -- "Só registar o pagamento": nada vai para a fila (fica "Por faturar").
  if p_invoice and cardinality(v_payments) > 0 then
    v_job := public.invoice_request(v_payments, private.client_invoice_nif(p_client));
    update public.invoice_jobs set delivery = p_delivery where id = v_job;
  end if;

  return jsonb_build_object('payments', to_jsonb(v_payments), 'packs', to_jsonb(v_packs),
                            'appointments', to_jsonb(v_appts), 'job', v_job);
end;
$$;

-- A fatura recebe o IVA de cada produto (taxa ou código de isenção).
create or replace function public.invoice_jobs_claim(p_limit integer default 10, p_job uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  -- Reservas antigas (servidor caiu a meio): voltam à fila. Ao repetir, a app procura
  -- primeiro a fatura pela referência, para não emitir duas vezes.
  update public.invoice_jobs set status = 'queued'
   where status = 'processing' and updated_at < now() - interval '15 minutes';

  update public.invoice_jobs j set status = 'cancelled',
         cancel_reason = 'Pagamento anulado ou já faturado.'
   where j.status = 'queued'
     and exists (select 1 from public.invoice_job_payments jp
                   join public.manual_payments p on p.id = jp.payment_id
                  where jp.job_id = j.id
                    and (p.voided_at is not null or exists (
                          select 1 from public.payment_invoices i
                           where i.payment_id = p.id and i.voided_at is null)));
  update public.invoice_job_payments jp set active = false
    from public.invoice_jobs j where jp.job_id = j.id and j.status = 'cancelled' and jp.active;

  with picked as (
    select j.id from public.invoice_jobs j
     where j.status = 'queued' and j.next_attempt_at <= now()
       and (p_job is null or j.id = p_job)
     order by j.next_attempt_at
     limit greatest(1, least(coalesce(p_limit, 10), 50))
     for update skip locked
  ), upd as (
    update public.invoice_jobs j set status = 'processing', attempts = j.attempts + 1
      from picked where j.id = picked.id
    returning j.id
  )
  select array_agg(upd.id) into v_ids from upd;

  if v_ids is null then
    return jsonb_build_object('settings', null, 'jobs', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' - 'updated_at' from public.invoicing_settings s),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'attempts', j.attempts, 'nif', j.nif, 'total_cents', j.total_cents,
        'delivery', j.delivery, 'code_lines', j.code_lines,
        'client', jsonb_build_object(
          'name', coalesce(nullif(btrim(c.billing_name), ''), c.full_name),
          'address', nullif(btrim(coalesce(c.billing_address, '')), ''),
          'postal_code', nullif(btrim(coalesce(c.postal_code, '')), ''),
          'city', nullif(btrim(coalesce(c.city, '')), ''),
          'email', c.email),
        'lines', (
          select jsonb_agg(jsonb_build_object(
            'payment_id', p.id, 'kind', p.kind, 'amount_cents', p.amount_cents,
            'method', p.method, 'paid_on', p.paid_on, 'period_month', p.period_month,
            'description', case p.kind
              when 'appointment' then (select sv.name from public.appointments a
                                         join public.services sv on sv.id = a.service_id
                                        where a.id = p.appointment_id)
              when 'pack' then (select cp.name from public.client_packs cp where cp.id = p.client_pack_id)
              when 'other' then p.note
              when 'product' then p.note
              else p.item_name end,
            'vat_percent', pr.vat_percent, 'exemption_code', pr.exemption_code)
            order by p.paid_on, p.created_at)
            from public.invoice_job_payments jp
            join public.manual_payments p on p.id = jp.payment_id
            left join public.products pr on pr.id = p.product_id
           where jp.job_id = j.id and jp.active))
        order by j.next_attempt_at)
        from public.invoice_jobs j
        join public.clients c on c.id = j.client_id
       where j.id = any (v_ids)), '[]'::jsonb));
end;
$$;
