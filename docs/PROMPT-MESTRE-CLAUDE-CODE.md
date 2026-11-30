# MotoFreela — Prompt mestre para o Claude Code

Cole este arquivo inteiro no Claude Code, na raiz de um repositório vazio. A pasta `design/` desta entrega contém as telas de referência: abra cada `.dc.html` no navegador. Elas são a fonte da verdade visual. Reproduza layout, espaçamentos, cores, textos e estados com fidelidade. Não invente telas novas sem perguntar.

---

## 1. Papel e objetivo

Atue como engenheiro full-stack sênior. Construa a plataforma MotoFreela em produção:

1. **App do Cliente** (pessoa física e modo Empresa no mesmo app). Referência: `design/MotoFreela App Cliente v3.dc.html`.
2. **App do Motoboy (Parceiro)**, com modo claro e escuro. Referência: `design/MotoFreela App Motoboy v4.dc.html`.
3. **Cadastro e login** dos três perfis. Referência: `design/MotoFreela Acesso.dc.html`.
4. **Painel Administrativo** (web, uso interno). Referência: `design/MotoFreela Painel Admin.dc.html`.
5. **Marca:** `design/MotoFreela Documento Completo.dc.html` e `logo/` (SVGs finais).

Contexto: a MotoFreela conecta pessoas e comércios a motoboys freelancers. Faz entregas avulsas (Express), entregas para empresas (sob demanda, recorrentes e agendadas) e contratação por turno. Não vende comida, não tem cardápio e não transporta passageiros. O lançamento é em Mateus Leme (MG), com arquitetura pronta para várias cidades. Todo o produto é em português do Brasil.

## 2. Stack

- **Monorepo** com pnpm + Turborepo.
  - `apps/cliente`: Expo (React Native) + TypeScript + Expo Router + NativeWind.
  - `apps/motoboy`: Expo, mesma stack. É um app separado na loja ("MotoFreela Parceiro").
  - `apps/admin`: Next.js 15 (App Router) + TypeScript + Tailwind + shadcn/ui (tema customizado).
  - `packages/ui`: tokens, ícones (lucide-react-native / lucide-react) e componentes compartilhados.
  - `packages/core`: tipos, cálculo de preço, máquina de estados do pedido, validadores (CPF, CNPJ, telefone), formatação BRL e datas.
  - `packages/db`: cliente Supabase gerado e migrations.
- **Backend:** Supabase (Postgres + Auth + Realtime + Storage + Edge Functions em Deno) com RLS em todas as tabelas.
- **Mapas:** Google Maps (react-native-maps com provider Google; Places Autocomplete; Directions/Distance Matrix via Edge Function, nunca a chave no app).
- **Pagamentos:** gateway com Pix e cartão (Mercado Pago ou Asaas) atrás de uma interface `PaymentProvider`. Comece com um `MockPaymentProvider`.
- **Push:** Expo Notifications.
- **WhatsApp:** API oficial do WhatsApp Business (Cloud API) atrás de `MessagingProvider`. Comece com um mock que só registra as mensagens no banco.
- **Testes:** Vitest (core), Playwright (admin), Maestro (apps).

> Nenhum pagamento, mensagem ou contratação real deve acontecer até haver chaves de produção e flags `PAYMENTS_LIVE=true` / `WHATSAPP_LIVE=true`.

## 3. Design system (extraído das telas)

**Cores**
- Verde-limão `#CBFA38`: ação principal e item ativo. O texto sobre ele é sempre `#131713`.
- Grafite `#131713`: texto e base escura.
- Fundo `#F7F7F5`, superfície `#FFFFFF`, preenchimento `#ECEEEA`, borda/hairline `#EEF0EC`, borda de input `#E3E7E0`.
- Texto secundário `#747974`, terciário `#474B47`, verde suave `#EDF8D2`.
- Sucesso `#16A34A` (chip `#DCFCE7`/`#166534`), alerta `#F59E0B` (chip `#FEF3C7`/`#92400E`), erro `#DC2626`.

**Modo escuro** (só no app do motoboy por enquanto; implementar via tokens):
- Fundo `#0E110E`, superfície `#1A1F1A`, ink `#262C26`, preenchimento `#252B25`, borda `#2A302A`.
- Texto `#F2F4F0`, secundário `#9AA09A`, terciário `#BEC2BE`.
- Sobre verde-limão e chips de status, o texto continua `#131713`.
- Preferência em Perfil → Aparência: Claro / Escuro / Sistema. Fica salva no aparelho.

