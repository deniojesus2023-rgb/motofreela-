# Testes de ponta a ponta (Food + Rewards)

Playwright sobre os builds estáticos, com o Supabase **simulado** (nenhuma chamada real, nenhum pagamento ou mensagem).

```bash
pnpm --filter @motofreela/admin build
pnpm --filter @motofreela/restaurante build
pnpm --filter @motofreela/cliente exec expo export --platform web --output-dir dist
pnpm --filter @motofreela/motoboy exec expo export --platform web --output-dir dist
pnpm --filter @motofreela/e2e e2e
```

| Projeto                           | O que cobre                                                                                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| cliente (390×844)                 | cartão do Início, Central, resgate com código, prêmio + entrega do nível + pontos no checkout, missões, convite `/r/{código}`, Mensagens 28a–28d |
| motoboy (Pixel 7, claro e escuro) | selo Food na oferta, "Aguardando preparo", coleta só com pedido pronto, selo nos ganhos                                                          |
| restaurante                       | aceitar com tempo de preparo, procurar motoboy de novo, validar prêmio, responder mensagens                                                      |
| admin                             | aprovar loja, cancelar pedido, relatório, nova versão da regra, ajuste manual                                                                    |

As capturas de revisão visual do Parceiro ficam em `test-results/visual/`.

Outros testes:

- Apps nativos (Maestro): `apps/cliente/.maestro/*.yaml` e `apps/motoboy/.maestro/*.yaml`.
- Banco (regras de verdade): `packages/db/tests/food_rewards_e2e.sql`. Rode no SQL Editor; termina com `RESULTADO {...}` e desfaz tudo.
