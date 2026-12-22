-- =============================================================================
-- Enviar declarações por email (pedido do Rodrigo, 2026-12-22; escolheu o PDF em
-- anexo). A equipa envia ao email da ficha do cliente:
--  * a declaração de presença (com as horas que escolher, ver a página);
--  * os documentos emitidos (inaptidão, pedido de sessões, relatório).
--
-- Regras (dúvida 36, opção conservadora até o jurista responder):
--  * só para o email da ficha (nunca um endereço escrito na hora);
--  * o assunto, o texto do email e o nome do anexo NÃO dizem que documento é;
--  * quem pode enviar = quem pode ver o documento (presença: quem vê a marcação;
--    documentos: quem o emitiu ou quem vê a ficha clínica dessa especialidade);
--  * cada envio fica em `document_emails` (quem, quando, o quê, estado) — nunca
--    o texto do documento nem o email do cliente.
-- O PDF faz-se no servidor; o email do cliente só o servidor lê (service_role).
-- =============================================================================

create table public.document_emails (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id),
  kind           text not null check (kind in ('presence', 'clinical')),
  appointment_id uuid references public.appointments (id),
  document_id    uuid references clinical.documents (id),
  -- Presença: horas que constam da declaração, se tinha acompanhante e especialidade.
  presence_from  timestamptz,
  presence_to    timestamptz,
  companion      boolean not null default false,
  with_specialty boolean not null default false,
  status         text not null default 'pending' check (status in ('pending', 'sent', 'test', 'failed')),
  error          text check (length(error) <= 300),
  created_by     uuid not null references public.staff_members (id),
  created_at     timestamptz not null default now(),
  sent_at        timestamptz,
  check ((kind = 'presence') = (appointment_id is not null and document_id is null)),
  check ((kind = 'clinical') = (document_id is not null)),
  check (kind <> 'presence' or (presence_from is not null and presence_to > presence_from))
);
comment on table public.document_emails is
  'Declarações enviadas por email (PDF em anexo). Só o registo: nunca o texto nem o email.';
create index document_emails_client_idx on public.document_emails (client_id, created_at desc);
create index document_emails_appointment_idx on public.document_emails (appointment_id) where appointment_id is not null;
create index document_emails_document_idx on public.document_emails (document_id) where document_id is not null;
alter table public.document_emails enable row level security;
-- Sem políticas: lê-se e escreve-se só pelas funções abaixo.
select audit.track('public.document_emails');

create function private.document_email_error(p_hint text, p_message text)
returns void
language plpgsql
as $$
begin
  raise exception '%', p_message using errcode = 'check_violation', hint = p_hint;
end;
$$;

-- Começar um envio: confirma que quem pede pode ver o documento e que o cliente
-- tem email. Devolve o id do envio (o servidor faz o PDF e envia).
create function public.document_email_start(
  p_kind text, p_appointment uuid, p_document uuid,
  p_from timestamptz default null, p_to timestamptz default null,
  p_companion boolean default false, p_specialty boolean default false)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  v_client uuid;
  v_staff uuid;
  v_status public.appointment_status;
  v_id uuid;
  d clinical.documents%rowtype;
