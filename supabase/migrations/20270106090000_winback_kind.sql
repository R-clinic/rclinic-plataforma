-- Chamar de volta quem deixou de vir (melhoria n.º 7): novo tipo de mensagem. Fica numa
-- migração à parte porque um valor novo de enum só se pode usar depois de a transação terminar.
alter type public.message_kind add value if not exists 'winback';
