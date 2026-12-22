-- =============================================================================
-- Agenda pessoal no calendário do telemóvel (melhoria n.º 8)
-- =============================================================================
-- Cada pessoa da equipa pode ligar um link de subscrição (iCal) para ver no Google Calendar,
-- Apple Calendar ou Outlook as horas em que está ocupada. Só aparece «Ocupado» com o início e
-- o fim: nunca o nome do cliente, o serviço, a sala ou notas (o link não tem sessão e os
-- calendários guardam cópias). Conta: marcações não canceladas, aulas de Pilates que dá e
-- bloqueios de tempo, de 30 dias para trás a 180 dias para a frente.
-- O link leva um código aleatório; «Criar link novo» troca-o (o antigo deixa de funcionar) e
-- «Desligar» apaga-o. O código não é um dado de negócio: pode apagar-se.

create table private.calendar_feeds (
  staff_id     uuid primary key references public.staff_members (id) on delete cascade,
  token        text not null unique check (token ~ '^[0-9a-f]{32}$'),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz
);
comment on table private.calendar_feeds is
  'Link pessoal do calendário (iCal) de cada pessoa da equipa: só horas ocupadas.';
alter table private.calendar_feeds enable row level security;

-- O meu link: devolve o código (cria-o se não existir; p_reset = criar outro).
create function public.calendar_feed_token(p_reset boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid := rls.current_staff_id();
  v_row   private.calendar_feeds%rowtype;
begin
  if v_staff is null then
    raise exception 'Só para a equipa.' using errcode = '42501';
  end if;
  if p_reset then
    delete from private.calendar_feeds where staff_id = v_staff;
  end if;
  insert into private.calendar_feeds (staff_id, token)
  values (v_staff, encode(extensions.gen_random_bytes(16), 'hex'))
  on conflict (staff_id) do nothing;
  select * into v_row from private.calendar_feeds where staff_id = v_staff;
  return jsonb_build_object('token', v_row.token, 'created_at', v_row.created_at,
                            'last_used_at', v_row.last_used_at);
end;
$$;
revoke all on function public.calendar_feed_token(boolean) from public, anon;
grant execute on function public.calendar_feed_token(boolean) to authenticated;

-- Já tenho link? (sem o criar)
create function public.calendar_feed_status()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when rls.current_staff_id() is null then null else
    coalesce((select jsonb_build_object('token', f.token, 'created_at', f.created_at,
                                        'last_used_at', f.last_used_at)
                from private.calendar_feeds f where f.staff_id = rls.current_staff_id()),
             '{}'::jsonb) end;
$$;
revoke all on function public.calendar_feed_status() from public, anon;
grant execute on function public.calendar_feed_status() to authenticated;

create function public.calendar_feed_off()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.calendar_feeds where staff_id = rls.current_staff_id();
$$;
revoke all on function public.calendar_feed_off() from public, anon;
grant execute on function public.calendar_feed_off() to authenticated;

-- O que o link mostra (sem sessão): só ids e horas da própria pessoa. Link inválido → P0002.
create function public.calendar_feed(p_token text)
returns table (id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff uuid;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{32}$' then
    raise exception 'Link inválido.' using errcode = 'P0002';
  end if;
  update private.calendar_feeds f set last_used_at = now()
    from public.staff_members s
   where f.token = p_token and s.id = f.staff_id and s.is_active
  returning f.staff_id into v_staff;
  if v_staff is null then
    -- Código errado, link trocado/desligado ou pessoa inativa.
    raise exception 'Link inválido.' using errcode = 'P0002';
  end if;
  return query
    select a.id, a.starts_at, a.ends_at
      from public.appointments a
     where a.staff_id = v_staff
       and a.status not in ('cancelled_on_time', 'cancelled_late')
       and a.starts_at > now() - interval '30 days' and a.starts_at < now() + interval '180 days'
    union all
    select cs.id, cs.starts_at, cs.ends_at
      from public.class_sessions cs
     where cs.staff_id = v_staff and cs.status = 'scheduled'
       and cs.starts_at > now() - interval '30 days' and cs.starts_at < now() + interval '180 days'
    union all
    select b.id, lower(b.period), upper(b.period)
      from public.agenda_blocks b
     where b.staff_id = v_staff
       and lower(b.period) > now() - interval '30 days' and lower(b.period) < now() + interval '180 days'
     order by 2;
end;
$$;
revoke all on function public.calendar_feed(text) from public;
grant execute on function public.calendar_feed(text) to anon, authenticated;
