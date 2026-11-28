-- Decisão do Rodrigo (2026-11-28): quem marca na agenda pode marcar FORA do horário
-- do colaborador, depois de confirmar o aviso. Os profissionais (só na própria agenda)
-- passam a ter esta permissão. Online (portal) continua impossível: o portal nunca
-- envia allow_outside_hours e só mostra horas dentro do horário.
insert into public.role_permissions (role_id, permission_code) values
  ('clinician', 'agenda.outside_hours'),
  ('pilates_instructor', 'agenda.outside_hours')
on conflict do nothing;
