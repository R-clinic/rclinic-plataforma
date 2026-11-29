-- =============================================================================
-- Ficha clínica: um acompanhamento termina com um MOTIVO (alta, deixou de vir por
-- vontade própria, deixou de vir por faltas) e pode ser REABERTO (mesmo problema).
-- Cada fim/reabertura fica num histórico (nada se apaga). Campos da anamnese que
-- passam para a anamnese seguinte (antecedentes, medicação…): `carry` no modelo.
-- =============================================================================

alter table clinical.episodes
  add column close_reason text check (close_reason in ('discharge', 'self_discontinued', 'no_shows'));
-- Os que já tinham alta: motivo "alta".
update clinical.episodes set close_reason = 'discharge' where closed_on is not null;

create table clinical.episode_events (
  id         uuid primary key default gen_random_uuid(),
  episode_id uuid not null references clinical.episodes (id),
  kind       text not null check (kind in ('closed', 'reopened')),
  reason     text check (reason in ('discharge', 'self_discontinued', 'no_shows')),
  note       text check (length(note) <= 2000),
  created_by uuid not null references public.staff_members (id),
  created_at timestamptz not null default now()
);
create index clinical_episode_events_episode_idx on clinical.episode_events (episode_id);
alter table clinical.episode_events enable row level security;
create trigger episode_events_no_delete before delete on clinical.episode_events
  for each row execute function private.clinical_no_delete();
select audit.track('clinical.episode_events');

