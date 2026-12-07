-- Banners do Início do app Cliente: dois carrosséis ("Envios e retiradas" e "Food"), no lugar de
-- "Entregas recentes". O admin troca textos, ilustração, cor, ação, ordem e período no painel
-- (Admin → Banners do app). O app só lê os banners ligados e dentro do período.

create table public.home_banners (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('envios', 'food')),
  title text not null check (char_length(title) between 3 and 48),
  body text check (char_length(body) <= 70),
  cta text not null default 'Ver mais' check (char_length(cta) between 2 and 22),
  -- O que acontece no toque. Ações fixas do app (nada de link livre).
  action text not null check (action in (
    'enviar', 'retirar', 'agendar', 'documentos', 'compras', 'turno',
    'food', 'restaurante', 'rewards', 'indique', 'missoes'
  )),
  -- Complemento da ação: categoria do Food (ex.: "Açaí") ou slug do restaurante.
  action_value text check (char_length(action_value) <= 80),
  -- Ilustração (PNG transparente) em food/banners/{arquivo}. Vazio = ilustração padrão do app.
  image text,
  -- Fundo claro do card (paleta fixa; nada de verde-claro nem escuro).
  bg text not null default 'cinza' check (bg in ('cinza', 'branco', 'pessego', 'ceu', 'lavanda', 'areia')),
  -- Cidade do banner (null = todas).
  city_id uuid references public.cities (id) on delete set null,
  sort int not null default 0,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint home_banners_period check (ends_at is null or starts_at is null or ends_at > starts_at),
  constraint home_banners_value check (action <> 'restaurante' or coalesce(trim(action_value), '') <> '')
);
create index home_banners_live_idx on public.home_banners (section, active, sort);

create trigger home_banners_touch before update on public.home_banners
  for each row execute function private.touch_updated_at();

alter table public.home_banners enable row level security;

-- Todo mundo (até antes do login) lê os banners no ar.
create policy home_banners_read on public.home_banners for select to anon, authenticated
  using (
    active
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at > now())
  );

-- Só o admin (operação) cria, edita e apaga — e vê também os desligados.
create policy home_banners_admin on public.home_banners for all to authenticated
  using (private.has_admin_role('operacao')) with check (private.has_admin_role('operacao'));

grant select on public.home_banners to anon, authenticated;
grant insert, update, delete on public.home_banners to authenticated;

-- Ilustrações: food/banners/{arquivo}, só o admin escreve (o bucket food é público para leitura).
create policy food_banner_write on storage.objects for all to authenticated
  using (bucket_id = 'food' and (storage.foldername(name))[1] = 'banners' and private.has_admin_role('operacao'))
  with check (bucket_id = 'food' and (storage.foldername(name))[1] = 'banners' and private.has_admin_role('operacao'));

-- Copy inicial. As promoções que dependem de cupom ou campanha começam desligadas: ligue no painel
-- quando a promoção existir de verdade.
insert into public.home_banners (section, sort, title, body, cta, action, action_value, bg, active) values
  ('envios', 10, 'Precisa mandar algo agora?', 'Um motoboy coleta em minutos e leva pela cidade.', 'Enviar agora', 'enviar', null, 'cinza', true),
  ('envios', 20, 'Esqueceu algo? A gente busca.', 'Chave ou encomenda: o motoboy busca e traz pra você.', 'Pedir retirada', 'retirar', null, 'pessego', true),
  ('envios', 30, 'Documento com pressa', 'Contrato ou exame entregue em mãos, com código.', 'Enviar documento', 'documentos', null, 'ceu', true),
  ('envios', 40, 'Deixe agendado', 'Marque dia e hora da coleta. A gente avisa cada etapa.', 'Agendar envio', 'agendar', null, 'areia', true),
  ('envios', 50, 'Comprou? A gente leva.', 'Compra pronta na loja? A gente retira e leva até você.', 'Pedir agora', 'compras', null, 'lavanda', true),
  ('envios', 60, 'Motoboy por turno', 'Para lojas: um motoboy só seu por algumas horas.', 'Ver turnos', 'turno', null, 'cinza', false),
  ('food', 10, 'Fome de quê hoje?', 'Restaurantes perto de você, com entrega rápida.', 'Ver restaurantes', 'food', null, 'pessego', true),
  ('food', 20, 'Pediu no Food, ganhou pontos', 'Cada pedido vira pontos para trocar por desconto.', 'Ver meus pontos', 'rewards', null, 'areia', true),
  ('food', 30, 'Aquele açaí no fim da tarde', 'Açaí e sorvete gelado chegando rapidinho.', 'Pedir açaí', 'food', 'Açaí', 'lavanda', true),
  ('food', 40, 'Almoço resolvido', 'Marmita caseira e prato feito com entrega rápida.', 'Ver marmitas', 'food', 'Marmita', 'cinza', true),
  ('food', 50, 'Chame um amigo pro Food', 'Seu amigo ganha desconto e você ganha pontos.', 'Indicar amigo', 'indique', null, 'ceu', true),
  ('food', 60, 'Missões do mês', 'Complete missões e ganhe pontos extras.', 'Ver missões', 'missoes', null, 'cinza', false);