begin
  if v_me is null then
    raise exception 'só para a equipa' using errcode = 'insufficient_privilege';
  end if;
  if p_kind = 'presence' then
    select a.client_id, a.staff_id, a.status into v_client, v_staff, v_status
      from public.appointments a where a.id = p_appointment;
    -- As mesmas regras de quem vê a marcação na agenda.
    if v_client is null or not (
         rls.has_permission('agenda.view_all')
         or (rls.has_permission('agenda.view_own') and v_staff = v_me)) then
      raise exception 'marcação inexistente' using errcode = 'no_data_found';
    end if;
    if v_status not in ('arrived', 'completed') then
      perform private.document_email_error('doc_email_status',
        'Só se envia a declaração quando a marcação está como «Chegou» ou «Concluída».');
    end if;
    if p_from is null or p_to is null or p_to <= p_from
       or p_to - p_from > interval '16 hours' then
      perform private.document_email_error('doc_email_hours', 'Confirma as horas da declaração.');
    end if;
  elsif p_kind = 'clinical' then
    select * into d from clinical.documents where id = p_document;
    if d.id is null or not (
         d.created_by = v_me
         or (rls.has_permission('clinical.access')
             and private.clinical_can_see(v_me, d.client_id, d.discipline_id))) then
      raise exception 'sem acesso a este documento' using errcode = 'insufficient_privilege';
    end if;
    v_client := d.client_id;
  else
    perform private.document_email_error('doc_email_kind', 'Documento desconhecido.');
  end if;

  if not exists (select 1 from public.clients c
                  where c.id = v_client and nullif(btrim(coalesce(c.email, '')), '') is not null) then
    perform private.document_email_error('doc_email_no_email',
      'O cliente não tem email na ficha.');
  end if;

  insert into public.document_emails (client_id, kind, appointment_id, document_id,
                                      presence_from, presence_to, companion, with_specialty, created_by)
  values (v_client, p_kind,
          case when p_kind = 'presence' then p_appointment end,
          case when p_kind = 'clinical' then p_document end,
          case when p_kind = 'presence' then p_from end,
          case when p_kind = 'presence' then p_to end,
          p_kind = 'presence' and coalesce(p_companion, false),
          p_kind = 'presence' and coalesce(p_specialty, false),
          v_me)
  returning id into v_id;
  return v_id;
end;
$$;

-- Só o servidor: para onde vai (email da ficha) e o primeiro nome.
create function public.document_email_target(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('email', nullif(btrim(coalesce(c.email, '')), ''),
                            'first_name', split_part(btrim(c.full_name), ' ', 1),
                            'status', e.status)
    from public.document_emails e join public.clients c on c.id = e.client_id
   where e.id = p_id;
$$;

-- Só o servidor: resultado do envio (uma vez).
create function public.document_email_mark(p_id uuid, p_status text, p_error text)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.document_emails
     set status = p_status, error = left(p_error, 300),
         sent_at = case when p_status in ('sent', 'test') then now() end
   where id = p_id and status = 'pending';
$$;

-- Envios de uma marcação (presença) ou de um documento: para mostrar «Enviado às…».
create function public.document_emails_list(p_appointment uuid, p_document uuid)
returns table (id uuid, status text, created_at timestamptz, sent_by text,
               presence_from timestamptz, presence_to timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
begin
  if v_me is null then
    raise exception 'só para a equipa' using errcode = 'insufficient_privilege';
  end if;
  if p_appointment is not null and not exists (
       select 1 from public.appointments a where a.id = p_appointment
          and (rls.has_permission('agenda.view_all')
               or (rls.has_permission('agenda.view_own') and a.staff_id = v_me))) then
    return;
  end if;
  if p_document is not null and not exists (
       select 1 from clinical.documents d where d.id = p_document
          and (d.created_by = v_me
               or (rls.has_permission('clinical.access')
                   and private.clinical_can_see(v_me, d.client_id, d.discipline_id)))) then
    return;
  end if;
  return query
    select e.id, e.status, e.created_at, m.full_name, e.presence_from, e.presence_to
      from public.document_emails e join public.staff_members m on m.id = e.created_by
     where (p_appointment is not null and e.appointment_id = p_appointment)
        or (p_document is not null and e.document_id = p_document)
     order by e.created_at desc
     limit 20;
end;
$$;

revoke all on function private.document_email_error(text, text) from public, anon, authenticated;
revoke all on function public.document_email_start(text, uuid, uuid, timestamptz, timestamptz, boolean, boolean) from public, anon;
revoke all on function public.document_email_target(uuid) from public, anon, authenticated;
revoke all on function public.document_email_mark(uuid, text, text) from public, anon, authenticated;
revoke all on function public.document_emails_list(uuid, uuid) from public, anon;
grant execute on function public.document_email_start(text, uuid, uuid, timestamptz, timestamptz, boolean, boolean) to authenticated;
grant execute on function public.document_emails_list(uuid, uuid) to authenticated;
grant execute on function public.document_email_target(uuid) to service_role;
grant execute on function public.document_email_mark(uuid, text, text) to service_role;
