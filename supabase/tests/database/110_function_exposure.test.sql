-- Guarda de segurança: que funções da API cada tipo de utilizador pode chamar.
--  * Visitantes (anon): só o site público e "o portal está aberto?".
--  * Um cliente com sessão (não é da equipa) chama as funções da equipa e
--    recebe "sem permissão" ou nada.
begin;
create extension if not exists pgtap with schema extensions;
select plan(107);

select results_eq(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('public', 'rls', 'private', 'audit')
        and has_function_privilege('anon', p.oid, 'execute') order by 1 $$,
  $$ values ('calendar_feed(text)'), ('messages_unsubscribe_info(text)'), ('messages_unsubscribe(text)'),
            ('payment_request_payment(text,uuid)'), ('payment_request_start(text,text,text)'),
            ('payment_request_view(text)'), ('portal_is_open()'),
            ('reminder_reply_info(text)'), ('reminder_reply(text,text)'),
            ('site_articles()'), ('site_callback_request(text,text,text,text,boolean)'), ('site_closures()'), ('site_current_promotions()'), ('site_disciplines()'), ('site_faqs()'), ('site_google_reviews()'),
            ('site_highlights()'), ('site_info()'), ('site_insurers()'), ('site_next_slot(text)'), ('site_photo_file(uuid)'), ('site_photos()'), ('site_pilates_classes()'), ('site_team()'), ('site_visit_add(text,text,text,text)'),
            ('survey_answer(text,jsonb)'), ('survey_info(text)') $$,
  'anónimos só chamam as funções do site, portal_is_open, o calendário pessoal (link), "deixar de receber", o link do pedido de pagamento, o do lembrete e o do inquérito'
);

select is_empty(
  $$ select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname in ('private', 'audit')
        and has_function_privilege('authenticated', p.oid, 'execute') $$,
  'nenhuma função interna (private/audit) é chamável por quem tem sessão'
);

-- Um cliente do portal (conta sem ficha de equipa).
insert into auth.users (id, email, email_confirmed_at) values
  ('a1100000-0000-0000-0000-000000000001', 'cliente@guarda.pt', now());
insert into public.clients (id, full_name, email, user_id) values
  ('c1100000-0000-0000-0000-000000000001', 'Cliente Guarda', 'cliente@guarda.pt', 'a1100000-0000-0000-0000-000000000001');
select set_config('request.jwt.claims',
  json_build_object('sub', 'a1100000-0000-0000-0000-000000000001', 'role', 'authenticated')::text, true);
set local role authenticated;

