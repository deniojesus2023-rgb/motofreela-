import type { Tables } from './types';

export type NotificationRow = Pick<
  Tables<'notifications'>,
  'id' | 'template' | 'payload' | 'created_at' | 'read_at'
>;

export interface RenderedNotification {
  title: string;
  body: string;
  /** Ícone Lucide sugerido para a lista do sininho. */
  icon: string;
  /** Rota do app ao tocar. */
  url?: string;
  tone: 'sucesso' | 'aviso' | 'alerta' | 'neutro';
}

const brl = (v: unknown) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;

/**
 * Textos das notificações (sininho do app). A Edge Function `notify` usa os mesmos textos no push
 * (supabase/functions/_shared/providers.ts): mantenha os dois iguais.
 */
export function renderNotification(
  n: Pick<NotificationRow, 'template' | 'payload'>,
): RenderedNotification {
  const p = (n.payload ?? {}) as Record<string, unknown>;
  const url = typeof p.url === 'string' ? p.url : undefined;
  switch (n.template) {
    case 'nova_entrega':
      return {
        title: 'Nova entrega perto de você',
        body: `${p.retirada} → ${p.destino} · ${brl(p.valor)}`,
        icon: 'Zap',
        tone: 'aviso',
        url: '/(tabs)/oportunidades',
      };
    case 'nova_oportunidade_turno':
      return {
        title: 'Nova oportunidade de turno',
        body: `${p.quem} · ${p.data}, ${p.inicio} às ${p.fim} · ${brl(p.valor)}`,
        icon: 'CalendarClock',
        tone: 'aviso',
        url: '/(tabs)/oportunidades',
      };
    case 'pedido_aceito':
      return {
        title: `${p.motoboy} aceitou seu pedido`,
        body: `${p.code} · ele está indo para a retirada.`,
        icon: 'Bike',
        tone: 'sucesso',
        url,
      };
    case 'pedido_coletado':
      return {
        title: 'Objeto coletado',
        body: `${p.code} · já está com o motoboy.`,
        icon: 'PackageCheck',
        tone: 'neutro',
        url,
      };
    case 'pedido_a_caminho':
      return {
        title: 'Saiu para entrega',
        body: `${p.code} · tenha o código de 4 números em mãos.`,
        icon: 'Navigation',
        tone: 'neutro',
        url,
      };
    case 'pedido_entregue':
      return {
        title: 'Entrega concluída',
        body: `${p.code} · toque para ver o comprovante e avaliar.`,
        icon: 'CircleCheck',
        tone: 'sucesso',
        url,
      };
    case 'pedido_sem_profissionais':
      return {
        title: 'Ninguém aceitou ainda',
        body: `${p.code} · aumente o valor ou tente de novo.`,
        icon: 'TriangleAlert',
        tone: 'alerta',
        url,
      };
    case 'pedido_cancelado':
      return {
        title: 'Pedido cancelado',
        body: `${p.code}${p.motivo ? ` · ${p.motivo}` : ''}`,
        icon: 'CircleX',
        tone: 'alerta',
        url,
      };
    case 'pedido_cancelado_parceiro':
      return {
        title: 'O cliente cancelou a entrega',
        body: `${p.code}${p.motivo ? ` · ${p.motivo}` : ''}`,
        icon: 'CircleX',
        tone: 'alerta',
        url,
      };
    case 'agendada_buscando':
      return {
        title: 'Sua entrega agendada começou',
        body: `${p.code} · estamos chamando um motoboy.`,
        icon: 'CalendarClock',
        tone: 'neutro',
        url,
      };
    case 'turno_confirmado':
      return {
        title: `${p.quem} aceitou o turno`,
        body: `${p.data} · ${p.horario}. O horário está reservado.`,
        icon: 'CalendarCheck',
        tone: 'sucesso',
        url,
      };
    case 'turno_recusado':
      return {
        title: `${p.quem} não pode nesse horário`,
        body: `${p.data} · ${p.horario}. Escolha outro profissional.`,
        icon: 'CalendarX',
        tone: 'alerta',
        url,
      };
    case 'mensagem':
      return {
        title: `Mensagem de ${p.de}`,
        body: String(p.texto ?? ''),
        icon: 'MessageCircle',
        tone: 'neutro',
        url,
      };
    case 'suporte_resposta':
      return {
        title: 'Resposta do suporte',
        body: `${p.assunto}: ${p.texto}`,
        icon: 'LifeBuoy',
        tone: 'neutro',
        url,
      };
    case 'pagamento':
      return {
        title: String(p.title ?? 'Pagamento'),
        body: String(p.body ?? ''),
        icon: 'Wallet',
        tone: 'sucesso',
        url: '/(tabs)/ganhos',
      };
    case 'cadastro_aprovado':
      return {
        title: String(p.title ?? 'Cadastro aprovado'),
        body: String(p.body ?? ''),
        icon: 'BadgeCheck',
        tone: 'sucesso',
        url,
      };
    case 'documento_recusado':
      return {
        title: String(p.title ?? 'Documento recusado'),
        body: String(p.body ?? ''),
        icon: 'FileWarning',
        tone: 'alerta',
        url: '/documentacao',
      };
    case 'cancelamento':
      return {
        title: String(p.title ?? 'Cancelamento'),
        body: String(p.body ?? ''),
        icon: 'CircleX',
        tone: 'alerta',
        url: p.shift_id ? `/turno/${p.shift_id}` : url,
      };
    default:
      return {
        title: String(p.title ?? 'MotoFreela'),
        body: String(p.body ?? ''),
        icon: 'Bell',
        tone: 'neutro',
        url,
      };
  }
}
