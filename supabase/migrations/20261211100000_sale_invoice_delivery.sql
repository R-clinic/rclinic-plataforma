-- Caixa da agenda, mais simples (pedido do Rodrigo):
--  * a fatura leva sempre o NIF da ficha; sem NIF na ficha, sai a consumidor final;
--  * escolhe-se se a fatura é impressa na receção ou enviada por email ao cliente
--    (invoice_jobs.delivery; vazio = segue a definição "enviar por email" da faturação).

alter table public.invoice_jobs
  add column delivery text check (delivery in ('print', 'email'));
comment on column public.invoice_jobs.delivery is
  'print = imprime-se na receção (não vai por email); email = envia-se ao cliente; null = segue invoicing_settings.send_email.';

create or replace function public.invoice_jobs_claim(p_limit integer default 10, p_job uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  -- Reservas antigas (servidor caiu a meio): voltam à fila. Ao repetir, a app procura
  -- primeiro a fatura pela referência, para não emitir duas vezes.
  update public.invoice_jobs set status = 'queued'
   where status = 'processing' and updated_at < now() - interval '15 minutes';

  update public.invoice_jobs j set status = 'cancelled',
         cancel_reason = 'Pagamento anulado ou já faturado.'
   where j.status = 'queued'
     and exists (select 1 from public.invoice_job_payments jp
                   join public.manual_payments p on p.id = jp.payment_id
                  where jp.job_id = j.id
                    and (p.voided_at is not null or exists (
                          select 1 from public.payment_invoices i
                           where i.payment_id = p.id and i.voided_at is null)));
  update public.invoice_job_payments jp set active = false
    from public.invoice_jobs j where jp.job_id = j.id and j.status = 'cancelled' and jp.active;

  with picked as (
    select j.id from public.invoice_jobs j
     where j.status = 'queued' and j.next_attempt_at <= now()
       and (p_job is null or j.id = p_job)
     order by j.next_attempt_at
     limit greatest(1, least(coalesce(p_limit, 10), 50))
     for update skip locked
  ), upd as (
    update public.invoice_jobs j set status = 'processing', attempts = j.attempts + 1
      from picked where j.id = picked.id
    returning j.id
  )
  select array_agg(upd.id) into v_ids from upd;

  if v_ids is null then
    return jsonb_build_object('settings', null, 'jobs', '[]'::jsonb);
  end if;

  return jsonb_build_object(
    'settings', (select to_jsonb(s) - 'id' - 'updated_at' from public.invoicing_settings s),
    'jobs', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', j.id, 'attempts', j.attempts, 'nif', j.nif, 'total_cents', j.total_cents,
        'delivery', j.delivery,
        'client', jsonb_build_object(
          'name', coalesce(nullif(btrim(c.billing_name), ''), c.full_name),
          'address', nullif(btrim(coalesce(c.billing_address, '')), ''),
          'postal_code', nullif(btrim(coalesce(c.postal_code, '')), ''),
          'city', nullif(btrim(coalesce(c.city, '')), ''),
          'email', c.email),
        'lines', (
          select jsonb_agg(jsonb_build_object(
            'payment_id', p.id, 'kind', p.kind, 'amount_cents', p.amount_cents,
            'method', p.method, 'paid_on', p.paid_on, 'period_month', p.period_month,
            'description', case p.kind
              when 'appointment' then (select sv.name from public.appointments a
                                         join public.services sv on sv.id = a.service_id
                                        where a.id = p.appointment_id)
              when 'pack' then (select cp.name from public.client_packs cp where cp.id = p.client_pack_id)
              when 'other' then p.note
              else p.item_name end) order by p.paid_on, p.created_at)
            from public.invoice_job_payments jp
            join public.manual_payments p on p.id = jp.payment_id
           where jp.job_id = j.id and jp.active))
        order by j.next_attempt_at)
        from public.invoice_jobs j
        join public.clients c on c.id = j.client_id
       where j.id = any (v_ids)), '[]'::jsonb));
end;
$$;

create or replace function public.sale_context(p_client uuid, p_appt uuid)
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
    -- NIF válido da ficha (vai na fatura; sem ele, consumidor final) e se há email
    -- (o endereço não sai daqui: só quem vê contactos o vê).
    'client', jsonb_build_object('id', c.id, 'name', c.full_name, 'nif', c.nif,
                                 'invoice_nif', private.client_invoice_nif(c.id),
                                 'has_email', nullif(btrim(coalesce(c.email, '')), '') is not null),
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

-- O último argumento passa a ser a entrega (era o NIF, que agora vem da ficha).
drop function public.sale_checkout(uuid, jsonb, text, date, boolean, text);
create function public.sale_checkout(p_client uuid, p_lines jsonb, p_method text,
                                     p_paid_on date, p_invoice boolean, p_delivery text)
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
  if p_invoice and (p_delivery is null or p_delivery not in ('print', 'email')) then
    perform private.billing_error('sale_delivery', 'Escolhe se a fatura é impressa ou enviada por email.');
  end if;
  if p_invoice and p_delivery = 'email' and not exists (
       select 1 from public.clients c where c.id = p_client and nullif(btrim(coalesce(c.email, '')), '') is not null) then
    perform private.billing_error('sale_no_email', 'O cliente não tem email na ficha: escolhe imprimir.');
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
  -- "Emitir fatura-recibo agora": um só pedido para a venda toda, com o NIF da ficha
  -- (sem NIF = consumidor final), impressa na receção ou enviada por email.
  -- "Só registar o pagamento": nada vai para a fila (fica "Por faturar").
  if p_invoice and cardinality(v_payments) > 0 then
    v_job := public.invoice_request(v_payments, private.client_invoice_nif(p_client));
    update public.invoice_jobs set delivery = p_delivery where id = v_job;
  end if;

  return jsonb_build_object('payments', to_jsonb(v_payments), 'packs', to_jsonb(v_packs),
                            'appointments', to_jsonb(v_appts), 'job', v_job);
end;
$$;
revoke all on function public.sale_checkout(uuid, jsonb, text, date, boolean, text) from public, anon;
grant execute on function public.sale_checkout(uuid, jsonb, text, date, boolean, text) to authenticated;
