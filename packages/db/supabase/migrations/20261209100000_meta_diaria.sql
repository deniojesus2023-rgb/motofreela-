-- Meta de ganhos do dia do parceiro (anel do botão online no Início).
-- Fica na conta: trocar de aparelho mantém a meta. O próprio parceiro edita (couriers_update).
alter table public.couriers
  add column if not exists daily_goal numeric(10, 2) not null default 200
    constraint couriers_daily_goal_range check (daily_goal between 50 and 5000);

comment on column public.couriers.daily_goal is 'Meta de ganhos do dia (R$), escolhida pelo parceiro no Início.';
