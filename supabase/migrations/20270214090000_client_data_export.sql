-- Exportar os dados de um cliente (direito de acesso e portabilidade, RGPD art. 15.º e 20.º): um ficheiro com a
-- ficha e tudo o que a plataforma guarda ligado a ela, para entregar ao próprio quando o pedir.
-- Só `clients.export` (administrador e gerente). Cada exportação fica no registo de auditoria.
-- Ficam de fora (dúvida 39): a ficha clínica (entrega-a o profissional que acompanha, pelo circuito clínico), as
-- notas internas da equipa e o que é técnico ou secreto (códigos dos links, referências dos fornecedores, erros).

create function public.client_data_export(p_client uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  -- Secções: nome no ficheiro → tabela (todas com client_id).
  v_sections constant text[][] := array[
    ['marcacoes', 'public.appointments'],
    ['pagamentos', 'public.manual_payments'],
    ['packs', 'public.client_packs'],
    ['pilates_mensalidades', 'public.pilates_plans'],
    ['pilates_lugares_fixos', 'public.class_memberships'],
    ['pilates_inscricoes', 'public.class_enrollments'],
    ['pilates_reposicoes', 'public.credit_ledger'],
    ['pilates_lista_espera', 'public.waitlist_entries'],
    ['lista_espera_consultas', 'public.booking_waitlist'],
    ['consentimentos', 'public.client_consents'],
    ['mensagens', 'public.message_outbox'],
    ['seguros', 'public.client_insurances'],
    ['credenciais', 'public.client_credentials'],
    ['pagamentos_online', 'public.online_payments'],
    ['pedidos_de_pagamento', 'public.payment_requests'],
    ['inqueritos', 'public.survey_responses']
  ];
  -- Colunas que nunca saem (técnicas, secretas ou notas internas).
  v_drop constant text[] := array[
    'client_id', 'internal_note', 'reply_code', 'unsub_code', 'code', 'provider', 'provider_ref', 'error',
    'body', 'attempts', 'next_attempt_at', 'claimed_at', 'user_id', 'import_id', 'merged_into', 'merged_at',
    'agenda_note', 'staff_id', 'created_by', 'updated_by', 'voided_by', 'recorded_by'
  ];
  v_out  jsonb;
  v_rows jsonb;
  i      int;
begin
  if not rls.has_permission('clients.export') then
    raise exception 'Sem permissão para exportar dados de clientes' using errcode = 'insufficient_privilege';
  end if;
  select to_jsonb(c) - v_drop into v_out from public.clients c where c.id = p_client;
  if v_out is null then
    raise exception 'Cliente não encontrado' using errcode = 'P0002';
  end if;
  v_out := jsonb_build_object(
    'gerado_em', now(),
    'nota', 'Dados guardados pela Rclinic na plataforma de marcações e gestão. A ficha clínica não está incluída: '
            || 'é entregue à parte pelo profissional que acompanha.',
    'ficha', v_out);

  for i in 1 .. array_length(v_sections, 1) loop
    execute format(
      'select coalesce(jsonb_agg(to_jsonb(t) - $2 order by t.created_at), ''[]''::jsonb) from %s t where t.client_id = $1',
      v_sections[i][2])
      into v_rows using p_client, v_drop;
    v_out := v_out || jsonb_build_object(v_sections[i][1], v_rows);
  end loop;

  -- Faturas-recibo dos pagamentos (número e data; o PDF está no programa de faturação).
  select coalesce(jsonb_agg(jsonb_build_object('pagamento', i2.payment_id, 'numero', i2.number,
                                               'data', i2.issued_on, 'nif', i2.nif) order by i2.issued_on), '[]')
    into v_rows
    from public.payment_invoices i2
    join public.manual_payments p on p.id = i2.payment_id
   where p.client_id = p_client and i2.voided_at is null;
  v_out := v_out || jsonb_build_object('faturas', v_rows);

  perform audit.record_view('public', 'client_data_export', p_client::text);
  return v_out;
end;
$$;

comment on function public.client_data_export(uuid) is
  'Exportar os dados de um cliente (acesso/portabilidade). Só clients.export; sem ficha clínica nem notas internas.';
revoke all on function public.client_data_export(uuid) from public, anon;
grant execute on function public.client_data_export(uuid) to authenticated;
