'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Bike,
  Check,
  ChefHat,
  Gift,
  Clock,
  MessageCircle,
  PackageCheck,
  Receipt,
  RotateCcw,
  Store,
  X,
} from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { ChatSheet } from '@/components/chat-sheet';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { useCurrentRestaurant } from '@/lib/restaurant';
import { cn } from '@/lib/utils';

type FoodStatus =
  | 'novo'
  | 'aceito'
  | 'em_preparo'
  | 'pronto'
  | 'coletado'
  | 'em_transito'
  | 'entregue'
  | 'recusado'
  | 'cancelado';

interface Line {
  name: string;
  qty: number;
  line_total: number;
  notes: string | null;
  options: { name: string; group: string }[];
}

interface LiveOrder {
  id: string;
  code: string;
  status: FoodStatus;
  items: Line[];
  subtotal: number;
  total: number;
  payment_method: 'pix' | 'cartao' | 'dinheiro';
  payment_status: string;
  notes: string | null;
  accept_deadline: string;
  accepted_at: string | null;
  ready_at: string | null;
  prep_minutes: number | null;
  delivered_by: 'motoboy' | 'loja';
  created_at: string;
  cancel_reason: string | null;
  reward: { code: string; name: string; type: string | null } | null;
  discounts: number;
  customer: string;
  district: string | null;
  delivery: {
    status: string;
    courier: string | null;
    courier_phone: string | null;
    plate: string | null;
  } | null;
}

type Tab = 'novos' | 'preparo' | 'prontos' | 'entrega' | 'encerrados';

const TAB_OF: Record<FoodStatus, Tab> = {
  novo: 'novos',
  aceito: 'preparo',
  em_preparo: 'preparo',
  pronto: 'prontos',
  coletado: 'entrega',
  em_transito: 'entrega',
  entregue: 'encerrados',
  recusado: 'encerrados',
  cancelado: 'encerrados',
};

const PAY: Record<LiveOrder['payment_method'], string> = {
  pix: 'Pix · pago',
  cartao: 'Cartão · pago',
  dinheiro: 'Dinheiro na entrega',
};

const REASONS = ['Item em falta', 'Loja muito cheia', 'Fora do horário', 'Endereço fora da área'];

const DELIVERY_LABEL: Record<string, string> = {
  pendente: 'Chama o motoboy perto da hora de ficar pronto',
  buscando: 'Procurando motoboy',
  sem_profissionais: 'Nenhum motoboy aceitou',
  aceita: 'Motoboy aceitou',
  a_caminho_retirada: 'Motoboy a caminho da loja',
  coletado: 'Saiu com o motoboy',
  em_transito: 'Motoboy a caminho do cliente',
  entregue: 'Entregue',
  cancelada: 'Entrega cancelada',
};

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

