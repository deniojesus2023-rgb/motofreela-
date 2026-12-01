-- MotoFreela · tipo de lançamento da carteira para comissões de indicação (migration própria:
-- o novo valor do enum só pode ser usado depois desta transação).
alter type public.wallet_kind add value if not exists 'indicacao';