-- Terminar com motivo (substitui a versão só com nota).
drop function public.clinical_close_episode(uuid, text);
create function public.clinical_close_episode(p_episode uuid, p_reason text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  e clinical.episodes%rowtype;
begin
  select * into e from clinical.episodes where id = p_episode;
  if e.id is null then raise exception 'acompanhamento não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, e.client_id, e.discipline_id);
  if e.closed_on is not null then
    perform private.clinical_error('already_closed', 'Este acompanhamento já terminou.');
  end if;
  if p_reason is null or p_reason not in ('discharge', 'self_discontinued', 'no_shows') then
    perform private.clinical_error('close_reason', 'Escolhe o motivo (alta, vontade própria ou faltas).');
  end if;
  update clinical.episodes
     set closed_on = greatest((now() at time zone 'Europe/Lisbon')::date, opened_on),
         close_reason = p_reason,
         close_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_episode;
  insert into clinical.episode_events (episode_id, kind, reason, note, created_by)
  values (p_episode, 'closed', p_reason, nullif(btrim(coalesce(p_note, '')), ''), v_me);
end;
$$;

-- Reabrir (o mesmo problema voltou): fica no histórico.
create function public.clinical_reopen_episode(p_episode uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  e clinical.episodes%rowtype;
begin
  select * into e from clinical.episodes where id = p_episode;
  if e.id is null then raise exception 'acompanhamento não encontrado' using errcode = 'no_data_found'; end if;
  perform private.clinical_check_write(v_me, e.client_id, e.discipline_id);
  if e.closed_on is null then return; end if;
  update clinical.episodes set closed_on = null, close_reason = null, close_note = null
   where id = p_episode;
  insert into clinical.episode_events (episode_id, kind, created_by) values (p_episode, 'reopened', v_me);
  insert into clinical.episode_staff (episode_id, staff_id, added_by)
  values (p_episode, v_me, v_me) on conflict do nothing;
end;
$$;

revoke all on function public.clinical_close_episode(uuid, text, text) from public, anon;
revoke all on function public.clinical_reopen_episode(uuid) from public, anon;
grant execute on function public.clinical_close_episode(uuid, text, text) to authenticated, service_role;
grant execute on function public.clinical_reopen_episode(uuid) to authenticated, service_role;

-- A ficha passa a devolver o motivo do fim e o histórico de cada acompanhamento.
create or replace function public.clinical_record(p_client uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
begin
  if not (private.clinical_follows(v_me, p_client) or private.clinical_has_grant(v_me, p_client)
          or exists (select 1 from clinical.restricted_authorizations r
                      where r.client_id = p_client and r.staff_id = v_me and r.revoked_at is null)) then
    raise exception 'não acompanhas este utente' using errcode = 'insufficient_privilege',
      hint = 'reason_required';
  end if;
  perform audit.record_view('clinical', 'record', p_client::text);

  return jsonb_build_object(
    'can_write', private.clinical_follows(v_me, p_client),
    'alerts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', a.id, 'kind', a.kind, 'text', a.text, 'created_at', a.created_at,
               'author', m.display_name) order by a.created_at)
        from clinical.alerts a join public.staff_members m on m.id = a.created_by
       where a.client_id = p_client and a.resolved_at is null), '[]'::jsonb),
    'episodes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', e.id, 'discipline_id', e.discipline_id, 'discipline', d.name,
               'title', e.title, 'opened_on', e.opened_on, 'closed_on', e.closed_on,
               'close_note', e.close_note, 'close_reason', e.close_reason,
               'author', m.display_name,
               'events', coalesce((select jsonb_agg(jsonb_build_object(
                                     'kind', ev.kind, 'reason', ev.reason, 'note', ev.note,
                                     'at', ev.created_at, 'by', em.display_name) order by ev.created_at)
                                    from clinical.episode_events ev
                                    join public.staff_members em on em.id = ev.created_by
                                   where ev.episode_id = e.id), '[]'::jsonb),
               'restricted', d.clinical_restricted,
               'team', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.display_name)
                                                  order by s.display_name)
                                   from clinical.episode_staff es
                                   join public.staff_members s on s.id = es.staff_id
                                  where es.episode_id = e.id), '[]'::jsonb),
               'authorized', case when d.clinical_restricted then coalesce((
                    select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.display_name))
                      from clinical.restricted_authorizations r
                      join public.staff_members s on s.id = r.staff_id
                     where r.client_id = p_client and r.discipline_id = e.discipline_id
                       and r.revoked_at is null), '[]'::jsonb) end)
             order by (e.closed_on is null) desc, e.opened_on desc)
        from clinical.episodes e
        join public.disciplines d on d.id = e.discipline_id
        join public.staff_members m on m.id = e.created_by
       where e.client_id = p_client
         and private.clinical_can_see(v_me, p_client, e.discipline_id)), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', x.id, 'episode_id', x.episode_id, 'discipline_id', x.discipline_id,
               'kind', x.kind, 'appointment_id', x.appointment_id,
               'appointment_at', ap.starts_at, 'template_name', x.template_name,
               'data', x.data, 'body', x.body, 'pain_vas', x.pain_vas, 'body_map', x.body_map,
               'author', m.display_name, 'author_id', x.created_by,
               'created_at', x.created_at, 'updated_at', x.updated_at,
               'editable', x.created_by = v_me and x.created_at > now() - interval '24 hours',
               'addenda', coalesce((select jsonb_agg(jsonb_build_object(
                                       'id', ad.id, 'body', ad.body, 'created_at', ad.created_at,
                                       'author', am.display_name) order by ad.created_at)
                                      from clinical.addenda ad
                                      join public.staff_members am on am.id = ad.created_by
                                     where ad.entry_id = x.id), '[]'::jsonb))
             order by x.created_at desc)
        from clinical.entries x
        join public.staff_members m on m.id = x.created_by
        left join public.appointments ap on ap.id = x.appointment_id
       where x.client_id = p_client
         and private.clinical_can_see(v_me, p_client, x.discipline_id)), '[]'::jsonb)
  );
end;
$$;

-- Anamnese de Fisioterapia: o que passa para a anamnese seguinte (confirmar).
update public.clinical_templates t
   set fields = (select jsonb_agg(case when f ->> 'id' in ('antecedentes', 'medicacao', 'atividade')
                                       then f || '{"carry": true}'::jsonb else f end order by n)
                   from jsonb_array_elements(t.fields) with ordinality as x(f, n))
 where t.name = 'Anamnese — Fisioterapia';
