import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from './supabase';

export type CampaignKind = 'boas_vindas' | 'indicacao' | 'desafio' | 'bonus_entrega';

export interface CampaignTier {
  deliveries: number;
  amount: number;
  prize?: string;
}
export interface Campaign {
  id: string;
  name: string;
  kind: CampaignKind;
  starts_at: string;
  ends_at: string | null;
  banner_title: string;
  banner_text: string | null;
  banner_image: string | null;
  rules: string | null;
  eligible: boolean;
  window_end: string | null;
  deliveries: number;
  rewards: CampaignReward[];
  bonus_now?: 'horario' | 'chuva' | 'demanda' | null;
  week_earned?: number | null;
  referrals: { name: string; since: string; deliveries: number }[] | null;
  referred_by: { name: string; since: string; deliveries: number } | null;
  /** Desafio por meta em R$: quanto já ganhou contando. */
  earned?: number | null;
  /** Rodada de hoje (desafio diário ou com ativação). */
  round?: CampaignRound | null;
  ui?: CampaignUi | null;
  config: {
    metric?: 'entregas' | 'ganhos';
    goal_amount?: number;
    opt_in?: boolean;
    repeat_days?: number[];
    day_start?: string;
    day_end?: string;
    activate_until?: string | null;
    slots?: number | null;
    daily_budget?: number | null;
    pay_now?: boolean;
    window_days?: number;
    max_per_referrer?: number;
    tiers?: CampaignTier[];
    deliveries?: number;
    amount?: number;
    prize?: string;
    weekly_cap?: number;
    triggers?: {
      schedule?: { days: number[]; start: string; end: string }[];
      rain?: boolean;
      demand?: boolean;
    };
  };
}

export type RoundBlock = 'fora_do_dia' | 'antes_do_horario' | 'encerrada_hoje' | 'prazo' | 'vagas';
export interface CampaignRound {
  round: string;
  starts: string;
  ends: string | null;
  open: boolean;
  today: boolean;
  opt_in: boolean;
  repeat: boolean;
  metric: 'entregas' | 'ganhos';
  goal: number;
  activated_at: string | null;
  done: boolean;
  reward: { status: RewardStatus; amount: number; kind: 'pix' | 'brinde' } | null;
  progress: number;
  counting: boolean;
  can_activate: boolean;
  block: RoundBlock | null;
  activate_until: string | null;
  slots_left: number | null;
}
/** Textos configurados no admin (vazio usa o padrão). */
export interface CampaignUi {
  kicker?: string;
  cta_label?: string;
  active_label?: string;
  confirm_title?: string;
  confirm_text?: string;
  success_title?: string;
  success_text?: string;
  success_image?: string | null;
}

export type RewardStatus =
  'aguardando' | 'em_analise' | 'pago' | 'a_entregar' | 'entregue' | 'cancelado';
export interface CampaignReward {
  tier: number;
  kind: 'pix' | 'brinde';
  amount: number;
  prize: string | null;
  status: RewardStatus;
  release_at: string;
  related: string | null;
}

/** Situação do prêmio em linguagem do motoboy. */
export function rewardStatusText(r: CampaignReward): string {
  const d = new Date(r.release_at).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
  });
  switch (r.status) {
    case 'aguardando':
      return r.kind === 'pix' ? `Cai na carteira em ${d}` : `Liberado em ${d} para retirada`;
    case 'em_analise':
      return 'Em análise pela equipe';
    case 'pago':
      return 'Pago na carteira';
    case 'a_entregar':
      return 'Pronto para retirar · combine com a equipe';
    case 'entregue':
      return 'Entregue';
    default:
      return 'Não liberado';
  }
}

export const rewardTitle = (r: CampaignReward) =>
  r.kind === 'pix'
    ? `${brl(r.amount)}${r.related ? ` · indicação de ${r.related}` : ''}`
    : (r.prize ?? 'Brinde');

export const BONUS_REASON = {
  horario: 'horário de pico',
  chuva: 'chuva',
  demanda: 'alta demanda',
} as const;

export const KIND_LABEL: Record<CampaignKind, string> = {
  boas_vindas: 'Boas-vindas',
  indicacao: 'Indique e ganhe',
  desafio: 'Desafio',
  bonus_entrega: 'Bônus por entrega',
};

