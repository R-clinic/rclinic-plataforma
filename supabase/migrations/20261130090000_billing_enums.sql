-- Fase 3B: novos tipos de pagamento (ficheiro à parte: um valor novo de um enum
-- só pode ser usado depois de a transação que o cria terminar).
alter type public.payment_kind add value if not exists 'appointment';
alter type public.payment_kind add value if not exists 'pack';
