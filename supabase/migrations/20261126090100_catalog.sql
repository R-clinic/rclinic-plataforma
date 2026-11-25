-- =============================================================================
-- Fase 1 — Catálogo: especialidades, salas, serviços, horários
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Especialidades
-- -----------------------------------------------------------------------------
create table public.disciplines (
  id          text primary key check (id ~ '^[a-z_]{2,30}$'),
  name        text not null unique,
  short_label text not null check (length(short_label) between 2 and 6),
  sort        smallint not null default 0,
  is_active   boolean not null default true
);
comment on table public.disciplines is 'Especialidades. short_label aparece como etiqueta na agenda (FISIO, PIL…).';

insert into public.disciplines (id, name, short_label, sort) values
  ('physio',     'Fisioterapia',    'FISIO', 1),
  ('pilates',    'Pilates',         'PIL',   2),
  ('speech',     'Terapia da fala', 'FALA',  3),
  ('psychology', 'Psicologia',      'PSI',   4),
  ('nutrition',  'Nutrição',        'NUTRI', 5);

create table public.staff_disciplines (
  staff_id      uuid not null references public.staff_members (id) on delete cascade,
  discipline_id text not null references public.disciplines (id),
  primary key (staff_id, discipline_id)
);

-- -----------------------------------------------------------------------------
-- Salas e recursos
-- -----------------------------------------------------------------------------
create type public.resource_type as enum ('treatment_room', 'studio', 'gym', 'sauna', 'other');

create table public.resources (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique check (length(btrim(name)) between 1 and 60),
  type        public.resource_type not null,
  capacity    smallint not null default 1 check (capacity between 1 and 50),
  auto_assign boolean not null default true,
  is_active   boolean not null default true,
  sort        smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on column public.resources.capacity is 'Pessoas em simultâneo (gabinete = 1, ginásio = 4, sauna = 3…).';
comment on column public.resources.auto_assign is 'false = nunca escolhida automaticamente (só à mão).';

create trigger resources_updated_at
  before update on public.resources
  for each row execute function private.set_updated_at();

-- Salas reais da Rclinic (editáveis depois no ecrã de definições).
insert into public.resources (name, type, capacity, sort) values
  ('Gabinete 1', 'treatment_room', 1, 1),
  ('Gabinete 2', 'treatment_room', 1, 2),
  ('Gabinete 3', 'treatment_room', 1, 3),
  ('Gabinete 4', 'treatment_room', 1, 4),
  ('Gabinete 5', 'treatment_room', 1, 5),
  ('Gabinete 6', 'treatment_room', 1, 6),
  ('Estúdio A',  'studio',         5, 7),
  ('Estúdio B',  'studio',         8, 8),
  ('Ginásio',    'gym',            4, 9),
  ('Sauna',      'sauna',          3, 10);

-- -----------------------------------------------------------------------------
-- Serviços
-- -----------------------------------------------------------------------------
create type public.online_booking as enum ('staff_only', 'existing_clients', 'everyone');

create table public.services (
  id                    uuid primary key default gen_random_uuid(),
  discipline_id         text not null references public.disciplines (id),
  name                  text not null check (length(btrim(name)) between 2 and 100),
  duration_min          smallint not null check (duration_min between 5 and 480),
  buffer_min            smallint not null default 0 check (buffer_min between 0 and 120),
  price_cents           integer not null default 0 check (price_cents >= 0),
  max_parallel          smallint not null default 1 check (max_parallel between 1 and 10),
  online_booking        public.online_booking not null default 'staff_only',
  requires_confirmation boolean not null default false,
  is_active             boolean not null default true,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  unique (discipline_id, name)
);
comment on column public.services.duration_min is 'Duração já com registos e limpeza.';
comment on column public.services.buffer_min is 'Intervalo extra depois da sessão (0 por omissão).';
comment on column public.services.max_parallel is 'Quantos utentes o profissional pode ter ao mesmo tempo neste serviço (1 = exclusivo).';

create trigger services_updated_at
  before update on public.services
  for each row execute function private.set_updated_at();

-- Em que salas cada serviço pode ser feito (sem linhas = não precisa de sala).
create table public.service_resources (
  service_id  uuid not null references public.services (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  primary key (service_id, resource_id)
);

-- Que profissionais fazem cada serviço.
create table public.staff_services (
  staff_id   uuid not null references public.staff_members (id) on delete cascade,
  service_id uuid not null references public.services (id) on delete cascade,
  primary key (staff_id, service_id)
);

-- Gabinete fixo (rank 1) ou lista de preferência.
create table public.staff_resource_preferences (
  staff_id    uuid not null references public.staff_members (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  rank        smallint not null check (rank between 1 and 20),
  primary key (staff_id, resource_id),
  unique (staff_id, rank)
);

-- -----------------------------------------------------------------------------
-- Horários
-- -----------------------------------------------------------------------------
create table public.working_hours (
  id         uuid primary key default gen_random_uuid(),
  staff_id   uuid not null references public.staff_members (id) on delete cascade,
  weekday    smallint not null check (weekday between 1 and 7), -- 1 = segunda … 7 = domingo
  start_time time not null,
  end_time   time not null,
  check (start_time < end_time)
);
comment on table public.working_hours is 'Horário semanal de cada profissional (hora de Lisboa).';
create index working_hours_staff_idx on public.working_hours (staff_id, weekday);

create table public.clinic_closures (
  day    date primary key,
  reason text not null check (length(btrim(reason)) between 2 and 120)
);
comment on table public.clinic_closures is 'Feriados e dias em que a clínica está fechada.';

-- -----------------------------------------------------------------------------
-- RLS: a equipa vê o catálogo; só quem gere altera.
-- -----------------------------------------------------------------------------
alter table public.disciplines enable row level security;
alter table public.staff_disciplines enable row level security;
alter table public.resources enable row level security;
alter table public.services enable row level security;
alter table public.service_resources enable row level security;
alter table public.staff_services enable row level security;
alter table public.staff_resource_preferences enable row level security;
alter table public.working_hours enable row level security;
alter table public.clinic_closures enable row level security;

do $$
declare
  t record;
begin
  for t in
    select * from (values
      ('disciplines',                'catalog.manage'),
      ('resources',                  'catalog.manage'),
      ('services',                   'catalog.manage'),
      ('service_resources',          'catalog.manage'),
      ('clinic_closures',            'catalog.manage'),
      ('staff_disciplines',          'staff.manage'),
      ('staff_services',             'staff.manage'),
      ('staff_resource_preferences', 'staff.manage'),
      ('working_hours',              'staff.manage')
    ) as v (tbl, perm)
  loop
    execute format(
      'create policy %1$s_select on public.%1$I for select to authenticated using (rls.is_staff())',
      t.tbl);
    execute format(
      'create policy %1$s_write on public.%1$I for all to authenticated '
      'using (rls.has_permission(%2$L)) with check (rls.has_permission(%2$L))',
      t.tbl, t.perm);
    execute format('select audit.track(%L)', 'public.' || t.tbl);
  end loop;
end;
$$;
