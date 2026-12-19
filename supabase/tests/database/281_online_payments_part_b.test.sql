-- Pagamentos online (parte B): pagar antes da consulta e aula avulsa/experimental do
-- Pilates, cada uma com o seu interruptor; confirmação cria o recebimento certo; consulta
-- ou aula paga online e depois desmarcada fica «para rever».
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

insert into auth.users (id, email) values
  ('a2810000-0000-0000-0000-000000000001', 'rec@onlineb.pt'),
  ('a2810000-0000-0000-0000-000000000002', 'pro@onlineb.pt'),
  ('a2810000-0000-0000-0000-000000000003', 'cliente@onlineb.pt');
insert into public.staff_members (id, user_id, full_name, display_name, email, role_id) values
  ('52810000-0000-0000-0000-000000000001', 'a2810000-0000-0000-0000-000000000001', 'Rec OnlineB', 'RecB', 'rec@onlineb.pt', 'reception'),
  ('52810000-0000-0000-0000-000000000002', 'a2810000-0000-0000-0000-000000000002', 'Pro OnlineB', 'ProB', 'pro@onlineb.pt', 'clinician');
insert into public.services (id, discipline_id, name, duration_min, price_cents) values
  ('5e281000-0000-0000-0000-000000000001', 'physio', 'Fisio OnlineB', 60, 3000),
  ('5e281000-0000-0000-0000-000000000002', 'pilates', 'Pilates OnlineB', 50, 0);
insert into public.staff_services (staff_id, service_id) values
  ('52810000-0000-0000-0000-000000000002', '5e281000-0000-0000-0000-000000000001'),
  ('52810000-0000-0000-0000-000000000002', '5e281000-0000-0000-0000-000000000002');
insert into public.resources (id, name, type, capacity) values
  ('4e281000-0000-0000-0000-000000000001', 'Estúdio OnlineB', 'studio', 5);
insert into public.clients (id, full_name, nif, email, user_id) values
  ('c2810000-0000-0000-0000-000000000001', 'Bia OnlineB', null, 'cliente@onlineb.pt',
   'a2810000-0000-0000-0000-000000000003');
-- Consultas: amanhã (por vir, 45 € com 5 € de desconto) e outra amanhã já com pack (não entra).
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 discount_cents, status, allow_outside_hours, allow_overlap) values
  ('ab281000-0000-0000-0000-000000000001', 'c2810000-0000-0000-0000-000000000001', '5e281000-0000-0000-0000-000000000001',
   '52810000-0000-0000-0000-000000000002',
   ((current_date + 1)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 1)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 4500, 500, 'confirmed', true, true);
