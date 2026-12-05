import { useCallback, useEffect, useMemo, useState } from 'react';
import { channelName, type MotoFreelaClient } from '@motofreela/db';
import type { InboxEntry } from './inbox';

/**
 * Central de notificações (29a–29e): uma lógica só para Cliente, Parceiro, Restaurante e Empresa.
 * Monta os filtros, os grupos ("Precisa de resposta", "Hoje", "Anteriores"), junta mensagens da
 * mesma conversa e ofertas parecidas, e marca o que expirou. As telas só desenham o resultado.
 */

export type NCRole = 'cliente' | 'parceiro' | 'restaurante' | 'empresa';

export const NC_FILTERS: Record<NCRole, { key: string; label: string }[]> = {
  cliente: [
    { key: 'todas', label: 'Todas' },
    { key: 'pedidos', label: 'Pedidos' },
    { key: 'mensagens', label: 'Mensagens' },
    { key: 'rewards', label: 'Rewards' },
  ],
  parceiro: [
    { key: 'todas', label: 'Todas' },
    { key: 'ofertas', label: 'Ofertas' },
    { key: 'pedidos', label: 'Pedidos' },
    { key: 'ganhos', label: 'Ganhos' },
  ],
  restaurante: [
    { key: 'todas', label: 'Todas' },
    { key: 'pedidos', label: 'Pedidos' },
    { key: 'avaliacoes', label: 'Avaliações' },
    { key: 'financeiro', label: 'Financeiro' },
  ],
  empresa: [
    { key: 'todas', label: 'Todas' },
    { key: 'entregas', label: 'Entregas' },
    { key: 'turnos', label: 'Turnos' },
    { key: 'equipe', label: 'Equipe' },
  ],
};

/** Em qual filtro cada tipo de aviso aparece (além de "Todas"). */
export function ncFilterOf(role: NCRole, template: string): string {
  const t = template;
  switch (role) {
    case 'cliente':
      if (t === 'mensagem' || t === 'suporte_resposta') return 'mensagens';
      if (t === 'rewards_pontos' || t === 'cupom') return 'rewards';
      return 'pedidos';
    case 'parceiro':
      if (t === 'nova_entrega' || t === 'nova_oportunidade_turno') return 'ofertas';
      if (t === 'pagamento' || t === 'campanha') return 'ganhos';
      return 'pedidos';
    case 'restaurante':
      if (t === 'avaliacao_loja') return 'avaliacoes';
      if (t === 'repasse') return 'financeiro';
      if (t === 'produto_esgotado') return 'outros';
      return 'pedidos';
    case 'empresa':
      if (t.startsWith('turno')) return 'turnos';
      if (t === 'aprovacao_empresa') return 'equipe';
      if (t === 'fatura' || t === 'mensagem' || t === 'suporte_resposta') return 'outros';
      return 'entregas';
  }
}

/** Ação pendente vinda do banco (my_pending_actions). */
export interface PendingAction {
  kind: 'oferta' | 'pedido_loja' | 'aprovacao';
  id: string;
  ref_id: string;
  code: string;
  deadline: string;
  started: string;
  valor: number;
  km?: number;
  retirada?: string;
  destino?: string;
  itens?: string;
  cliente?: string;
  pagamento?: string;
  pago?: boolean;
  quem?: string;
  restante?: number;
  restaurant_id?: string;
}

/** Situação atual dos pedidos/turnos citados (notification_refs) e dos pedidos do Food. */
export interface NCRefs {
  orders: Record<
    string,
    { status: string; code: string; courier: string | null; approval_status: string | null }
  >;
  shifts: Record<string, { status: string; respond_by: string | null; created_at: string }>;
  food?: Record<string, { status: string }>;
}

export type NCRing =
  | { mode: 'countdown'; deadline: string; started: string }
  | { mode: 'stage'; progress: number; icon: string };

export interface NCAction {
  id: string;
  label: string;
  primary?: boolean;
}

