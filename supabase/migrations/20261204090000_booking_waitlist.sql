-- =============================================================================
-- Agenda: estado do lembrete na janela da marcação + lista de espera das consultas.
--
--  * appointment_reminders(ids): estado do lembrete (SMS/email) das marcações que a
--    pessoa pode ver na agenda. A fila de mensagens continua fechada a quem não tem
--    `messages.manage`; esta função só devolve canal, estado e hora de envio.
--  * Lista de espera das consultas (`booking_waitlist`): cliente, especialidade e/ou
--    serviço, profissionais preferidos (vazio = qualquer um), urgência (4 níveis com
--    prazos editáveis), nota, "lembrar-me em" e estado (em espera / marcada / retirada).
--    A agenda sugere quem chamar quando há uma vaga; marcar a partir da lista fecha a
--    entrada com a marcação. Nada se apaga.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Estado dos lembretes
-- -----------------------------------------------------------------------------
create function public.appointment_reminders(p_ids uuid[])
returns table (appointment_id uuid, channel public.message_channel,
               status public.message_status, sent_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.appointment_id, m.channel, m.status, m.sent_at
    from public.message_outbox m
    join public.appointments a on a.id = m.appointment_id
   where m.appointment_id = any (p_ids)
     and m.kind = 'reminder'
     and (rls.has_permission('agenda.view_all')
          or (rls.has_permission('agenda.view_own') and a.staff_id = rls.current_staff_id()));
$$;
comment on function public.appointment_reminders(uuid[]) is
  'Estado do lembrete das marcações visíveis na agenda (canal, estado, hora). Sem texto nem contactos.';
revoke all on function public.appointment_reminders(uuid[]) from public, anon;
grant execute on function public.appointment_reminders(uuid[]) to authenticated;

-- -----------------------------------------------------------------------------
-- Lista de espera das consultas
-- -----------------------------------------------------------------------------
create type public.waitlist_urgency as enum ('very_urgent', 'urgent', 'normal', 'low');
create type public.booking_waitlist_status as enum ('open', 'booked', 'removed');

-- Prazos por urgência (dias à espera até a lista avisar). Pouco urgente: sem prazo por omissão.
create table public.booking_waitlist_settings (
  id               boolean primary key default true check (id),
  very_urgent_days smallint not null default 2 check (very_urgent_days between 1 and 365),
  urgent_days      smallint not null default 7 check (urgent_days between 1 and 365),
  normal_days      smallint not null default 21 check (normal_days between 1 and 365),
  low_days         smallint check (low_days between 1 and 365),
  updated_at       timestamptz not null default now()
);
comment on table public.booking_waitlist_settings is
  'Prazos da lista de espera das consultas, em dias, por urgência (null = sem prazo).';
insert into public.booking_waitlist_settings default values;

create trigger booking_waitlist_settings_updated_at
  before update on public.booking_waitlist_settings
  for each row execute function private.set_updated_at();

alter table public.booking_waitlist_settings enable row level security;
create policy booking_waitlist_settings_select on public.booking_waitlist_settings
  for select to authenticated using (rls.is_staff());
create policy booking_waitlist_settings_update on public.booking_waitlist_settings
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
revoke all on public.booking_waitlist_settings from anon, authenticated;
grant select, update on public.booking_waitlist_settings to authenticated;
select audit.track('public.booking_waitlist_settings');

create table public.booking_waitlist (
  id             uuid primary key default gen_random_uuid(),
  client_id      uuid not null references public.clients (id),
  discipline_id  text references public.disciplines (id),
  service_id     uuid references public.services (id),
  -- Profissionais preferidos; vazio = qualquer um.
  staff_ids      uuid[] not null default '{}',
  urgency        public.waitlist_urgency not null default 'normal',
  note           text check (length(note) <= 500),
  remind_on      date,
  status         public.booking_waitlist_status not null default 'open',
  appointment_id uuid references public.appointments (id),
  close_reason   text check (length(close_reason) <= 200),
  closed_at      timestamptz,
  closed_by      uuid references public.staff_members (id),
  created_by     uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  check (discipline_id is not null or service_id is not null),
  check (cardinality(staff_ids) <= 20),
  check (status <> 'booked' or appointment_id is not null),
  check (status <> 'removed' or close_reason is not null),
  check ((status = 'open') = (closed_at is null))
);
comment on table public.booking_waitlist is
  'Lista de espera das consultas. A agenda sugere quem chamar quando há vaga; marcar fecha a entrada.';
create index booking_waitlist_open_idx on public.booking_waitlist (urgency, created_at)
  where status = 'open';
create index booking_waitlist_client_idx on public.booking_waitlist (client_id);

-- Regras: especialidade vem do serviço; ao fechar guarda quem e quando; marcada só
-- com uma marcação do mesmo cliente; reabrir limpa o fecho.
create function private.booking_waitlist_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_disc text;
  v_client uuid;
begin
  if new.service_id is not null then
    select discipline_id into v_disc from public.services where id = new.service_id;
    if new.discipline_id is null then
      new.discipline_id := v_disc;
    elsif new.discipline_id is distinct from v_disc then
      raise exception 'O serviço não é desta especialidade.'
        using errcode = 'check_violation', hint = 'waitlist_discipline';
    end if;
  end if;

  if new.status = 'open' then
    new.closed_at := null;
    new.closed_by := null;
    new.close_reason := null;
    new.appointment_id := null;
  elsif tg_op = 'INSERT' then
    new.closed_at := now();
    new.closed_by := rls.current_staff_id();
  elsif old.status is distinct from new.status then
    new.closed_at := now();
    new.closed_by := rls.current_staff_id();
  end if;

  if new.status = 'booked' then
    select client_id into v_client from public.appointments where id = new.appointment_id;
    if v_client is distinct from new.client_id then
      raise exception 'A marcação é de outro cliente.'
        using errcode = 'check_violation', hint = 'waitlist_client';
    end if;
  end if;
  return new;
end;
$$;

create trigger booking_waitlist_rules
  before insert or update on public.booking_waitlist
  for each row execute function private.booking_waitlist_rules();
create trigger booking_waitlist_updated_at
  before update on public.booking_waitlist
  for each row execute function private.set_updated_at();

alter table public.booking_waitlist enable row level security;
create policy booking_waitlist_select on public.booking_waitlist
  for select to authenticated
  using (rls.has_permission('agenda.manage') or rls.has_permission('agenda.manage_own'));
create policy booking_waitlist_insert on public.booking_waitlist
  for insert to authenticated
  with check (rls.has_permission('agenda.manage') or rls.has_permission('agenda.manage_own'));
create policy booking_waitlist_update on public.booking_waitlist
  for update to authenticated
  using (rls.has_permission('agenda.manage') or rls.has_permission('agenda.manage_own'))
  with check (rls.has_permission('agenda.manage') or rls.has_permission('agenda.manage_own'));
-- Sem DELETE: sai da lista como "retirada" (com motivo) ou "marcada".
revoke all on public.booking_waitlist from anon, authenticated;
grant select, insert, update on public.booking_waitlist to authenticated;
select audit.track('public.booking_waitlist');
