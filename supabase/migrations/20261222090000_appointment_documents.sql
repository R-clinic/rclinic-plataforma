-- =============================================================================
-- Declaração de inaptidão e pedido de sessões a partir da marcação (decisão do
-- Rodrigo, 2026-12-19): até aqui só quem acompanhava o utente os conseguia emitir.
--
-- Quem pode emitir a partir de uma marcação (tudo fica registado):
--  * o administrador e a receção — permissão nova `clinical.documents`
--    (administrador e os dois níveis de receção; dá-se/tira-se por pessoa);
--  * quem acompanha o utente (como antes);
--  * qualquer outro profissional com `clinical.access`, indicando o motivo.
--
-- O documento leva a especialidade da marcação e sai **assinado por quem o faz**
-- (`created_by`; escolha do Rodrigo). Se quem assina não for dessa especialidade
-- (ex.: receção), a impressão não mostra a especialidade ao lado do nome
-- (`author_in_discipline`). Guarda-se a marcação, a base do acesso
-- (follows/permission/reason) e o motivo.
-- O pedido de sessões continua só da Fisioterapia (marcação de Fisioterapia).
-- Quem emite não passa a ver a ficha clínica: só reabre o que ele próprio emitiu.
-- =============================================================================

insert into public.permissions (code, description) values
  ('clinical.documents',
   'Ficha clínica: emitir declarações de inaptidão e pedidos de sessões a partir da marcação (fica registado)');
insert into public.role_permissions (role_id, permission_code) values
  ('admin', 'clinical.documents'),
  ('reception', 'clinical.documents'),
  ('reception_basic', 'clinical.documents');

alter table clinical.documents
  add column appointment_id uuid references public.appointments (id),
  add column access_basis text check (access_basis in ('follows', 'permission', 'reason')),
  add column access_reason text check (access_reason is null or length(btrim(access_reason)) between 5 and 300);
comment on column clinical.documents.access_basis is
  'Emitido a partir da marcação: porque podia (acompanha, permissão clinical.documents ou motivo).';

-- O que esta pessoa pode fazer a partir desta marcação (sem abrir a ficha).
create function public.appointment_document_access(p_appointment uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  v_client uuid;
  v_discipline text;
  v_clinical boolean := rls.has_permission('clinical.access');
begin
  if v_me is null then
    raise exception 'só para a equipa' using errcode = 'insufficient_privilege';
  end if;
  select a.client_id, s.discipline_id into v_client, v_discipline
    from public.appointments a join public.services s on s.id = a.service_id
   where a.id = p_appointment;
  if v_client is null then
    return null;
  end if;
  return jsonb_build_object(
    'clinical_access', v_clinical,
    'follows', v_clinical and private.clinical_follows(v_me, v_client),
    'permission', rls.has_permission('clinical.documents'),
    'discipline_id', v_discipline,
    'my_disciplines', coalesce((select jsonb_agg(discipline_id order by discipline_id)
                                  from public.staff_disciplines where staff_id = v_me), '[]'::jsonb)
  );
end;
$$;

create function public.appointment_document_create(
  p_appointment uuid, p_kind text, p_title text, p_body text,
  p_from date, p_to date, p_reason text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  a record;
  v_basis text;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_id uuid;
begin
  if v_me is null then
    raise exception 'só para a equipa' using errcode = 'insufficient_privilege';
  end if;
  select ap.id, ap.client_id, ap.staff_id, ap.status, s.discipline_id
    into a
    from public.appointments ap join public.services s on s.id = ap.service_id
   where ap.id = p_appointment;
  if a.id is null then
    raise exception 'marcação inexistente' using errcode = 'no_data_found';
  end if;
  if p_kind not in ('unfitness', 'session_request') then
    perform private.clinical_error('document_kind', 'Só declaração de inaptidão ou pedido de sessões.');
  end if;
  if a.status in ('cancelled_on_time', 'cancelled_late') then
    perform private.clinical_error('document_cancelled', 'A marcação está cancelada.');
  end if;
  if p_kind = 'session_request' and a.discipline_id <> 'physio' then
    perform private.clinical_error('document_physio', 'O pedido de sessões é só da Fisioterapia.');
  end if;

  if rls.has_permission('clinical.access') and private.clinical_follows(v_me, a.client_id) then
    v_basis := 'follows';
  elsif rls.has_permission('clinical.documents') then
    v_basis := 'permission';
  elsif rls.has_permission('clinical.access') then
    if v_reason is null or length(v_reason) < 5 then
      raise exception 'indica o motivo'
        using errcode = 'insufficient_privilege', hint = 'document_reason';
    end if;
    v_basis := 'reason';
  else
    raise exception 'sem permissão para emitir este documento'
      using errcode = 'insufficient_privilege', hint = 'not_allowed';
  end if;

  insert into clinical.documents (client_id, discipline_id, kind, title, body, period_from,
                                  period_to, created_by, appointment_id,
                                  access_basis, access_reason)
  values (a.client_id, a.discipline_id, p_kind, btrim(p_title), btrim(p_body), p_from, p_to,
          v_me, a.id, v_basis, case when v_basis = 'reason' then left(v_reason, 300) end)
  returning id into v_id;
  return v_id;
end;
$$;

-- Ler um documento: quem vê a ficha (como antes) ou quem o fez.
create or replace function public.clinical_document_get(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  d clinical.documents%rowtype;
  r jsonb;
begin
  if v_me is null then
    raise exception 'sem acesso a este documento' using errcode = 'insufficient_privilege';
  end if;
  select * into d from clinical.documents where id = p_id;
  if d.id is null or not (
       d.created_by = v_me
       or (rls.has_permission('clinical.access')
           and private.clinical_can_see(v_me, d.client_id, d.discipline_id))) then
    raise exception 'sem acesso a este documento' using errcode = 'insufficient_privilege';
  end if;
  perform audit.record_view('clinical', 'documents', p_id::text);
  select jsonb_build_object(
           'id', d.id, 'kind', d.kind, 'title', d.title, 'body', d.body,
           'period_from', d.period_from, 'period_to', d.period_to, 'created_at', d.created_at,
           'client_name', c.full_name, 'client_birth_date', c.birth_date,
           'discipline', di.name, 'author', m.full_name, 'author_professional_id', m.professional_id,
           'author_in_discipline', private.staff_has_discipline(d.created_by, d.discipline_id),
           'appointment_id', d.appointment_id)
    into r
    from public.clients c, public.disciplines di, public.staff_members m
   where c.id = d.client_id and di.id = d.discipline_id and m.id = d.created_by;
  return r;
end;
$$;

revoke all on function public.appointment_document_access(uuid) from public, anon;
revoke all on function public.appointment_document_create(uuid, text, text, text, date, date, text) from public, anon;
grant execute on function public.appointment_document_access(uuid) to authenticated;
grant execute on function public.appointment_document_create(uuid, text, text, text, date, date, text) to authenticated;