**Tipografia**
- Plus Jakarta Sans 600/700 para títulos e números.
- Inter 400/500/600 para textos.
- Rótulos de seção: Inter 13px, peso 600, CAIXA ALTA, letter-spacing 0,06em, cor `#747974`.
- Nada abaixo de 12px.

**Forma e estilo**
- Raios de 13 a 14 (botões pequenos), 16 a 18 (inputs/botões), 20 a 24 (cartões) e 999 (pílulas).
- Cartões brancos sem borda sobre fundo `#F7F7F5`; listas agrupadas em um cartão com divisórias de 1px.
- Sem gradientes. Sombra só na barra inferior (`0 6px 20px rgba(19,23,19,.07)`).
- Ícones Lucide com traço 1,6.
- Botão principal com 52 a 56px de altura. Alvos de toque de no mínimo 44px.

**Barra inferior (padrão 2a)**
- Pílula flutuante branca 94% com blur, 58px de altura, 16 a 20px das bordas e 24px do fundo.
- O item ativo vira uma pílula verde-limão com ícone e rótulo; os inativos mostram só o ícone.
- Ponto vermelho de 8px para novidades.
- Cliente: Início, Atividade, Mensagens, Perfil.
- Motoboy: Início, Ofertas, Agenda, Ganhos, Perfil.

**Logo**
- Símbolo "Traço" (arco + pílula inclinada + ponto, grid 48×48, traço 7).
- Wordmark "moto" em ExtraBold 800 + "freela" em Regular 400, letter-spacing −0,04em.
- Sobre fundo escuro: símbolo branco com ponto verde-limão.
- Arquivos em `logo/`. Ícone do app: `logo/icone-app/icone-app-grafite.svg`.

## 4. Modelo de dados (Postgres)

```
cities(id, name, uf, active, timezone)
profiles(id → auth.users, role: 'cliente'|'empresa_membro'|'motoboy'|'admin', full_name, phone, cpf, avatar_url, city_id, theme, created_at)
companies(id, cnpj, legal_name, trade_name, main_address_id, monthly_limit_default, created_by)
company_members(company_id, profile_id, role: 'admin'|'solicitante', monthly_limit, invited_at, accepted_at)
addresses(id, owner_profile_id|company_id, label, street, number, district, city_id, lat, lng, notes, is_favorite)
recipients(id, owner, name, phone, address_id)
couriers(profile_id PK, bio, years_exp, rating_avg, rating_count, show_rate, verified_at, status: 'pendente'|'em_analise'|'aprovado'|'bloqueado', online, last_lat, last_lng, last_seen_at)
courier_vehicles(id, courier_id, model, plate, year, crlv_doc_id)
courier_documents(id, courier_id, kind: 'cnh_frente'|'cnh_verso'|'crlv'|'selfie', storage_path, status: 'enviado'|'em_analise'|'aprovado'|'recusado', reviewer_id, reason, reviewed_at)
courier_equipment(courier_id, item)  -- baú, bag térmica, capa de chuva, suporte de celular…
courier_pricing(courier_id, shift_price, extra_hour, min_delivery, per_km, fuel_rule: 'incluso'|'parte', updated_at)
courier_availability(id, courier_id, weekday|date, start, end, kind: 'disponivel'|'bloqueado')
pix_keys(id, courier_id, type, key_masked, key_encrypted, verified)
pricing_rules(id, city_id, base, per_km, small_fee, medium_fee, large_fee, night_mult, platform_fee_pct, min_fare, valid_from)
orders(id, code 'MF-#####', type: 'express'|'empresa'|'agendada'|'recorrente', customer_id, company_id, courier_id,
       pickup_address_id, dropoff_address_id, category, size, weight_kg, notes, recipient_id,
       distance_km, duration_min, price_base, price_distance, price_fees, price_total,
       payment_method: 'pix'|'cartao'|'dinheiro', payment_status, status, security_code (4 dígitos, hash),
       scheduled_for, recurrence_rule, created_at)
order_events(id, order_id, status, actor_id, lat, lng, created_at)   -- trilha de auditoria
order_offers(id, order_id|shift_id, courier_id, amount, expires_at, response: 'aceita'|'recusada'|'expirada', responded_at)
shifts(id, company_id|customer_id, courier_id, date, start, end, address_id, fuel_included, per_delivery_fee_included,
       notes, courier_amount, extra_hours, fees, total, status: 'aguardando'|'confirmado'|'recusado'|'cancelado'|'concluido', respond_by)
proof_of_delivery(order_id, photo_path, received_by, signed_at)
ratings(id, order_id|shift_id, from_profile, to_profile, stars, tags[], comment, created_at)
reports(id, reporter_id, target_profile_id, order_id, reason, status, resolved_by)
messages(id, thread_id, sender_id, body, created_at)  ;  threads(id, order_id|shift_id)
wallet_entries(id, courier_id, kind: 'ganho'|'taxa'|'saque'|'ajuste', amount, order_id, created_at)
payouts(id, courier_id, amount, pix_key_id, status, provider_ref, requested_at, paid_at)
notifications(id, profile_id, channel: 'push'|'whatsapp'|'sms', template, payload, sent_at, status)
support_tickets(id, opener_id, order_id, category, status, priority, assignee_id)
admin_audit(id, admin_id, action, entity, entity_id, diff, created_at)
```

