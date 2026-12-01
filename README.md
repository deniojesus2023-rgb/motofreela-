# MotoFreela

Plataforma que conecta pessoas e comércios a motoboys freelancers: entregas avulsas (Express), entregas para empresas (sob demanda, recorrentes e agendadas) e contratação por turno. Lançamento em Mateus Leme (MG).

> Especificação completa: [`docs/PROMPT-MESTRE-CLAUDE-CODE.md`](docs/PROMPT-MESTRE-CLAUDE-CODE.md).
> Fonte da verdade visual: as telas em [`design/`](design/) (abra os `.dc.html` no navegador).

## Estrutura

```
motofreela/
├── apps/
│   ├── cliente/        Expo + Expo Router + NativeWind — app do Cliente (PF e Empresa)
│   ├── motoboy/        Expo — "MotoFreela Parceiro", modo claro/escuro
│   └── admin/          Next.js 15 (App Router) + Tailwind + componentes estilo shadcn/ui
├── packages/
│   ├── core/           preço, máquina de estados do pedido, validadores, formatação (Vitest)
│   ├── ui/             tokens, preset Tailwind, tema e componentes React Native
│   ├── db/             cliente Supabase, migrations e tipos (Etapa 2)
│   └── config/         tsconfig e ESLint compartilhados
├── design/             telas de referência (.dc.html)
├── logo/               SVGs finais da marca
└── docs/               prompt mestre e pacote original
```

## Setup local

Requisitos: Node 20+ e pnpm 10 (`corepack enable`).

```bash
pnpm i
```

```bash
cp .env.example .env
```

```bash
pnpm dev:cliente   # Expo (abra no Expo Go ou pressione w para web)
```

```bash
pnpm dev:motoboy
```

```bash
pnpm dev:admin     # http://localhost:3000
```

