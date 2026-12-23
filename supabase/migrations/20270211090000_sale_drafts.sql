-- Venda a meio na Caixa: a receção guarda a venda que está a fazer («Guardar para depois») e acaba-a mais tarde,
-- no mesmo ou noutro computador. Uma venda guardada por cliente; nada de dinheiro muda até se registar.
-- Nada se apaga: a venda guardada fica `open` até se registar (`done`) ou descartar (`discarded`).
--   * public.sale_drafts               (lê payments.manage; escreve só pelas funções)
--   * public.sale_draft_save(cliente, linhas, forma)  → id (substitui a guardada desse cliente)
--   * public.sale_draft_close(id, estado)             → done | discarded

create table public.sale_drafts (
  id          uuid primary key default gen_random_uuid(),
  client_id   uuid not null references public.clients (id),
  -- Linhas como estavam na janela: [{kind, id?, label?, amount, qty?}], no máximo 20.
  lines       jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) between 1 and 20
                                    and length(lines::text) <= 8000),
  method      text check (method in ('cash', 'mbway', 'card', 'transfer', 'debt')),
  total_cents int not null default 0 check (total_cents >= 0),
  state       text not null default 'open' check (state in ('open', 'done', 'discarded')),
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  updated_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  closed_at   timestamptz,
  check ((state = 'open') = (closed_at is null))
);
comment on table public.sale_drafts is
  'Vendas a meio da Caixa (uma aberta por cliente). Escritas só por sale_draft_save/sale_draft_close.';
create unique index sale_drafts_open_client on public.sale_drafts (client_id) where state = 'open';
create index sale_drafts_open_idx on public.sale_drafts (updated_at desc) where state = 'open';

alter table public.sale_drafts enable row level security;
create policy sale_drafts_select on public.sale_drafts
  for select to authenticated using (rls.has_permission('payments.manage'));
revoke insert, update, delete on public.sale_drafts from authenticated;

select audit.track('public.sale_drafts');

-- Fichas juntas: a venda guardada da repetida passa para a que fica (se essa já tiver uma, a repetida é descartada).
create function private.sale_drafts_merged()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.sale_drafts where client_id = new.merged_into and state = 'open') then
    update public.sale_drafts set state = 'discarded', closed_at = now()
     where client_id = new.id and state = 'open';
  else
    update public.sale_drafts set client_id = new.merged_into
     where client_id = new.id and state = 'open';
  end if;
  return new;
end;
$$;
create trigger clients_merged_sale_drafts
  after update of merged_into on public.clients
  for each row when (new.merged_into is not null and old.merged_into is null)
  execute function private.sale_drafts_merged();

create function public.sale_draft_save(p_client uuid, p_lines jsonb, p_method text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_total int;
  v_line  jsonb;
begin
  if not rls.has_permission('payments.manage') then
    raise exception 'Sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'Cliente não encontrado' using errcode = 'check_violation', hint = 'sale_draft_client';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20
     or length(p_lines::text) > 8000 then
    raise exception 'Venda vazia ou grande demais' using errcode = 'check_violation', hint = 'sale_draft_lines';
  end if;
  for v_line in select * from jsonb_array_elements(p_lines) loop
    if jsonb_typeof(v_line) <> 'object'
       or coalesce(v_line ->> 'kind', '') not in ('appointment', 'service', 'pack', 'product', 'other') then
      raise exception 'Linha inválida' using errcode = 'check_violation', hint = 'sale_draft_lines';
    end if;
  end loop;
  -- Total só para a lista (o valor certo decide-se ao registar).
  select coalesce(sum(case when e ->> 'amount' ~ '^\s*\d{1,6}([.,]\d{1,2})?\s*$'
                           then round(replace(btrim(e ->> 'amount'), ',', '.')::numeric * 100)::int else 0 end), 0)
    into v_total from jsonb_array_elements(p_lines) e;

  update public.sale_drafts
     set lines = p_lines, method = nullif(p_method, ''), total_cents = v_total,
         updated_by = rls.current_staff_id(), updated_at = now()
   where client_id = p_client and state = 'open'
  returning id into v_id;
  if v_id is null then
    insert into public.sale_drafts (client_id, lines, method, total_cents)
    values (p_client, p_lines, nullif(p_method, ''), v_total)
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

create function public.sale_draft_close(p_id uuid, p_state text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('payments.manage') then
    raise exception 'Sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if p_state not in ('done', 'discarded') then
    raise exception 'Estado inválido' using errcode = 'check_violation', hint = 'sale_draft_state';
  end if;
  update public.sale_drafts set state = p_state, closed_at = now(),
         updated_by = rls.current_staff_id(), updated_at = now()
   where id = p_id and state = 'open';
  return found;
end;
$$;

-- Lista das vendas a meio (Caixa) e a de um cliente (janela da venda), com quem guardou.
create function public.sale_drafts_open(p_client uuid default null)
returns table (id uuid, client_id uuid, client_name text, lines jsonb, method text, total_cents int,
               updated_at timestamptz, updated_by_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.client_id, c.full_name, d.lines, d.method, d.total_cents, d.updated_at, s.display_name
    from public.sale_drafts d
    join public.clients c on c.id = d.client_id
    left join public.staff_members s on s.id = d.updated_by
   where d.state = 'open' and rls.has_permission('payments.manage')
     and (p_client is null or d.client_id = p_client)
   order by d.updated_at desc
   limit 50;
$$;

revoke all on function private.sale_drafts_merged() from public, anon, authenticated;
revoke all on function public.sale_draft_save(uuid, jsonb, text) from public, anon;
revoke all on function public.sale_draft_close(uuid, text) from public, anon;
revoke all on function public.sale_drafts_open(uuid) from public, anon;
grant execute on function public.sale_draft_save(uuid, jsonb, text) to authenticated;
grant execute on function public.sale_draft_close(uuid, text) to authenticated;
grant execute on function public.sale_drafts_open(uuid) to authenticated;
