# Validação do piloto (pizzaria)

Scripts para repetir a validação **sem tocar a produção**. Tudo roda num Postgres 16 local e
descartável (porta 54329, dados em `/tmp/mf-validation-pg`), com as 49 migrations do projeto e
dados fictícios. Notificações e chamadas HTTP do banco (`net.http_post`) ficam só numa tabela local.

## Rodar

```bash
cd validation
./run-all.sh                       # tudo (pedido completo, concorrência, falhas, isolamento, picos 10/25/50)
PICOS="25" WINDOW_S=900 ./run-all.sh   # pico com a janela real de 15 min (sem compressão)
```

Cenário avulso (o banco precisa ser recriado antes de cada um):

```bash
./db/setup.sh && node scenarios/02-pedido-completo.mjs
./db/setup.sh && ORDERS=50 WINDOW_S=90 node scenarios/03-pico.mjs
```

Os resultados vão para `evidence/*.json` e `evidence/*.log`. O relatório está em `RESULTADOS.md`.

## O que é real e o que é simulado

| Camada                                  | Aqui                                     | Observação                                                                                                       |
| --------------------------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Regras de negócio (RPCs, gatilhos, RLS) | **Real**: as migrations do projeto       | Cada chamada roda como `authenticated` com o JWT do usuário, uma transação por chamada (como o PostgREST).       |
| Auth, Storage, Vault, pg_cron, pg_net   | Simulados no mínimo (`db/bootstrap.sql`) | Os trabalhos do pg_cron são chamados pelo script na hora certa.                                                  |
| PostgREST, Realtime e Edge Functions    | **Não rodam aqui**                       | O download da API local foi bloqueado no ambiente. As telas foram testadas com dados simulados (`packages/e2e`). |
| Pagamentos                              | `payments_live = false`                  | Pix/cartão nascem "pago" sem cobrança: **pendente para o piloto**.                                               |

## Arquivos

- `db/bootstrap.sql`: papéis e esquemas do Supabase que as migrations usam.
- `db/fixtures.sql`: Pizzaria Piloto (dono + 2 atendentes), Lanchonete Controle, 120 clientes, 12 motoboys.
- `db/setup.sh`: recria o banco do zero.
- `lib.mjs`: chamadas "como o app" e estatísticas (p50/p95/máx.).
- `scenarios/`: um arquivo por cenário.
