-- Preparar o arranque: aviso na app ao administrador quando a plataforma dá um erro.
-- Fica numa migração à parte porque um valor novo de enum só se pode usar depois de a
-- transação terminar.
alter type public.message_kind add value if not exists 'staff_alert';
