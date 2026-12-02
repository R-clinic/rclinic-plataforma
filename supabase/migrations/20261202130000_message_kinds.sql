-- Fase 4 (parte 2): novos tipos de mensagem. Ficam numa migração à parte porque um
-- valor novo de um enum só se pode usar depois de a transação que o cria terminar.
alter type public.message_kind add value if not exists 'booking_created';   -- marcação feita
alter type public.message_kind add value if not exists 'booking_changed';   -- marcação mudada
alter type public.message_kind add value if not exists 'booking_cancelled'; -- marcação cancelada
alter type public.message_kind add value if not exists 'staff_booking';     -- equipa: marcação/cancelamento online
alter type public.message_kind add value if not exists 'campaign';          -- promoções e novidades
alter type public.message_channel add value if not exists 'push';           -- notificação na app
alter type public.consent_source add value if not exists 'link';            -- "deixar de receber" no email/SMS