- Cada tabela tem RLS. O cliente vê só os próprios dados. O membro de empresa vê os da empresa. O motoboy vê as ofertas dele e os pedidos atribuídos. O admin acessa via papel `admin`, verificado por claim JWT.

## 5. Regras de negócio

**Preço (Express)**
- `total = max(min_fare, base + distance_km × per_km + taxa_tamanho) × multiplicador_noturno`.
- Taxa da plataforma = `platform_fee_pct`.
- Mostrar o detalhamento base + distância + taxas = total, como na tela de solicitação.
- O cálculo fica em `packages/core/pricing.ts`, com testes.

**Máquina de estados do pedido**
- `pendente → buscando → aceita → a_caminho_retirada → coletado → em_transito → entregue`.
- Saídas: `cancelada` (cliente/motoboy/admin com motivo) e `sem_profissionais` (depois de N ofertas expiradas, oferecer aumentar valor, agendar ou tentar de novo).
- Cada transição grava em `order_events` e dispara Realtime + push.

**Ofertas ao motoboy**
- Enviar aos online mais próximos, ordenados por distância e nota.
- Prazo de 30s para entrega e 10 min para turno, com contagem regressiva na tela cheia.
- Recusar não afeta a avaliação.
- A oferta expirada passa para o próximo.

**Código de segurança**
- 4 dígitos, gerado na criação e mostrado só ao cliente/destinatário.
- O motoboy digita na etapa "Entrega".
- Até 5 tentativas; depois disso, aciona o suporte.

**Turnos**
- O cliente/empresa escolhe o profissional, a data e o horário.
- Mostrar claramente se combustível e taxa por entrega estão inclusos.
- Resumo: valor do profissional + horas adicionais + taxas = total.
- Estado "Aguardando confirmação" com prazo; o cliente pode cancelar ou buscar outro.
- Depois do aceite, o horário fica reservado na agenda do motoboy (`courier_availability` + `shifts`).

**Preços do motoboy**
- Editáveis por ele: turno, hora adicional, mínimo por entrega, por km e regra de combustível.
- O app mostra o "valor que o cliente vê" (com a taxa da plataforma).

**Ganhos**
- `wallet_entries` como livro-razão.
- Saque via Pix para chave verificada; limite de 1 saque grátis por dia.

**Cadastro do motoboy**
- Etapas: dados, moto, 4 documentos, chave Pix e preços.
- Só pode ficar online com `status='aprovado'`.
- Documento vencendo gera aviso e estado "documentação pendente".

**Empresa**
- O CNPJ é validado e preenchido automaticamente (BrasilAPI).
- O admin da empresa convida colaboradores e define limite mensal por colaborador.
- Entregas recorrentes via `recurrence_rule` (RRULE) + cron (pg_cron/Edge Function).

## 6. Autenticação

- Login por telefone com OTP por SMS (Supabase Auth + Twilio), Google e Apple. E-mail e senha como alternativa.
- Fluxo igual a `MotoFreela Acesso.dc.html`: boas-vindas → perfil (cliente/empresa/motoboy) → telefone → código de 6 dígitos → cadastro.
- Admin: e-mail corporativo + senha + TOTP obrigatório; acesso restrito por papel.
- Aceite de Termos e Política de Privacidade gravado com data e versão (LGPD). Exclusão de conta disponível no Perfil.

## 7. Telas a implementar (fidelidade às referências)

