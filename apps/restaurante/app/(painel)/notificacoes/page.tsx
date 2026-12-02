'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Bike,
  CheckCheck,
  CircleCheck,
  CircleX,
  Landmark,
  MessageCircle,
  PackageX,
  Settings,
  Star,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import {
  NC_FILTERS,
  NC_PREFS,
  buildNotificationCenter,
  ncCountdown,
  ncFilter,
  ncTime,
  useAuth,
  useInboxContext,
  useNotificationCenterData,
  useNotificationPrefs,
  type NCItem,
} from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { ErrorNote } from '@/components/page';
import { useCurrentRestaurant } from '@/lib/restaurant';
import { cn } from '@/lib/utils';

const brl = (v: number) =>
  `R$ ${Number(v ?? 0)
    .toFixed(2)
    .replace('.', ',')}`;
const ICONS: Record<string, LucideIcon> = {
  Bell,
  Bike,
  CircleCheck,
  CircleX,
  Landmark,
  MessageCircle,
  PackageX,
  Star,
  UtensilsCrossed,
};
const icon = (name: string): LucideIcon => ICONS[name] ?? Bell;

/** Rotas do painel para cada aviso (o app usa outras). */
const PANEL_URL: Record<string, string> = {
  food_novo_pedido: '/pedidos/',
  motoboy_retirada: '/pedidos/',
  mensagem: '/pedidos/',
  avaliacao_loja: '/',
  produto_esgotado: '/cardapio/',
};

