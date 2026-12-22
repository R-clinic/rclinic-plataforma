-- =============================================================================
-- Lista «Contactar» (pedido do Rodrigo, 2026-12-22): quando um cliente falta
-- («Faltou») ou desmarca tarde, a receção vê um lembrete para lhe ligar ou escrever.
--  * aparece no ecrã «Hoje» e na janela da marcação;
--  * sai quando alguém regista «Liguei», «Mandei mensagem» ou «Remarcou»;
--    «Não atendeu» fica registado mas o cliente continua na lista;
--  * sai sozinho 7 dias depois da marcação (para a lista não crescer sem fim);
--  * nada é enviado ao cliente: quem contacta é a equipa.
-- Só quem marca para todos (`agenda.manage`). Cada registo é só de acrescentar
-- (quem, quando, o quê); não há notas, para não guardar nada de saúde.
-- =============================================================================

create table public.no_show_contacts (
  id             uuid primary key default gen_random_uuid(),
  -- Em cascata só para os testes (as marcações nunca se apagam na app).
  appointment_id uuid not null references public.appointments (id) on delete cascade,
  outcome        text not null check (outcome in ('called', 'messaged', 'rebooked', 'no_answer')),
  created_by     uuid not null references public.staff_members (id),
  created_at     timestamptz not null default now()
);
comment on table public.no_show_contacts is
  'Contactos da receção a quem faltou ou desmarcou tarde (só de acrescentar).';
create index no_show_contacts_appointment_idx on public.no_show_contacts (appointment_id, created_at desc);
alter table public.no_show_contacts enable row level security;
-- Sem políticas: lê-se e escreve-se só pelas funções abaixo (só acrescentam linhas).
select audit.track('public.no_show_contacts');

-- Dias que um cliente fica na lista se ninguém o contactar.
create function private.no_show_contact_days()
returns integer
language sql
immutable
as $$ select 7 $$;

-- Lista «Contactar»: faltas e desmarcações tardias dos últimos 7 dias ainda sem
-- contacto feito (só «Não atendeu» não conta), com as tentativas e a próxima marcação.
create function public.no_show_followups()
returns table (
  appointment_id  uuid,
  client_id       uuid,
  client_name     text,
  starts_at       timestamptz,
  status          public.appointment_status,
  staff_name      text,
  attempts        integer,
  last_attempt_at timestamptz,
  last_attempt_by text,
  next_starts_at  timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select a.id, a.client_id, c.full_name, a.starts_at, a.status, s.display_name,
         coalesce(t.attempts, 0), t.last_at, t.last_by,
         (select min(n.starts_at) from public.appointments n
           where n.client_id = a.client_id and n.starts_at > now()
             and n.status not in ('cancelled_on_time', 'cancelled_late', 'no_show'))
    from public.appointments a
    join public.clients c on c.id = a.client_id
    left join public.staff_members s on s.id = a.staff_id
    left join lateral (
      select count(*)::integer as attempts, max(x.created_at) as last_at,
             (select m.display_name from public.no_show_contacts y
                join public.staff_members m on m.id = y.created_by
               where y.appointment_id = a.id order by y.created_at desc limit 1) as last_by
        from public.no_show_contacts x where x.appointment_id = a.id
    ) t on true
   where rls.has_permission('agenda.manage')
     and a.status in ('no_show', 'cancelled_late')
     and a.starts_at >= now() - make_interval(days => private.no_show_contact_days())
     and a.starts_at < now()
     and c.is_active
     and not exists (select 1 from public.no_show_contacts d
                      where d.appointment_id = a.id and d.outcome <> 'no_answer')
   order by a.starts_at desc
   limit 200;
$$;
comment on function public.no_show_followups() is
  'Lista «Contactar»: quem faltou ou desmarcou tarde nos últimos 7 dias e ainda não foi contactado.';
revoke all on function public.no_show_followups() from public, anon;
grant execute on function public.no_show_followups() to authenticated;

-- Contactos registados de algumas marcações (para a janela da marcação).
create function public.no_show_contact_state(p_ids uuid[])
returns table (
  appointment_id uuid,
  outcome        text,
  created_at     timestamptz,
  created_by     text
)
language sql
stable
security definer
set search_path = ''
as $$
  select x.appointment_id, x.outcome, x.created_at, m.display_name
    from public.no_show_contacts x
    join public.staff_members m on m.id = x.created_by
   where rls.has_permission('agenda.manage')
     and x.appointment_id = any (p_ids[1:200])
   order by x.created_at;
$$;
revoke all on function public.no_show_contact_state(uuid[]) from public, anon;
grant execute on function public.no_show_contact_state(uuid[]) to authenticated;

-- Registar um contacto. Só em faltas e desmarcações tardias.
create function public.no_show_contact_add(p_appointment uuid, p_outcome text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := rls.current_staff_id();
  v_status public.appointment_status;
  v_id uuid;
begin
  if v_me is null or not rls.has_permission('agenda.manage') then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  select a.status into v_status from public.appointments a where a.id = p_appointment;
  if v_status is null then
    raise exception 'marcação inexistente' using errcode = 'no_data_found';
  end if;
  if v_status not in ('no_show', 'cancelled_late') then
    raise exception 'Só se regista o contacto em faltas e desmarcações tardias.'
      using errcode = 'check_violation', hint = 'no_show_contact_status';
  end if;
  insert into public.no_show_contacts (appointment_id, outcome, created_by)
  values (p_appointment, p_outcome, v_me)
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.no_show_contact_add(uuid, text) from public, anon;
grant execute on function public.no_show_contact_add(uuid, text) to authenticated;
