-- Site: «Ligamos-lhe» (pedido de contacto). Quem não quer marcar online deixa o nome, o telemóvel
-- e a melhor altura; o pedido aparece à receção no ecrã «Hoje». Nada de texto livre (para não
-- chegarem dados de saúde) e os dados pessoais apagam-se sozinhos (dúvida 41).

create table public.callback_requests (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  name          text check (length(btrim(name)) between 2 and 80),
  phone_e164    text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  preferred     text not null default 'any' check (preferred in ('morning', 'afternoon', 'any')),
  discipline_id text references public.disciplines(id),
  consent_at    timestamptz not null,
  status        text not null default 'open' check (status in ('open', 'done', 'discarded')),
  outcome       text check (outcome in ('called', 'booked', 'no_answer', 'discarded')),
  attempts      smallint not null default 0,
  closed_at     timestamptz,
  closed_by     uuid references public.staff_members(id),
  erased_at     timestamptz,
  check ((status = 'open') = (closed_at is null)),
  check (erased_at is not null or (name is not null and phone_e164 is not null))
);
comment on table public.callback_requests is
  'Pedidos «Ligamos-lhe» do site. Sem texto livre. Nome/telemóvel apagados 30 dias depois de fechados (ou 60 em aberto).';
create index callback_requests_open on public.callback_requests (created_at) where status = 'open';
create index callback_requests_phone on public.callback_requests (phone_e164, created_at);
alter table public.callback_requests enable row level security;
-- Ninguém lê nem escreve a tabela diretamente: tudo pelas funções abaixo.
select audit.track('public.callback_requests');

-- Visitante: deixa o pedido. Recusa se já houver um em aberto com este telemóvel nas últimas
-- 24 h (hint callback_duplicate) ou se houver demasiados pedidos hoje (hint callback_busy).
create function public.site_callback_request(p_name text, p_phone text, p_preferred text, p_slug text, p_consent boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_disc text;
begin
  if p_consent is not true then
    raise exception 'sem autorização' using errcode = 'check_violation', hint = 'callback_consent';
  end if;
  if exists (select 1 from public.callback_requests
              where phone_e164 = p_phone and status = 'open'
                and created_at > now() - interval '24 hours') then
    raise exception 'pedido repetido' using errcode = 'check_violation', hint = 'callback_duplicate';
  end if;
  if (select count(*) from public.callback_requests where created_at > now() - interval '24 hours') >= 60 then
    raise exception 'demasiados pedidos' using errcode = 'check_violation', hint = 'callback_busy';
  end if;
  select id into v_disc from public.disciplines where site_slug = p_slug and is_active;
  insert into public.callback_requests (name, phone_e164, preferred, discipline_id, consent_at)
  values (btrim(regexp_replace(p_name, '\s+', ' ', 'g')), p_phone, coalesce(p_preferred, 'any'), v_disc, now());
end;
$$;
revoke all on function public.site_callback_request(text, text, text, text, boolean) from public;
grant execute on function public.site_callback_request(text, text, text, text, boolean) to anon, authenticated, service_role;

-- Receção (agenda.manage): pedidos em aberto, mais antigos primeiro.
create function public.callback_requests_open()
returns table (id uuid, created_at timestamptz, name text, phone_e164 text, preferred text,
               discipline text, attempts smallint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.created_at, r.name, r.phone_e164, r.preferred, d.name, r.attempts
    from public.callback_requests r
    left join public.disciplines d on d.id = r.discipline_id
   where rls.has_permission('agenda.manage') and r.status = 'open'
   order by r.created_at;
$$;
revoke all on function public.callback_requests_open() from public, anon;
grant execute on function public.callback_requests_open() to authenticated;

-- «Liguei» / «Marcou» fecham; «Não atendeu» conta uma tentativa e fica; «Descartar» fecha.
create function public.callback_request_set(p_id uuid, p_outcome text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not rls.has_permission('agenda.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  if p_outcome not in ('called', 'booked', 'no_answer', 'discarded') then
    raise exception 'resultado inválido' using errcode = 'check_violation';
  end if;
  update public.callback_requests
     set attempts = attempts + case when p_outcome = 'discarded' then 0 else 1 end,
         outcome = p_outcome,
         status = case p_outcome when 'no_answer' then 'open'
                                 when 'discarded' then 'discarded' else 'done' end,
         closed_at = case when p_outcome = 'no_answer' then null else now() end,
         closed_by = case when p_outcome = 'no_answer' then null else rls.current_staff_id() end
   where id = p_id and status = 'open';
  if not found then
    raise exception 'pedido já tratado' using errcode = 'no_data_found';
  end if;
end;
$$;
revoke all on function public.callback_request_set(uuid, text) from public, anon;
grant execute on function public.callback_request_set(uuid, text) to authenticated;

-- Apagar os dados pessoais: 30 dias depois de fechado, ou 60 dias em aberto (fecha como descartado).
create function private.callback_requests_cleanup()
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.callback_requests
     set status = 'discarded', outcome = coalesce(outcome, 'discarded'), closed_at = now()
   where status = 'open' and created_at < now() - interval '60 days';
  update public.callback_requests
     set name = null, phone_e164 = null, erased_at = now()
   where erased_at is null and status <> 'open' and closed_at < now() - interval '30 days';
$$;
revoke all on function private.callback_requests_cleanup() from public, anon, authenticated;
select cron.schedule('pedidos-contacto', '23 3 * * *', 'select private.callback_requests_cleanup()');
