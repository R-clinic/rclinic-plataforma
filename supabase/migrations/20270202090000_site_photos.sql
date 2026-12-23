-- =============================================================================
-- Site: fotografias do espaço e da equipa (pedido do Rodrigo, 2026-12-23, 2.º pedido do site).
--  * public.site_photos: a fotografia (JPEG, já reduzida no navegador, sem os dados da
--    câmara) fica na base de dados, como os comprovativos; nenhum fornecedor novo.
--  * kind 'space' = espaço (página inicial ou, com especialidade, a página dela);
--    kind 'team'  = fotografia de uma pessoa da equipa (cartão «A equipa»), só com a
--    autorização da pessoa registada (consent_at / consent_by) — dúvida 40.
--  * A imagem não muda depois de guardada (outra fotografia = outra linha), por isso o
--    endereço /fotos/<id> pode ficar em cache para sempre. Esconder = is_active false;
--    nada se apaga.
--  * Os visitantes só leem pelas funções site_photos() e site_photo_file(id).
-- =============================================================================

create table public.site_photos (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('space', 'team')),
  staff_id      uuid references public.staff_members (id),
  discipline_id text references public.disciplines (id),
  alt           text not null check (length(btrim(alt)) between 3 and 160),
  sort          smallint not null default 0,
  is_active     boolean not null default true,
  mime          text not null default 'image/jpeg' check (mime = 'image/jpeg'),
  width         integer not null check (width between 200 and 4000),
  height        integer not null check (height between 200 and 4000),
  size_bytes    integer not null check (size_bytes between 1000 and 1500000),
  content       bytea not null check (octet_length(content) between 1000 and 1500000),
  consent_at    timestamptz,
  consent_by    uuid references public.staff_members (id),
  created_by    uuid references public.staff_members (id) default rls.current_staff_id(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  -- Equipa: sempre com a pessoa e a autorização; espaço: nunca com pessoa.
  constraint site_photos_team check (
    (kind = 'team' and staff_id is not null and consent_at is not null and discipline_id is null)
    or (kind = 'space' and staff_id is null)
  ),
  constraint site_photos_size check (size_bytes = octet_length(content))
);
comment on table public.site_photos is
  'Site: fotografias do espaço e da equipa (JPEG ≤ 1,5 MB). A imagem não muda; esconder com is_active, nunca apagar.';
comment on column public.site_photos.alt is
  'Descrição da fotografia (para quem não vê a imagem e para o Google).';
comment on column public.site_photos.consent_at is
  'Equipa: quando ficou registado que a pessoa autorizou a fotografia no site.';

-- Uma fotografia visível por pessoa da equipa.
create unique index site_photos_one_team on public.site_photos (staff_id)
  where kind = 'team' and is_active;
create index site_photos_active on public.site_photos (kind, sort) where is_active;

create trigger site_photos_updated_at
  before update on public.site_photos
  for each row execute function private.set_updated_at();

-- Regras: a imagem e o tipo não mudam; quem autorizou é quem registou; nova fotografia
-- de uma pessoa esconde a anterior; no máximo 12 fotografias do espaço visíveis.
create function private.site_photos_rules()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.content is distinct from old.content or new.mime is distinct from old.mime
       or new.width is distinct from old.width or new.height is distinct from old.height
       or new.kind is distinct from old.kind or new.staff_id is distinct from old.staff_id
       or new.consent_at is distinct from old.consent_at
       or new.consent_by is distinct from old.consent_by
       or new.created_by is distinct from old.created_by
       or new.created_at is distinct from old.created_at then
      raise exception 'a fotografia não muda: acrescente outra'
        using errcode = 'check_violation', hint = 'site_photo_fixed';
    end if;
  else
    if new.kind = 'team' then
      new.consent_by := rls.current_staff_id();
      update public.site_photos set is_active = false
       where kind = 'team' and staff_id = new.staff_id and is_active;
    end if;
  end if;
  if new.kind = 'space' and new.is_active
     and (tg_op = 'INSERT' or not old.is_active)
     and (select count(*) from public.site_photos p
           where p.kind = 'space' and p.is_active and p.id <> new.id) >= 12 then
    raise exception 'no máximo 12 fotografias do espaço à vista'
      using errcode = 'check_violation', hint = 'site_photos_max';
  end if;
  return new;
end;
$$;

create trigger site_photos_rules
  before insert or update on public.site_photos
  for each row execute function private.site_photos_rules();

alter table public.site_photos enable row level security;
create policy site_photos_select on public.site_photos
  for select to authenticated using (rls.is_staff());
create policy site_photos_insert on public.site_photos
  for insert to authenticated with check (rls.has_permission('site.manage'));
create policy site_photos_update on public.site_photos
  for update to authenticated
  using (rls.has_permission('site.manage'))
  with check (rls.has_permission('site.manage'));
grant select, insert, update on public.site_photos to authenticated;
revoke delete, truncate on public.site_photos from authenticated;
select audit.track('public.site_photos');

-- -----------------------------------------------------------------------------
-- Funções públicas (anon)
-- -----------------------------------------------------------------------------

-- Fotografias do espaço à vista (sem a imagem): slug = página da especialidade (null = início).
create function public.site_photos()
returns table (id uuid, slug text, alt text, width integer, height integer)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, d.site_slug, p.alt, p.width, p.height
    from public.site_photos p
    left join public.disciplines d on d.id = p.discipline_id
   where p.kind = 'space' and p.is_active
     and (p.discipline_id is null or d.is_active)
   order by p.sort, p.created_at;
$$;

-- A imagem, só se estiver à vista no site (espaço, ou pessoa ativa e mostrada no site).
create function public.site_photo_file(p_id uuid)
returns table (mime text, content bytea)
language sql
stable
security definer
set search_path = ''
as $$
  select p.mime, p.content
    from public.site_photos p
    left join public.staff_members m on m.id = p.staff_id
   where p.id = p_id and p.is_active
     and (p.kind = 'space' or (m.is_active and m.show_on_site));
$$;

-- A equipa no site passa a dizer qual é a fotografia de cada pessoa (se houver).
drop function public.site_team();
create function public.site_team()
returns table (name text, title text, specialties text[], photo_id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select m.full_name, m.site_title,
         coalesce(array(select d.name from public.staff_disciplines sd
                          join public.disciplines d on d.id = sd.discipline_id
                         where sd.staff_id = m.id order by d.sort), '{}'),
         (select p.id from public.site_photos p
           where p.kind = 'team' and p.staff_id = m.id and p.is_active)
    from public.staff_members m
   where m.is_active and m.show_on_site
   order by m.full_name;
$$;

revoke all on function public.site_photos() from public;
revoke all on function public.site_photo_file(uuid) from public;
revoke all on function public.site_team() from public;
grant execute on function public.site_photos() to anon, authenticated, service_role;
grant execute on function public.site_photo_file(uuid) to anon, authenticated, service_role;
grant execute on function public.site_team() to anon, authenticated, service_role;
