-- =============================================================================
-- Revisão — desempenho (avisos do Supabase, 2026-11-28)
-- Índices para as procuras que a app e as tarefas automáticas fazem, e uma
-- política que deixa de calcular auth.uid() linha a linha.
-- =============================================================================

create index if not exists waitlist_entries_session_idx on public.waitlist_entries (session_id) where session_id is not null;
create index if not exists waitlist_entries_template_idx on public.waitlist_entries (template_id) where template_id is not null;
create index if not exists credit_ledger_enrollment_idx on public.credit_ledger (enrollment_id);
create index if not exists manual_payments_enrollment_idx on public.manual_payments (enrollment_id);
create index if not exists manual_payments_plan_idx on public.manual_payments (plan_id);
create index if not exists class_sessions_staff_idx on public.class_sessions (staff_id, starts_at);
create index if not exists class_sessions_resource_idx on public.class_sessions (resource_id, starts_at);
create index if not exists class_templates_staff_idx on public.class_templates (staff_id);
create index if not exists leave_documents_leave_idx on public.leave_documents (leave_id);
create index if not exists leave_requests_time_off_idx on public.leave_requests (time_off_id);
create index if not exists appointments_service_idx on public.appointments (service_id);
create index if not exists time_off_resource_idx on public.time_off using gist (resource_id, period) where resource_id is not null;
create index if not exists staff_services_service_idx on public.staff_services (service_id);
create index if not exists service_resources_resource_idx on public.service_resources (resource_id);
create index if not exists clients_preferred_staff_idx on public.clients (preferred_staff_id);

-- auth.uid() uma vez por consulta (não por linha).
drop policy staff_select on public.staff_members;
create policy staff_select on public.staff_members
  for select to authenticated
  using (user_id = (select auth.uid()) or rls.is_staff());
