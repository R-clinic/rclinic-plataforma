-- =============================================================================
-- Check-up (2026-12-18)
-- 1) As rotas chamadas pelas tarefas automáticas (enviar mensagens, emitir faturas
--    em fila) passam a exigir uma chave. A chave é gerada aqui, fica só na BD
--    (private.app_config, nunca exposta) e vai no cabeçalho `x-cron-secret`. A app
--    confirma-a com public.cron_secret_valid (só com a chave secreta do servidor).
--    Cada base de dados tem a sua chave: o staging não consegue acionar a produção.
-- 2) Índices nas ligações mais usadas (crescem com os anos).
-- =============================================================================

insert into private.app_config (key, value)
values ('cron_secret', encode(extensions.gen_random_bytes(32), 'hex'))
on conflict (key) do nothing;

create or replace function private.cron_headers()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'Content-Type', 'application/json',
    'x-cron-secret', (select value from private.app_config where key = 'cron_secret'));
$$;
revoke all on function private.cron_headers() from public, anon, authenticated;

create or replace function private.messages_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value from private.app_config where key = 'messages_dispatch_url');
begin
  perform private.enqueue_reminders(now());
  if v_url is not null and exists (
       select 1 from public.message_outbox where status = 'queued' and scheduled_for <= now()) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := private.cron_headers(),
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.messages_tick() from public, anon, authenticated;

create or replace function private.invoices_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_url text := (select value from private.app_config where key = 'invoices_process_url');
begin
  if v_url is not null and exists (
       select 1 from public.invoice_jobs
        where (status = 'queued' and next_attempt_at <= now())
           or (status = 'processing' and updated_at < now() - interval '15 minutes')) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := private.cron_headers(),
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.invoices_tick() from public, anon, authenticated;

-- A app (com a chave secreta do servidor) confirma a chave recebida.
create function public.cron_secret_valid(p_secret text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(p_secret, '') <> ''
     and p_secret = (select value from private.app_config where key = 'cron_secret');
$$;
revoke all on function public.cron_secret_valid(text) from public, anon, authenticated;
grant execute on function public.cron_secret_valid(text) to service_role;

-- -----------------------------------------------------------------------------
-- Índices
-- -----------------------------------------------------------------------------
create index if not exists message_outbox_appointment_idx on public.message_outbox (appointment_id)
  where appointment_id is not null;
create index if not exists message_outbox_enrollment_idx on public.message_outbox (enrollment_id)
  where enrollment_id is not null;
create index if not exists invoice_jobs_client_idx on public.invoice_jobs (client_id);
create index if not exists booking_waitlist_appointment_idx on public.booking_waitlist (appointment_id)
  where appointment_id is not null;
create index if not exists clients_merged_into_idx on public.clients (merged_into)
  where merged_into is not null;
create index if not exists clients_discount_idx on public.clients (discount_id)
  where discount_id is not null;
create index if not exists client_packs_type_idx on public.client_packs (pack_type_id);
create index if not exists client_credentials_insurance_idx on public.client_credentials (client_insurance_id);
create index if not exists class_sessions_service_idx on public.class_sessions (service_id);
create index if not exists clinical_entries_appointment_idx on clinical.entries (appointment_id)
  where appointment_id is not null;
create index if not exists clinical_access_grants_client_idx on clinical.access_grants (client_id);
create index if not exists clinical_attachments_episode_idx on clinical.attachments (episode_id);
create index if not exists clinical_documents_episode_idx on clinical.documents (episode_id);
create index if not exists clinical_exercise_plans_episode_idx on clinical.exercise_plans (episode_id);
