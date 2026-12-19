-- Pagamentos online: forma de pagamento nova (ficheiro à parte: um valor novo de um
-- enum só pode ser usado depois de a transação que o cria terminar).
-- 'mb_reference' = referência Multibanco paga pelo cliente (só pagamentos online;
-- a receção continua a usar 'card' para o terminal Multibanco).
alter type public.payment_method add value if not exists 'mb_reference';
