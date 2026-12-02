import type { Faq, SupportTopic } from '@motofreela/ui/native';

export const EMERGENCY = false;
export const TOPICS: SupportTopic[] = [
  { icon: 'Package', t: 'Problema com entrega', category: 'entrega' },
  { icon: 'CreditCard', t: 'Pagamento e reembolso', category: 'pagamento' },
  { icon: 'CalendarClock', t: 'Turno contratado', category: 'turno' },
  { icon: 'UserRound', t: 'Minha conta', category: 'conta' },
];
export const CATEGORIES = [
  { value: 'entrega', label: 'Entrega' },
  { value: 'pagamento', label: 'Pagamento' },
  { value: 'turno', label: 'Turno' },
  { value: 'conta', label: 'Conta' },
  { value: 'seguranca', label: 'Segurança' },
  { value: 'outros', label: 'Outro assunto' },
];
export const FAQS: Faq[] = [
  {
    q: 'Como o preço é calculado?',
    a: 'Valor base + distância + taxa do tamanho, com mínimo por entrega e acréscimo noturno. A taxa de serviço aparece separada antes de você confirmar.',
  },
  {
    q: 'Para que serve o código de 4 números?',
    a: 'É a garantia de que o objeto chegou à pessoa certa. Passe o código só quando receber o pacote; o motoboy precisa dele para concluir.',
  },
  {
    q: 'Posso cancelar um pedido?',
    a: 'Sim, antes da coleta, pelo acompanhamento. Pagamentos feitos pelo app são estornados automaticamente.',
  },
  {
    q: 'Como funciona a contratação por turno?',
    a: 'Você escolhe o profissional, a data e o horário. Ele tem até 10 minutos para aceitar; só cobramos depois do aceite.',
  },
  {
    q: 'O que a MotoFreela não transporta?',
    a: 'Não fazemos transporte de passageiros e não levamos itens proibidos por lei. Comida de restaurante você pede pelo Food.',
  },
];