export interface NCItem {
  key: string;
  /** Notificações que este item representa (para marcar como lidas). */
  ids: string[];
  template: string;
  filter: string;
  title: string;
  body: string;
  /** Linhas de rota da oferta (RETIRADA / ENTREGA) com valor e distância. */
  route?: { retirada: string; entrega: string; valor: number; km?: number };
  /** Detalhe extra (itens do pedido da loja, cliente e total). */
  detail?: { line: string; meta: string; total: number };
  icon: string;
  /** Iniciais no lugar do ícone (mensagens de uma pessoa). */
  initials?: string;
  ring?: NCRing;
  actions?: NCAction[];
  expired?: boolean;
  at: string;
  unread: boolean;
  url?: string;
  /** Referência para a ação (pedido, oferta, item do cardápio). */
  ref?: string;
  pending?: PendingAction;
}

export interface NCModel {
  pending: NCItem[];
  today: NCItem[];
  earlier: NCItem[];
  newToday: number;
  unread: number;
}

const DAY = (d: Date) => d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const brl = (v: number) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;
const initials = (name: string) =>
  name
    .replace(/[^\p{L}\s]/gu, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '·';

const ACTIVE_ORDER = ['aceita', 'a_caminho_retirada', 'coletado', 'em_transito'];
const STAGE: Record<string, number> = {
  aceita: 1,
  a_caminho_retirada: 1,
  coletado: 2,
  em_transito: 3,
  entregue: 4,
};
const ORDER_TEMPLATES = [
  'pedido_aceito',
  'pedido_coletado',
  'pedido_a_caminho',
  'pedido_entregue',
  'pedido_sem_profissionais',
  'pedido_cancelado',
  'agendada_buscando',
];

const orderIdOf = (e: InboxEntry): string | undefined => {
  const p = e.payload;
  if (typeof p.order_id === 'string') return p.order_id;
  const m = typeof e.url === 'string' ? e.url.match(/[0-9a-f]{8}-[0-9a-f-]{27}/) : null;
  return m?.[0];
};

/** Ids citados nas notificações, para buscar a situação atual. */
export function ncRefIds(items: InboxEntry[]) {
  const orders = new Set<string>();
  const shifts = new Set<string>();
  for (const e of items) {
    if (ORDER_TEMPLATES.includes(e.template) || e.template === 'aprovacao_empresa') {
      const id = orderIdOf(e);
      if (id) orders.add(id);
    }
    if (e.template === 'turno_aguardando' && typeof e.payload.shift_id === 'string')
      shifts.add(e.payload.shift_id);
  }
  return { orders: [...orders], shifts: [...shifts] };
}

function pendingItem(role: NCRole, a: PendingAction): NCItem {
  const base = {
    key: `acao-${a.kind}-${a.id}`,
    ids: [] as string[],
    at: a.started,
    unread: true,
    ring: { mode: 'countdown', deadline: a.deadline, started: a.started } as NCRing,
    pending: a,
    ref: a.ref_id,
  };
  if (a.kind === 'oferta')
    return {
      ...base,
      template: 'nova_entrega',
      filter: 'ofertas',
      title: `Novo pedido #${a.code.replace(/^#/, '')}`,
      body: '',
      route: { retirada: a.retirada ?? '', entrega: a.destino ?? '', valor: a.valor, km: a.km },
      icon: 'Zap',
      actions: [
        { id: 'aceitar', label: 'Aceitar', primary: true },
        { id: 'detalhes', label: 'Ver detalhes' },
      ],
      url: `/oferta/${a.id}`,
    };
  if (a.kind === 'pedido_loja')
    return {
      ...base,
      template: 'food_novo_pedido',
      filter: 'pedidos',
      title: `Novo pedido #${a.code.replace(/^#/, '')}`,
      body: '',
      detail: {
        line: a.itens ?? '',
        meta: `${a.cliente ?? 'Cliente'} · ${a.pagamento === 'dinheiro' ? 'Dinheiro na entrega' : `${a.pagamento === 'cartao' ? 'Cartão' : 'Pix'}${a.pago ? ' pago' : ''}`}`,
        total: a.valor,
      },
      icon: 'Bell',
      actions: [
        { id: 'aceitar', label: 'Aceitar', primary: true },
        { id: 'recusar', label: 'Recusar' },
      ],
      url: '/pedidos/',
    };
  return {
    ...base,
    template: 'aprovacao_empresa',
    filter: role === 'empresa' ? 'equipe' : 'pedidos',
    title: `${a.quem ?? 'Um colaborador'} pediu uma entrega acima do limite`,
    body: `#${a.code.replace(/^#/, '')} · ${brl(a.valor)} · limite restante ${brl(a.restante ?? 0)}`,
    icon: 'ShieldCheck',
    actions: [
      { id: 'aprovar', label: 'Aprovar', primary: true },
      { id: 'recusar', label: 'Recusar' },
    ],
    url: `/pedido/${a.ref_id}`,
  };
}

/** Monta a central a partir das notificações, das ações pendentes e da situação dos pedidos. */
export function buildNotificationCenter(
  role: NCRole,
  items: InboxEntry[],
  pending: PendingAction[],
  refs: NCRefs,
  now = Date.now(),
  extra: { rewardsHint?: string } = {},
): NCModel {
  const live = pending.filter((a) => new Date(a.deadline).getTime() > now);
  const liveRefs = new Set(live.map((a) => a.ref_id));
  const out: NCItem[] = [];
  const msgGroups = new Map<string, InboxEntry[]>();
  const offers: InboxEntry[][] = [];
  const perOrder = new Map<string, InboxEntry[]>();

  for (const e of items) {
    const p = e.payload;
    // Ação que ainda está no topo: o aviso não se repete embaixo.
    const ref =
      typeof p.order_id === 'string'
        ? p.order_id
        : (orderIdOf(e) ?? (p.shift_id as string | undefined));
    if (
      ['nova_entrega', 'food_novo_pedido', 'aprovacao_empresa'].includes(e.template) &&
      ref &&
      liveRefs.has(ref)
    )
      continue;
    if (e.template === 'mensagem') {
      const k = `${p.url ?? ''}|${p.de ?? ''}`;
      msgGroups.set(k, [...(msgGroups.get(k) ?? []), e]);
      continue;
    }
    if (e.template === 'nova_entrega' && role === 'parceiro') {
      const day = DAY(new Date(e.at));
      const last = offers[offers.length - 1];
      if (last && DAY(new Date(last[0]!.at)) === day) last.push(e);
      else offers.push([e]);
      continue;
    }
    if (role !== 'restaurante' && ORDER_TEMPLATES.includes(e.template)) {
      const id = orderIdOf(e);
      if (id) {
        perOrder.set(id, [...(perOrder.get(id) ?? []), e]);
        continue;
      }
    }
    out.push(single(role, e, refs, now, extra));
  }

  // Mensagens da mesma pessoa na mesma conversa: um item só.
  for (const list of msgGroups.values()) {
    const first = list[0]!;
    const who = String(first.payload.de ?? 'Mensagem');
    out.push({
      key: `msg-${first.id}`,
      ids: list.map((x) => x.id),
      template: 'mensagem',
      filter: ncFilterOf(role, 'mensagem'),
      title: list.length > 1 ? `${who} · ${list.length} mensagens` : `Mensagem de ${who}`,
      body: list
        .slice(0, 3)
        .map((x) => String(x.payload.texto ?? ''))
        .join(' · '),
      icon: 'MessageCircle',
      initials: initials(who),
      at: first.at,
      unread: list.some((x) => x.unread),
      url: first.url,
    });
  }

  // Ofertas parecidas do mesmo dia: "N entregas perto de você".
  for (const list of offers) {
    const first = list[0]!;
    if (list.length === 1) {
      out.push(single(role, first, refs, now, extra));
      continue;
    }
    const vals = list.map((x) => Number(x.payload.valor ?? 0)).sort((a, b) => a - b);
    const from = String(first.payload.retirada ?? '');
    out.push({
      key: `ofertas-${first.id}`,
      ids: list.map((x) => x.id),
      template: 'nova_entrega',
      filter: 'ofertas',
      title: `${list.length} entregas perto de você`,
      body: `${from ? `A partir de ${from} · ` : ''}${brl(vals[0]!)} a ${brl(vals[vals.length - 1]!)}`,
      icon: 'MapPin',
      at: first.at,
      unread: list.some((x) => x.unread),
      url: '/(tabs)/oportunidades',
    });
  }

  // Um item por pedido: a etapa mais recente, com anel enquanto está em andamento.
  for (const [id, list] of perOrder) {
    const first = list[0]!;
    const r = refs.orders[id];
    const item = single(role, first, refs, now, extra);
    item.ids = list.map((x) => x.id);
    item.unread = list.some((x) => x.unread);
    if (r && ACTIVE_ORDER.includes(r.status)) {
      const who = r.courier ?? 'O motoboy';
      item.title =
        r.status === 'em_transito'
          ? `${who} está a caminho`
          : r.status === 'coletado'
            ? `${who} coletou sua entrega`
            : `${who} está indo para a retirada`;
      item.body = `Entrega #${r.code.replace(/^#/, '')} · toque para acompanhar.`;
      item.ring = { mode: 'stage', progress: (STAGE[r.status] ?? 0) / 4, icon: 'Bike' };
      item.actions = [{ id: 'acompanhar', label: 'Acompanhar', primary: true }];
      item.url = `/pedido/${id}`;
    }
    out.push(item);
  }

  const todayKey = DAY(new Date(now));
  const sorted = out.sort((a, b) => b.at.localeCompare(a.at));
  // Entrega em andamento sobe para o topo de "Hoje".
  const today = sorted
    .filter((i) => DAY(new Date(i.at)) === todayKey || i.ring?.mode === 'stage')
    .sort((a, b) => Number(b.ring?.mode === 'stage') - Number(a.ring?.mode === 'stage'));
  const earlier = sorted.filter((i) => !today.includes(i));
  const pendingItems = live.map((a) => pendingItem(role, a));
  return {
    pending: pendingItems,
    today,
    earlier,
    newToday: today.filter((i) => i.unread).length,
    unread: pendingItems.length + sorted.filter((i) => i.unread).length,
  };
}

function single(
  role: NCRole,
  e: InboxEntry,
  refs: NCRefs,
  now: number,
  extra: { rewardsHint?: string },
): NCItem {
  const p = e.payload;
  const item: NCItem = {
    key: e.id,
    ids: [e.id],
    template: e.template,
    filter: ncFilterOf(role, e.template),
    title: e.title,
    body: e.body,
    icon: e.icon,
    at: e.at,
    unread: e.unread,
    url: e.url,
  };
  switch (e.template) {
    case 'rewards_pontos':
      if (extra.rewardsHint)
        item.body = `${e.body}${e.body.endsWith('.') ? '' : '.'} ${extra.rewardsHint}`;
      break;
    case 'pedido_entregue':
      item.actions = [{ id: 'avaliar', label: 'Avaliar' }];
      break;
    case 'produto_esgotado':
      item.ref = String(p.item_id ?? '');
      item.actions = [{ id: 'reativar', label: 'Reativar' }];
      break;
    case 'food_novo_pedido':
    case 'aprovacao_empresa':
      // Saiu do topo: foi respondida ou o prazo passou.
      if (p.prazo && new Date(String(p.prazo)).getTime() < now) {
        const id = String(p.order_id ?? '');
        const st =
          e.template === 'aprovacao_empresa'
            ? refs.orders[id]?.approval_status
            : refs.food?.[id]?.status;
        item.expired =
          st === 'expirado' || st === 'aguardando' || st === 'novo' || st === undefined;
      }
      break;
    case 'turno_aguardando': {
      const s = refs.shifts[String(p.shift_id ?? '')];
      if (s?.status === 'aguardando' && s.respond_by && new Date(s.respond_by).getTime() > now)
        item.ring = { mode: 'countdown', deadline: s.respond_by, started: s.created_at };
      else if (s && s.status !== 'aguardando')
        item.body = `${String(p.quando ?? '')} · ${s.status === 'confirmado' ? 'confirmado' : 'não aceito'}`;
      break;
    }
  }
  return item;
}

/** "agora", "19:32", "Ontem", "Seg" ou "30/11". */
export function ncTime(iso: string, now = Date.now()) {
  const d = new Date(iso);
  const diff = now - d.getTime();
  if (diff < 90_000) return 'agora';
  const k = DAY(d);
  if (k === DAY(new Date(now)))
    return d.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo',
    });
  if (k === DAY(new Date(now - 86_400_000))) return 'Ontem';
  if (diff < 6 * 86_400_000) {
    const w = d
      .toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'America/Sao_Paulo' })
      .replace('.', '');
    return w.charAt(0).toUpperCase() + w.slice(1);
  }
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'America/Sao_Paulo',
  });
}

