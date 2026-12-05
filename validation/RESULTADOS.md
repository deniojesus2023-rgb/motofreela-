# Validação para piloto com pizzaria: resultados

## Rodada 2 · 05/12/2026: depois das correções

**Conclusão da rodada 2: pronto com condições** para um piloto controlado, desde que a migração `20261205100000_piloto_correcoes.sql` esteja aplicada no Supabase de produção e os apps tenham sido publicados de novo. As condições são:

- pagamento **em dinheiro** na entrega, porque Pix e cartão ainda não estão integrados;
- as conferências do ambiente publicado no fim deste documento: tempo real, push, tarefas automáticas e Postgres 17.

| Cenário                                            | Rodada 1 (02/12)                            | Rodada 2 (05/12)                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Pedido completo                                    | 27/27                                       | **27/27**                                                                                                                         |
| Clique duplo, 2 envios simultâneos (30 tentativas) | 30/30 duplicaram                            | **0/30** duplicaram                                                                                                               |
| Reenvio, concorrência e aceites simultâneos        | 10/14                                       | **15/15**                                                                                                                         |
| Falhas, recuperação e isolamento                   | 23/26                                       | **25/25**                                                                                                                         |
| Pico de 10 pedidos                                 | 10/10 entregues                             | **10/10** entregues                                                                                                               |
| Pico de 25 pedidos                                 | 17/25 entregues, 8 parados em "sem motoboy" | **25/25** entregues, nenhum parado                                                                                                |
| Pico de 50 pedidos                                 | 20/50 entregues, 30 parados                 | **50/50** entregues, sem ação manual. A última entrega saiu 73 min simulados depois do 1º pedido, pela capacidade de 10 motoboys. |
| Testes de tela (simulados)                         | 25/25, 1 com defeito conhecido              | **25/25**. O acompanhamento do cliente agora busca a cada 15 s.                                                                   |

**O que mudou:**

- **D1 · pedido duplicado:**
  - trava por cliente e loja no checkout;
  - chave de idempotência (`p_idem`): o reenvio devolve o mesmo pedido em vez de dar erro.
  - Arquivos: `20261205100000_piloto_correcoes.sql` e `apps/cliente/app/food/finalizar.tsx`.
- **D2 · motoboy desiste depois de aceitar:** outra entrega é procurada na hora. "Procurar de novo" também destrava entrega cancelada. Arquivo: `food_delivery_sync` e `food_redispatch`.
- **D3 · "sem motoboy" no pico:** volta a procurar sozinho a cada minuto, e também quando um motoboy fica livre ou entra online. Arquivo: `food_retry_dispatch`.
- **D4 · status parado no cliente:** o acompanhamento do Food busca o pedido a cada 15 s, como reserva do tempo real. Arquivo: `apps/cliente/app/food/pedido/[id].tsx`.
- **D5 · deadlock no aceite simultâneo:** os aceites entram em fila e quem perde vê "Este pedido já foi aceito por outro profissional". Arquivo: `respond_offer`.
- **D6 · painel com lista atrasada:** uma resposta antiga que chegue atrasada não sobrescreve a lista. Arquivo: `apps/restaurante/app/(painel)/pedidos/page.tsx`.
- **Aviso errado na entrega do Food:** o cliente não recebe mais "ninguém aceitou, aumente o valor".
- **D7 · prazo de aceite:** sobe de 3 para **10 min**.
  - A equipe da loja recebe lembrete aos 3 e aos 6 min, e o alarme do painel toca a cada minuto.
  - O admin é avisado aos 8 min.
  - A recusa automática só acontece aos 10 min, como último recurso.
  - Arquivos: `food_accept_reminders` e `apps/restaurante/app/(painel)/pedidos/page.tsx`.

**Ainda em aberto:**

- **D8:** o `seed.sql` falha num banco novo; só afeta o ambiente de desenvolvimento.
- **D9:** os apps nativos não foram testados.
- **Efeito colateral da busca automática:** um motoboy que deixou a oferta vencer pode receber a mesma entrega de novo enquanto estiver livre. Isso é intencional, porque a pizza já está pronta.

---

## Rodada 1 · 02/12/2026

