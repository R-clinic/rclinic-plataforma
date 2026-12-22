-- Produtos vendidos na receção: novo tipo de recebimento. Fica numa migração à parte porque
-- um valor novo de enum só se pode usar depois de a transação terminar.
alter type public.payment_kind add value if not exists 'product';
