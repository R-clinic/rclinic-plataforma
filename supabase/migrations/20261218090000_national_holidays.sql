-- =============================================================================
-- Feriados nacionais fechados sozinhos na agenda.
-- Os 13 feriados obrigatórios (Código do Trabalho, art. 234.º) entram em
-- clinic_closures para o ano atual e o seguinte. Carnaval e o feriado municipal
-- não são obrigatórios: acrescentam-se à mão em Definições → Encerramentos.
-- Um feriado reaberto à mão não volta a ser fechado (cada ano só é tratado uma vez).
-- =============================================================================

-- Domingo de Páscoa (algoritmo gregoriano "anónimo" / Meeus).
create function private.easter_sunday(p_year int)
returns date
language plpgsql
immutable
set search_path = ''
as $$
declare
  a int := p_year % 19;
  b int := p_year / 100;
  c int := p_year % 100;
  d int := b / 4;
  e int := b % 4;
  f int := (b + 8) / 25;
  g int := (b - f + 1) / 3;
  h int := (19 * a + b - d - g + 15) % 30;
  i int := c / 4;
  k int := c % 4;
  l int := (32 + 2 * e + 2 * i - h - k) % 7;
  m int := (a + 11 * h + 22 * l) / 451;
  mon int := (h + l - 7 * m + 114) / 31;
  dy int := ((h + l - 7 * m + 114) % 31) + 1;
begin
  return make_date(p_year, mon, dy);
end;
$$;
revoke all on function private.easter_sunday(int) from public, anon, authenticated;

-- Feriados nacionais obrigatórios de um ano.
create function public.pt_national_holidays(p_year int)
returns table (day date, name text)
language sql
immutable
security definer
set search_path = ''
as $$
  with e as (select private.easter_sunday(p_year) as easter)
  select v.day, v.name from e, lateral (values
    (make_date(p_year, 1, 1),   'Ano Novo'),
    (e.easter - 2,              'Sexta-feira Santa'),
    (e.easter,                  'Páscoa'),
    (make_date(p_year, 4, 25),  'Dia da Liberdade'),
    (make_date(p_year, 5, 1),   'Dia do Trabalhador'),
    (e.easter + 60,             'Corpo de Deus'),
    (make_date(p_year, 6, 10),  'Dia de Portugal'),
    (make_date(p_year, 8, 15),  'Assunção de Nossa Senhora'),
    (make_date(p_year, 10, 5),  'Implantação da República'),
    (make_date(p_year, 11, 1),  'Dia de Todos os Santos'),
    (make_date(p_year, 12, 1),  'Restauração da Independência'),
    (make_date(p_year, 12, 8),  'Imaculada Conceição'),
    (make_date(p_year, 12, 25), 'Natal')
  ) as v (day, name)
  order by v.day;
$$;
revoke all on function public.pt_national_holidays(int) from public, anon;
grant execute on function public.pt_national_holidays(int) to authenticated;

-- Dia fechado por ser feriado (para a lista mostrar «feriado nacional»).
alter table public.clinic_closures
  add column holiday boolean not null default false;

-- Ligar/desligar (Definições → Encerramentos).
create table public.closure_settings (
  id                      boolean primary key default true check (id),
  auto_national_holidays  boolean not null default true,
  updated_at              timestamptz not null default now()
);
comment on table public.closure_settings is
  'Fechar sozinho nos feriados nacionais (ano atual e seguinte).';
insert into public.closure_settings default values;

create trigger closure_settings_updated_at
  before update on public.closure_settings
  for each row execute function private.set_updated_at();

alter table public.closure_settings enable row level security;
create policy closure_settings_select on public.closure_settings
  for select to authenticated using (rls.is_staff());
create policy closure_settings_update on public.closure_settings
  for update to authenticated
  using (rls.has_permission('catalog.manage'))
  with check (rls.has_permission('catalog.manage'));
revoke all on public.closure_settings from anon, authenticated;
grant select, update on public.closure_settings to authenticated;
select audit.track('public.closure_settings');

-- Anos já tratados (para não voltar a fechar um feriado reaberto à mão).
create table private.holiday_years (
  year     int primary key,
  done_at  timestamptz not null default now()
);
alter table private.holiday_years enable row level security;

-- Fecha os feriados (de hoje em diante) dos anos indicados. Devolve quantos dias fechou.
create function private.close_national_holidays(p_years int[])
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Europe/Lisbon')::date;
  v_n int := 0;
  v_rows int;
  y int;
begin
  foreach y in array p_years loop
    insert into public.clinic_closures (day, reason, holiday)
    select h.day, 'Feriado: ' || h.name, true
      from public.pt_national_holidays(y) h
     where h.day >= v_today
    on conflict (day) do nothing;
    get diagnostics v_rows = row_count;
    v_n := v_n + v_rows;
    insert into private.holiday_years (year) values (y)
    on conflict (year) do nothing;
  end loop;
  return v_n;
end;
$$;
revoke all on function private.close_national_holidays(int[]) from public, anon, authenticated;

-- Tarefa diária: com o interruptor ligado, trata o ano atual e o seguinte (uma vez cada).
create function private.holidays_tick()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int := extract(year from now() at time zone 'Europe/Lisbon')::int;
  v_todo int[];
begin
  if not coalesce((select auto_national_holidays from public.closure_settings), false) then
    return;
  end if;
  select coalesce(array_agg(y), '{}') into v_todo
    from unnest(array[v_year, v_year + 1]) as y
   where not exists (select 1 from private.holiday_years hy where hy.year = y);
  if cardinality(v_todo) > 0 then
    perform private.close_national_holidays(v_todo);
  end if;
end;
$$;
revoke all on function private.holidays_tick() from public, anon, authenticated;

-- «Fechar agora os feriados»: volta a fechar todos os do ano atual e do seguinte
-- (incluindo os reabertos à mão). Só com catalog.manage.
create function public.closures_add_national_holidays()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int := extract(year from now() at time zone 'Europe/Lisbon')::int;
begin
  if not rls.has_permission('catalog.manage') then
    raise exception 'Sem permissão.' using errcode = 'insufficient_privilege';
  end if;
  return private.close_national_holidays(array[v_year, v_year + 1]);
end;
$$;
revoke all on function public.closures_add_national_holidays() from public, anon;
grant execute on function public.closures_add_national_holidays() to authenticated;

select cron.schedule('feriados', '17 3 * * *', 'select private.holidays_tick()');

-- Já agora: este ano e o próximo.
select private.holidays_tick();
