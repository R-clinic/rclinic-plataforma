-- =============================================================================
-- Bloquear tempo na agenda (reunião, tempo pessoal, almoço, formação, outro)
--
-- Regras (pedido do Rodrigo, 2026-12-16):
--   * Um bloqueio ocupa o profissional: as marcações online nunca o usam e a
--     equipa só marca por cima depois de confirmar ("marcar na mesma?",
--     allow_overlap), como numa sobreposição.
--   * Um bloqueio pode ficar por cima de marcações que já existem (não as mexe).
--   * Na agenda todos veem o tipo (bloco cinzento); a nota só a vê o próprio e
--     o administrador (staff.manage), pela função agenda_block_notes.
--   * Cria/muda/apaga: quem marca para todos (agenda.manage) ou o próprio
--     (agenda.manage_own). Repetir = vários bloqueios com o mesmo series_id.
-- =============================================================================

create table public.agenda_blocks (
  id          uuid primary key default gen_random_uuid(),
  staff_id    uuid not null references public.staff_members (id) on delete cascade,
  period      tstzrange not null check (not isempty(period) and lower(period) is not null and upper(period) is not null),
  kind        text not null check (kind in ('meeting', 'personal', 'lunch', 'training', 'other')),
  note        text check (note is null or length(note) <= 200),
  series_id   uuid,
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- Um bloqueio é de horas (no máximo um dia); dias inteiros são ausências (RH).
  check (upper(period) - lower(period) <= interval '24 hours')
);
comment on table public.agenda_blocks is
  'Tempo bloqueado na agenda de um profissional (reunião, tempo pessoal…). A nota é privada (agenda_block_notes).';

create index agenda_blocks_staff_idx on public.agenda_blocks using gist (staff_id, period);
create index agenda_blocks_series_idx on public.agenda_blocks (series_id) where series_id is not null;

create trigger agenda_blocks_updated_at
  before update on public.agenda_blocks
  for each row execute function private.set_updated_at();

-- Ocupação: tipo novo "block". Ocupa o profissional (limite 1), mas pode ficar
-- por cima de marcações (overlap_ok) e não bloqueia tudo (blocks_all = false):
-- uma marcação da equipa com allow_overlap passa; o portal nunca.
alter table public.occupancy drop constraint occupancy_source_type_check;
alter table public.occupancy add constraint occupancy_source_type_check
  check (source_type in ('appointment', 'time_off', 'class_session', 'block'));

create function private.sync_block_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.period = old.period and new.staff_id = old.staff_id then
    return null;
  end if;

  delete from public.occupancy
   where source_type = 'block'
     and source_id = coalesce(new.id, old.id);

  if tg_op = 'DELETE' then
    return null;
  end if;

  insert into public.occupancy (source_type, source_id, staff_id, period, overlap_ok)
  values ('block', new.id, new.staff_id, new.period, true);
  return null;
end;
$$;

create trigger agenda_blocks_sync_occupancy
  after insert or update or delete on public.agenda_blocks
  for each row execute function private.sync_block_occupancy();

-- Conflito só com bloqueios → dica própria (a app diz "horário bloqueado").
create or replace function private.check_occupancy()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_max         integer;
  v_limit       integer;
  v_blocked     boolean;
  v_capacity    smallint;
  v_only_blocks boolean;
begin
  if not new.is_active then
    return new;
  end if;

  -- Profissional ---------------------------------------------------------------
  if new.staff_id is not null then
    -- Pedidos em simultâneo para o mesmo profissional esperam uns pelos outros.
    perform pg_advisory_xact_lock(hashtextextended('occupancy:staff:' || new.staff_id::text, 0));

    select bool_or(o.blocks_all) or (new.blocks_all and count(*) > 0),
           least(new.staff_limit, coalesce(min(o.staff_limit), new.staff_limit)),
           bool_and(o.source_type = 'block')
      into v_blocked, v_limit, v_only_blocks
      from public.occupancy o
     where o.is_active and o.staff_id = new.staff_id
       and o.id is distinct from new.id and o.period && new.period;

    v_max := private.max_concurrency(new.staff_id, null, new.period, new.id);

    -- Sobreposição forçada pela equipa: só as ausências a impedem.
    if new.overlap_ok then
      select coalesce(bool_or(o.blocks_all), false) into v_blocked
        from public.occupancy o
       where o.is_active and o.staff_id = new.staff_id
         and o.id is distinct from new.id and o.period && new.period;
      v_max := 0;
    end if;

    if coalesce(v_blocked, false) or v_max > v_limit then
      raise exception 'Conflito de agenda: o profissional já está ocupado nesse horário.'
        using errcode = '23P01',
              detail = 'staff_id=' || new.staff_id::text || ' period=' || new.period::text,
              hint = case when coalesce(v_only_blocks, false) and not coalesce(v_blocked, false)
                          then 'conflict_block' else 'conflict_staff' end;
    end if;
  end if;

  -- Sala ---------------------------------------------------------------------
  if new.resource_id is not null then
    perform pg_advisory_xact_lock(hashtextextended('occupancy:resource:' || new.resource_id::text, 0));

    select r.capacity into v_capacity from public.resources r where r.id = new.resource_id;
    new.resource_limit := coalesce(v_capacity, 1);

    select bool_or(o.blocks_all) or (new.blocks_all and count(*) > 0)
      into v_blocked
      from public.occupancy o
     where o.is_active and o.resource_id = new.resource_id
       and o.id is distinct from new.id and o.period && new.period;

    v_max := private.max_concurrency(null, new.resource_id, new.period, new.id);

    if coalesce(v_blocked, false) or v_max > new.resource_limit then
      raise exception 'Conflito de agenda: a sala já está ocupada (ou cheia) nesse horário.'
        using errcode = '23P01',
              detail = 'resource_id=' || new.resource_id::text || ' period=' || new.period::text,
              hint = 'conflict_resource';
    end if;
  end if;

  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- RLS: todos na equipa veem os bloqueios (sem a nota); escreve quem marca.
-- -----------------------------------------------------------------------------
alter table public.agenda_blocks enable row level security;

create policy agenda_blocks_select on public.agenda_blocks
  for select to authenticated using (rls.is_staff());
create policy agenda_blocks_write on public.agenda_blocks
  for all to authenticated
  using (rls.has_permission('agenda.manage')
         or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id()))
  with check (rls.has_permission('agenda.manage')
              or (rls.has_permission('agenda.manage_own') and staff_id = rls.current_staff_id()));

-- A nota não se lê pela tabela (só pela função abaixo).
revoke select on public.agenda_blocks from authenticated;
grant select (id, staff_id, period, kind, series_id, created_by, created_at, updated_at)
  on public.agenda_blocks to authenticated;
grant insert, update, delete on public.agenda_blocks to authenticated;

-- Notas dos bloqueios: só do próprio profissional ou para o administrador.
create function public.agenda_block_notes(p_ids uuid[])
returns table (id uuid, note text)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, b.note
    from public.agenda_blocks b
   where b.id = any (p_ids)
     and b.note is not null
     and rls.is_staff()
     and (b.staff_id = rls.current_staff_id() or rls.has_permission('staff.manage'));
$$;
revoke all on function public.agenda_block_notes(uuid[]) from public, anon;
grant execute on function public.agenda_block_notes(uuid[]) to authenticated;

select audit.track('public.agenda_blocks');
