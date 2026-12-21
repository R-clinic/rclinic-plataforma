-- =============================================================================
-- Ecrã «Hoje» da receção (melhoria n.º 4, 2026-12-19)
--
-- Leituras pequenas para juntar numa página o que a receção precisa de manhã. As
-- marcações do dia leem-se pela tabela (o RLS decide quem vê o quê); aqui só:
--  * client_debts(ids): quanto deve cada cliente (só `payments.manage`, só valores > 0).
--  * appointment_questionnaire_pending(ids): marcações com questionário antes da consulta
--    por preencher, de clientes com conta na área de cliente (só a equipa; nada do
--    conteúdo).
--  * clients_birthdays(dia): clientes ativos que fazem anos nesse dia (só `clients.view`).
-- =============================================================================

create function public.client_debts(p_ids uuid[])
returns table (client_id uuid, debt_cents integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, d.v
    from (select distinct unnest(p_ids[1:500]) as id) c
   cross join lateral (select private.client_debt(c.id) as v) d
   where rls.has_permission('payments.manage') and d.v > 0;
$$;
comment on function public.client_debts(uuid[]) is
  'Dívida por cliente (cêntimos, só > 0); só quem tem payments.manage.';
revoke all on function public.client_debts(uuid[]) from public, anon;
grant execute on function public.client_debts(uuid[]) to authenticated;

create function public.appointment_questionnaire_pending(p_ids uuid[])
returns table (appointment_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id
    from public.appointments a
    join public.clients c on c.id = a.client_id
   where a.id = any (p_ids[1:500])
     and rls.is_staff()
     and c.user_id is not null
     and private.is_active_status(a.status)
     and (private.questionnaire_template(a.id)).id is not null
     and not exists (select 1 from clinical.questionnaires q where q.appointment_id = a.id);
$$;
comment on function public.appointment_questionnaire_pending(uuid[]) is
  'Marcações com questionário antes da consulta por preencher (só a equipa; sem conteúdo).';
revoke all on function public.appointment_questionnaire_pending(uuid[]) from public, anon;
grant execute on function public.appointment_questionnaire_pending(uuid[]) to authenticated;

create function public.clients_birthdays(p_day date)
returns table (client_id uuid, full_name text, age integer)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, c.full_name, extract(year from age(p_day, c.birth_date))::integer
    from public.clients c
   where rls.has_permission('clients.view')
     and c.is_active and c.merged_into is null
     and c.birth_date is not null
     and to_char(c.birth_date, 'MM-DD') = to_char(p_day, 'MM-DD')
   order by c.full_name
   limit 50;
$$;
comment on function public.clients_birthdays(date) is
  'Clientes ativos que fazem anos no dia (só clients.view).';
revoke all on function public.clients_birthdays(date) from public, anon;
grant execute on function public.clients_birthdays(date) to authenticated;