-- Aulas: avulsa daqui a 2 dias e experimental daqui a 3 (preçário: 15 € e 10 €).
insert into public.class_sessions (id, service_id, staff_id, resource_id, starts_at, ends_at, capacity) values
  ('5c281000-0000-0000-0000-000000000001', '5e281000-0000-0000-0000-000000000002', '52810000-0000-0000-0000-000000000002',
   '4e281000-0000-0000-0000-000000000001',
   ((current_date + 2)::text || ' 18:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 2)::text || ' 18:50')::timestamp at time zone 'Europe/Lisbon', 5),
  ('5c281000-0000-0000-0000-000000000002', '5e281000-0000-0000-0000-000000000002', '52810000-0000-0000-0000-000000000002',
   '4e281000-0000-0000-0000-000000000001',
   ((current_date + 3)::text || ' 18:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 3)::text || ' 18:50')::timestamp at time zone 'Europe/Lisbon', 5);
insert into public.class_enrollments (id, session_id, client_id, kind, source) values
  ('e2810000-0000-0000-0000-000000000001', '5c281000-0000-0000-0000-000000000001', 'c2810000-0000-0000-0000-000000000001', 'single', 'staff'),
  ('e2810000-0000-0000-0000-000000000002', '5c281000-0000-0000-0000-000000000002', 'c2810000-0000-0000-0000-000000000001', 'trial', 'portal');

create function pg_temp.act_as(p_uid uuid)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_uid, 'role', 'authenticated', 'aal', 'aal1')::text, true);
$$;
create table pg_temp.r (k text primary key, v jsonb);
grant all on pg_temp.r to authenticated, anon, service_role;

-- 1. Desligados por omissão; as opções da parte A não as mostram ---------------------------------
update public.online_payment_settings set allow_packs = true, allow_debts = true;
select is((select allow_upcoming::text || allow_classes::text from public.online_payment_settings), 'falsefalse',
  'pagar antes da consulta e aulas avulsas vêm desligados');
select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('p0', public.portal_payables());
reset role;
select is((select jsonb_array_length(v -> 'lines') from pg_temp.r where k = 'p0'), 0,
  'desligados: a consulta por vir e as aulas não aparecem (nem com as dívidas ligadas)');

-- 2. Ligados ---------------------------------------------------------------------------------
update public.online_payment_settings set allow_upcoming = true, allow_classes = true;
select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('p1', public.portal_payables());
reset role;
select ok((select v -> 'lines' @> '[{"key":"a:ab281000-0000-0000-0000-000000000001","kind":"upcoming","amount_cents":4000,"overdue":false}]'
             from pg_temp.r where k = 'p1'),
  'a consulta por vir aparece com o preço menos o desconto');
select ok((select bool_or(l ->> 'label' ~ '^Consulta de [0-9]{2}/[0-9]{2}/[0-9]{4} às [0-9]{2}:[0-9]{2}$')
             from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'p1'),
  'diz o dia e a hora da consulta (sem serviço nem profissional)');
select ok((select v -> 'lines' @> '[{"key":"e:e2810000-0000-0000-0000-000000000001","kind":"class","amount_cents":1500}]'
             from pg_temp.r where k = 'p1'),
  'a aula avulsa aparece com o preço do preçário');
select ok((select v -> 'lines' @> '[{"key":"e:e2810000-0000-0000-0000-000000000002","kind":"class","amount_cents":1000}]'
             from pg_temp.r where k = 'p1'),
  'a aula experimental aparece com o preço do preçário');

-- 3. Pagar: consulta + aula avulsa --------------------------------------------------------------
select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s1', public.portal_payment_start(
  array['a:ab281000-0000-0000-0000-000000000001', 'e:e2810000-0000-0000-0000-000000000001'], 'mbway', 'teste'));
reset role;
select is((select (v ->> 'amount_cents')::int from pg_temp.r where k = 's1'), 5500, 'total 40 € + 15 €');
set local role service_role;
insert into pg_temp.r values ('c1', public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's1'), 'REF-B1'));
reset role;
select is((select (v ->> 'needs_review')::boolean from pg_temp.r where k = 'c1'), false, 'nada para rever');
select is((select kind::text || '|' || amount_cents || '|' || method::text from public.manual_payments
            where appointment_id = 'ab281000-0000-0000-0000-000000000001'),
  'appointment|4000|mbway', 'a consulta fica paga antes (recebimento da consulta, MB WAY)');
select is((select kind::text || '|' || amount_cents || '|' || coalesce(item_name, '-') from public.manual_payments
            where enrollment_id = 'e2810000-0000-0000-0000-000000000001'),
  'pilates_single|1500|Aula avulsa', 'a aula avulsa fica paga com o artigo do preçário');
select is(private.appointment_open_due('ab281000-0000-0000-0000-000000000001'), 0, 'a consulta já não tem nada por pagar');

select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('p2', public.portal_payables());
reset role;
select is((select jsonb_agg(l ->> 'key') from pg_temp.r, jsonb_array_elements(v -> 'lines') l where k = 'p2'),
  '["e:e2810000-0000-0000-0000-000000000002"]'::jsonb, 'só falta a experimental');

-- 4. Feita depois de paga: não aparece em dívida --------------------------------------------
update public.appointments set status = 'completed' where id = 'ab281000-0000-0000-0000-000000000001';
select is(private.appointment_due('ab281000-0000-0000-0000-000000000001'), 0,
  'paga antes e depois feita: não fica em dívida');