/** 29d · Central de notificações do restaurante (mesma lógica dos apps). */
export default function NotificacoesLoja() {
  const router = useRouter();
  const { client, profile } = useAuth();
  const r = useCurrentRestaurant();
  const { items, markAllRead, markManyRead, reload } = useInboxContext();
  const [filter, setFilter] = useState('todas');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refusing, setRefusing] = useState<NCItem | null>(null);
  const [reason, setReason] = useState('');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const prefs = useNotificationPrefs(client, profile?.id);
  const { pending, refs, now, reloadPending } = useNotificationCenterData(client, items, {
    myId: profile?.id,
    foodStatus: true,
  });

  const model = useMemo(() => {
    if (!items) return null;
    const mine = pending.filter((a) => !a.restaurant_id || a.restaurant_id === r.id);
    return ncFilter(buildNotificationCenter('restaurante', items, mine, refs, now), filter);
  }, [items, pending, refs, now, filter, r.id]);

  const open = (it: NCItem) => {
    if (it.ids.length) void markManyRead(it.ids);
    const to = PANEL_URL[it.template];
    if (to) router.push(to);
  };

  const run = async (key: string, fn: () => PromiseLike<{ error: { message: string } | null }>) => {
    setBusy(key);
    setError(null);
    const { error: e } = await fn();
    setBusy(null);
    if (e) setError(rpcMessage(e as never));
    await Promise.all([reloadPending(), reload()]);
    return !e;
  };

  const act = async (it: NCItem, action: string) => {
    if (it.ids.length) void markManyRead(it.ids);
    if (action === 'aceitar') {
      const { data } = await client
        .from('restaurants')
        .select('prep_time_min')
        .eq('id', r.id)
        .single();
      await run(`${it.key}:aceitar`, () =>
        client.rpc('food_order_transition', {
          p_order: it.ref!,
          p_to: 'em_preparo',
          p_prep_minutes: data?.prep_time_min ?? 20,
        }),
      );
    } else if (action === 'recusar') {
      setReason('');
      setRefusing(it);
    } else if (action === 'reativar') {
      await run(`${it.key}:reativar`, () =>
        client.from('menu_items').update({ is_available: true }).eq('id', it.ref!),
      );
    }
  };

  const empty = model && !model.pending.length && !model.today.length && !model.earlier.length;
  const list = (l: NCItem[]) => (
    <div className="overflow-hidden rounded-[22px] bg-surface">
      {l.map((it, i) => (
        <Row
          key={it.key}
          it={it}
          first={i === 0}
          now={now}
          busy={busy?.startsWith(`${it.key}:`) ? busy.split(':')[1]! : null}
          onOpen={() => open(it)}
          onAction={(a) => void act(it, a)}
        />
      ))}
    </div>
  );

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">
      <div className="flex items-center gap-2.5 pb-2">
        <button
          type="button"
          aria-label="Voltar"
          onClick={() => (window.history.length > 1 ? router.back() : router.push('/'))}
          className="grid size-[42px] place-items-center rounded-[13px] bg-surface"
        >
          <ArrowLeft className="size-5" strokeWidth={1.6} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-[20px] font-bold tracking-tight">Notificações</h1>
          <p className="truncate text-[12px] text-fg-secondary">
            {r.name} · {r.is_open ? 'aberta' : 'fechada'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Preferências de notificação"
          onClick={() => setPrefsOpen(true)}
          className="grid size-[42px] place-items-center rounded-[13px] bg-surface"
        >
          <Settings className="size-5" strokeWidth={1.6} />
        </button>
      </div>

      <div role="tablist" className="flex gap-[3px] rounded-[13px] bg-[#ECEEEA] p-[3px]">
        {NC_FILTERS.restaurante.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={f.key === filter}
            onClick={() => setFilter(f.key)}
            className={cn(
              'h-[34px] flex-1 rounded-[11px] text-[13px] font-semibold',
              f.key === filter ? 'bg-surface text-fg' : 'text-fg-secondary',
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <ErrorNote message={error} />

      {!model ? (
        <div className="h-48 animate-pulse rounded-[22px] bg-surface" />
      ) : empty ? (
        <div className="flex flex-col items-center gap-3 rounded-[22px] bg-surface p-6 text-center">
          <span className="grid size-11 place-items-center rounded-[14px] bg-lime">
            <BellRing className="size-5" strokeWidth={1.6} />
          </span>
          <p className="text-sm text-fg-secondary">Tudo em dia. Avisos novos aparecem aqui.</p>
        </div>
      ) : null}

      {model?.pending.length ? (
        <>
          <Label>Precisa de resposta</Label>
          {list(model.pending)}
        </>
      ) : null}
      {model?.today.length ? (
        <>
          <Label
            right={
              model.newToday ? (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="flex items-center gap-1.5 text-[13px] font-semibold"
                >
                  <CheckCheck className="size-[15px]" strokeWidth={1.8} /> Marcar como lidas
                </button>
              ) : null
            }
          >
            {model.newToday
              ? `Hoje · ${model.newToday} ${model.newToday === 1 ? 'nova' : 'novas'}`
              : 'Hoje'}
          </Label>
          {list(model.today)}
        </>
      ) : null}
      {model?.earlier.length ? (
        <>
          <Label>Anteriores</Label>
          {list(model.earlier)}
        </>
      ) : null}

      <Dialog
        open={!!refusing}
        onOpenChange={(v) => !v && setRefusing(null)}
        title="Recusar pedido"
        description="O cliente recebe o motivo e o valor é estornado."
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefusing(null)}>
              Voltar
            </Button>
            <Button
              variant="dark"
              disabled={!reason.trim()}
              onClick={async () => {
                const it = refusing!;
                setRefusing(null);
                await run(`${it.key}:recusar`, () =>
                  client.rpc('food_order_transition', {
                    p_order: it.ref!,
                    p_to: 'recusado',
                    p_reason: reason.trim(),
                  }),
                );
              }}
            >
              Recusar pedido
            </Button>
          </>
        }
      >
        <div className="flex flex-wrap gap-1.5">
          {['Item em falta', 'Loja muito cheia', 'Fora da área', 'Vamos fechar'].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setReason(m)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-sm',
                reason === m ? 'border-graphite bg-graphite text-white' : 'border-hairline',
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <Input
          aria-label="Motivo"
          placeholder="Ou escreva o motivo"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Dialog>

      <Dialog
        open={prefsOpen}
        onOpenChange={setPrefsOpen}
        title="Preferências"
        description="Os avisos desligados continuam aqui; só deixam de tocar no celular."
      >
        <div className="flex flex-col">
          {NC_PREFS.restaurante.map((o, i) => {
            const on = prefs.values[o.key] !== false;
            const I = icon(o.icon);
            return (
              <button
                key={o.key}
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => void prefs.set(o.key, !on)}
                className={cn(
                  'flex items-center gap-3 py-3 text-left',
                  i > 0 && 'border-t border-[#F0F2EE]',
                )}
              >
                <span className="grid size-10 place-items-center rounded-[13px] bg-[#F3F4F1]">
                  <I className="size-[18px]" strokeWidth={1.6} />
                </span>
                <span className="flex-1">
                  <span className="block text-sm font-medium">{o.title}</span>
                  <span className="block text-[12px] text-fg-secondary">{o.subtitle}</span>
                </span>
                <span
                  className={cn(
                    'flex h-[26px] w-11 rounded-full p-[3px]',
                    on ? 'justify-end bg-graphite' : 'bg-[#ECEEEA]',
                  )}
                >
                  <span className="size-5 rounded-full bg-white" />
                </span>
              </button>
            );
          })}
        </div>
      </Dialog>
    </div>
  );
}