/** mm:ss até `iso` (negativo vira "atrasado"). */
function left(iso: string, now: number) {
  const s = Math.round((new Date(iso).getTime() - now) / 1000);
  const a = Math.abs(s);
  const t = `${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
  return { s, t };
}

const SOUND_KEY = 'mf.restaurante.som';
const soundOn = () => {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
};

/** 23e · Pedidos ao vivo: aceitar com tempo de preparo, recusar com motivo, marcar pronto. */
export default function Pedidos() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const [orders, setOrders] = useState<LiveOrder[] | null>(null);
  const [tab, setTab] = useState<Tab>('novos');
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [accepting, setAccepting] = useState<LiveOrder | null>(null);
  const [cfg, setCfg] = useState({ prep: 20, storeDelivers: false });
  const [prep, setPrep] = useState(20);
  const [refusing, setRefusing] = useState<LiveOrder | null>(null);
  const [reason, setReason] = useState('');
  const [prizeOpen, setPrizeOpen] = useState(false);
  const [chatFor, setChatFor] = useState<string | null>(null);
  const [unread, setUnread] = useState<Record<string, number>>({});
  const known = useRef<Set<string> | null>(null);

  useEffect(() => setSound(soundOn()), []);

  useEffect(() => {
    void client
      .from('restaurants')
      .select('prep_time_min, store_delivers')
      .eq('id', r.id)
      .single()
      .then(({ data }) => {
        if (data) setCfg({ prep: data.prep_time_min, storeDelivers: data.store_delivers });
      });
  }, [client, r.id]);

  // Buscas podem se sobrepor (tempo real + 15 s + ações): só a mais recente atualiza a tela.
  const seq = useRef(0);
  const load = useCallback(async () => {
    const mine = ++seq.current;
    const { data, error: e } = await client.rpc('restaurant_orders', { p_restaurant: r.id });
    if (mine !== seq.current) return;
    if (e) return setError(rpcMessage(e));
    const list = (data as unknown as LiveOrder[]) ?? [];
    const fresh = list.filter((o) => o.status === 'novo').map((o) => o.id);
    if (known.current && fresh.some((id) => !known.current!.has(id)) && soundOn()) {
      void new Audio('/sounds/oferta.wav').play().catch(() => undefined);
    }
    known.current = new Set(list.map((o) => o.id));
    setOrders(list);
  }, [client, r.id]);

  useEffect(() => {
    known.current = null;
    setOrders(null);
    void load();
    const ch = client
      .channel(`food-loja-${r.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'food_orders', filter: `restaurant_id=eq.${r.id}` },
        () => void load(),
      )
      .subscribe();
    // Reserva: a entrega (motoboy) muda em outra tabela; confere a cada 15 s.
    const poll = setInterval(() => void load(), 15000);
    return () => {
      clearInterval(poll);
      void client.removeChannel(ch);
    };
  }, [client, r.id, load]);

  // Mensagens não lidas dos clientes, por pedido (ao vivo).
  const loadUnread = useCallback(async () => {
    const { data } = await client.rpc('restaurant_unread', { p_restaurant: r.id });
    setUnread((data as Record<string, number> | null) ?? {});
  }, [client, r.id]);
  useEffect(() => {
    void loadUnread();
    const ch = client
      .channel(`food-loja-msgs-${r.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        void loadUnread();
      })
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, r.id, loadUnread]);

  // Aviso no celular abre /pedidos?chat={pedido}.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('chat');
    if (id) setChatFor(id);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const counts = useMemo(() => {
    const c: Record<Tab, number> = { novos: 0, preparo: 0, prontos: 0, entrega: 0, encerrados: 0 };
    for (const o of orders ?? []) c[TAB_OF[o.status]] += 1;
    return c;
  }, [orders]);
  // Lembrete: enquanto houver pedido novo esperando há mais de 3 min, o alarme toca a cada minuto.
  const waiting = (orders ?? []).some(
    (o) => o.status === 'novo' && Date.now() - Date.parse(o.created_at) > 3 * 60_000,
  );
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => {
      if (soundOn()) void new Audio('/sounds/oferta.wav').play().catch(() => undefined);
    }, 60_000);
    return () => clearInterval(t);
  }, [waiting]);

  const shown = (orders ?? []).filter((o) => TAB_OF[o.status] === tab);

  const run = async (id: string, fn: () => PromiseLike<{ error: unknown }>) => {
    setBusy(id);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) {
      setError(rpcMessage(e as Parameters<typeof rpcMessage>[0]));
      return false;
    }
    await load();
    return true;
  };

  const transition = (o: LiveOrder, to: string, extra?: { prep?: number; reason?: string }) =>
    run(o.id, () =>
      client.rpc('food_order_transition', {
        p_order: o.id,
        p_to: to,
        p_prep_minutes: extra?.prep,
        p_reason: extra?.reason,
      }),
    );

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      // sem armazenamento: vale só nesta aba
    }
  };

  return (
    <Page wide>
      <PageHeader
        title="Pedidos"
        subtitle={`${r.name} · atualiza sozinho`}
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => setPrizeOpen(true)}>
              <Gift /> Validar prêmio
            </Button>
            <Button variant="secondary" size="sm" onClick={toggleSound} aria-pressed={sound}>
              {sound ? <Bell /> : <BellOff />}
              {sound ? 'Som ligado' : 'Som desligado'}
            </Button>
          </>
        }
      />

      <div
        role="tablist"
        aria-label="Situação dos pedidos"
        className="-mx-1 flex gap-1 overflow-x-auto rounded-sm-plus border border-hairline bg-surface p-1"
      >
        {(
          [
            ['novos', 'Novos', counts.novos],
            ['preparo', 'Em preparo', counts.preparo],
            ['prontos', 'Prontos', counts.prontos],
            ['entrega', 'Em entrega', counts.entrega],
            ['encerrados', 'Encerrados', null],
          ] as const
        ).map(([v, label, n]) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={tab === v}
            onClick={() => setTab(v)}
            className={cn(
              'flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-semibold',
              tab === v ? 'bg-graphite text-lime' : 'text-fg-secondary hover:bg-fill',
            )}
          >
            {label}
            {n != null ? (
              <span
                className={cn(
                  'grid min-w-5 place-items-center rounded-full px-1 text-caption',
                  v === 'novos' && n > 0
                    ? 'bg-lime text-graphite'
                    : tab === v
                      ? 'text-lime'
                      : 'bg-fill',
                )}
              >
                {n}
              </span>
            ) : null}
          </button>
        ))}
      </div>
      <ErrorNote message={error} />

      {!orders ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-64" />
          <Skeleton className="h-64" />
        </div>
      ) : !shown.length ? (
        <Card>
          <EmptyState
            icon={<Receipt />}
            title={tab === 'novos' ? 'Nenhum pedido novo' : 'Nada por aqui'}
            description={
              tab === 'novos'
                ? 'Quando um cliente pedir, o pedido aparece aqui com um aviso sonoro.'
                : 'Os pedidos aparecem aqui conforme mudam de etapa.'
            }
          />
        </Card>
      ) : (
        <div className="grid items-start gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((o) => (
            <OrderCard
              key={o.id}
              o={o}
              now={now}
              busy={busy === o.id}
              storeDelivers={cfg.storeDelivers}
              unread={unread[o.id] ?? 0}
              onChat={() => setChatFor(o.id)}
              onAccept={() => {
                setPrep(cfg.prep);
                setAccepting(o);
              }}
              onRefuse={() => {
                setReason('');
                setRefusing(o);
              }}
              onReady={() => void transition(o, 'pronto')}
              onRedispatch={() =>
                void run(o.id, () => client.rpc('food_redispatch', { p_order: o.id }))
              }
              onStoreDelivers={() =>
                void run(o.id, () => client.rpc('food_store_delivers', { p_order: o.id }))
              }
              onOut={() => void transition(o, 'em_transito')}
              onDelivered={() => void transition(o, 'entregue')}
            />
          ))}
        </div>
      )}

      <Dialog
        open={!!accepting}
        onOpenChange={(v) => !v && setAccepting(null)}
        title={`Aceitar ${accepting?.code ?? ''}`}
        description="Em quanto tempo fica pronto? O motoboy é chamado perto dessa hora."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAccepting(null)}>
              Voltar
            </Button>
            <Button
              disabled={!accepting || busy === accepting.id}
              onClick={async () => {
                if (!accepting) return;
                if (await transition(accepting, 'em_preparo', { prep })) {
                  setAccepting(null);
                  setTab('preparo');
                }
              }}
            >
              <Check /> Aceitar · {prep} min
            </Button>
          </>
        }
      >
        <div role="radiogroup" aria-label="Tempo de preparo" className="flex flex-wrap gap-2">
          {[...new Set([10, 15, 20, 30, 40, 50, 60, cfg.prep])]
            .sort((a, b) => a - b)
            .map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={prep === m}
                onClick={() => setPrep(m)}
                className={cn(
                  'h-11 min-w-16 rounded-xl border px-3 text-sm font-semibold',
                  prep === m ? 'border-graphite bg-lime text-graphite' : 'border-hairline bg-bg',
                )}
              >
                {m} min
              </button>
            ))}
        </div>
      </Dialog>

      <Dialog
        open={!!refusing}
        onOpenChange={(v) => !v && setRefusing(null)}
        title={`Recusar ${refusing?.code ?? ''}`}
        description="O cliente recebe o motivo e o valor é estornado."
        footer={
          <>
            <Button variant="ghost" onClick={() => setRefusing(null)}>
              Voltar
            </Button>
            <Button
              variant="danger"
              disabled={!reason.trim() || !refusing || busy === refusing.id}
              onClick={async () => {
                if (!refusing) return;
                if (await transition(refusing, 'recusado', { reason: reason.trim() }))
                  setRefusing(null);
              }}
            >
              Recusar pedido
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-2">
          {REASONS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={reason === m}
              onClick={() => setReason(m)}
              className={cn(
                'h-10 rounded-xl border px-3 text-sm font-semibold',
                reason === m ? 'border-graphite bg-graphite text-lime' : 'border-hairline bg-bg',
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-semibold">Motivo</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={200}
            rows={2}
            className="rounded-sm-plus border border-hairline bg-bg px-3 py-2 text-base"
          />
        </label>
      </Dialog>

      <ChatSheet
        orderId={chatFor}
        onOpenChange={(v) => {
          if (!v) {
            setChatFor(null);
            void loadUnread();
          }
        }}
      />
      <PrizeDialog open={prizeOpen} onOpenChange={setPrizeOpen} restaurantId={r.id} />
    </Page>
  );
}

interface PrizeCheck {
  code: string;
  name: string;
  status: 'ativo' | 'usado' | 'expirado' | 'cancelado';
  expires_at: string;
  used_at: string | null;
  customer: string;
  order_code: string | null;
}

/** Confere o código de um prêmio do Rewards desta loja e confirma o uso no balcão. */
function PrizeDialog({
  open,
  onOpenChange,
  restaurantId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  restaurantId: string;
}) {
  const { client } = useAuth();
  const [code, setCode] = useState('MF-RW-');
  const [res, setRes] = useState<PrizeCheck | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      setCode('MF-RW-');
      setRes(null);
      setError(null);
    }
  }, [open]);

  const call = async (fn: 'restaurant_redemption_check' | 'restaurant_redemption_use') => {
    setBusy(true);
    setError(null);
    const { data, error: e } = await client.rpc(fn, { p_restaurant: restaurantId, p_code: code });
    setBusy(false);
    if (e) {
      setRes(null);
      return setError(rpcMessage(e));
    }
    setRes(data as unknown as PrizeCheck);
  };

  const date = (iso: string) => new Date(iso).toLocaleDateString('pt-BR');
  const STATUS: Record<PrizeCheck['status'], string> = {
    ativo: 'Válido',
    usado: 'Já usado',
    expirado: 'Vencido',
    cancelado: 'Cancelado',
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Validar prêmio do Rewards"
      description="Digite o código que o cliente mostrou. Prêmios usados em pedidos do app já aparecem no pedido."
      footer={
        res?.status === 'ativo' ? (
          <Button disabled={busy} onClick={() => void call('restaurant_redemption_use')}>
            <Check /> Confirmar uso
          </Button>
        ) : (
          <Button
            disabled={busy || code.trim().length < 10}
            onClick={() => void call('restaurant_redemption_check')}
          >
            Conferir código
          </Button>
        )
      }
    >
      <Input
        label="Código"
        value={code}
        onChange={(e) => {
          setCode(e.target.value.toUpperCase());
          setRes(null);
        }}
        maxLength={10}
        autoCapitalize="characters"
        className="font-semibold tracking-widest"
      />
      {res ? (
        <div className="flex flex-col gap-1 rounded-xl bg-fill px-3 py-2.5 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold">{res.name}</span>
            <Badge
              tone={
                res.status === 'ativo' ? 'success' : res.status === 'usado' ? 'neutral' : 'error'
              }
            >
              {STATUS[res.status]}
            </Badge>
          </div>
          <span className="text-fg-secondary">
            {res.customer} ·{' '}
            {res.status === 'usado' && res.used_at
              ? `usado em ${date(res.used_at)}${res.order_code ? ` no pedido ${res.order_code}` : ' no balcão'}`
              : `válido até ${date(res.expires_at)}`}
          </span>
        </div>
      ) : null}
      <ErrorNote message={error} />
    </Dialog>
  );
}

function OrderCard({
  o,
  now,
  busy,
  storeDelivers,
  unread,
  onChat,
  onAccept,
  onRefuse,
  onReady,
  onRedispatch,
  onStoreDelivers,
  onOut,
  onDelivered,
}: {
  o: LiveOrder;
  now: number;
  busy: boolean;
  storeDelivers: boolean;
  unread: number;
  onChat: () => void;
  onAccept: () => void;
  onRefuse: () => void;
  onReady: () => void;
  onRedispatch: () => void;
  onStoreDelivers: () => void;
  onOut: () => void;
  onDelivered: () => void;
}) {
  const d = o.delivery;
  const byStore = o.delivered_by === 'loja';
  const noCourier = !byStore && d?.status === 'sem_profissionais';
  const waitingCourier =
    !byStore && (!d || ['pendente', 'buscando', 'sem_profissionais'].includes(d.status));
  const deadline = o.status === 'novo' ? left(o.accept_deadline, now) : null;
  const ready = o.status === 'em_preparo' && o.ready_at ? left(o.ready_at, now) : null;

  return (
    <Card
      className={cn(
        'flex flex-col gap-3',
        o.status === 'novo' && 'ring-2 ring-lime',
        noCourier && 'ring-2 ring-warning',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="font-display text-xl font-bold tracking-tight">{o.code}</div>
          <div className="text-sm text-fg-secondary">
            {o.customer}
            {o.district ? ` · ${o.district}` : ''} · {hhmm(o.created_at)}
          </div>
          <button
            type="button"
            onClick={onChat}
            className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold hover:underline"
          >
            <MessageCircle className="size-4" strokeWidth={1.8} /> Mensagens
            {unread ? (
              <span
                aria-label={`${unread} não lida${unread > 1 ? 's' : ''}`}
                className="grid min-w-5 place-items-center rounded-full bg-graphite px-1 text-caption font-bold text-lime"
              >
                {unread}
              </span>
            ) : null}
          </button>
        </div>
        {deadline ? (
          <Badge tone={deadline.s < 60 ? 'error' : 'warning'} aria-label="Tempo para aceitar">
            <Clock className="size-3.5" /> {deadline.s > 0 ? deadline.t : 'esgotando'}
          </Badge>
        ) : ready ? (
          <Badge tone={ready.s < 0 ? 'error' : 'limeSoft'} aria-label="Tempo para ficar pronto">
            <ChefHat className="size-3.5" />
            {ready.s < 0 ? `atrasado ${ready.t}` : ready.t}
          </Badge>
        ) : (
          <StatusBadge o={o} />
        )}
      </div>

      <ul className="flex flex-col gap-1.5 border-y border-hairline py-3">
        {o.items.map((l, i) => (
          <li key={i} className="flex gap-2 text-base">
            <span className="min-w-7 font-bold">{l.qty}×</span>
            <span className="flex-1">
              <span className="font-semibold">{l.name}</span>
              {l.options?.length ? (
                <span className="block text-sm text-fg-secondary">
                  {l.options.map((x) => x.name).join(', ')}
                </span>
              ) : null}
              {l.notes ? (
                <span className="block text-sm font-semibold text-warning-fg">Obs.: {l.notes}</span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {o.reward ? (
        <p className="flex items-center gap-2 rounded-xl bg-lime-soft px-3 py-2 text-sm text-graphite">
          <Gift className="size-4 shrink-0" />
          <span>
            <b>Prêmio Rewards:</b> {o.reward.name}
            {o.reward.type === 'item' ? ' (1 unidade, já descontada)' : ''} ·{' '}
            <span className="font-semibold tracking-wider">{o.reward.code}</span>
          </span>
        </p>
      ) : null}
      {o.notes ? (
        <p className="rounded-xl bg-warning-bg px-3 py-2 text-sm text-warning-fg">
          <b>Observação:</b> {o.notes}
        </p>
      ) : null}
      <div className="flex items-center justify-between text-sm">
        <span className="text-fg-secondary">{PAY[o.payment_method]}</span>
        <span className="font-bold">{brl(o.subtotal)}</span>
      </div>

      {['aceito', 'em_preparo', 'pronto', 'coletado', 'em_transito'].includes(o.status) ? (
        <div
          className={cn(
            'flex items-center gap-2 rounded-xl px-3 py-2 text-sm',
            noCourier ? 'bg-warning-bg text-warning-fg' : 'bg-fill',
          )}
        >
          {byStore ? <Store className="size-4 shrink-0" /> : <Bike className="size-4 shrink-0" />}
          <span className="flex-1">
            {byStore
              ? 'A loja faz esta entrega'
              : d?.courier
                ? `${d.courier}${d.plate ? ` · ${d.plate}` : ''} · ${DELIVERY_LABEL[d.status] ?? d.status}`
                : (DELIVERY_LABEL[d?.status ?? 'pendente'] ?? 'Aguardando motoboy')}
          </span>
        </div>
      ) : null}
      {o.cancel_reason && o.status === 'recusado' ? (
        <p className="text-sm text-fg-secondary">Motivo: {o.cancel_reason}</p>
      ) : null}

      <div className="flex flex-wrap gap-2">
        {o.status === 'novo' ? (
          <>
            <Button className="flex-1" disabled={busy} onClick={onAccept}>
              <Check /> Aceitar
            </Button>
            <Button variant="danger" disabled={busy} onClick={onRefuse}>
              <X /> Recusar
            </Button>
          </>
        ) : null}
        {o.status === 'em_preparo' ? (
          <Button className="flex-1" disabled={busy} onClick={onReady}>
            <PackageCheck /> Pedido pronto
          </Button>
        ) : null}
        {noCourier ? (
          <Button variant="dark" className="flex-1" disabled={busy} onClick={onRedispatch}>
            <RotateCcw /> Procurar de novo
          </Button>
        ) : null}
        {storeDelivers && waitingCourier && ['em_preparo', 'pronto'].includes(o.status) ? (
          <Button variant="secondary" disabled={busy} onClick={onStoreDelivers}>
            <Store /> A loja entrega
          </Button>
        ) : null}
        {byStore && ['em_preparo', 'pronto'].includes(o.status) ? (
          <Button variant="dark" className="flex-1" disabled={busy} onClick={onOut}>
            <Bike /> Saiu para entrega
          </Button>
        ) : null}
        {byStore && o.status === 'em_transito' ? (
          <Button className="flex-1" disabled={busy} onClick={onDelivered}>
            <Check /> Entregue
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

const STATUS: Record<
  FoodStatus,
  { label: string; tone: 'success' | 'warning' | 'error' | 'neutral' | 'limeSoft' | 'dark' }
> = {
  novo: { label: 'Novo', tone: 'warning' },
  aceito: { label: 'Aceito', tone: 'limeSoft' },
  em_preparo: { label: 'Em preparo', tone: 'limeSoft' },
  pronto: { label: 'Pronto', tone: 'dark' },
  coletado: { label: 'Coletado', tone: 'neutral' },
  em_transito: { label: 'A caminho', tone: 'neutral' },
  entregue: { label: 'Entregue', tone: 'success' },
  recusado: { label: 'Recusado', tone: 'error' },
  cancelado: { label: 'Cancelado', tone: 'error' },
};

function StatusBadge({ o }: { o: LiveOrder }) {
  const s = STATUS[o.status];
  return <Badge tone={s.tone}>{s.label}</Badge>;
}
