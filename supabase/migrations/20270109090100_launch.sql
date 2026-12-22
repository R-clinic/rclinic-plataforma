-- =============================================================================
-- Preparar o arranque (pedido do Rodrigo, 2026-12-22)
--
--  * Página «Pronto para arrancar?» (Definições → Dados): o que já está pronto para
--    trocar o Zappy e o que falta. Parte verifica-se sozinha (`launch_status()`), o resto
--    marca-se à mão (`launch_tasks`, com quem e quando).
--  * Erros da plataforma (`app_errors`): o servidor e o navegador registam os erros,
--    agrupados por dia, sítio e tipo, com a mensagem limpa (sem números, emails nem
--    nada entre aspas/parênteses: nunca dados de clientes nem de saúde). O 1.º erro de
--    cada tipo no dia manda uma notificação na app a quem tem `system.status`
--    (no máximo uma por hora).
-- Tudo só com a permissão nova `system.status` (por omissão só o administrador).
-- =============================================================================

insert into public.permissions (code, description) values
  ('system.status', 'Página «Pronto para arrancar?» e erros da plataforma');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'system.status');

-- Passos marcados à mão (a lista e os textos estão em src/lib/launch/checklist.ts).
create table public.launch_tasks (
  key         text primary key check (key ~ '^[a-z0-9_]{2,40}$'),
  done        boolean not null default false,
  note        text check (length(note) <= 300),
  updated_by  uuid references public.staff_members (id) on delete set null default rls.current_staff_id(),
  updated_at  timestamptz not null default now()
);
comment on table public.launch_tasks is
  'Passos do arranque marcados à mão (contas, jurista, ensaios). Só system.status.';
alter table public.launch_tasks enable row level security;
create policy launch_tasks_select on public.launch_tasks
  for select to authenticated using (rls.has_permission('system.status'));
select audit.track('public.launch_tasks');