function Label({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-fg-secondary">
        {children}
      </span>
      {right}
    </div>
  );
}

function Ring({ progress, children }: { progress: number; children: ReactNode }) {
  const r = 18.25;
  const len = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <div className="relative size-10 shrink-0">
      <svg viewBox="0 0 40 40" className="size-10 -rotate-90">
        <circle cx="20" cy="20" r={r} fill="none" stroke="#ECEEEA" strokeWidth="3.5" />
        <circle
          cx="20"
          cy="20"
          r={r}
          fill="none"
          stroke="#131713"
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - p)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="absolute inset-[5px] grid place-items-center rounded-full bg-[#F3F4F1] text-[11px] font-bold">
        {children}
      </span>
    </div>
  );
}

function Row({
  it,
  first,
  now,
  busy,
  onOpen,
  onAction,
}: {
  it: NCItem;
  first: boolean;
  now: number;
  busy: string | null;
  onOpen: () => void;
  onAction: (a: string) => void;
}) {
  const I = icon(it.icon);
  const ring = it.ring;
  const left =
    ring?.mode === 'countdown' ? (
      <Ring
        progress={
          (new Date(ring.deadline).getTime() - now) /
          Math.max(1, new Date(ring.deadline).getTime() - new Date(ring.started).getTime())
        }
      >
        {ncCountdown(ring.deadline, now)}
      </Ring>
    ) : ring?.mode === 'stage' ? (
      <Ring progress={ring.progress}>
        <I className="size-4" strokeWidth={1.6} />
      </Ring>
    ) : it.initials ? (
      <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-graphite font-display text-[13px] font-bold text-lime">
        {it.initials}
      </span>
    ) : (
      <span className="grid size-10 shrink-0 place-items-center rounded-[13px] bg-[#F3F4F1]">
        <I className="size-[18px]" strokeWidth={1.6} />
      </span>
    );
  const actions = it.expired ? [] : (it.actions ?? []);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
      className={cn(
        'flex cursor-pointer gap-3 px-3.5 py-[11px] text-left hover:bg-[#FAFAF8]',
        !first && 'border-t border-[#F0F2EE]',
      )}
    >
      {left}
      <div className="flex min-w-0 flex-1 flex-col gap-[3px]">
        <div className="flex items-baseline gap-2">
          <span
            className={cn(
              'min-w-0 flex-1 text-sm leading-[1.3]',
              it.unread ? 'font-semibold' : 'font-medium',
            )}
          >
            {it.title}
          </span>
          <span
            className={cn(
              'shrink-0 text-[12px]',
              it.unread ? 'font-semibold text-fg' : 'text-[#9CA09C]',
            )}
          >
            {ncTime(it.at, now)}
          </span>
        </div>
        {it.detail ? (
          <div className="flex flex-col gap-0.5 text-[13px] leading-[1.4]">
            <span>{it.detail.line}</span>
            <span className="text-fg-secondary">
              {it.detail.meta} · <b className="font-bold text-fg">{brl(it.detail.total)}</b>
            </span>
          </div>
        ) : null}
        {it.body ? <p className="text-[13px] leading-[1.4] text-fg-secondary">{it.body}</p> : null}
        {it.expired ? (
          <span className="w-fit rounded-[7px] bg-[#F3F4F1] px-2 py-0.5 text-[11px] font-semibold text-fg-secondary">
            Expirada
          </span>
        ) : null}
        {actions.length ? (
          <div className="flex flex-wrap gap-1.5 pt-[7px]">
            {actions.map((a) => (
              <button
                key={a.id}
                type="button"
                disabled={!!busy}
                onClick={(e) => {
                  e.stopPropagation();
                  onAction(a.id);
                }}
                className={cn(
                  'h-8 min-w-[72px] rounded-[10px] px-3.5 text-[13px] font-semibold disabled:opacity-50',
                  a.primary ? 'bg-graphite text-white' : 'bg-[#F3F4F1] text-fg',
                )}
              >
                {busy === a.id ? '…' : a.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <span className="w-2 shrink-0 pt-1.5">
        {it.unread ? <span className="block size-2 rounded-full bg-graphite" /> : null}
      </span>
    </div>
  );
}