-- 5. Paga online e desmarcada → para rever ---------------------------------------------------
update public.class_enrollments set status = 'cancelled_on_time', cancelled_at = now()
 where id = 'e2810000-0000-0000-0000-000000000001';
select is((select needs_review::text || '|' || review_note from public.online_payments
            where id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's1')),
  'true|Aula paga online foi desmarcada', 'aula paga online e desmarcada fica para rever na Caixa');

-- Consulta paga online por vir e desmarcada.
select set_config('request.jwt.claims', '', true);
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab281000-0000-0000-0000-000000000002', 'c2810000-0000-0000-0000-000000000001', '5e281000-0000-0000-0000-000000000001',
   '52810000-0000-0000-0000-000000000002',
   ((current_date + 5)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 5)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 3000, 'pending', true, true);
select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s2', public.portal_payment_start(array['a:ab281000-0000-0000-0000-000000000002'], 'mb_reference', 'teste'));
reset role;
set local role service_role;
select public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's2'), 'REF-B2');
reset role;
update public.appointments set status = 'cancelled_on_time' where id = 'ab281000-0000-0000-0000-000000000002';
select is((select needs_review::text || '|' || review_note from public.online_payments
            where id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's2')),
  'true|Consulta paga online foi desmarcada', 'consulta paga antes e desmarcada fica para rever');

-- 6. Desmarcada antes de o dinheiro entrar → fica como «Outro», para rever ----------------------
select pg_temp.act_as('a2810000-0000-0000-0000-000000000003');
set local role authenticated;
insert into pg_temp.r values ('s3', public.portal_payment_start(array['e:e2810000-0000-0000-0000-000000000002'], 'mb_reference', 'teste'));
reset role;
update public.class_enrollments set status = 'cancelled_on_time', cancelled_at = now()
 where id = 'e2810000-0000-0000-0000-000000000002';
set local role service_role;
insert into pg_temp.r values ('c3', public.online_payment_confirm((select (v ->> 'id')::uuid from pg_temp.r where k = 's3'), 'REF-B3'));
reset role;
select is((select (v ->> 'needs_review')::boolean from pg_temp.r where k = 'c3'), true,
  'aula desmarcada antes de pagar: o dinheiro fica para rever');
select is((select kind::text from public.manual_payments
            where online_payment_id = (select (v ->> 'id')::uuid from pg_temp.r where k = 's3')),
  'other', 'e fica registado como «Outro» (não se perde)');

-- 7. A receção pode pedir por email uma consulta por vir --------------------------------------
select set_config('request.jwt.claims', '', true);
insert into public.appointments (id, client_id, service_id, staff_id, starts_at, ends_at, price_cents,
                                 status, allow_outside_hours, allow_overlap) values
  ('ab281000-0000-0000-0000-000000000003', 'c2810000-0000-0000-0000-000000000001', '5e281000-0000-0000-0000-000000000001',
   '52810000-0000-0000-0000-000000000002',
   ((current_date + 6)::text || ' 10:00')::timestamp at time zone 'Europe/Lisbon',
   ((current_date + 6)::text || ' 11:00')::timestamp at time zone 'Europe/Lisbon', 3000, 'confirmed', true, true);
update public.online_payment_settings set allow_requests = true, allow_upcoming = false;
select pg_temp.act_as('a2810000-0000-0000-0000-000000000001');
set local role authenticated;
insert into pg_temp.r values ('st', public.client_payables_staff('c2810000-0000-0000-0000-000000000001'));
insert into pg_temp.r values ('rq', public.payment_request_create('c2810000-0000-0000-0000-000000000001',
  array['a:ab281000-0000-0000-0000-000000000003']));
reset role;
select ok((select v -> 'lines' @> '[{"kind":"upcoming","key":"a:ab281000-0000-0000-0000-000000000003"}]' from pg_temp.r where k = 'st'),
  'a receção vê a consulta por vir (mesmo com a opção do portal desligada)');
select is((select (v ->> 'amount_cents')::int from pg_temp.r where k = 'rq'), 3000, 'e pede-a por email');

select * from finish();
rollback;
