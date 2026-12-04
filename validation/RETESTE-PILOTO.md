# Reteste dos bloqueios do MotoFreela Food

O [relatório original](RESULTADOS.md) descreve o estado anterior a esta correção.

| Bloqueio                         | Comportamento atualizado                                                                                                                                                                                                                                                   |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1 · checkout duplicado          | O app grava a chave da tentativa antes de enviar. O banco devolve o mesmo pedido num reenvio da mesma tentativa; uma compra intencional nova usa outra chave.                                                                                                              |
| D2 · desistência do motoboy      | Se o parceiro cancela antes de coletar, o mesmo pedido ganha uma entrega substituta. O parceiro que desistiu não recebe a substituição. O painel pode recuperar um pedido que tenha ficado travado antes da atualização. Depois da coleta, não há substituição automática. |
| D3 · fila sem motoboy disponível | A cada 15 segundos o banco verifica se há novos motoboys elegíveis. A busca automática é limitada aos pedidos em preparo/prontos e termina 30 minutos depois do horário previsto de preparo; o botão manual continua disponível.                                           |

## Resultado local

PostgreSQL 17.12 descartável, com as migrações completas e dados fictícios: 81/81 verificações passaram nos cinco cenários executados. Foram 27 no pedido completo, 17 em reenvio/concorrência, 2 na série de duplicidade (0 duplicatas em 60 rodadas legadas), 29 em recuperação/isolamento e 6 no pico.

No pico comprimido de **50 pedidos, dois atendentes e dez motoboys**, os 50 chegaram ao painel e foram entregues no fim da janela de escoamento, sem duplicar despachos nem ganhos. Entrada de 15 minutos simulados em 20 segundos, com até 70 minutos simulados de escoamento. Isso não mede capacidade de produção nem significa que todos foram entregues nos primeiros 15 minutos.

## Antes do piloto

- Aplicar a migração e testar a versão atualizada do app em um ambiente de homologação com dados fictícios. Não testar com pedidos reais.
- Conferir o trabalho agendado no Supabase (na validação local o agendador é simulado), o login, as notificações em celular, a atualização em tempo real e o pedido completo.
- Usar pagamento em dinheiro na entrega até validar uma integração real de pagamentos. Não considerar o Pix simulado uma cobrança confirmada.
- D4 (status do cliente sem tempo real) e D5 (erro de concorrência ao aceitar a mesma oferta) são achados separados do relatório original e estão fora desta correção.
