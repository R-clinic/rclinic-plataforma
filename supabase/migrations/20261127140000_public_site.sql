-- =============================================================================
-- Fase 2C — Site da clínica (rclinicvagos.pt)
--
-- O site é público: os visitantes (anon) NÃO leem tabelas; só as funções
-- `site_*`, que devolvem apenas o que é para mostrar (contactos da clínica,
-- promoções em vigor, equipa marcada para aparecer). Quem edita: `site.manage`.
-- Publicidade em saúde: só informação factual (dúvidas 24–25).
-- =============================================================================

insert into public.permissions (code, description) values
  ('site.manage', 'Editar o site da clínica: contactos, promoções e equipa visível');
insert into public.role_permissions (role_id, permission_code) values ('admin', 'site.manage');

-- -----------------------------------------------------------------------------
-- Dados do site (uma linha)
-- -----------------------------------------------------------------------------
create table public.site_settings (
  id             boolean primary key default true check (id),
  address        text check (length(address) <= 200),
  postal_code    text check (postal_code ~ '^[0-9]{4}-[0-9]{3}$'),
  city           text not null default 'Vagos' check (length(city) <= 80),
  phone_e164     text check (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  email          text check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  opening_hours  text check (length(opening_hours) <= 300),
  maps_url       text check (maps_url ~ '^https://' and length(maps_url) <= 500),
  company_name   text check (length(company_name) <= 160),
  nif            text check (nif ~ '^[0-9]{9}$'),
  ers_number     text check (length(ers_number) <= 40),
  pilates_info   text check (length(pilates_info) <= 2000),
  updated_at     timestamptz not null default now()
);
comment on table public.site_settings is 'Dados mostrados no site público (só da clínica, nunca de clientes).';
insert into public.site_settings default values;

create trigger site_settings_updated_at
  before update on public.site_settings
  for each row execute function private.set_updated_at();

alter table public.site_settings enable row level security;
create policy site_settings_select on public.site_settings
  for select to authenticated using (rls.is_staff());
create policy site_settings_update on public.site_settings
  for update to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
select audit.track('public.site_settings');

-- -----------------------------------------------------------------------------
-- Promoções e novidades
-- -----------------------------------------------------------------------------
create table public.site_promotions (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (length(btrim(title)) between 3 and 120),
  body        text check (length(body) <= 1000),
  starts_on   date not null,
  ends_on     date,
  is_active   boolean not null default true,
  created_by  uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (ends_on is null or ends_on >= starts_on)
);
comment on table public.site_promotions is
  'Promoções/novidades do site. Aparecem só entre starts_on e ends_on (hora de Lisboa) e se is_active.';

create trigger site_promotions_updated_at
  before update on public.site_promotions
  for each row execute function private.set_updated_at();

alter table public.site_promotions enable row level security;
create policy site_promotions_select on public.site_promotions
  for select to authenticated using (rls.is_staff());
create policy site_promotions_write on public.site_promotions
  for all to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
select audit.track('public.site_promotions');

-- -----------------------------------------------------------------------------
-- Equipa visível no site
-- -----------------------------------------------------------------------------
alter table public.staff_members
  add column show_on_site boolean not null default false,
  add column site_title text check (length(site_title) <= 80);
comment on column public.staff_members.show_on_site is 'Aparece na secção "A equipa" do site público.';
comment on column public.staff_members.site_title is 'Função mostrada no site (ex.: "Fisioterapeuta").';

-- Quem tem site.manage (e não staff.manage) pode mudar SÓ estes dois campos.
create function public.set_staff_site(p_staff uuid, p_show boolean, p_title text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (rls.has_permission('site.manage') or rls.has_permission('staff.manage')) then
    raise exception 'sem permissão' using errcode = 'insufficient_privilege';
  end if;
  update public.staff_members
     set show_on_site = p_show, site_title = nullif(btrim(coalesce(p_title, '')), '')
   where id = p_staff;
end;
$$;

-- -----------------------------------------------------------------------------
-- Funções públicas (anon): só o que é para mostrar
-- -----------------------------------------------------------------------------
create function public.site_info()
returns table (address text, postal_code text, city text, phone_e164 text, email text,
               opening_hours text, maps_url text, company_name text, nif text,
               ers_number text, pilates_info text)
language sql
stable
security definer
set search_path = ''
as $$
  select address, postal_code, city, phone_e164, email, opening_hours, maps_url,
         company_name, nif, ers_number, pilates_info
    from public.site_settings;
$$;

create function public.site_current_promotions()
returns table (id uuid, title text, body text, starts_on date, ends_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.title, p.body, p.starts_on, p.ends_on
    from public.site_promotions p
   where p.is_active
     and p.starts_on <= (now() at time zone 'Europe/Lisbon')::date
     and (p.ends_on is null or p.ends_on >= (now() at time zone 'Europe/Lisbon')::date)
   order by p.starts_on desc, p.created_at desc
   limit 6;
$$;

create function public.site_team()
returns table (name text, title text, specialties text[])
language sql
stable
security definer
set search_path = ''
as $$
  select m.full_name, m.site_title,
         coalesce(array(select d.name from public.staff_disciplines sd
                          join public.disciplines d on d.id = sd.discipline_id
                         where sd.staff_id = m.id order by d.sort), '{}')
    from public.staff_members m
   where m.is_active and m.show_on_site
   order by m.full_name;
$$;

create function public.site_disciplines()
returns table (id text, name text, short_label text)
language sql
stable
security definer
set search_path = ''
as $$
  select d.id, d.name, d.short_label from public.disciplines d where d.is_active order by d.sort;
$$;

revoke all on function public.set_staff_site(uuid, boolean, text) from public, anon;
grant execute on function public.set_staff_site(uuid, boolean, text) to authenticated;
revoke all on function public.site_info() from public;
revoke all on function public.site_current_promotions() from public;
revoke all on function public.site_team() from public;
revoke all on function public.site_disciplines() from public;
grant execute on function public.site_info() to anon, authenticated;
grant execute on function public.site_current_promotions() to anon, authenticated;
grant execute on function public.site_team() to anon, authenticated;
grant execute on function public.site_disciplines() to anon, authenticated;
