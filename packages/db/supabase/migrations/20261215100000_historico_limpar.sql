-- Limpar histórico: cada pessoa esconde itens só para ela (os registros continuam guardados)
-- e pode apagar as próprias notificações.

create table public.hidden_items (
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('pedido', 'food', 'turno', 'carteira', 'pontos', 'conversa')),
  item_id text not null,
  hidden_at timestamptz not null default now(),
  primary key (profile_id, kind, item_id)
);
comment on table public.hidden_items is 'Itens que a pessoa tirou do próprio histórico (só esconde; o registro continua).';

create table public.history_clears (
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('pedido', 'food', 'turno', 'carteira', 'pontos', 'conversa')),
  cleared_at timestamptz not null default now(),
  primary key (profile_id, kind)
);
comment on table public.history_clears is '"Limpar histórico": esconde o que já terminou até esse momento.';

alter table public.hidden_items enable row level security;
alter table public.history_clears enable row level security;

create policy hidden_items_own_select on public.hidden_items
  for select to authenticated using (profile_id = (select auth.uid()));
create policy hidden_items_own_insert on public.hidden_items
  for insert to authenticated with check (profile_id = (select auth.uid()));
create policy hidden_items_own_delete on public.hidden_items
  for delete to authenticated using (profile_id = (select auth.uid()));
create policy history_clears_own_select on public.history_clears
  for select to authenticated using (profile_id = (select auth.uid()));

revoke all on public.hidden_items, public.history_clears from anon;
grant select, insert, delete on public.hidden_items to authenticated;
grant select on public.history_clears to authenticated;

/** Limpa o histórico das listas indicadas (itens em andamento continuam aparecendo). */
create or replace function public.clear_history(p_kinds text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'Entre na sua conta.' using errcode = '42501';
  end if;
  if p_kinds is null or cardinality(p_kinds) = 0
     or not p_kinds <@ array['pedido', 'food', 'turno', 'carteira', 'pontos', 'conversa'] then
    raise exception 'Lista inválida.' using errcode = '22023';
  end if;
  insert into public.history_clears (profile_id, kind, cleared_at)
  select v_me, k, now() from unnest(p_kinds) k
  on conflict (profile_id, kind) do update set cleared_at = excluded.cleared_at;
  -- Os escondidos um a um até agora já estão cobertos pela limpeza.
  delete from public.hidden_items h
  where h.profile_id = v_me and h.kind = any (p_kinds) and h.hidden_at <= now();
end;
$$;
revoke all on function public.clear_history(text[]) from public, anon;
grant execute on function public.clear_history(text[]) to authenticated;

-- Campo calculado `hidden_for_me` (PostgREST): filtra com hidden_for_me=is.false.
create or replace function public.history_hidden(p_kind text, p_id text, p_at timestamptz, p_done boolean)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
      select 1 from public.hidden_items h
      where h.profile_id = (select auth.uid()) and h.kind = p_kind and h.item_id = p_id
    )
    or (p_done and exists (
      select 1 from public.history_clears c
      where c.profile_id = (select auth.uid()) and c.kind = p_kind and c.cleared_at >= p_at
    ));
$$;
revoke all on function public.history_hidden(text, text, timestamptz, boolean) from public, anon;
grant execute on function public.history_hidden(text, text, timestamptz, boolean) to authenticated;

create or replace function public.hidden_for_me(r public.orders)
returns boolean language sql stable set search_path = '' as $$
  select public.history_hidden('pedido', r.id::text, r.created_at, r.status in ('entregue', 'cancelada'));
$$;
create or replace function public.hidden_for_me(r public.food_orders)
returns boolean language sql stable set search_path = '' as $$
  select public.history_hidden('food', r.id::text, r.created_at, r.status in ('entregue', 'cancelado', 'recusado'));
$$;
create or replace function public.hidden_for_me(r public.shifts)
returns boolean language sql stable set search_path = '' as $$
  select public.history_hidden('turno', r.id::text, r.created_at, r.status in ('concluido', 'cancelado', 'recusado'));
$$;
create or replace function public.hidden_for_me(r public.wallet_entries)
returns boolean language sql stable set search_path = '' as $$
  select public.history_hidden('carteira', r.id::text, r.created_at, true);
$$;
create or replace function public.hidden_for_me(r public.reward_ledger)
returns boolean language sql stable set search_path = '' as $$
  select public.history_hidden('pontos', r.id::text, r.created_at, true);
$$;
revoke all on function public.hidden_for_me(public.orders) from public, anon;
revoke all on function public.hidden_for_me(public.food_orders) from public, anon;
revoke all on function public.hidden_for_me(public.shifts) from public, anon;
revoke all on function public.hidden_for_me(public.wallet_entries) from public, anon;
revoke all on function public.hidden_for_me(public.reward_ledger) from public, anon;
grant execute on function public.hidden_for_me(public.orders) to authenticated;
grant execute on function public.hidden_for_me(public.food_orders) to authenticated;
grant execute on function public.hidden_for_me(public.shifts) to authenticated;
grant execute on function public.hidden_for_me(public.wallet_entries) to authenticated;
grant execute on function public.hidden_for_me(public.reward_ledger) to authenticated;

-- Notificações: a pessoa apaga as próprias (as que ainda estão na fila de envio ficam).
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (profile_id = (select auth.uid()) and status <> 'pendente');
grant delete on public.notifications to authenticated;
