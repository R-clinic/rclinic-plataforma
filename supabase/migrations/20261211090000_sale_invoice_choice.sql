-- Caixa da agenda: a escolha "Emitir fatura-recibo agora" / "Só registar o pagamento" é
-- sempre respeitada. Antes, com a emissão automática ligada, "só registar" também ia para a
-- fila, e "emitir" usava o NIF da ficha em vez do escolhido na janela.

create or replace function private.invoice_auto_enqueue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nif text;
  v_job public.invoice_jobs;
begin
  -- Pagamentos da venda rápida: quem regista escolhe "emitir agora" ou "só registar".
  if current_setting('rclinic.sale_checkout', true) = 'on' then
    return null;
  end if;
  if not exists (select 1 from public.invoicing_settings s where s.moloni_enabled and s.auto_issue) then
    return null;
  end if;
  v_nif := private.client_invoice_nif(new.client_id);
  select * into v_job from public.invoice_jobs j
   where j.client_id = new.client_id and j.source = 'auto' and j.status = 'queued'
     and j.xact = txid_current() and j.nif is not distinct from v_nif
   order by j.created_at desc limit 1
   for update;
  if v_job.id is not null and private.invoice_final_consumer_ok(v_nif, v_job.total_cents + new.amount_cents) then
    update public.invoice_jobs set total_cents = total_cents + new.amount_cents where id = v_job.id;
    insert into public.invoice_job_payments (job_id, payment_id) values (v_job.id, new.id);
    return null;
  end if;
  if not private.invoice_final_consumer_ok(v_nif, new.amount_cents) then
    return null;
  end if;
  insert into public.invoice_jobs (client_id, nif, total_cents, source)
  values (new.client_id, v_nif, new.amount_cents, 'auto')
  returning * into v_job;
  insert into public.invoice_job_payments (job_id, payment_id) values (v_job.id, new.id);
  return null;
end;
$$;

create or replace function public.sale_checkout(p_client uuid, p_lines jsonb, p_method text,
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

  -- A venda decide sozinha se pede a fatura (a emissão automática não entra aqui).
  perform set_config('rclinic.sale_checkout', 'on', true);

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

  perform set_config('rclinic.sale_checkout', '', true);
  -- "Emitir fatura-recibo agora": um só pedido para a venda toda, com o NIF escolhido.
  -- "Só registar o pagamento": nada vai para a fila (fica "Por faturar").
  if p_invoice and cardinality(v_payments) > 0 then
    v_job := public.invoice_request(v_payments, p_nif);
  end if;

  return jsonb_build_object('payments', to_jsonb(v_payments), 'packs', to_jsonb(v_packs),
                            'appointments', to_jsonb(v_appts), 'job', v_job);
end;
$$;
