-- Venda rápida a partir da agenda (como a "Caixa" do Zappy): numa só janela, pagar a
-- marcação e juntar outros serviços, um pack ou outra coisa; escolher a forma de pagamento
-- (ou deixar em dívida) e pedir logo a fatura-recibo no Moloni.
-- Tudo numa transação: ou fica tudo registado, ou nada.

-- Contexto da venda: cliente (com NIF), marcações por pagar, serviços e packs à venda,
-- dívida e estado da faturação. Só para quem regista pagamentos.
create function public.sale_context(p_client uuid, p_appt uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  c public.clients%rowtype;
  v_today date := private.lisbon_today();
begin
  perform private.require_permission('payments.manage');
  select * into c from public.clients where id = p_client;
  if c.id is null then raise exception 'cliente não encontrado' using errcode = 'no_data_found'; end if;
  return jsonb_build_object(
    'client', jsonb_build_object('id', c.id, 'name', c.full_name, 'nif', c.nif),
    -- Marcações com valor por pagar: até hoje (últimos 180 dias) e a marcação aberta,
    -- mesmo que seja no futuro (pagamento adiantado).
    'due', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'starts_at', x.starts_at, 'status', x.status,
               'service', x.service, 'due_cents', x.due) order by x.starts_at desc)
        from (
          select a.id, a.starts_at, a.status, s.name as service,
                 greatest(coalesce(a.price_cents, 0) - coalesce(a.discount_cents, 0), 0)
                 - coalesce((select sum(p.amount_cents) from public.manual_payments p
                              where p.appointment_id = a.id and p.voided_at is null), 0) as due
            from public.appointments a
            join public.services s on s.id = a.service_id
           where a.client_id = c.id
             and a.client_pack_id is null
             and a.status in ('pending', 'confirmed', 'arrived', 'completed')
             and (a.id = p_appt
                  or (a.starts_at at time zone 'Europe/Lisbon')::date between v_today - 180 and v_today)
          ) x
       where x.due > 0), '[]'::jsonb),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'discipline', d.name, 'price_cents', s.price_cents)
             order by d.sort, d.name, s.name)
        from public.services s
        join public.disciplines d on d.id = s.discipline_id
       where s.is_active), '[]'::jsonb),
    'packs', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'sessions', t.sessions, 'price_cents', t.price_cents)
             order by t.name)
        from public.pack_types t where t.is_active), '[]'::jsonb),
    'debt_cents', private.client_debt(c.id),
    'invoicing', (select jsonb_build_object(
                    'enabled', s.moloni_enabled, 'auto_issue', s.auto_issue,
                    'final_consumer_max_cents', s.final_consumer_max_cents)
                    from public.invoicing_settings s));
end;
$$;
revoke all on function public.sale_context(uuid, uuid) from public, anon;
grant execute on function public.sale_context(uuid, uuid) to authenticated;

