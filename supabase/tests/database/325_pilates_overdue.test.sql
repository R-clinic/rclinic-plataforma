-- Aviso da mensalidade do Pilates por pagar: só email, só com autorização de lembretes e avisos,
-- N dias depois do dia limite, um por cliente e mês, desligado por omissão.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

insert into auth.users (id, email) values
  ('a3250000-0000-0000-0000-000000000001', 'admin@atraso.pt'),
  ('a3250000-0000-0000-0000-000000000002', 'rec@atraso.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('53250000-0000-0000-0000-000000000001', 'a3250000-0000-0000-0000-000000000001', 'Admin Atraso', 'AdmA', 'admin@atraso.pt', 'admin'),
  ('53250000-0000-0000-0000-000000000002', 'a3250000-0000-0000-0000-000000000002', 'Rec Atraso', 'RecA', 'rec@atraso.pt', 'reception_basic');

-- A: mensalidade com dia limite há 7 dias, por pagar → recebe.   B: igual, recusou avisos.
-- C: igual, mas pagou.   D: dia limite há 3 dias (ainda cedo).   E: dia limite há 30 dias (fora
-- da janela).   F: igual a A, sem email.
insert into public.clients (id, full_name, email) values
  ('c3250000-0000-0000-0000-00000000000a', 'Ana Atraso', 'a@atraso.pt'),
  ('c3250000-0000-0000-0000-00000000000b', 'Bia Atraso', 'b@atraso.pt'),
  ('c3250000-0000-0000-0000-00000000000c', 'Caio Atraso', 'c@atraso.pt'),
  ('c3250000-0000-0000-0000-00000000000d', 'Duda Atraso', 'd@atraso.pt'),
  ('c3250000-0000-0000-0000-00000000000e', 'Edu Atraso', 'e@atraso.pt'),
  ('c3250000-0000-0000-0000-00000000000f', 'Fred Atraso', null);
insert into public.client_consents (client_id, purpose, granted, source)
values ('c3250000-0000-0000-0000-00000000000b', 'reminders', false, 'reception');

-- Dia limite = dia 1 do mês; a mensalidade dura um só dia, por isso o dia limite é o início dela.
update public.pilates_settings set monthly_due_day = 1;
create function pg_temp.plan(p_client text, p_days_ago int)
returns uuid language sql as $$
  insert into public.pilates_plans (client_id, classes_per_week, monthly_price_cents, starts_on, ends_on)
  values (('c3250000-0000-0000-0000-' || p_client)::uuid, 1, 4000,
          private.lisbon_today() - p_days_ago, private.lisbon_today() - p_days_ago)
  returning id;
$$;
create function pg_temp.notices(p_client text)
returns int language sql as $$
  select count(*)::int from public.message_outbox
   where kind = 'pilates_overdue' and client_id = ('c3250000-0000-0000-0000-' || p_client)::uuid;
$$;
create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;

select pg_temp.plan('00000000000a', 7);
select pg_temp.plan('00000000000b', 7);
select pg_temp.plan('00000000000d', 3);
select pg_temp.plan('00000000000e', 30);
select pg_temp.plan('00000000000f', 7);
insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method)
select 'c3250000-0000-0000-0000-00000000000c', 'pilates_monthly', pg_temp.plan('00000000000c', 7),
       date_trunc('month', private.lisbon_today() - 7)::date, 4000, 'cash';

-- 1. Desligado por omissão ---------------------------------------------------------------------
select is((select pilates_overdue_enabled::text || '/' || pilates_overdue_days
             from public.message_settings), 'false/5', 'desligado por omissão, 5 dias');
select is(private.enqueue_pilates_overdue(now()), 0, 'desligado: nada sai');

-- 2. Quem recebe --------------------------------------------------------------------------------
update public.message_settings set pilates_overdue_enabled = true;
select is(private.enqueue_pilates_overdue(now()), 1, 'ligado: um aviso (A)');
select is(pg_temp.notices('00000000000a'), 1, '7 dias depois do dia limite, por pagar → recebe');
select is(pg_temp.notices('00000000000b'), 0, 'recusou lembretes e avisos → não recebe');
select is(pg_temp.notices('00000000000c'), 0, 'pagou → não recebe');
select is(pg_temp.notices('00000000000d'), 0, 'só 3 dias depois → ainda não');
select is(pg_temp.notices('00000000000e'), 0, '30 dias depois (fora da janela) → não recebe');
select is(pg_temp.notices('00000000000f'), 0, 'sem email → não recebe');
select is((select channel::text || '/' || (details ->> 'cents') || '/' || jsonb_array_length(details -> 'months')
                  || '/' || (details ->> 'online')
             from public.message_outbox where kind = 'pilates_overdue'),
          'email/4000/1/false', 'só email, com o valor, o mês e sem pagamento online');

-- 3. Um por cliente e mês -----------------------------------------------------------------------
select is(private.enqueue_pilates_overdue(now()), 0, 'repetir não manda outro');
select private.enqueue_pilates_overdue(now() + interval '2 days');
select is(pg_temp.notices('00000000000a'), 1, 'nem dias depois');
select is(pg_temp.notices('00000000000d'), 1, 'D chega aos 5 dias → recebe');

-- 4. Pagou entretanto → não se envia ------------------------------------------------------------
insert into public.manual_payments (client_id, kind, plan_id, period_month, amount_cents, method)
select client_id, 'pilates_monthly', id, date_trunc('month', starts_on)::date, 4000, 'cash'
  from public.pilates_plans where client_id = 'c3250000-0000-0000-0000-00000000000a';
select private.pilates_overdue_outbox_skip(now());
select is((select status::text from public.message_outbox
            where kind = 'pilates_overdue' and client_id = 'c3250000-0000-0000-0000-00000000000a'),
          'skipped', 'pagou entretanto → não se envia');
select is((select status::text from public.message_outbox
            where kind = 'pilates_overdue' and client_id = 'c3250000-0000-0000-0000-00000000000d'),
          'queued', 'D continua por enviar');

-- 5. Números para as Definições (só com messages.manage) ---------------------------------------
select pg_temp.act_as('a3250000-0000-0000-0000-000000000002');
set local role authenticated;
select throws_ok($$ select public.pilates_overdue_stats() $$, '42501', null,
                 'sem permissão das mensagens não vê os números');
reset role;
select pg_temp.act_as('a3250000-0000-0000-0000-000000000001');
set local role authenticated;
select is((public.pilates_overdue_stats() ->> 'today')::int, 0, 'o administrador vê quantos sairiam hoje');
reset role;

select * from finish();
rollback;