export const brl = (v: number | null | undefined) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;
const DAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Campanhas no ar para este motoboy (recarrega ao voltar para a tela). */
export function useCampaigns() {
  const [list, setList] = useState<Campaign[] | null>(null);
  const load = useCallback(async () => {
    const { data } = await supabase.rpc('courier_campaigns');
    setList((data as unknown as Campaign[]) ?? []);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  return { list, reload: load };
}

/** Metas da campanha como uma lista simples (o desafio vira uma meta só). */
export function tiersOf(c: Campaign): CampaignTier[] {
  if (c.kind === 'desafio')
    return [
      { deliveries: c.config.deliveries ?? 0, amount: c.config.amount ?? 0, prize: c.config.prize },
    ];
  return c.config.tiers ?? [];
}

export const tierReward = (c: Campaign, t: CampaignTier) =>
  c.kind === 'boas_vindas'
    ? (t.prize ?? '')
    : c.kind === 'indicacao'
      ? `${brl(t.amount)} para você e ${brl(t.amount)} para o indicado`
      : t.prize || brl(t.amount);

/** Quando o bônus vale: "sex, sáb das 18:00 às 23:00 · com chuva · em alta demanda". */
export function bonusWhen(c: Campaign): string {
  const tr = c.config.triggers ?? {};
  const parts = [
    ...(tr.schedule ?? []).map(
      (s) => `${s.days.map((d) => DAYS[d]).join(', ')} das ${s.start} às ${s.end}`,
    ),
    tr.rain ? 'quando chove na cidade' : null,
    tr.demand ? 'quando há muitos pedidos esperando motoboy' : null,
  ].filter(Boolean);
  const cap = c.config.weekly_cap ? ` Limite de ${brl(c.config.weekly_cap)} por semana.` : '';
  return `Vale ${parts.join(' · ')}.${cap}`;
}

/** Linha de progresso: "Faltam 12 entregas para a Bag MotoFreela". */
export function progressText(c: Campaign): string {
  if (c.kind === 'bonus_entrega') {
    const tr = c.config.triggers ?? {};
    const when = [
      ...(tr.schedule ?? []).map(
        (s) => `${s.days.map((d) => DAYS[d]).join(', ')} das ${s.start} às ${s.end}`,
      ),
      tr.rain ? 'com chuva' : null,
      tr.demand ? 'em alta demanda' : null,
    ].filter(Boolean);
    if (c.bonus_now)
      return `Valendo agora (${BONUS_REASON[c.bonus_now]}): + ${brl(c.config.amount ?? 0)} por entrega`;
    return `+ ${brl(c.config.amount ?? 0)} por entrega · ${when.join(' · ')}`;
  }
  if (c.kind === 'indicacao') return 'Indique um motoboy: quando ele rodar, vocês dois ganham.';
  if (!c.eligible) return 'Para quem começou na MotoFreela durante a campanha.';
  const next = tiersOf(c).find((t) => c.deliveries < t.deliveries);
  if (!next) return 'Você completou todas as metas. Parabéns!';
  const left = next.deliveries - c.deliveries;
  return `Faltam ${left} entrega${left === 1 ? '' : 's'} para ${tierReward(c, next).toLowerCase()}`;
}

/** 0..1 até a próxima meta. */
export function progressValue(c: Campaign): number {
  const ts = tiersOf(c);
  const next = ts.find((t) => c.deliveries < t.deliveries);
  if (!next) return ts.length ? 1 : 0;
  return Math.max(0, Math.min(1, c.deliveries / next.deliveries));
}

export function campaignImage(path: string | null): string | null {
  if (!path) return null;
  return `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/storage/v1/object/public/food/${path}`;
}

const hhmm = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(new Date(iso))
        .replace(':', 'h')
    : null;

/** Fim da rodada como o banco escreve: "18h00"; meia-noite vira 23h59. */
export function roundEnd(r: CampaignRound | null | undefined): string {
  const t = hhmm(r?.ends);
  if (!t) return 'o fim da campanha';
  return t === '00h00' ? '23h59' : t;
}

/** Troca {meta}, {premio}, {feito}, {faltam} e {fim} pelos valores da rodada. */
export function fillCampaignText(text: string, c: Campaign): string {
  const r = c.round;
  const ganhos = (r?.metric ?? c.config.metric) === 'ganhos';
  const goal = r?.goal ?? (ganhos ? (c.config.goal_amount ?? 0) : (c.config.deliveries ?? 0));
  const done = r?.progress ?? (ganhos ? (c.earned ?? 0) : c.deliveries);
  const left = Math.max(0, goal - done);
  return text
    .replaceAll('{meta}', ganhos ? brl(goal) : `${goal} entregas`)
    .replaceAll('{premio}', c.config.prize?.trim() || brl(c.config.amount ?? 0))
    .replaceAll('{feito}', ganhos ? brl(done) : String(Math.floor(done)))
    .replaceAll('{faltam}', ganhos ? brl(left) : `${left} ${left === 1 ? 'entrega' : 'entregas'}`)
    .replaceAll('{fim}', roundEnd(r));
}

/** Progresso da rodada: "3 de 15 entregas" ou "R$ 42,00 de R$ 150,00". */
export function roundProgress(c: Campaign) {
  const r = c.round!;
  const ganhos = r.metric === 'ganhos';
  const done = Math.min(r.progress, r.goal);
  const left = Math.max(0, r.goal - r.progress);
  return {
    value: r.goal > 0 ? done / r.goal : 0,
    label: ganhos ? `${brl(done)} de ${brl(r.goal)}` : `${Math.floor(done)} de ${r.goal} entregas`,
    left: ganhos ? `faltam ${brl(left)}` : `faltam ${left}`,
  };
}

/** Por que não dá para ativar agora (em linguagem do entregador). */
export function blockText(c: Campaign): string | null {
  const r = c.round;
  if (!r?.block) return null;
  const days = c.config.repeat_days ?? [];
  switch (r.block) {
    case 'fora_do_dia':
      return days.length
        ? `Volta ${days.map((d) => DAYS[d]).join(', ')}.`
        : 'Fora do período da promoção.';
    case 'antes_do_horario':
      return `Começa às ${(c.config.day_start ?? '00:00').replace(':', 'h')}.`;
    case 'encerrada_hoje':
      return 'Encerrada por hoje. Volta no próximo dia.';
    case 'prazo':
      return 'O prazo para ativar hoje já passou.';
    case 'vagas':
      return 'As vagas de hoje acabaram.';
    default:
      return null;
  }
}

/** Ativa a promoção para o entregador. Devolve a rodada nova ou a mensagem de erro. */
export async function activateCampaign(id: string) {
  const { data, error } = await supabase.rpc('courier_campaign_activate', { p_campaign: id });
  if (error) return { error: error.message || 'Não foi possível ativar agora. Tente de novo.' };
  return { round: data as unknown as CampaignRound };
}