- **Data:** 02/12/2026.
- **Branch:** `claude/happy-lamport-vkp9my`, igual ao `main` no commit **`7a4d36574937e6b5bc7ce02067a084648cb9a175`** (#47).
- **Banco de teste:** Postgres 16 **local e isolado** dentro do container de validação, com as 49 migrations do projeto e dados fictícios. **Nenhum teste gravou na produção** (Supabase `imokibfnwnkgfpeenzaf`).
- **Por que local:** a rede do container bloqueou as imagens do Supabase local e o download da API (PostgREST). Por isso, os testes de **tela** usam o Supabase simulado e os testes de **regra de negócio** usam o banco real local.

## Conclusão

**BLOQUEADO para o piloto até corrigir 3 defeitos** (D1, D2 e D3). São correções pequenas no banco. Depois delas, e com os testes rodados de novo, a situação vira **pronto com condições**:

- pagamento em dinheiro na entrega;
- equipe orientada sobre "Procurar de novo";
- as conferências do ambiente publicado listadas no fim.

**O que funcionou nos testes:**

- O pedido completo, com 27/27 verificações.
- A separação entre lojas, com 12/12 verificações.
- Nenhum pedido perdido.
- Nenhum despacho duplicado, nem com 50 pedidos em 15 min (comprimidos).
- Dois atendentes aceitando o mesmo pedido: só um aceite vale.
- Dois ou três motoboys aceitando a mesma entrega: só um vence.

**Por que ainda bloqueia:**

- **Pedido duplicado** em envios simultâneos: 30/30 tentativas.
- **Pedido travado** quando o motoboy desiste, sem a loja conseguir destravar.
- **Entregas paradas em "sem motoboy"** no pico (8/25 e 30/50), até alguém apertar "Procurar de novo".

---

## Resultado por cenário

| #   | Cenário                                                                   | Resultado                                                                              | Onde ver                                |
| --- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | --------------------------------------- |
| 1a  | Lint, tipos e testes unitários                                            | **Passou**: 21/21 tarefas, 76 testes                                                   | `evidence/01-lint-typecheck-test.log`   |
| 1b  | Build dos 5 apps (admin, restaurante, empresa, cliente web, parceiro web) | **Passou** (1 min 14 s)                                                                | `evidence/02-build.log`                 |
| 1c  | Testes de tela com **Supabase simulado**                                  | **Passou**: 25/25. Um deles é defeito conhecido marcado como esperado (D4).            | `evidence/03-e2e-mock-final.log`        |
| 1d  | Testes de banco que já existiam (`packages/db/tests`)                     | **Bloqueado**: dependem dos dados do ambiente remoto                                   | `evidence/04-db-tests-existentes.log`   |
| 1e  | Migrations num banco novo                                                 | **Passou**: 49/49                                                                      | `db/setup.sh`                           |
| 2   | Pedido completo, **banco real local**                                     | **Passou**: 27/27                                                                      | `evidence/02-pedido-completo.json`      |
| 2b  | Pix e cartão                                                              | **Pendente**: sem gateway, `payments_live = false`, o pedido nasce "pago" sem cobrança | idem                                    |
| 3   | Pico 10, 25 e 50 pedidos                                                  | **Falhou em parte**: nada perdido nem duplicado, mas entregas ficam paradas (D3)       | `evidence/03-pico-*.json`               |
| 4   | Reenvio e concorrência                                                    | **Falhou**: 10/14 e 0/2 (D1, D5)                                                       | `evidence/04-*.json`                    |
| 5   | Falhas e recuperação                                                      | **Falhou**: 11/14 (D2, D3) e 1 teste de tela (D4)                                      | `evidence/05-06-falhas-isolamento.json` |
| 6   | Separação entre lojas                                                     | **Passou**: 12/12                                                                      | idem                                    |

### 2. Pedido completo (banco real, com o login de cada papel)

**Como foi feito:** `./db/setup.sh && node scenarios/02-pedido-completo.mjs`. Usei as mesmas funções que os apps chamam:

- cliente: `food_quote` e `food_order_create`;
- painel: `restaurant_orders` e `food_order_transition`;
- parceiro: `respond_offer`, `transition_order` e `verify_security_code`.

**O que aconteceu, por etapa:**

- **Pedido:** salvo em 19,7 ms. Pizza R$ 59,90 + refrigerante R$ 12,00 = subtotal **R$ 71,90**. Frete **R$ 11,84** (2,4 km). Total **R$ 83,74**, igual ao orçamento mostrado.
- **Loja:**
  - o pedido aparece no painel como "novo";
  - o atendente 1 aceita;
  - a entrega fica "pendente" até 10 min antes de ficar pronta;
  - o atendente 2 marca pronto e o sistema busca motoboy na hora, com 3 ofertas aos mais próximos e nenhuma para os de fora do raio.
- **Motoboy:**
  - um aceita e as outras ofertas expiram;
  - ele passa por retirada, coletado e em trânsito;
  - o código errado é recusado e o código do cliente libera a entrega;
  - o ganho de R$ 9,51 é lançado uma única vez.
- **Visão de cada um:**
  - cliente: "entregue", com o pagamento em dinheiro marcado como pago na entrega, e a linha do tempo completa (novo → aceito → em preparo → pronto → coletado → em trânsito → entregue);
  - painel: "entregue", com o nome do motoboy;
  - parceiro: "entregue".

### 3. Pico (15 min comprimidos 10×: 90 s; rajada de 5 a 10 checkouts simultâneos; 2 atendentes; 10 motoboys)

**Como foi feito:** `ORDERS=<n> WINDOW_S=90 node scenarios/03-pico.mjs`.

| Pedidos | Tentativas | Salvos | Exibidos no painel | Despachos duplicados | Entregues no fim | Parados em "sem motoboy" |
| ------- | ---------- | ------ | ------------------ | -------------------- | ---------------- | ------------------------ |
| 10      | 10         | 10     | 10 (nos 2 painéis) | 0                    | 10               | 0                        |
| 25      | 25         | 25     | 25 (nos 2 painéis) | 0                    | 17               | **8**                    |
| 50      | 50         | 50     | 50 (nos 2 painéis) | 0                    | 20               | **30**                   |

| Tempo (ms)                                     | 10 pedidos p50 / p95 / pior | 25 pedidos         | 50 pedidos        |
| ---------------------------------------------- | --------------------------- | ------------------ | ----------------- |
| Salvar o pedido (checkout no banco)            | 29,7 / 46,7 / 46,7          | 10,2 / 86,2 / 86,4 | 8,8 / 83,5 / 86,2 |
| Aparecer no painel¹                            | 839 / 987 / 987             | 899 / 956 / 1016   | 498 / 962 / 983   |
| Busca da lista do painel (`restaurant_orders`) | 3,8 / 7,2 / 39,9            | 4,6 / 7,0 / 49,5   | 5,6 / 9,0 / 54,9  |

¹ Medido com cada painel buscando a lista a cada 1 s, no lugar do tempo real, que não roda aqui. Sem tempo real, o painel de verdade busca a cada **15 s**: no teste de tela, um pedido salvo durante a queda apareceu em **15,4 s**. A latência do tempo real precisa ser medida no ambiente publicado.

**Outros números:**

- **Erros no checkout:** 0.
- **Ganhos duplicados:** 0.
- **Os dois atendentes ao mesmo tempo:** tentaram responder o mesmo pedido 19, 50 e 100 vezes. Sempre só uma ação valeu e a outra recebeu "Este pedido já foi respondido".
- **Motoboys disputando a mesma oferta:** 12, 11 e 16 vezes, com respostas "Oferta já respondida" e **"deadlock detected"** (D5).
- **Buscas da lista em paralelo:** com dois painéis, no máximo 2 ao mesmo tempo. O banco não foi gargalo, com a busca abaixo de 10 ms no p95 e 50 pedidos ativos.

### 4. Reenvio e concorrência

**Como foi feito:** `node scenarios/04-reenvio-concorrencia.mjs` e `node scenarios/04b-taxa-duplicidade.mjs`.

| Teste                                              | Resultado                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 2 envios simultâneos do mesmo carrinho             | **Falhou**: **30/30** criaram 2 pedidos, tanto com cliente que já tinha histórico quanto no 1º pedido da conta (D1) |
| 10 envios simultâneos                              | Passou nessa rodada (1 pedido, 9 recusados). O resultado varia com a ordem de chegada.                              |
| Reenvio logo após a resposta se perder             | Passou: não duplica, mas o cliente recebe o erro "Você acabou de fazer um pedido…" em vez do pedido (D1)            |
| Reenvio do mesmo carrinho depois de 2 min          | **Falhou**: criou um 2º pedido (D1)                                                                                 |
| Toque duplo no botão, no navegador (teste de tela) | Passou: **1** chamada só, porque o botão trava                                                                      |
| 2 atendentes aceitam o mesmo pedido                | Passou: 1 aceite, 1 entrega e 1 evento                                                                              |
| 2 atendentes marcam pronto juntos                  | Passou: 1 vale, 3 ofertas e nenhuma duplicada                                                                       |
| 3 motoboys aceitam a mesma entrega                 | Passou: 1 vence. Os outros 2 receberam "deadlock detected" (D5).                                                    |
| Cliente cancela enquanto a loja aceita             | Passou: estado final "cancelado", sem entrega ativa                                                                 |

### 5. Falhas e recuperação

| Teste                                                           | Resultado                                                                                                                                                                                                              |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pedido salvo com o painel offline e sem tempo real              | Passou: aparece na busca seguinte, em 15,4 s no teste de tela                                                                                                                                                          |
| Recarregar o painel                                             | Passou: não duplica nem perde pedido                                                                                                                                                                                   |
| Loja recusa (Pix simulado)                                      | Passou: "recusado" e "estornado". Recusa sem motivo é bloqueada.                                                                                                                                                       |
| Prazo de aceite vencido (**3 min**)                             | Passou: o pedido é recusado sozinho, e aceitar depois disso é bloqueado                                                                                                                                                |
| Cliente cancela antes do aceite                                 | Passou                                                                                                                                                                                                                 |
| Nenhum motoboy online                                           | Passou: "sem motoboy". "Procurar de novo" despacha quando há motoboy livre.                                                                                                                                            |
| Motoboy volta a ficar livre                                     | **Falhou**: o sistema não procura de novo sozinho (D3)                                                                                                                                                                 |
| Motoboy desiste depois de aceitar                               | **Falhou**: a entrega é cancelada e **nenhuma nova é criada**. O pedido fica "pronto" sem entrega e a loja **não consegue destravar**: "Procurar de novo" responde "A entrega já está procurando ou com motoboy" (D2). |
| Acompanhamento do cliente (Food) sem tempo real (teste de tela) | **Falhou**: **0** buscas em 20 s. Só atualiza ao recarregar. (D4)                                                                                                                                                      |

### 6. Separação entre lojas (Pizzaria Piloto × Lanchonete Controle)

**Passou**, 12/12 verificações:

- **Painel:** a loja A não vê os pedidos da B.
- **Leitura direta da tabela:** a loja A não lê o pedido da B.
- **Aceite:** a loja A não aceita pedido da B, recebendo "Pedido não encontrado".
- **Atualização direta:** a loja A não altera pedido da B.
- **Conversas:** a loja A não vê as conversas da B.
- **Clientes:** um cliente não vê o pedido de outro.
- **Ofertas:** a oferta e o aviso vão só para os motoboys escolhidos, e outro motoboy não vê nem aceita.
- **Avisos de pedido novo:** chegam só para a equipe da loja.

Navegador × apps nativos: só os builds web foram testados (D9).

---

## Defeitos encontrados

| #      | Gravidade        | Defeito                                                                                                                                                                                                                                         | Impacto na operação                                                                                                                                                                                   | Arquivo                                                                                                                                               |
| ------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D1** | **Alta**         | `food_order_create` não tem chave de idempotência. A checagem "pedido nos últimos 2 min" roda **antes** de qualquer trava, então dois envios simultâneos passam. Reenvio depois de 2 min cria outro pedido.                                     | Pedido em dobro: duas pizzas, cobrança em dobro quando o Pix entrar e duas entregas. O botão evita o toque duplo, mas não o reenvio de rede, dois aparelhos ou abas, nem o app reenviando o carrinho. | `packages/db/supabase/migrations/20261203150000_rewards_redeem_checkout.sql` (função `food_order_create`) e `apps/cliente/app/food/finalizar.tsx:116` |
| **D2** | **Alta**         | Quando o motoboy desiste, a nova busca não acontece: `food_delivery_sync` liga `mf.food` antes de testar o caso "cancelada", que exige `mf.food` desligado. Além disso, `food_redispatch` só aceita "sem_profissionais".                        | O pedido pronto fica sem entrega. A loja não destrava pelo painel, e só o admin consegue resolver no banco.                                                                                           | `packages/db/supabase/migrations/20261203130000_food_flow.sql` (`food_delivery_sync` e `food_redispatch`)                                             |
| **D3** | **Alta no pico** | "sem_profissionais" não tenta de novo quando um motoboy fica livre. Se ninguém está livre na hora, o pedido vai direto para "sem motoboy".                                                                                                      | No pico: **8/25 e 30/50** entregas paradas até a equipe apertar "Procurar de novo" em cada uma. A pizza esfria.                                                                                       | `20261202110000_direct_hire.sql` (`dispatch_order`) e `20261130155736_dispatch.sql` (`expire_offers`)                                                 |
| **D4** | Média            | O acompanhamento do pedido do Food no app do cliente só atualiza pelo tempo real. Não há busca periódica.                                                                                                                                       | Se o tempo real cair, o cliente vê o status velho até recarregar e tende a ligar para a pizzaria.                                                                                                     | `apps/cliente/app/food/pedido/[id].tsx:119`                                                                                                           |
| **D5** | Média            | `respond_offer` dá _deadlock_ quando vários motoboys aceitam juntos, por causa da ordem das travas entre a oferta e as outras ofertas do pedido.                                                                                                | O resultado fica certo (só 1 vence), mas os outros veem "deadlock detected" em vez de "já foi aceito", e o banco registra erro.                                                                       | `20261130112739_logic.sql:441` (`respond_offer`)                                                                                                      |
| D6     | Média/baixa      | O painel busca a lista a cada evento, a cada 15 s e depois de cada ação, sem controlar buscas em andamento: uma resposta antiga pode sobrescrever uma nova. O tempo real só escuta `food_orders`, então a etapa do motoboy aparece em até 15 s. | Lista um pouco atrasada no pico. Pelo código, o risco é baixo, porque a busca leva menos de 10 ms. O comportamento com o tempo real de verdade não foi medido.                                        | `apps/restaurante/app/(painel)/pedidos/page.tsx:169-194`                                                                                              |
| D7     | Operacional      | O prazo para a loja aceitar é **3 min** (`food_accept_deadline_min`). Depois disso, o pedido é recusado sozinho.                                                                                                                                | No pico, com 2 atendentes, um pedido esquecido é perdido. Avaliar se o piloto precisa de 5 a 8 min.                                                                                                   | `private.settings` (painel admin, Configurações)                                                                                                      |
| D8     | Baixa            | O `seed.sql` do projeto falha num banco novo (`order_offers_one_pending`).                                                                                                                                                                      | Só afeta o ambiente de desenvolvimento.                                                                                                                                                               | `packages/db/supabase/seed.sql:203`                                                                                                                   |
| D9     | Info             | Os apps nativos (iOS e Android) não foram testados, só os builds web.                                                                                                                                                                           | Confirmar em aparelho.                                                                                                                                                                                | `apps/*/.maestro`                                                                                                                                     |

**Pedidos perdidos:** 0.
**Pedidos duplicados:** 30/30 com envio simultâneo, e 1 com reenvio depois de 2 min (D1).
**Despachos duplicados:** 0.
**Erros de status:**

- pedido "pronto" sem entrega ativa depois da desistência do motoboy (D2);
- "sem motoboy" sem nova busca automática (D3);
- status do cliente parado sem o tempo real (D4).

---

## Bloqueado aqui: confirmar no ambiente publicado

1. **Tempo real:** medir quanto tempo o pedido leva para aparecer no painel, a etapa na tela do cliente e a oferta no parceiro. Aqui não roda.
2. **API e login de verdade:** latência HTTP (PostgREST) e sessão. Aqui as chamadas foram direto ao banco.
3. **Push:** entrega real ao celular, pela Edge Function `notify`. Aqui só ficou registrado na tabela.
4. **pg_cron:** a frequência real de `expire_offers`, `food_accept_timeout` e `release_scheduled_orders`. Aqui foram chamados pelo script.
5. **Postgres 17** (produção) × 16 (aqui): rodar as migrations no 17.
6. **Pagamento do piloto:** Pix e cartão **não estão integrados**, porque `payments_live = false` faz o pedido nascer "pago" sem cobrança. Para o piloto, usar **dinheiro na entrega**, que foi validado do começo ao fim, ou combinar Pix fora do app.
7. **Pico na janela real de 15 min**, sem compressão: `PICOS="25" WINDOW_S=900 ./run-all.sh`.
8. **Dois atendentes em navegadores reais** no painel publicado, e o app Parceiro em celular.
9. **Rota e distância reais** (Edge Function `maps` e chave do Google). Aqui o frete usou a distância em linha reta × 1,3.
10. **Limites do plano do Supabase:** conexões de tempo real e pool, para 2 atendentes, cerca de 10 motoboys e os clientes do pico.

## Como repetir

Veja o `README.md`. Resumo: `cd validation && ./run-all.sh`, e as telas com `pnpm --filter @motofreela/e2e e2e`.
