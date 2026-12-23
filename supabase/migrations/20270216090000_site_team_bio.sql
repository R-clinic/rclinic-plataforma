-- Site: os profissionais apresentados dentro da página de cada especialidade (pedido do Rodrigo:
-- «por área, e dentro de cada área apresentamos cada profissional»), com uma apresentação curta
-- e «Marcar com …», que abre a marcação online já com essa pessoa escolhida.

alter table public.staff_members
  add column site_bio text check (length(site_bio) <= 800);
comment on column public.staff_members.site_bio is
  'Apresentação curta no site (formação, experiência). Só factos (dúvidas 24–25).';

-- Quem tem site.manage (ou staff.manage) muda só os campos do site.
-- p_bio vazio apaga a apresentação; null deixa-a como está (chamadas antigas com 3 argumentos).
drop function public.set_staff_site(uuid, boolean, text);
create function public.set_staff_site(p_staff uuid, p_show boolean, p_title text, p_bio text default null)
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
     set show_on_site = p_show,
         site_title = nullif(btrim(coalesce(p_title, '')), ''),
         site_bio = case when p_bio is null then site_bio
                         else nullif(btrim(p_bio), '') end
   where id = p_staff;
end;
$$;
revoke all on function public.set_staff_site(uuid, boolean, text, text) from public;
grant execute on function public.set_staff_site(uuid, boolean, text, text) to authenticated, service_role;

-- O site recebe também a apresentação e, só para quem se marca online, o id da pessoa
-- (para o link «Marcar com …»).
drop function public.site_team();
create function public.site_team()
returns table (name text, title text, specialties text[], photo_id uuid, bio text, booking_staff uuid)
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
           where p.kind = 'team' and p.staff_id = m.id and p.is_active),
         m.site_bio,
         case when m.online_booking and m.has_agenda then m.id end
    from public.staff_members m
   where m.is_active and m.show_on_site
   order by m.full_name;
$$;
revoke all on function public.site_team() from public;
grant execute on function public.site_team() to anon, authenticated, service_role;