**App do Cliente** (`design/MotoFreela App Cliente v3.dc.html`)
- Início.
- Solicitação em etapas: retirada, destino, categoria, tamanho/peso/observações, destinatário, rota, preço, pagamento e confirmação.
- Acompanhamento (todos os estados), chat/ligação, código de segurança, comprovante e avaliação.
- Estados: pendente, aceita, coleta, trânsito, concluída, cancelada, sem profissionais.
- Atividade com filtros e detalhe.
- Modo Empresa: painel, ações, endereços, destinatários e colaboradores.
- Catálogo de motoboys com filtros, perfil profissional e contratação por turno.
- Aguardando confirmação e reservado.

**App do Motoboy** (`design/MotoFreela App Motoboy v4.dc.html`)
- Dashboard: cartão grafite com Online/Offline e ganhos.
- Central de oportunidades (abas: avulsas, turnos, agendados).
- Recebimento em tela cheia com contagem regressiva.
- Simulação de mensagens do WhatsApp.
- Execução: retirada → coleta → trânsito → código → concluída, com um botão grande por etapa.
- Agenda semanal/mensal com edição de disponibilidade.
- Preços, Ganhos (extrato, Pix, saque), Avaliações, Perfil, Documentação e Suporte.
- Estados: offline, sem oportunidades, expirada, aceita, recusada, cancelada, pagamento recebido, documentação pendente, erro de conexão.
- Carregamento (skeleton).
- Modo claro e escuro.

**Painel Admin** (`design/MotoFreela Painel Admin.dc.html`)
- Visão geral com KPIs e faturamento.
- Mapa ao vivo.
- Motoboys: aprovação de documentos com fila, visualizador e aprovar/recusar com motivo.
- Clientes e empresas.
- Financeiro: repasses, Pix, taxas e conciliação.
- Preços e regras por cidade.
- Suporte e ocorrências.
- Avaliações e denúncias.
- Relatórios com exportação CSV.
- Configurações e permissões (papéis: super-admin, operação, financeiro, suporte).

## 8. Integrações (todas atrás de interfaces + mocks)

- **`MapsProvider`:** autocomplete, geocode, rota, distância e ETA.
- **`PaymentProvider`:** `createPixCharge`, `chargeCard`, `refund`, `payout` e webhook de confirmação.
- **`MessagingProvider`:** templates aprovados do WhatsApp (nova oportunidade, nova entrega, lembrete de turno, pagamento recebido, cancelamento e alteração), com botões interativos Aceitar/Recusar/Ver detalhes. O webhook de resposta chama o mesmo endpoint do app.
- **`PushProvider`:** Expo push tokens por dispositivo.
- **Localização do motoboy:** envio em segundo plano a cada 10s quando online/em entrega (expo-location + TaskManager). Gravar em `couriers.last_*` e broadcast via Realtime.

## 9. Ordem de entrega (faça em etapas e pare para eu revisar no fim de cada uma)

1. Monorepo, tokens, fontes, ícones, componentes base (Button, Input, Chip, Card, ListGroup, Badge, BottomSheet, Modal, TabBar 2a, Skeleton, EmptyState) e Storybook/preview.
2. Supabase: migrations, RLS, seeds realistas de Mateus Leme (ruas, comércios, 12 motoboys, preços), tipos gerados.
3. Auth e cadastro (três perfis + admin).
4. App do Cliente: Início → Solicitação → Acompanhamento (com motoboy simulado).
5. App do Motoboy: Dashboard → Oportunidades → Recebimento → Execução, com Realtime ponta a ponta.
6. Turnos, agenda, preços, catálogo e perfil profissional.
7. Ganhos, carteira, saque (mock), avaliações e denúncias.
8. Modo Empresa completo e entregas recorrentes.
9. Painel Admin.
10. Integrações reais por flag, testes, CI (GitHub Actions), EAS Build e checklist das lojas.

## 10. Critérios de qualidade

- TypeScript `strict`, ESLint + Prettier, sem `any`.
- Comparar cada tela com a referência lado a lado antes de concluir a etapa.
- Acessibilidade: rótulos, contraste AA, alvos de toque de 44px, suporte a fonte grande.
- Offline: estado "sem conexão" e fila de ações do motoboy durante a entrega.
- Dados sensíveis (CPF, chave Pix, documentos) criptografados ou em bucket privado com URL assinada.
- Logs de auditoria em toda ação do admin.
- README com setup local (`pnpm i`, `supabase start`, `pnpm dev`) e `.env.example` com todas as chaves.

Comece pela Etapa 1. Antes de escrever código, mostre a árvore de pastas e o plano da etapa.