-- Registar a venda. Linhas (jsonb, 1 a 20):
--   {"kind":"appointment","appointment_id":…,"amount_cents":…}  pagar uma marcação (até ao que falta)
--   {"kind":"service","service_id":…,"amount_cents":…}          serviço sem marcação ("Outro" com o nome)
--   {"kind":"pack","pack_type_id":…,"amount_cents":…}           vende o pack e paga (até ao preço)
--   {"kind":"other","note":…,"amount_cents":…}                  outra coisa, com descrição
-- p_method: forma de pagamento, ou 'debt' (fica em dívida: só marcações e packs).
-- p_invoice: pedir logo a fatura-recibo no Moloni (com p_nif, ou consumidor final).
create function public.sale_checkout(p_client uuid, p_lines jsonb, p_method text,
                                     p_paid_on date, p_invoice boolean, p_nif text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  l jsonb;
  v_kind text;
  v_amount integer;
  v_due integer;
  v_note text;
  v_appt public.appointments%rowtype;
  v_pack_type public.pack_types%rowtype;
  v_pack uuid;
  v_payment uuid;
  v_payments uuid[] := '{}';
  v_packs uuid[] := '{}';
  v_appts uuid[] := '{}';
  v_job uuid;
  v_paid_on date := coalesce(p_paid_on, private.lisbon_today());
begin
  perform private.require_permission('payments.manage');
  if not exists (select 1 from public.clients where id = p_client) then
    raise exception 'cliente não encontrado' using errcode = 'no_data_found';
  end if;
  if p_method is null or p_method not in ('cash', 'mbway', 'card', 'transfer', 'other', 'debt') then
    perform private.billing_error('sale_method', 'Escolhe a forma de pagamento.');
  end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) not between 1 and 20 then
    perform private.billing_error('sale_lines', 'Junta pelo menos uma linha (máximo 20).');
  end if;
  if v_paid_on > private.lisbon_today() or v_paid_on < private.lisbon_today() - 366 then
    perform private.billing_error('sale_date', 'Data do pagamento inválida.');
  end if;

  for l in select * from jsonb_array_elements(p_lines) loop
    v_kind := l ->> 'kind';
    v_amount := nullif(l ->> 'amount_cents', '')::integer;
    v_note := null;
    v_pack := null;
    v_appt := null;

    if v_kind = 'appointment' then
      select * into v_appt from public.appointments
       where id = (l ->> 'appointment_id')::uuid and client_id = p_client
       for update;
      if v_appt.id is null or v_appt.status in ('cancelled_on_time', 'cancelled_late', 'no_show') then
        perform private.billing_error('sale_appointment', 'Marcação não encontrada ou cancelada.');
      end if;
      if v_appt.client_pack_id is not null then
        perform private.billing_error('sale_appointment', 'Esta marcação já é paga com um pack.');
      end if;
      if v_appt.id = any(v_appts) then
        perform private.billing_error('sale_lines', 'A mesma marcação está duas vezes.');
      end if;
      v_appts := v_appts || v_appt.id;
      v_due := greatest(coalesce(v_appt.price_cents, 0) - coalesce(v_appt.discount_cents, 0), 0)
               - coalesce((select sum(p.amount_cents) from public.manual_payments p
                            where p.appointment_id = v_appt.id and p.voided_at is null), 0);
      if p_method = 'debt' then continue; end if;
      if v_amount is null or v_amount < 1 or v_amount > v_due then
        perform private.billing_error('sale_amount', 'O valor não pode passar o que falta pagar da marcação.');
      end if;
    elsif v_kind = 'pack' then
      select * into v_pack_type from public.pack_types
       where id = (l ->> 'pack_type_id')::uuid and is_active;
      if v_pack_type.id is null then
        perform private.billing_error('pack_inactive', 'Este pack não está disponível.');
      end if;
      v_pack := public.pack_sell(p_client, v_pack_type.id, null);
      v_packs := v_packs || v_pack;
      if p_method = 'debt' or v_pack_type.price_cents = 0 then continue; end if;
      if v_amount is null or v_amount < 1 or v_amount > v_pack_type.price_cents then
        perform private.billing_error('sale_amount', 'O valor não pode passar o preço do pack.');
      end if;
    elsif v_kind in ('service', 'other') then
      if p_method = 'debt' then
        perform private.billing_error('sale_debt', 'Só marcações e packs podem ficar em dívida.');
      end if;
      if v_kind = 'service' then
        select s.name into v_note from public.services s where s.id = (l ->> 'service_id')::uuid;
        if v_note is null then
          perform private.billing_error('sale_lines', 'Serviço não encontrado.');
        end if;
      else
        v_note := btrim(coalesce(l ->> 'note', ''));
        if length(v_note) not between 3 and 200 then
          perform private.billing_error('sale_note', 'Escreve a que se refere o pagamento.');
        end if;
      end if;
      if v_amount is null or v_amount < 1 then
        perform private.billing_error('sale_amount', 'Valor em euros (ex.: 40,00).');
      end if;
    else
      perform private.billing_error('sale_lines', 'Linha da venda inválida.');
    end if;

    if v_amount > 1000000 then
      perform private.billing_error('sale_amount', 'Valor demasiado alto.');
    end if;
    insert into public.manual_payments (client_id, kind, appointment_id, client_pack_id,
                                        amount_cents, method, paid_on, note)
    values (p_client,
            (case v_kind when 'appointment' then 'appointment' when 'pack' then 'pack' else 'other' end)::public.payment_kind,
            v_appt.id, v_pack, v_amount, p_method::public.payment_method, v_paid_on, v_note)
    returning id into v_payment;
    v_payments := v_payments || v_payment;
  end loop;

  if p_invoice and cardinality(v_payments) > 0 then
    -- Com a emissão automática ligada, os pagamentos já foram para a fila (trigger).
    select j.job_id into v_job from public.invoice_job_payments j
     where j.payment_id = any(v_payments) and j.active limit 1;
    if v_job is null then
      v_job := public.invoice_request(v_payments, p_nif);
    end if;
  end if;

  return jsonb_build_object('payments', to_jsonb(v_payments), 'packs', to_jsonb(v_packs),
                            'appointments', to_jsonb(v_appts), 'job', v_job);
end;
$$;
revoke all on function public.sale_checkout(uuid, jsonb, text, date, boolean, text) from public, anon;
grant execute on function public.sale_checkout(uuid, jsonb, text, date, boolean, text) to authenticated;
