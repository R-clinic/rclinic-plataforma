-- =============================================================================
-- Revisão — tarefas automáticas do Pilates (na própria base de dados, pg_cron)
--
-- De 15 em 15 minutos:
--   * cria as aulas que faltam (8 semanas à frente);
--   * ofertas da lista de espera que expiraram passam ao seguinte.
-- Assim deixa de ser preciso alguém abrir o Pilates para isto acontecer, e o portal
-- já não cria aulas a cada visita (fica mais leve).
-- =============================================================================

create extension if not exists pg_cron;

create function private.pilates_maintenance()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
begin
  perform private.generate_sessions(null);
  for r in select distinct w.session_id from public.waitlist_entries w
            where w.session_id is not null and w.status in ('waiting', 'offered')
  loop
    perform private.waitlist_refresh_session(r.session_id);
  end loop;
  for r in select distinct w.template_id from public.waitlist_entries w
            where w.template_id is not null and w.status in ('waiting', 'offered')
  loop
    perform private.waitlist_refresh_template(r.template_id);
  end loop;
end;
$$;
revoke all on function private.pilates_maintenance() from public, anon, authenticated;

select cron.schedule('pilates-manutencao', '*/15 * * * *', 'select private.pilates_maintenance()');

-- O portal deixa de criar aulas a cada visita (a tarefa automática trata disso).
create or replace function public.portal_pilates_waitlist()
returns table (entry_id uuid, status public.waitlist_status, offer_expires_at timestamptz,
               session_starts_at timestamptz, class_name text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_client uuid := private.portal_pilates_client();
  r        record;
begin
  for r in select distinct w.session_id, w.template_id from public.waitlist_entries w
            where w.client_id = v_client and w.status in ('waiting', 'offered')
  loop
    if r.session_id is not null then
      perform private.waitlist_refresh_session(r.session_id);
    else
      perform private.waitlist_refresh_template(r.template_id);
    end if;
  end loop;
  return query
    select w.id, w.status, w.offer_expires_at, s.starts_at, coalesce(t.name, t2.name)
      from public.waitlist_entries w
      left join public.class_sessions s on s.id = w.session_id
      left join public.class_templates t on t.id = s.template_id
      left join public.class_templates t2 on t2.id = w.template_id
     where w.client_id = v_client and w.status in ('waiting', 'offered')
     order by coalesce(s.starts_at, w.created_at);
end;
$$;