/** "1:52" para a contagem dentro do anel. */
export function ncCountdown(deadline: string, now = Date.now()) {
  const s = Math.max(0, Math.round((new Date(deadline).getTime() - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Filtra o modelo pelo filtro escolhido. */
export function ncFilter(model: NCModel, filter: string): NCModel {
  if (filter === 'todas') return model;
  const f = (l: NCItem[]) => l.filter((i) => i.filter === filter);
  const today = f(model.today);
  return {
    ...model,
    pending: f(model.pending),
    today,
    earlier: f(model.earlier),
    newToday: today.filter((i) => i.unread).length,
  };
}

/**
 * Dados vivos da central: ações pendentes e situação dos pedidos citados, atualizados ao vivo
 * (ofertas, pedidos da loja e aprovações mudam por Realtime) e a cada segundo para os prazos.
 */
export function useNotificationCenterData(
  client: MotoFreelaClient,
  items: InboxEntry[] | null,
  opts: { myId?: string; foodStatus?: boolean } = {},
) {
  const [pending, setPending] = useState<PendingAction[]>([]);
  const [refs, setRefs] = useState<NCRefs>({ orders: {}, shifts: {} });
  const [now, setNow] = useState(() => Date.now());
  const ids = useMemo(() => ncRefIds(items ?? []), [items]);
  const key = `${ids.orders.join(',')}|${ids.shifts.join(',')}`;

  const loadPending = useCallback(async () => {
    const { data } = await client.rpc('my_pending_actions');
    setPending((data as unknown as PendingAction[]) ?? []);
  }, [client]);

  const loadRefs = useCallback(async () => {
    const foodIds = opts.foodStatus
      ? [
          ...new Set(
            (items ?? [])
              .filter((e) => e.template === 'food_novo_pedido')
              .map((e) => String(e.payload.order_id ?? ''))
              .filter(Boolean),
          ),
        ]
      : [];
    const [r, f] = await Promise.all([
      ids.orders.length || ids.shifts.length
        ? client.rpc('notification_refs', { p_orders: ids.orders, p_shifts: ids.shifts })
        : Promise.resolve({ data: null }),
      foodIds.length
        ? client.from('food_orders').select('id, status').in('id', foodIds)
        : Promise.resolve({ data: null }),
    ]);
    const base = (r.data as unknown as NCRefs | null) ?? { orders: {}, shifts: {} };
    const food: NCRefs['food'] = {};
    for (const row of (f.data as { id: string; status: string }[] | null) ?? [])
      food[row.id] = { status: row.status };
    setRefs({ orders: base.orders ?? {}, shifts: base.shifts ?? {}, food });
  }, [client, key, opts.foodStatus]);

  useEffect(() => {
    void loadPending();
  }, [loadPending, items?.length]);
  useEffect(() => {
    void loadRefs();
  }, [loadRefs]);

  // Ofertas, pedidos da loja e aprovações chegam e somem ao vivo.
  useEffect(() => {
    if (!opts.myId) return;
    const ch = client
      .channel(channelName(`central-${opts.myId}`))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_offers' }, () => {
        void loadPending();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'food_orders' }, () => {
        void loadPending();
        void loadRefs();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders' }, () => {
        void loadPending();
        void loadRefs();
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, opts.myId, loadPending, loadRefs]);

  // Relógio para a contagem do anel; quando um prazo vence, recarrega.
  const nextDeadline = pending
    .map((a) => new Date(a.deadline).getTime())
    .filter((t) => t > now)
    .sort((a, b) => a - b)[0];
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (nextDeadline && now >= nextDeadline) void loadPending();
  }, [now, nextDeadline, loadPending]);

  return { pending, refs, now, reloadPending: loadPending, reloadRefs: loadRefs };
}

/** Tipos que dá para silenciar no celular, por perfil (a engrenagem da central). */
export const NC_PREFS: Record<
  NCRole,
  { key: string; title: string; subtitle: string; icon: string }[]
> = {
  cliente: [
    {
      key: 'pedidos',
      title: 'Pedidos',
      subtitle: 'Motoboy a caminho, entrega e Food',
      icon: 'Package',
    },
    {
      key: 'mensagens',
      title: 'Mensagens',
      subtitle: 'Motoboy, restaurante e suporte',
      icon: 'MessageCircle',
    },
    { key: 'rewards', title: 'Rewards', subtitle: 'Pontos recebidos e cupons', icon: 'Sparkles' },
  ],
  empresa: [
    {
      key: 'pedidos',
      title: 'Entregas e turnos',
      subtitle: 'Aprovações, turnos, resumo e recorrentes',
      icon: 'Package',
    },
    { key: 'mensagens', title: 'Mensagens', subtitle: 'Motoboy e suporte', icon: 'MessageCircle' },
    { key: 'ganhos', title: 'Faturas', subtitle: 'Fatura do mês', icon: 'Receipt' },
  ],
  parceiro: [
    {
      key: 'ofertas',
      title: 'Ofertas',
      subtitle: 'Novas entregas e turnos perto de você',
      icon: 'Zap',
    },
    {
      key: 'pedidos',
      title: 'Pedidos',
      subtitle: 'Turnos confirmados e cancelamentos',
      icon: 'Package',
    },
    { key: 'mensagens', title: 'Mensagens', subtitle: 'Clientes e suporte', icon: 'MessageCircle' },
    { key: 'ganhos', title: 'Ganhos', subtitle: 'Pix recebido', icon: 'Banknote' },
  ],
  restaurante: [
    { key: 'pedidos', title: 'Pedidos', subtitle: 'Pedido novo, motoboy e estoque', icon: 'Bell' },
    { key: 'mensagens', title: 'Mensagens', subtitle: 'Clientes', icon: 'MessageCircle' },
    { key: 'avaliacoes', title: 'Avaliações', subtitle: 'Novas notas dos clientes', icon: 'Star' },
    { key: 'ganhos', title: 'Financeiro', subtitle: 'Repasses', icon: 'Landmark' },
  ],
};

/** Preferências salvas em profiles.notification_prefs (ausente = ligado). */
export function useNotificationPrefs(client: MotoFreelaClient, myId: string | undefined) {
  const [values, setValues] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!myId) return;
    void client
      .from('profiles')
      .select('notification_prefs')
      .eq('id', myId)
      .maybeSingle()
      .then(({ data }) =>
        setValues(
          (data as { notification_prefs?: Record<string, boolean> } | null)?.notification_prefs ??
            {},
        ),
      );
  }, [client, myId]);
  const set = useCallback(
    async (key: string, on: boolean) => {
      if (!myId) return;
      const next = { ...values, [key]: on };
      setValues(next);
      await client.from('profiles').update({ notification_prefs: next }).eq('id', myId);
    },
    [client, myId, values],
  );
  return { values, set };
}