-- Funções da equipa: recusam.
-- Inquérito de satisfação: resultados só para quem vê relatórios.
select throws_ok($$ select public.survey_results(current_date, current_date) $$, '42501', null, 'survey_results');
-- Pagamentos online: só a equipa com payments.manage.
select throws_ok($$ select public.client_payables_staff(gen_random_uuid()) $$, '42501', null, 'client_payables_staff');
select throws_ok($$ select public.payment_request_create(gen_random_uuid(), array['x']) $$, '42501', null, 'payment_request_create');
select throws_ok($$ select public.payment_request_cancel(gen_random_uuid(), 'motivo') $$, '42501', null, 'payment_request_cancel');
select throws_ok($$ select public.online_payments_list(current_date, current_date) $$, '42501', null, 'online_payments_list');
select throws_ok($$ select public.online_payment_reviewed(gen_random_uuid()) $$, '42501', null, 'online_payment_reviewed');
select throws_ok($$ select public.pilates_enroll(gen_random_uuid(), gen_random_uuid(), 'single') $$, '42501', null, 'pilates_enroll');
select throws_ok($$ select public.pilates_cancel_enrollment(gen_random_uuid(), false) $$, '42501', null, 'pilates_cancel_enrollment');
select throws_ok($$ select public.pilates_set_attendance(gen_random_uuid(), 'attended') $$, '42501', null, 'pilates_set_attendance');
select throws_ok($$ select public.pilates_cancel_session(gen_random_uuid(), 'x') $$, '42501', null, 'pilates_cancel_session');
select throws_ok($$ select public.pilates_update_session(gen_random_uuid(), 1::smallint, gen_random_uuid()) $$, '42501', null, 'pilates_update_session');
select throws_ok($$ select public.pilates_session_create(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), now() + interval '1 day', 50::smallint, 4::smallint) $$, '42501', null, 'pilates_session_create');
select throws_ok($$ select public.pilates_add_membership(gen_random_uuid(), gen_random_uuid(), current_date) $$, '42501', null, 'pilates_add_membership');
select throws_ok($$ select public.pilates_end_membership(gen_random_uuid(), current_date) $$, '42501', null, 'pilates_end_membership');
select throws_ok($$ select public.pilates_waitlist_add(gen_random_uuid(), gen_random_uuid(), null) $$, '42501', null, 'pilates_waitlist_add');
select throws_ok($$ select public.pilates_waitlist_accept(gen_random_uuid()) $$, '42501', null, 'pilates_waitlist_accept');
select throws_ok($$ select public.pilates_grant_makeup(gen_random_uuid(), 'motivo') $$, '42501', null, 'pilates_grant_makeup');
select throws_ok($$ select * from public.pilates_client_credits(gen_random_uuid()) $$, '42501', null, 'pilates_client_credits');
select throws_ok($$ select * from public.pilates_monthly_status(current_date) $$, '42501', null, 'pilates_monthly_status');
select throws_ok($$ select * from public.pilates_annual_adjustment(2026) $$, '42501', null, 'pilates_annual_adjustment');
select throws_ok($$ select * from public.pilates_plan_check(gen_random_uuid()) $$, '42501', null, 'pilates_plan_check');
select throws_ok($$ select public.pilates_plan_set(gen_random_uuid(), gen_random_uuid(), 1, null, current_date) $$, '42501', null, 'pilates_plan_set');
select throws_ok($$ select * from public.pilates_months_grid(current_date, current_date) $$, '42501', null, 'pilates_months_grid');
select throws_ok($$ select public.pilates_pay_months(gen_random_uuid(), array[current_date], 'cash', current_date, null) $$, '42501', null, 'pilates_pay_months');
select throws_ok($$ select public.payment_void(gen_random_uuid(), 'motivo') $$, '42501', null, 'payment_void');
select throws_ok($$ select * from public.pilates_ensure_sessions() $$, '42501', null, 'pilates_ensure_sessions');
select throws_ok($$ select public.set_my_pin('2468') $$, '42501', null, 'set_my_pin');
select throws_ok($$ select public.log_client_view('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'log_client_view');
select throws_ok($$ select public.set_staff_site(gen_random_uuid(), true, 'x', 'y') $$, '42501', null, 'set_staff_site');
select throws_ok($$ select public.callback_request_set(gen_random_uuid(), 'called') $$, '42501', null, 'callback_request_set');
select throws_ok($$ select * from public.leave_document_get(gen_random_uuid()) $$, '42501', null, 'leave_document_get');
select throws_ok($$ select public.report_activity(current_date, current_date) $$, '42501', null, 'report_activity');
select throws_ok($$ select public.report_finance(current_date, current_date) $$, '42501', null, 'report_finance');
select throws_ok($$ select public.report_occupancy(current_date, current_date) $$, '42501', null, 'report_occupancy');
select throws_ok($$ select public.winback_stats() $$, '42501', null, 'winback_stats');
select throws_ok($$ select public.calendar_feed_token(false) $$, '42501', null, 'calendar_feed_token');
select throws_ok($$ select * from public.agenda_next_slots(gen_random_uuid(), null, 5) $$, '42501', null, 'agenda_next_slots');
select throws_ok($$ select public.product_stock_add(gen_random_uuid(), 'in', 1) $$, '42501', null, 'product_stock_add');
-- Preparar o arranque: só system.status; registar erros só o servidor.
select throws_ok($$ select public.launch_status() $$, '42501', null, 'launch_status');
select throws_ok($$ select public.launch_task_set('supabase_pro', true, null) $$, '42501', null, 'launch_task_set');
select throws_ok($$ select public.app_errors_seen(array[gen_random_uuid()]) $$, '42501', null, 'app_errors_seen');
select throws_ok($$ select public.app_error_log('server', '/x', null, null, null, 'abcdef12') $$, '42501', null, 'app_error_log');
select throws_ok($$ select public.pilates_overdue_stats() $$, '42501', null, 'pilates_overdue_stats');
select throws_ok($$ select public.expense_add(current_date, 'rent', 'x', 1, null, false) $$, '42501', null, 'expense_add');
select throws_ok($$ select public.expenses_import('[]', false) $$, '42501', null, 'expenses_import');
select throws_ok($$ select public.report_margins(current_date, current_date) $$, '42501', null, 'report_margins');
select throws_ok($$ select public.staff_cost_set(gen_random_uuid(), 'monthly', 1, current_date, null) $$, '42501', null, 'staff_cost_set');
select throws_ok($$ select public.staff_cost_stop(gen_random_uuid(), current_date) $$, '42501', null, 'staff_cost_stop');
select throws_ok($$ select public.clinical_record('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'clinical_record');
select throws_ok($$ select public.clinical_extras('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'clinical_extras');
select throws_ok($$ select public.appointment_document_access(gen_random_uuid()) $$, '42501', null, 'appointment_document_access');
select throws_ok($$ select public.appointment_document_create(gen_random_uuid(), 'unfitness', 'Titulo', 'Texto do documento', current_date, current_date, 'motivo') $$, '42501', null, 'appointment_document_create');
select throws_ok($$ select public.consent_sign('c1100000-0000-0000-0000-000000000001', gen_random_uuid(), 'x', 'self', 'eA==') $$, '42501', null, 'consent_sign');
select is_empty($$ select * from public.consents_list('c1100000-0000-0000-0000-000000000001') $$, 'consents_list vazio');
select throws_ok($$ select public.clinical_exercise_plans('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'clinical_exercise_plans');
select throws_ok($$ select public.clinical_exercise_plan_save(null, 'c1100000-0000-0000-0000-000000000001', null, 'physio', 'x', null, '[]') $$, '42501', null, 'clinical_exercise_plan_save');
select throws_ok($$ select public.client_account('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'client_account');
select throws_ok($$ select public.cash_summary(current_date, current_date) $$, '42501', null, 'cash_summary');
select throws_ok($$ select public.cash_close(current_date, 0, 0, 0, null) $$, '42501', null, 'cash_close');
select throws_ok($$ select public.cash_closing_info(current_date) $$, '42501', null, 'cash_closing_info');
select throws_ok($$ select public.sale_draft_save(gen_random_uuid(), '[]') $$, '42501', null, 'sale_draft_save');
select throws_ok($$ select public.sale_draft_close(gen_random_uuid(), 'done') $$, '42501', null, 'sale_draft_close');
select is_empty($$ select * from public.sale_drafts_open() $$, 'sale_drafts_open vazio');
select throws_ok($$ select public.client_data_export('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'client_data_export');
select throws_ok($$ select public.pack_sell('c1100000-0000-0000-0000-000000000001', gen_random_uuid(), null) $$, '42501', null, 'pack_sell');
select throws_ok($$ select public.payment_set_invoice(gen_random_uuid(), 'x', null, null) $$, '42501', null, 'payment_set_invoice');
select throws_ok($$ select public.clinical_close_episode(gen_random_uuid(), 'discharge', null) $$, '42501', null, 'clinical_close_episode');
select throws_ok($$ select public.clinical_reopen_episode(gen_random_uuid()) $$, '42501', null, 'clinical_reopen_episode');
select throws_ok($$ select public.clinical_open_with_reason('c1100000-0000-0000-0000-000000000001', 'motivo qualquer') $$, '42501', null, 'clinical_open_with_reason');
select throws_ok($$ select * from public.messages_claim(10, now()) $$, '42501', null, 'messages_claim (só o servidor)');
select throws_ok($$ select public.invoice_jobs_claim(10, null) $$, '42501', null, 'invoice_jobs_claim (só o servidor)');
select throws_ok($$ select public.invoice_jobs_mark(gen_random_uuid(), 'test', null, null, null, null, true) $$, '42501', null, 'invoice_jobs_mark (só o servidor)');
select throws_ok($$ select public.invoice_job_emailed(gen_random_uuid(), null) $$, '42501', null, 'invoice_job_emailed (só o servidor)');
select throws_ok($$ select public.invoice_request(array[gen_random_uuid()], null) $$, '42501', null, 'invoice_request');
select throws_ok($$ select public.invoice_request_codes(array[gen_random_uuid()], null, gen_random_uuid(), 1) $$, '42501', null, 'invoice_request_codes');
select throws_ok($$ select public.client_import_start(1) $$, '42501', null, 'client_import_start');
select throws_ok($$ select public.clients_import(gen_random_uuid(), '[]') $$, '42501', null, 'clients_import');
select throws_ok($$ select public.cron_secret_valid('x') $$, '42501', null, 'cron_secret_valid (só o servidor)');
select throws_ok($$ select public.invoice_job_retry(gen_random_uuid()) $$, '42501', null, 'invoice_job_retry');
select throws_ok($$ select public.sale_context(gen_random_uuid(), null) $$, '42501', null, 'sale_context');
select throws_ok($$ select public.sale_checkout(gen_random_uuid(), '[]', 'cash', null, false, null) $$, '42501', null, 'sale_checkout');
select throws_ok($$ select public.messages_send_test('sms', '+351912345678') $$, '42501', null, 'messages_send_test');
select throws_ok($$ select public.messages_enqueue_now() $$, '42501', null, 'messages_enqueue_now');
select throws_ok($$ select public.messages_notify_booking(array[gen_random_uuid()], 'created') $$, '42501', null, 'messages_notify_booking');
select throws_ok($$ select public.campaign_preview('email', 'all', 6::smallint) $$, '42501', null, 'campaign_preview');
select throws_ok($$ select public.campaign_send(gen_random_uuid()) $$, '42501', null, 'campaign_send');
select throws_ok($$ select * from public.message_log(10, null) $$, '42501', null, 'message_log');
select throws_ok($$ select * from public.client_consent_state('c1100000-0000-0000-0000-000000000001') $$, '42501', null, 'client_consent_state');
select throws_ok($$ select * from public.consent_summary() $$, '42501', null, 'consent_summary');
select ok(not (public.clinical_access('c1100000-0000-0000-0000-000000000001') ->> 'allowed')::boolean, 'clinical_access: sem acesso');

-- Funções de leitura da equipa: não devolvem nada.
select is_empty($$ select * from public.clock_staff_list() $$, 'clock_staff_list vazio');
select is_empty($$ select * from public.portal_preview_services() $$, 'portal_preview_services vazio');
select is_empty($$ select * from public.portal_preview_slots(gen_random_uuid(), null, current_date) $$, 'portal_preview_slots vazio');
select ok(coalesce(cardinality(public.my_permissions()), 0) = 0, 'my_permissions vazio');
select is_empty($$ select * from public.leave_affected_appointments(gen_random_uuid()) $$, 'leave_affected_appointments vazio');
select is_empty($$ select * from public.leave_documents_list(gen_random_uuid()) $$, 'leave_documents_list vazio');
select is_empty($$ select * from public.appointment_reminders(array[gen_random_uuid()]) $$, 'appointment_reminders vazio');
select is_empty($$ select * from public.clients_overview() $$, 'clients_overview vazio');
select throws_ok($$ select public.log_clients_export() $$, '42501', null, 'log_clients_export');
select throws_ok($$ select public.document_email_start('presence', gen_random_uuid(), null, now(), now() + interval '1 hour') $$, '42501', null, 'document_email_start');
select throws_ok($$ select * from public.document_emails_list(gen_random_uuid(), null) $$, '42501', null, 'document_emails_list');
select throws_ok($$ select * from public.audit_log_list(current_date, current_date) $$, '42501', null, 'audit_log_list');
select throws_ok($$ select public.client_merge(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'client_merge');
select throws_ok($$ select public.client_merge_preview(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'client_merge_preview');
select is((select public.leave_working_days(gen_random_uuid(), current_date, current_date + 7)), 0,
  'leave_working_days não revela horários');
reset role;

select * from finish();
rollback;