create function public.launch_task_set(p_key text, p_done boolean, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('system.status') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  insert into public.launch_tasks (key, done, note, updated_by, updated_at)
  values (p_key, p_done, nullif(btrim(p_note), ''), rls.current_staff_id(), now())
  on conflict (key) do update
    set done = excluded.done, note = excluded.note,
        updated_by = excluded.updated_by, updated_at = now();
end;
$$;
revoke all on function public.launch_task_set(text, boolean, text) from public, anon;
grant execute on function public.launch_task_set(text, boolean, text) to authenticated;

-- Erros agrupados: uma linha por dia × origem × tipo (fingerprint), com quantas vezes.
create table public.app_errors (
  id          uuid primary key default gen_random_uuid(),
  day         date not null default (now() at time zone 'Europe/Lisbon')::date,
  source      text not null check (source in ('server', 'browser')),
  route       text not null check (length(route) between 1 and 200),
  error_name  text check (length(error_name) <= 80),
  message     text check (length(message) <= 300),
  digest      text check (length(digest) <= 40),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{8,64}$'),
  hits        integer not null default 1 check (hits >= 1),
  first_at    timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  seen_at     timestamptz,
  seen_by     uuid references public.staff_members (id) on delete set null,
  unique (day, source, fingerprint)
);
comment on table public.app_errors is
  'Erros da plataforma (sem dados de clientes: mensagem limpa, sítio pelo nome do ficheiro). Só system.status.';
create index app_errors_day on public.app_errors (day desc);
alter table public.app_errors enable row level security;
create policy app_errors_select on public.app_errors
  for select to authenticated using (rls.has_permission('system.status'));

-- Só o servidor (chave secreta) regista. Nunca falha por excesso: a partir de 300
-- tipos diferentes no mesmo dia, junta tudo numa linha «outros».
create function public.app_error_log(
  p_source text, p_route text, p_name text, p_message text, p_digest text, p_fingerprint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day date := (now() at time zone 'Europe/Lisbon')::date;
  v_fp text := lower(p_fingerprint);
  v_new boolean;
begin
  if (select count(*) from public.app_errors where day = v_day) >= 300
     and not exists (select 1 from public.app_errors
                      where day = v_day and source = p_source and fingerprint = v_fp) then
    v_fp := '00000000';
    p_route := '(muitos erros)';
    p_name := null; p_message := 'Mais de 300 tipos de erro diferentes neste dia.'; p_digest := null;
  end if;
  insert into public.app_errors (day, source, route, error_name, message, digest, fingerprint)
  values (v_day, p_source, left(coalesce(nullif(btrim(p_route), ''), '?'), 200),
          left(nullif(btrim(p_name), ''), 80), left(nullif(btrim(p_message), ''), 300),
          left(nullif(btrim(p_digest), ''), 40), v_fp)
  on conflict (day, source, fingerprint) do update
    set hits = public.app_errors.hits + 1, last_at = now(),
        digest = coalesce(excluded.digest, public.app_errors.digest)
  returning (xmax = 0) into v_new;

  -- Tipo novo no dia → notificação na app (no máximo uma por hora), sem detalhes.
  if v_new and not exists (
    select 1 from public.message_outbox
     where kind = 'staff_alert' and created_at > now() - interval '1 hour') then
    insert into public.message_outbox (staff_id, channel, kind, details, created_by)
    select m.id, 'push', 'staff_alert', jsonb_build_object('what', 'app_error'), null
      from public.staff_members m
     where m.is_active and private.has_push(m.user_id)
       and coalesce(
             (select o.granted from public.staff_permission_overrides o
               where o.staff_id = m.id and o.permission_code = 'system.status'),
             exists (select 1 from public.role_permissions rp
                      where rp.role_id = m.role_id and rp.permission_code = 'system.status'));
  end if;
end;
$$;
revoke all on function public.app_error_log(text, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.app_error_log(text, text, text, text, text, text) to service_role;

-- «Já vi» (deixa de contar como erro por ver).
create function public.app_errors_seen(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_n integer;
begin
  if not rls.has_permission('system.status') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  update public.app_errors set seen_at = now(), seen_by = rls.current_staff_id()
   where id = any (p_ids) and seen_at is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.app_errors_seen(uuid[]) from public, anon;
grant execute on function public.app_errors_seen(uuid[]) to authenticated;

-- O que a base de dados sabe dizer sobre o arranque (só números e sim/não).
create function public.launch_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v jsonb;
begin
  if not rls.has_permission('system.status') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  select jsonb_build_object(
    'require_mfa', coalesce((select require_mfa from private.auth_settings limit 1), false),
    'portal_open', coalesce((select is_open from public.portal_settings limit 1), false),
    'moloni_enabled', coalesce((select moloni_enabled from public.invoicing_settings limit 1), false),
    'moloni_setup', coalesce((select company_id is not null and document_set_id is not null
                                from public.invoicing_settings limit 1), false),
    'online_payments_on', coalesce((select allow_pilates or allow_packs or allow_debts or allow_requests
                                      from public.online_payment_settings limit 1), false),
    'reminders_on', coalesce((select reminders_enabled from public.message_settings limit 1), false),
    'site_missing', coalesce((
      select to_jsonb(array_remove(array[
               case when s.company_name is null then 'company_name' end,
               case when s.nif is null then 'nif' end,
               case when s.ers_number is null then 'ers_number' end,
               case when s.address is null or s.postal_code is null then 'address' end,
               case when s.phone_e164 is null then 'phone' end,
               case when s.email is null then 'email' end], null))
        from public.site_settings s limit 1), '[]'::jsonb),
    'cron_jobs', coalesce((select jsonb_agg(j.jobname order by j.jobname)
                             from cron.job j where j.active), '[]'::jsonb),
    'cron_urls', (select count(*) from private.app_config
                   where key in ('messages_dispatch_url', 'invoices_process_url')
                     and coalesce(value, '') <> ''),
    'admins_with_account', (select count(*) from public.staff_members
                             where is_active and role_id = 'admin' and user_id is not null),
    'staff_with_account', (select count(*) from public.staff_members
                            where is_active and user_id is not null),
    'staff_active', (select count(*) from public.staff_members where is_active),
    'clients', (select count(*) from public.clients where is_active),
    'clients_imported', (select count(*) from public.clients where import_id is not null),
    'errors_open', (select count(*) from public.app_errors
                     where seen_at is null and day > (now() at time zone 'Europe/Lisbon')::date - 14)
  ) into v;
  return v;
end;
$$;
revoke all on function public.launch_status() from public, anon;
grant execute on function public.launch_status() to authenticated;
