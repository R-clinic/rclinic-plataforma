-- =============================================================================
-- Ficha clínica: avaliação inicial estruturada (anamnese + exame + diagnóstico,
-- objetivos, plano e prognóstico). Os dados ficam em `data.anamnesis` e
-- `data.clinical` do registo; um registo só com diagnóstico/plano já não é "vazio".
-- =============================================================================

create or replace function public.clinical_save_entry(
  p_id uuid, p_client uuid, p_episode uuid, p_discipline text,
  p_kind public.clinical_entry_kind, p_appointment uuid, p_template_name text,
  p_data jsonb, p_body text, p_pain_vas smallint, p_body_map jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := private.clinical_me();
  v_old clinical.entries%rowtype;
  v_id uuid;
begin
  if p_id is not null then
    select * into v_old from clinical.entries where id = p_id;
    if v_old.id is null then raise exception 'registo não encontrado' using errcode = 'no_data_found'; end if;
    if v_old.created_by <> v_me or v_old.created_at <= now() - interval '24 hours' then
      perform private.clinical_error('entry_locked',
        'Este registo já está fechado (24 h). Acrescenta uma correção.');
    end if;
    p_client := v_old.client_id;
    p_discipline := v_old.discipline_id;
  end if;
  perform private.clinical_check_write(v_me, p_client, p_discipline);

  if p_episode is not null and not exists (
       select 1 from clinical.episodes
        where id = p_episode and client_id = p_client and discipline_id = p_discipline) then
    perform private.clinical_error('episode_mismatch', 'O acompanhamento não é deste utente/especialidade.');
  end if;
  if p_appointment is not null and not exists (
       select 1 from public.appointments where id = p_appointment and client_id = p_client) then
    perform private.clinical_error('appointment_mismatch', 'A marcação não é deste utente.');
  end if;
  if coalesce(btrim(p_body), '') = '' and coalesce(p_data -> 'answers', '{}'::jsonb) = '{}'::jsonb
     and coalesce(p_data -> 'clinical', '{}'::jsonb) = '{}'::jsonb
     and coalesce(p_data #> '{anamnesis,answers}', '{}'::jsonb) = '{}'::jsonb
     and p_pain_vas is null and coalesce(jsonb_array_length(p_body_map), 0) = 0 then
    perform private.clinical_error('entry_empty', 'O registo está vazio.');
  end if;

  if p_id is null then
    insert into clinical.entries (client_id, episode_id, discipline_id, kind, appointment_id,
                                  template_name, data, body, pain_vas, body_map, created_by)
    values (p_client, p_episode, p_discipline, p_kind, p_appointment, p_template_name,
            coalesce(p_data, '{}'), nullif(btrim(coalesce(p_body, '')), ''), p_pain_vas,
            coalesce(p_body_map, '[]'), v_me)
    returning id into v_id;
  else
    update clinical.entries
       set episode_id = p_episode, kind = p_kind, appointment_id = p_appointment,
           template_name = p_template_name, data = coalesce(p_data, '{}'),
           body = nullif(btrim(coalesce(p_body, '')), ''), pain_vas = p_pain_vas,
           body_map = coalesce(p_body_map, '[]'), updated_at = now()
     where id = p_id;
    v_id := p_id;
  end if;
  return v_id;
end;
$$;
