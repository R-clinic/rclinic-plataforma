-- Aviso ao cliente da mensalidade do Pilates por pagar: novo tipo de mensagem. Fica numa
-- migração à parte porque um valor novo de enum só se pode usar depois de a transação terminar.
alter type public.message_kind add value if not exists 'pilates_overdue';
