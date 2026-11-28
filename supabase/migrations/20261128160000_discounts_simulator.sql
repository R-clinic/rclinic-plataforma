-- =============================================================================
-- Descontos e simulador da área de cliente.
--
--  * Descontos (Definições → Marketing): percentagem ou valor fixo, com datas
--    opcionais (uma "promoção" é um desconto com datas) e, se quiser, só numa
--    especialidade. Um cliente pode ter um desconto habitual (ex.: Estudante),
--    que a agenda sugere ao marcar. O valor do desconto é calculado NA BD.
--  * Simulador: a equipa com `catalog.manage` vê os serviços e as horas livres
--    tal como o portal as mostra, sem marcar nada.
-- =============================================================================

create table public.discounts (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(btrim(name)) between 2 and 60),
  -- Exatamente um: percentagem (1–100) ou valor fixo em cêntimos.
  percent       smallint check (percent between 1 and 100),
  amount_cents  integer check (amount_cents between 1 and 100000),
  starts_on     date,
  ends_on       date,
  discipline_id text references public.disciplines (id),
  is_active     boolean not null default true,
  sort          smallint not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check ((percent is null) <> (amount_cents is null)),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
comment on table public.discounts is
  'Descontos (percentagem ou valor), com datas opcionais e só numa especialidade se preciso.';

create trigger discounts_updated_at
  before update on public.discounts
  for each row execute function private.set_updated_at();

alter table public.discounts enable row level security;
create policy discounts_select on public.discounts
  for select to authenticated using (rls.is_staff());
create policy discounts_insert on public.discounts
  for insert to authenticated with check (rls.has_permission('catalog.manage'));
create policy discounts_update on public.discounts
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
-- Sem DELETE: desligam-se (is_active = false); as marcações guardam a referência.
select audit.track('public.discounts');

-- Desconto habitual do cliente (a equipa lê-o; ver o GRANT por colunas de clients).
alter table public.clients
  add column discount_id uuid references public.discounts (id) on delete set null;
grant select (discount_id) on public.clients to authenticated;

-- Desconto aplicado a uma marcação.
alter table public.appointments
  add column discount_id uuid references public.discounts (id);
create index appointments_discount_idx on public.appointments (discount_id)
  where discount_id is not null;

-- Quanto desconta este desconto neste preço, neste dia e nesta especialidade
-- (erro se não se puder usar).
create function private.discount_amount(p_discount uuid, p_price integer, p_day date,
                                        p_discipline text)
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  d public.discounts%rowtype;
begin
  select * into d from public.discounts where id = p_discount;
  if d.id is null or not d.is_active
     or (d.starts_on is not null and p_day < d.starts_on)
     or (d.ends_on is not null and p_day > d.ends_on) then
    raise exception 'desconto fora de validade'
      using errcode = 'check_violation', hint = 'discount_invalid';
  end if;
  if d.discipline_id is not null and d.discipline_id is distinct from p_discipline then
    raise exception 'desconto de outra especialidade'
      using errcode = 'check_violation', hint = 'discount_discipline';
  end if;
  if d.percent is not null then
    return round(coalesce(p_price, 0) * d.percent / 100.0)::integer;
  end if;
  return least(d.amount_cents, coalesce(p_price, 0));
end;
$$;
revoke all on function private.discount_amount(uuid, integer, date, text) from public, anon, authenticated;

-- Ao escolher (ou mudar) o desconto de uma marcação, o valor é calculado aqui.
create function private.appointments_apply_discount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_discipline text;
begin
  if new.discount_id is null then
    if tg_op = 'UPDATE' and old.discount_id is not null then
      new.discount_cents := 0;
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE'
     and new.discount_id is not distinct from old.discount_id
     and new.price_cents is not distinct from old.price_cents then
    return new;
  end if;
  select s.discipline_id into v_discipline from public.services s where s.id = new.service_id;
  new.discount_cents := private.discount_amount(
    new.discount_id, new.price_cents,
    (new.starts_at at time zone 'Europe/Lisbon')::date, v_discipline);
  return new;
end;
$$;
revoke all on function private.appointments_apply_discount() from public, anon, authenticated;

create trigger appointments_apply_discount
  before insert or update of discount_id, price_cents on public.appointments
  for each row execute function private.appointments_apply_discount();

-- -----------------------------------------------------------------------------
-- Simulador da área de cliente (equipa com catalog.manage; não marca nada)
-- -----------------------------------------------------------------------------
create function public.portal_preview_services()
returns table (id uuid, name text, discipline text, duration_min smallint, price_cents integer,
               requires_confirmation boolean, audience text, staff jsonb)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, d.name, s.duration_min, s.price_cents, s.requires_confirmation,
         s.online_booking::text,
         coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.display_name)
                                    order by m.agenda_sort, m.display_name)
                     from public.staff_services ss
                     join public.staff_members m
                       on m.id = ss.staff_id and m.is_active and m.has_agenda and m.online_booking
                    where ss.service_id = s.id), '[]'::jsonb)
    from public.services s
    join public.disciplines d on d.id = s.discipline_id
   where rls.has_permission('catalog.manage')
     and s.is_active
     and s.online_booking <> 'staff_only'
   order by d.sort, s.name;
$$;

create function public.portal_preview_slots(p_service uuid, p_staff uuid, p_day date)
returns table (starts_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select distinct sl.starts_at
    from private.portal_slots(p_service, p_staff, p_day) sl
   where rls.has_permission('catalog.manage')
   order by 1;
$$;

revoke all on function public.portal_preview_services() from public, anon;
revoke all on function public.portal_preview_slots(uuid, uuid, date) from public, anon;
grant execute on function public.portal_preview_services() to authenticated, service_role;
grant execute on function public.portal_preview_slots(uuid, uuid, date) to authenticated, service_role;
