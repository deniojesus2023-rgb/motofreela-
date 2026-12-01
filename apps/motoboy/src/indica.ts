import { PUBLIC_URL } from './page';

export type ReferralStatus =
  'aguardando_cadastro' | 'em_analise' | 'periodo_gratuito' | 'ativa' | 'encerrada' | 'recusada';

export const STATUS_LABEL: Record<ReferralStatus, string> = {
  aguardando_cadastro: 'Aguardando cadastro',
  em_analise: 'Em análise',
  periodo_gratuito: 'Em período gratuito',
  ativa: 'Ativa',
  encerrada: 'Encerrada',
  recusada: 'Recusada',
};
export const STATUS_TONE: Record<
  ReferralStatus,
  'success' | 'warning' | 'neutral' | 'error' | 'limeSoft'
> = {
  aguardando_cadastro: 'neutral',
  em_analise: 'warning',
  periodo_gratuito: 'limeSoft',
  ativa: 'success',
  encerrada: 'neutral',
  recusada: 'error',
};

export interface Summary {
  code: { code: string; active: boolean } | null;
  month: string;
  month_amount: number;
  accumulated: number;
  pending: number;
  total: number;
  active: number;
  rule: {
    version: string;
    pct: number;
    months: number;
    release_days: number;
    published_at: string;
  };
}

export interface ReferralRow {
  id: string;
  company: string;
  created_at: string;
  status: ReferralStatus;
  first_revenue_at: string | null;
  period_end: string | null;
  months: number;
  month_index: number | null;
  month_amount: number;
  total: number;
}

export interface ReferralDetail extends ReferralRow {
  pct: number;
  history: {
    month: string;
    kind: 'comissao' | 'ajuste';
    eligible_revenue: number;
    amount: number;
    status: 'pendente' | 'liberada' | 'cancelada';
    release_at: string;
  }[];
}

export const inviteUrl = (code: string) => `${PUBLIC_URL}/i/${code.toLowerCase()}`;
export const INVITE_HOST = PUBLIC_URL.replace(/^https?:\/\//, '');

export const monthName = (iso: string, opts: { year?: boolean } = {}) => {
  const s = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    ...(opts.year ? { year: 'numeric' } : {}),
    timeZone: 'UTC',
  }).format(new Date(`${iso.slice(0, 7)}-15T12:00:00Z`));
  return s.charAt(0).toUpperCase() + s.slice(1);
};
export const shortDate = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));
export const fullDate = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' }).format(new Date(iso));
export const pctLabel = (p: number) => `${Math.round(Number(p) * 100)}%`;

/** Marca que o parceiro já abriu o Indica (some o selo "Novo" no Perfil). */
export const INDICA_SEEN_KEY = 'mf.indica.visto';