Os apps apontam para o projeto Supabase **motofreela-dev**, que agora é o **banco de produção** (plano grátis, sem dados de teste). **Para desenvolver, use o Supabase local** com o seed e os testes (veja [Banco de dados](#banco-de-dados-etapa-2)): não crie pedidos de teste no banco de produção.

### Verificações

```bash
pnpm test && pnpm typecheck && pnpm lint
```

## Design system (Etapa 1)

- **Tokens** em `packages/ui/src/tokens.ts`: cores (claro e escuro), raios, tipografia, tamanhos, a sombra única da barra inferior.
- **Preset Tailwind** (`@motofreela/ui/tailwind-preset`) usado pelo admin e pelo NativeWind dos apps; cores semânticas por variável CSS (`--mf-*`) para o modo escuro.
- **Componentes nativos** (`@motofreela/ui/native`): `Text`/`SectionLabel`, `Icon` (Lucide, traço 1,6), `Button`, `IconButton`, `Input`, `Switch`, `Segmented`, `Chip`, `Badge`, `Card`, `ListGroup`/`ListItem`, `BottomSheet`, `Modal`, `TabBar` (padrão 2a), `Skeleton`, `EmptyState`, `Logo`, `Screen`/`Header`.
- **Prévia** (no lugar do Storybook): rota `/preview` em cada app e no admin.
- Fontes: Plus Jakarta Sans (títulos e números) e Inter (texto), via `@expo-google-fonts` e `next/font`.

## Regras já implementadas em `packages/core`

- `quoteExpress`: `frete = max(mínimo, base + km × por_km + taxa_tamanho) × noturno`; `total = frete + taxa de serviço`. Reproduz o exemplo da tela (3,2 km, médio = R$ 15,26).
- `quoteShift`: valor do profissional + horas adicionais + combustível + taxa por entrega + taxa da plataforma (8%).
- Máquina de estados do pedido com atores, motivo obrigatório para cancelar e código de segurança obrigatório para concluir.
- Validação de CPF, CNPJ, telefone (E.164), placa; formatação BRL, datas (America/Sao_Paulo), código `MF-#####`.

## Banco de dados (Etapa 2)

Supabase (Postgres 17) com RLS em **todas** as tabelas. Tudo em `packages/db/supabase/`:

| Arquivo                             | O que faz                                                                                                                                                                           |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `migrations/*_base.sql`             | Enums, schema `private`, chave de criptografia no Vault, helpers de papel (claims do JWT)                                                                                           |
| `migrations/*_tables.sql`           | As 31 tabelas do modelo de dados                                                                                                                                                    |
| `migrations/*_logic.sql`            | Máquina de estados, ofertas, código de segurança, preço no servidor, CPF/Pix criptografados, auditoria do admin                                                                     |
| `migrations/*_rls.sql`              | Policies por perfil + catálogo público de motoboys                                                                                                                                  |
| `migrations/*_storage_realtime.sql` | Buckets (`documentos` e `comprovantes` privados, `avatars` público) e tabelas no Realtime                                                                                           |
| `migrations/*_auth_hook.sql`        | Hook que coloca `user_role`/`admin_role` no JWT                                                                                                                                     |
| `seed.sql`                          | Mateus Leme: 12 motoboys (9 aprovados, 3 em análise), 8 clientes/membros, 4 admins, 5 empresas, 9 pedidos, 2 turnos, saques, chamados e denúncias. Gerado por `scripts/gen-seed.py` |
| `tests/rls.test.sql`                | 35 testes que se passam por cada perfil e conferem o que cada um vê e pode fazer                                                                                                    |

**Regras garantidas pelo banco** (não dá para burlar pelo app):

- Pedido só muda de status pela RPC `transition_order` / `respond_offer`, seguindo a mesma máquina de estados do `packages/core` (um teste compara as duas).
- Preço calculado no servidor (`quote_express`), igual ao do app.
- Código de segurança: só o cliente vê (`get_security_code`); o motoboy valida (`verify_security_code`), com 5 tentativas e chamado automático no suporte.
- Motoboy só fica online com cadastro aprovado; não altera nota, status ou verificação.
- Ninguém vira admin pelo app; toda ação de admin vai para `admin_audit`.
- CPF e chave Pix criptografados (pgcrypto + chave no Supabase Vault).

### Usuários do seed

| Perfil                | Quem           | Login (dev)                 |
| --------------------- | -------------- | --------------------------- |
| Cliente               | Juliana Silva  | telefone +55 31 99000-2001  |
| Admin da Padaria Leme | Carlos Pereira | +55 31 99000-2004           |
| Motoboy               | Rafael Souza   | +55 31 99000-1001           |
| Super-admin           | Lucas Carvalho | lucas@equipe.motofreela.dev |

No Supabase local, esses telefones aceitam o código `123456` (`config.toml`). O login de verdade chega na Etapa 3.

### Supabase local

Requer Docker e a [Supabase CLI](https://supabase.com/docs/guides/local-development).

```bash
cd packages/db && supabase start
```

```bash
cd packages/db && supabase db reset
```

O `db reset` aplica as migrations e o seed. Para rodar os testes de acesso, execute `supabase/tests/rls.test.sql` no SQL Editor (ou `psql`).

### Tipos

```bash
pnpm --filter @motofreela/db gen:types
```

## Login e cadastro (Etapa 3)

| App      | Fluxo                                                                                                                                                                                                                    |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cliente  | Boas-vindas → perfil (cliente/empresa) → celular → código → seus dados (CPF, e-mail, aceite dos Termos) → conta criada. Empresa: + dados da empresa (CNPJ preenchido pela BrasilAPI) → equipe (convites e limite mensal) |
| Parceiro | Boas-vindas → celular → código → etapas: dados, moto, 4 documentos (foto, bucket privado), chave Pix, preços (com "como o cliente vê") → em análise. Só entra nas abas com cadastro aprovado                             |
| Admin    | E-mail + senha → TOTP obrigatório (QR code no primeiro acesso). Painel só abre com papel `admin` e nível `aal2`                                                                                                          |

- **Código por SMS:** Edge Function `auth-otp` (`packages/db/supabase/functions`). Gera e confere códigos de 6 dígitos (10 min, 5 tentativas, 5 envios/hora). Enquanto `SMS_LIVE` não for `true` (com chaves do Twilio), a tela mostra o código: "Teste com 482731".
- **Google e Apple:** botões prontos; ligados quando houver as credenciais de produção.
- **Porteiro de rotas** em cada app: leva cada pessoa ao lugar certo (acesso, cadastro, análise ou app) conforme a sessão, o papel e o status.
- **LGPD:** aceite de Termos/Privacidade gravado com versão; Perfil → Excluir conta anonimiza os dados e bloqueia o login.
- **Papel do usuário:** vem do claim do JWT (hook) e, se ausente, é lido do banco; as regras de acesso funcionam mesmo sem o hook.

## Pedido e acompanhamento (Etapa 4)

- **Início:** saudação, "Enviar objeto", atalhos, motoboys online no mapa, endereços favoritos, entregas recentes e a entrega em andamento.
- **Solicitação em 2 etapas:** retirada e destino (busca em endereços salvos e lugares de Mateus Leme), categoria, tamanho, observações, quem recebe, detalhamento do preço e forma de pagamento.
- **`create_express_order`:** o servidor calcula distância (linha reta × 1,3 até o Google Maps) e preço, salva endereços novos e já coloca o pedido em `buscando`. Pix e cartão são aprovados pelo pagamento simulado; dinheiro fica pendente.
- **Acompanhamento ao vivo (Realtime):** buscando, aceito, a caminho, coletado, em trânsito (com código de entrega), entregue, cancelado (com motivo e estorno) e sem profissionais (bônus de R$ 2/4/6, tentar de novo).
- **Comprovante e avaliação** (estrelas e elogios) e **Atividade** com filtros.
- **Motoboy simulado** (`dev_simulate_step`): escolhe o parceiro online e livre mais próximo, que aceita, se desloca, coleta e entrega com o código, tudo pela máquina de estados real. Só funciona com `EXPO_PUBLIC_SIMULATION=true` no app **e** a configuração `simulation` ligada no banco (`private.settings`). Em produção, deixe as duas desligadas.
- **Mapa:** desenho estilizado com as posições reais, até existir a chave do Google Maps.
- Testes: `supabase/tests/order_flow.test.sql` (14 verificações do fluxo, desfeitas no fim).

## App do parceiro em tempo real (Etapa 5)

- **Despacho automático:** ao entrar em `buscando`, o pedido gera ofertas para os 3 parceiros online, aprovados e livres mais perto da retirada (30 s para responder). Venceu ou recusou, vai para os próximos; depois de 5 sem resposta, vira `sem_profissionais`. O `pg_cron` vence ofertas a cada 15 s (`expire_offers`).
- **Início:** ficar online/offline (envia a posição; GPS a cada 10 s no celular, só dentro da área atendida), ganhos de hoje/semana/mês (`courier_dashboard`), entrega em andamento, solicitações com Recusar/Aceitar e reputação.
- **Ofertas:** central com avulsas e turnos, estados offline e vazio. Oferta nova abre em **tela cheia** com contagem de 30 s, mapa, valores e Aceitar/Recusar (Realtime em `order_offers`).
- **Execução em 5 etapas:** retirada → coleta → em trânsito → código do cliente (teclado, 5 tentativas, bloqueio com chamado no suporte) → concluída, com quem recebeu e foto opcional (bucket `comprovantes`). Navegar (Google Maps/Apple Maps), ligar, chat e SOS.
- **Chat do pedido** entre cliente e parceiro (tabela `messages`, Realtime), com respostas rápidas, nos dois apps.
- **WhatsApp (simulação):** cada oferta registra em `notifications` a mensagem que iria pelo WhatsApp Business; a tela mostra a conversa com os botões Aceitar, Recusar e Ver detalhes funcionando.
- Testes: `supabase/tests/dispatch.test.sql` (15 verificações: ofertas, recusa, vencimento, entrega com código, ganhos).

## Turnos, agenda e perfil profissional (Etapa 6)

- **Cliente:** Início → "Contratar motoboy" → catálogo com filtros (online, nota, combustível incluso, baú, experiência) → perfil profissional (números, apresentação, equipamentos, disponibilidade dos próximos dias, preços e avaliações) → contratação (data, início, duração, endereço, taxa por entrega, observações e resumo com a taxa da plataforma) → **aguardando confirmação** (contagem de 10 min, buscar outro ou cancelar) → **horário reservado** (mensagem, ligar, cancelar). Os turnos também aparecem em Atividade → Turnos.
- **Servidor:** `quote_shift` (mesma conta de `quoteShift` do core), `create_shift` (valida horário, conflitos e bloqueios da agenda; cria a oferta com prazo de 10 min e a mensagem de WhatsApp simulada), `cancel_shift` (parceiro precisa de motivo), `complete_shifts` (pg_cron a cada minuto: conclui turnos encerrados e credita o parceiro em `wallet_entries`).
- **Parceiro:** propostas de turno na aba Turnos e em tela cheia, próximo trabalho no Início, **Agenda** semanal e mensal (toque em Manhã/Tarde/Noite para liberar ou bloquear; turnos reservados ficam travados), detalhe do turno com chat, rota, ligar e cancelamento com motivo, **Perfil profissional** (apresentação, experiência e equipamentos que aparecem no catálogo) e Meus preços.
- **Simulação:** com `EXPO_PUBLIC_SIMULATION=true`, o profissional aceita a proposta depois de 30 s (`dev_simulate_shift`), para testar sem um segundo celular.
- Testes: `supabase/tests/shifts.test.sql` (15 verificações).

## Ganhos, saque, avaliações, documentos e suporte (Etapa 7)

- **Ganhos:** hoje, últimos 7 dias e mês (com gráfico), saldo disponível, chave Pix, **saque via Pix** (`request_payout`: mínimo de R$ 10, 1º saque do dia grátis, depois R$ 1,50; o pagamento simulado paga na hora) e extrato de `wallet_entries` com exportação em CSV.
- **Avaliações recebidas:** média, distribuição por estrelas, elogios mais citados e filtros.
- **Documentação:** situação de cada documento (aprovado, em análise, recusado com motivo, vencendo, vencido) e envio de foto nova. Documento recusado, vencido ou faltando marca `docs_pending` (gatilho + verificação diária às 3h05) e **bloqueia o online** até o envio.
- **Suporte (cliente e parceiro):** emergência 190 no app do parceiro, busca nas perguntas frequentes, temas, chamados com **conversa em tempo real** (`open_ticket`; a primeira resposta do plantão chega na hora) e atalho a partir do pedido.
- **Denúncias:** cliente denuncia o motoboy e o parceiro denuncia o cliente, sempre ligadas a um pedido entre os dois (garantido no banco).
- Testes: `supabase/tests/wallet_support.test.sql` (11 verificações).

## Modo empresa, agendadas e recorrentes (Etapa 8)

- **Modo empresa:** quem faz parte de uma empresa troca entre "Pessoal" e a empresa no Início (fica salvo no aparelho). O painel mostra entregas de hoje, em andamento, gasto do mês, limite do colaborador, próximas contratações (agendadas, recorrentes e turnos) e profissionais favoritos.
- **Pagamento faturado:** pedidos e turnos da empresa entram na fatura mensal (`payment_method = faturado`, pagamento autorizado). O **limite mensal por colaborador** é conferido no servidor (pedidos e turnos); administradores não têm limite.
- **Cadastros:** endereços da empresa, destinatários frequentes e equipe (convite por celular com limite, ajuste de limite, convites pendentes).
- **Agendar e repetir:** na revisão do pedido, "Agora", "Agendar" (data e hora, de 15 min a 60 dias) ou "Repetir" (dias da semana). O pedido fica em `pendente` e o `pg_cron` (`release_scheduled_orders`, a cada minuto) começa a busca 10 minutos antes. Repetições usam RRULE (`FREQ=WEEKLY;BYDAY=MO,WE,FR`): a cada ocorrência nasce um pedido filho e o modelo avança para a próxima data; "Encerrar repetição" cancela o modelo.
- **Parceiro:** aba "Agendados" na Central com as entregas marcadas na cidade nos próximos 3 dias.
- Testes: `supabase/tests/company.test.sql` (11 verificações).

## Painel admin (Etapa 9)

Acesso em `apps/admin` (e-mail + senha + TOTP). Cada área chama funções `admin_*` no banco, que conferem o papel; toda alteração feita por admin vai para `admin_audit`.

| Área                   | O que faz                                                                                                                                                                               | Papéis               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| Visão geral            | Entregas de hoje, parceiros online, GMV e receita do mês, gráfico de 14 dias, alertas (fila, documentos, chamados, denúncias, sem profissionais)                                        | todos                |
| Mapa ao vivo           | Parceiros online (livres/em entrega) e pedidos ativos, atualizado a cada 10 s                                                                                                           | operação, suporte    |
| Motoboys               | Fila de aprovação, visualizador dos documentos (URL assinada do bucket privado), aprovar/recusar documento com motivo e validade, aprovar cadastro, pedir ajustes, bloquear/desbloquear | operação             |
| Clientes e empresas    | Busca, pedidos e gasto por cliente; empresas com colaboradores e valor a faturar no mês                                                                                                 | todos                |
| Financeiro             | Conciliação diária (GMV, receita, ganhos, saques, dinheiro), saldo a pagar, saques com "marcar falha" (estorna ao parceiro), CSV                                                        | financeiro           |
| Preços e regras        | Regra por cidade com prévia "como o cliente vê"; cada publicação cria uma versão nova (histórico)                                                                                       | operação, financeiro |
| Suporte                | Chamados por prioridade, conversa em tempo real, respostas rápidas, situação e responsável                                                                                              | suporte, operação    |
| Avaliações e denúncias | Denúncias (analisar, resolver, descartar, bloquear parceiro) e avaliações (remover)                                                                                                     | suporte, operação    |
| Relatórios             | CSV de pedidos, turnos, saques e motoboys por período                                                                                                                                   | todos                |
| Configurações          | Motoboy simulado liga/desliga, taxa e mínimo de saque, papéis da equipe e auditoria                                                                                                     | super-admin          |

## Integrações, CI e lançamento (Etapa 10)

- **Provedores atrás de flags** (`supabase/functions/_shared/providers.ts`): cada um tem versão real e simulada; a real só liga com `*_LIVE=true` e as chaves nos secrets das Edge Functions.
  - `maps`: distância de rota (Google Routes API) e sugestões de endereço (Places). A distância real vai para `route_cache` e o servidor usa no preço (`private.route_km`); sem chave, linha reta × 1,3.
  - `payments`: Pix pelo Mercado Pago e webhook que confirma o pagamento (`confirm_payment`). Com `payments_live` ligado, Pix/cartão ficam "pendente" até o webhook.
  - `notify`: o banco chama a função a cada notificação nova (pg_net). Envia **push pela Expo** para os aparelhos da pessoa e, com `WHATSAPP_LIVE`, a mensagem pelo WhatsApp Cloud API com os botões.
- **Push nos apps:** depois do login, o celular pede permissão e grava o token em `push_tokens` (só em aparelho real; no navegador não faz nada).
- **CI** (`.github/workflows/ci.yml`): formatação, lint, tipos, testes, build do admin e export web dos apps em cada PR.
- **EAS Build** (`apps/*/eas.json`): perfis `development`, `preview` (APK interno) e `production` (simulação desligada).
- **Lançamento:** passo a passo em [`docs/LANCAMENTO.md`](docs/LANCAMENTO.md) (banco de produção, secrets, builds, lojas e operação).

### Testes do banco

Rode no SQL Editor (como `postgres`) e depois `select * from mf_tests.<nome>()`. Tudo é desfeito ao final de cada teste.

| Arquivo                   | Verificações |
| ------------------------- | ------------ |
| `rls.test.sql`            | 35           |
| `order_flow.test.sql`     | 14           |
| `dispatch.test.sql`       | 15           |
| `shifts.test.sql`         | 15           |
| `wallet_support.test.sql` | 11           |
| `company.test.sql`        | 11           |

## App web instalável, notificações e sininho

- **Instalar na tela inicial (PWA):** os dois apps têm manifesto, ícones e service worker. Na primeira visita pelo celular aparece um guia: no Android, botão "Instalar app"; no iPhone, o passo a passo pelo botão Compartilhar → "Adicionar à Tela de Início". "Agora não" volta depois de 3 dias; dá para abrir de novo no Perfil ("Instalar o app na tela inicial").
- **Push no navegador (Web Push):** o cartão "Ative as notificações" (Início e sininho) pede permissão e salva a inscrição em `push_tokens` (`platform = web`). No iPhone, o push só funciona com o app aberto pela tela inicial (iOS 16.4+); o cartão orienta a instalar primeiro. Chave pública em `EXPO_PUBLIC_VAPID_KEY`; a privada fica no Vault (`mf_vapid`).
- **Push no app nativo:** Expo, com o alerta de nova entrega (já existia).
- **Sininho:** lista em tempo real com contador de não lidas, "marcar todas como lidas" e toque que abre a tela certa. O banco cria os avisos sozinho: motoboy aceitou, coletou, saiu para entrega, entregue, sem profissionais, cancelado, agendada começou, turno aceito/recusado, mensagens do chat e respostas do suporte (para o cliente); nova entrega/turno, cancelamento do cliente, mensagens, pagamento e cadastro (para o parceiro).
- Cada aviso novo aciona a Edge Function `notify`, que envia push nativo e web (inscrições vencidas são removidas sozinhas).

## Sons

Sons próprios do MotoFreela, gerados por código em `packages/ui/scripts/gen-sounds.py` (sem direitos de terceiros), tocados por `playSound`/`startLoop` em `@motofreela/ui/native` (expo-audio + vibração). Cada app tem "Sons e vibração" no Perfil; o painel tem o mesmo em Configurações.

| App      | Momento                                                            | Som                                                                                  |
| -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| Parceiro | Nova entrega ou turno (tela cheia)                                 | `oferta`, chamativo, **repete até responder**, com vibração; `tique` nos últimos 5 s |
| Parceiro | Aceitou / perdeu a oferta                                          | `confirmar` / `suave`                                                                |
| Parceiro | Código certo / errado                                              | `confirmar` / `erro`                                                                 |
| Parceiro | Entrega concluída, saque Pix                                       | `dinheiro`                                                                           |
| Parceiro | Cliente cancelou durante a entrega                                 | `alerta`                                                                             |
| Parceiro | Ficar online/offline; turno cancelado, cadastro ou documento       | `clique`; `atencao` / `sucesso`                                                      |
| Cliente  | Pedido enviado / agendado                                          | `enviado` / `confirmar`                                                              |
| Cliente  | Motoboy encontrado                                                 | `encontrado`                                                                         |
| Cliente  | Coletado, saiu para entrega, agendada começou                      | `aviso`                                                                              |
| Cliente  | Entregue; turno aceito                                             | `sucesso`                                                                            |
| Cliente  | Sem profissionais / cancelado ou turno recusado                    | `atencao` / `suave`                                                                  |
| Ambos    | Mensagem nova no chat ou do suporte                                | `mensagem`                                                                           |
| Painel   | Chamado urgente / sem profissionais ou denúncia / cadastro na fila | `alerta` / `atencao` / `aviso`                                                       |

Com o app fechado, a notificação push de nova entrega usa o mesmo alerta (canal "ofertas" no Android, `oferta.wav` no iOS). No navegador, o som começa a funcionar depois do primeiro toque na página (regra dos navegadores).

## Produção no plano grátis

- **Banco:** o projeto `motofreela-dev` foi limpo e virou produção (cópia dos dados de teste guardada no schema privado `backup_teste`). Motoboy simulado desligado (`private.settings.simulation = false` e `EXPO_PUBLIC_SIMULATION=false`). Os testes SQL (`mf_tests`) rodam só no Supabase local, com o seed.
- **Não pausar:** `.github/workflows/keepalive.yml` faz uma consulta leve a cada 2 dias (o plano grátis pausa após 7 dias sem uso).
- **Backup:** `.github/workflows/backup.yml` gera um backup semanal **criptografado** (o repositório é público) e guarda 30 dias. Cadastre os secrets `SUPABASE_DB_URL` (string "Session pooler") e `BACKUP_PASSPHRASE`.
- **Fotos:** documentos e comprovantes são reduzidos para ~200 KB antes do envio (cabem no 1 GB grátis).
- **Hospedagem:** os três apps são sites estáticos no Cloudflare Workers (grátis, uso comercial permitido, sem limite diário de publicações). A própria Cloudflare builda e publica a cada push na `main` (Workers Builds ligado ao GitHub); a configuração de cada app está em `wrangler.jsonc`:
  - cliente: https://motofreela-cliente.deniojesus2023.workers.dev (`apps/cliente/dist`)
  - parceiro: https://motofreela-parceiro.deniojesus2023.workers.dev (`apps/motoboy/dist`)
  - admin: https://motofreela-admin.deniojesus2023.workers.dev (`apps/admin/out`, Next com `output: 'export'`)
  - painel da empresa: https://motofreela-empresa.deniojesus2023.workers.dev (`apps/empresa/out`, Next com `output: 'export'`)
  - No painel da Cloudflare, cada projeto usa o comando da build do `wrangler.jsonc` e `npx wrangler deploy --config apps/<app>/wrangler.jsonc` como comando de implantação. Cabeçalhos ficam em `public/_headers`.

## Segurança

Nenhum pagamento, mensagem ou contratação real acontece até haver chaves de produção e `PAYMENTS_LIVE=true` / `WHATSAPP_LIVE=true`. Chaves de servidor (Maps, Supabase service role, gateways) só vivem em Edge Functions, nunca nos apps.

## Painel da empresa (`apps/empresa`)

Site para usar no computador, para as empresas clientes. A pessoa entra com a mesma conta do app MotoFreela (celular e código, ou e-mail e senha) e vê só as empresas de que faz parte.

- **Início:** gasto do mês, entregas de hoje, em andamento, equipe, próximas entregas agendadas e os motoboys que mais atendem.
- **Pedir entrega:**
  - Retirada e entrega com busca de endereço (salvos da empresa e lugares da cidade).
  - Tipo, tamanho, quem recebe e observações.
  - Agora, agendar ou repetir toda semana.
  - Sempre faturado na empresa.
- **Entregas:** lista do mês com status ao vivo, filtros, detalhe de cada pedido e planilha (CSV).
- **Agendadas:** entregas com dia marcado e repetições, com cancelar e encerrar.
- **Equipe** (só administrador): colaboradores, gasto e limite mensal de cada um, e convite por celular.
- **Faturas** (só administrador): entregas concluídas e turnos faturados do mês, total, planilha e impressão em PDF.

Tudo usa as RPCs e as regras de acesso (RLS) que já existem: `company_dashboard`, `company_team`, `invite_company_member`, `create_express_order`, `transition_order` e `search_places`. Publicação no Cloudflare Workers pelo `apps/empresa/wrangler.jsonc`.

## Mapas (17a claro · 17c escuro)

Os mapas usam o Google Maps no estilo da marca: `packages/ui/maps` traz os estilos (`mapa-claro.json`, `mapa-escuro.json`), os marcadores, as cores da rota e o carregador do SDK.

- **Onde aparecem:**
  - Apps no navegador: `MiniMap`, que usa o Google quando há `EXPO_PUBLIC_GOOGLE_MAPS_KEY`.
  - Painel admin: `CityMap`, que usa o Google quando há `NEXT_PUBLIC_GOOGLE_MAPS_KEY`.
  - Sem chave, aparece o mapa desenhado.
- **Rota:** a Edge Function `maps` (ação `route`) devolve `polyline` pela Routes API quando os secrets `MAPS_LIVE=true` e `GOOGLE_MAPS_KEY` estão no Supabase. O trecho já percorrido fica em cinza.
- **Cores por app:**
  - Cliente e painéis: sempre 17a (claro).
  - Parceiro: segue o tema do app (17a no claro, 17c no escuro).
- **App de loja (nativo):** por enquanto mostra o mapa desenhado; o mapa real entra com `react-native-maps` quando houver build para as lojas.
