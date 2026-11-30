import type { Faq, SupportTopic } from '@motofreela/ui/native';

export const EMERGENCY = true;
export const TOPICS: SupportTopic[] = [
  { icon: 'Wallet', t: 'Pagamentos e saques', category: 'pagamento' },
  { icon: 'Package', t: 'Problema na entrega', category: 'entrega' },
  { icon: 'FileText', t: 'Documentos', category: 'documentos' },
  { icon: 'CalendarClock', t: 'Turnos e agenda', category: 'turno' },
];
export const CATEGORIES = [
  { value: 'pagamento', label: 'Pagamento' },
  { value: 'entrega', label: 'Entrega' },
  { value: 'documentos', label: 'Documentos' },
  { value: 'turno', label: 'Turno' },
  { value: 'acidente', label: 'Acidente' },
  { value: 'seguranca', label: 'Segurança' },
  { value: 'outros', label: 'Outro assunto' },
];
export const FAQS: Faq[] = [
  {
    q: 'Quando o dinheiro cai na conta?',
    a: 'Cada entrega concluída entra no saldo na hora. O saque via Pix costuma cair em segundos; o primeiro saque do dia é grátis.',
  },
  {
    q: 'Recusar uma oportunidade piora minha nota?',
    a: 'Não. A nota vem só das avaliações dos clientes. Recusar ou deixar o tempo acabar não afeta sua avaliação.',
  },
  {
    q: 'O cliente não sabe o código. O que faço?',
    a: 'Use o chat ou ligue para quem recebe. Depois de 5 tentativas erradas, o suporte é avisado automaticamente e entra em contato.',
  },
  {
    q: 'Como bloquear um horário na agenda?',
    a: 'Na aba Agenda, toque em Manhã, Tarde ou Noite para liberar ou bloquear. Turnos já reservados ficam travados.',
  },
  {
    q: 'Meu documento venceu. E agora?',
    a: 'Envie a foto nova em Perfil → Documentação. Enquanto ele estiver vencido, você não recebe oportunidades.',
  },
];
