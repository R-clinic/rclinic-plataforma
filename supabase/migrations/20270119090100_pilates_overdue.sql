-- =============================================================================
-- Aviso ao cliente da mensalidade do Pilates por pagar (pedido do Rodrigo, 22/12)
-- =============================================================================
-- Quando uma mensalidade passa N dias do dia limite (pilates_settings.monthly_due_day) sem
-- pagamento, sai um email ao cliente. Regras (as mais cautelosas):
-- * só por email (grátis) e só a quem não recusou «Lembretes e avisos» (finalidade reminders,
--   a mesma dos lembretes das aulas): é um aviso do serviço, não publicidade;
-- * desligado por omissão (message_settings.pilates_overdue_enabled); N = 5 dias, editável;
-- * um só aviso por cliente × mês; só até 14 dias depois do dia do aviso (ligar o envio não
--   escreve de uma vez a todos os que já deviam há meses);
-- * o texto diz o mês e o valor, nunca «Pilates», serviço, profissional nem nada de saúde;
-- * pago entretanto, envio desligado ou cliente sem autorização → não sai.
-- A BD decide quem e quando; o servidor escreve o texto (src/lib/messages/templates.ts).

alter table public.message_settings
  add column pilates_overdue_enabled boolean not null default false,
  add column pilates_overdue_days    smallint not null default 5
    check (pilates_overdue_days between 1 and 60);
comment on column public.message_settings.pilates_overdue_enabled is
  'Aviso por email da mensalidade do Pilates por pagar (só com autorização de lembretes e avisos).';
comment on column public.message_settings.pilates_overdue_days is
  'Dias depois do dia limite do pagamento até sair o aviso da mensalidade por pagar.';

-- Um aviso por cliente e mês (o mês vai em details.month, 'AAAA-MM-01').
create unique index message_outbox_one_pilates_overdue
  on public.message_outbox (client_id, (details ->> 'month'))
  where kind = 'pilates_overdue';

-- Detalhes do aviso: o mês que o fez sair, todos os meses em dívida, o total e se se pode
-- pagar online (pagamentos online da mensalidade ligados e área de cliente aberta).
create function private.pilates_overdue_details(p_client uuid, p_month date)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM-DD'),
    'months', coalesce((select jsonb_agg(to_char(d.month, 'YYYY-MM-DD') order by d.month)
                          from private.pilates_due(p_client) d), '[]'::jsonb),
    'cents', coalesce((select sum(d.price_cents) from private.pilates_due(p_client) d), 0),
    'online', coalesce((select ops.allow_pilates from public.online_payment_settings ops), false)
              and coalesce((select ps.is_open from public.portal_settings ps), false));
$$;
revoke all on function private.pilates_overdue_details(uuid, date) from public, anon, authenticated;

-- Quem recebe hoje: um registo por cliente e mês.
create function private.pilates_overdue_candidates(p_now timestamptz default now())
returns table (client_id uuid, month date)
language sql
stable
security definer
set search_path = ''
as $$
  with s as (select pilates_overdue_days as d from public.message_settings),
  t as (select (p_now at time zone 'Europe/Lisbon')::date as today)
  select m.client_id, m.month
    from t, s,
         private.pilates_months(null, (t.today - 120), t.today) m
    join public.clients c on c.id = m.client_id
   where m.payment_id is null and m.price_cents > 0
     and m.due_on + s.d <= t.today
     and m.due_on + s.d > t.today - 14
     and c.is_active and c.merged_into is null and c.email is not null
     and private.consent_granted(c.id, 'reminders')
     and not exists (select 1 from public.message_outbox o
                      where o.kind = 'pilates_overdue' and o.client_id = m.client_id
                        and o.details ->> 'month' = to_char(m.month, 'YYYY-MM-DD'));
$$;
revoke all on function private.pilates_overdue_candidates(timestamptz) from public, anon, authenticated;

create function private.enqueue_pilates_overdue(p_now timestamptz default now())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (p_now at time zone 'Europe/Lisbon')::date;
  v_n     integer;
begin
  if not coalesce((select pilates_overdue_enabled from public.message_settings), false) then
    return 0;
  end if;
  insert into public.message_outbox (client_id, channel, kind, details, scheduled_for, created_by)
  select o.client_id, 'email', 'pilates_overdue',
         private.pilates_overdue_details(o.client_id, o.month),
         greatest(p_now, (v_today::timestamp + time '10:00') at time zone 'Europe/Lisbon'), null
    from private.pilates_overdue_candidates(p_now) o;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function private.enqueue_pilates_overdue(timestamptz) from public, anon, authenticated;

-- Antes de enviar: pago entretanto, envio desligado ou sem autorização → não sai;
-- os outros ficam com os meses e o total de agora (pode ter pago um dos meses).
create function private.pilates_overdue_outbox_skip(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.message_outbox o
     set status = 'skipped',
         error = 'A mensalidade já foi paga, o cliente não autoriza avisos ou o envio foi desligado.'
   where o.status = 'queued' and o.kind = 'pilates_overdue'
     and (not private.consent_granted(o.client_id, 'reminders')
          or not (select ms.pilates_overdue_enabled from public.message_settings ms)
          or not exists (select 1 from private.pilates_due(o.client_id) d
                          where to_char(d.month, 'YYYY-MM-DD') = o.details ->> 'month'));
  update public.message_outbox o
     set details = private.pilates_overdue_details(o.client_id, (o.details ->> 'month')::date)
   where o.status = 'queued' and o.kind = 'pilates_overdue';
end;
$$;
revoke all on function private.pilates_overdue_outbox_skip(timestamptz) from public, anon, authenticated;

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
  perform private.enqueue_surveys(now());
  perform private.survey_outbox_skip(now());
  perform private.enqueue_winback(now());
  perform private.winback_outbox_skip(now());
  perform private.enqueue_pilates_overdue(now());
  perform private.pilates_overdue_outbox_skip(now());
  if v_url is not null and exists (
       select 1 from public.message_outbox where status = 'queued' and scheduled_for <= now()) then
    perform net.http_post(url := v_url, body := '{}'::jsonb,
                          headers := private.cron_headers(),
                          timeout_milliseconds := 10000);
  end if;
end;
$$;
revoke all on function private.messages_tick() from public, anon, authenticated;

-- «Enviar agora» (Definições → Mensagens) também prepara estes avisos.
create or replace function public.messages_enqueue_now()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  perform private.pilates_overdue_outbox_skip(now());
  return private.enqueue_reminders(now()) + private.enqueue_pilates_overdue(now());
end;
$$;

-- Para as Definições: quantos sairiam hoje e quantos saíram nos últimos 12 meses (só números).
create function public.pilates_overdue_stats()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('messages.manage') then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'today', (select count(*) from private.pilates_overdue_candidates(now())),
    'sent', (select count(*) from public.message_outbox o
              where o.kind = 'pilates_overdue' and o.status in ('sent', 'test')
                and o.created_at > now() - interval '12 months'));
end;
$$;
revoke all on function public.pilates_overdue_stats() from public, anon;
grant execute on function public.pilates_overdue_stats() to authenticated;
