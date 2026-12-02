'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Plus } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Kpi, Page, PageHeader } from '@/components/page';
import { brl, dt, phone, useRpc } from '@/lib/admin';

type Tab = 'lojas' | 'pedidos' | 'config';
type Status = 'rascunho' | 'ativo' | 'pausado' | 'bloqueado';

interface Store {
  id: string;
  slug: string;
  name: string;
  category: string;
  status: Status;
  is_demo: boolean;
  is_open: boolean;
  city: string;
  has_address: boolean;
  items: number;
  members: { name: string; phone: string; role: string }[];
  invites: { phone: string; role: string }[];
  orders_30d: number;
  gmv_30d: number;
  open_orders: number;
}

interface FoodOrder {
  id: string;
  code: string;
  status: string;
  restaurant: string;
  customer: string;
  customer_phone: string | null;
  subtotal: number;
  total: number;
  payment_method: string;
  payment_status: string;
  created_at: string;
  accept_deadline: string;
  ready_at: string | null;
  delivered_by: string;
  points_used: number;
  discounts: number;
  cancel_reason: string | null;
  delivery: { id: string; code: string; status: string; courier: string | null } | null;
}

const STATUS_TONE: Record<Status, 'success' | 'warning' | 'error' | 'neutral'> = {
  ativo: 'success',
  rascunho: 'neutral',
  pausado: 'warning',
  bloqueado: 'error',
};
const STATUS_LABEL: Record<Status, string> = {
  ativo: 'Ativa',
  rascunho: 'Rascunho',
  pausado: 'Pausada',
  bloqueado: 'Bloqueada',
};
const ORDER_LABEL: Record<string, string> = {
  novo: 'Novo',
  aceito: 'Aceito',
  em_preparo: 'Em preparo',
  pronto: 'Pronto',
  coletado: 'Coletado',
  em_transito: 'A caminho',
  entregue: 'Entregue',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
};
const DELIVERY: Record<string, string> = {
  pendente: 'aguardando o preparo',
  buscando: 'procurando motoboy',
  sem_profissionais: 'sem motoboy',
  aceita: 'motoboy aceitou',
  a_caminho_retirada: 'indo à loja',
  coletado: 'coletado',
  em_transito: 'a caminho do cliente',
  entregue: 'entregue',
  cancelada: 'cancelada',
};
const ROLE: Record<string, string> = { dono: 'Dono', gerente: 'Gerente', atendente: 'Atendente' };
const APP_CLIENTE = 'https://motofreela-cliente.deniojesus2023.workers.dev';
const APP_RESTAURANTE = 'https://motofreela-restaurante.deniojesus2023.workers.dev';

/** Food: lojas (cadastrar, aprovar, pausar, bloquear, convidar), pedidos ao vivo e configurações. */
export default function Food() {
  const [tab, setTab] = useState<Tab>('lojas');
  return (
    <Page wide>
      <PageHeader
        title="MotoFreela Food"
        subtitle="Restaurantes, pedidos ao vivo e regras do Food"
      />
      <Segmented<Tab>
        label="Seção"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'lojas', label: 'Restaurantes' },
          { value: 'pedidos', label: 'Pedidos ao vivo' },
          { value: 'config', label: 'Configurações' },
        ]}
      />
      {tab === 'lojas' ? <Stores /> : tab === 'pedidos' ? <Orders /> : <Config />}
    </Page>
  );
}

function Stores() {
  const { client } = useAuth();
  const { data, error, reload } = useRpc<Store[]>('admin_restaurants');
  const [selId, setSelId] = useState<string | null>(null);
  const sel = (data ?? []).find((s) => s.id === selId) ?? null;
  const [creating, setCreating] = useState(false);
  const [action, setAction] = useState<{ status: Status; label: string } | null>(null);
  const [reason, setReason] = useState('');
  const [invite, setInvite] = useState({ phone: '', role: 'gerente' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', slug: '', category: '', owner: '' });
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [city, setCity] = useState('');

  useEffect(() => {
    void client
      .from('cities')
      .select('id, name')
      .order('name')
      .then(({ data: d }) => {
        setCities(d ?? []);
        if (d?.[0]) setCity(d[0].id);
      });
  }, [client]);

  const toPhone = (v: string) => {
    const d = v.replace(/\D/g, '').replace(/^55/, '');
    return d ? `+55${d}` : '';
  };

  const run = async (fn: () => PromiseLike<{ error: unknown }>) => {
    setBusy(true);
    setErr(null);
    const { error: e } = await fn();
    setBusy(false);
    if (e) {
      setErr(rpcMessage(e as Parameters<typeof rpcMessage>[0]));
      return false;
    }
    await reload();
    return true;
  };

  const active = (data ?? []).filter((s) => s.status === 'ativo').length;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Restaurantes ativos"
          value={active}
          sub={`${data?.length ?? 0} no total`}
          tone="ink"
        />
        <Kpi
          label="Aguardando aprovação"
          value={(data ?? []).filter((s) => s.status === 'rascunho').length}
        />
        <Kpi
          label="Pedidos em andamento"
          value={(data ?? []).reduce((a, s) => a + s.open_orders, 0)}
        />
        <Kpi
          label="Vendas entregues (30 dias)"
          value={brl((data ?? []).reduce((a, s) => a + Number(s.gmv_30d), 0))}
        />
      </div>
      <ErrorNote message={error ?? err} />
      <div className="flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus /> Cadastrar restaurante
        </Button>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[1fr_380px]">
        <DataTable
          rows={data}
          rowKey={(s) => s.id}
          onRow={(s) => setSelId(s.id)}
          selected={sel?.id}
          columns={[
            {
              key: 'n',
              label: 'Restaurante',
              render: (s) => (
                <div>
                  <div className="font-semibold">
                    {s.name} {s.is_demo ? <Badge tone="neutral">Demonstração</Badge> : null}
                  </div>
                  <div className="text-caption text-fg-secondary">
                    {s.category} · {s.city}
                  </div>
                </div>
              ),
            },
            {
              key: 's',
              label: 'Situação',
              render: (s) => (
                <div className="flex items-center gap-1.5">
                  <Badge tone={STATUS_TONE[s.status]}>{STATUS_LABEL[s.status]}</Badge>
                  {s.status === 'ativo' ? (
                    <span className="text-caption text-fg-secondary">
                      {s.is_open ? 'aberta' : 'fechada'}
                    </span>
                  ) : null}
                </div>
              ),
            },
            { key: 'i', label: 'Itens', render: (s) => s.items },
            { key: 'o', label: 'Pedidos 30d', render: (s) => s.orders_30d },
            { key: 'g', label: 'Vendas 30d', render: (s) => brl(s.gmv_30d) },
          ]}
        />
        {sel ? (
          <Card className="flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-display text-xl font-bold">{sel.name}</div>
                <a
                  href={`${APP_CLIENTE}/food/${sel.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-sm text-fg-secondary underline"
                >
                  /food/{sel.slug} <ExternalLink className="size-3.5" />
                </a>
              </div>
              <Badge tone={STATUS_TONE[sel.status]}>{STATUS_LABEL[sel.status]}</Badge>
            </div>
            {!sel.has_address ? (
              <p className="rounded-xl bg-warning-bg px-3 py-2 text-sm text-warning-fg">
                Falta o endereço de retirada (a loja preenche no Perfil da loja).
              </p>
            ) : null}
            <div className="flex flex-wrap gap-2">
              {sel.status !== 'ativo' ? (
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    void run(() =>
                      client.rpc('admin_restaurant_set', {
                        p_restaurant: sel.id,
                        p_status: 'ativo',
                      }),
                    )
                  }
                >
                  Aprovar e ativar
                </Button>
              ) : null}
              {sel.status === 'ativo' ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setAction({ status: 'pausado', label: 'Pausar' })}
                >
                  Pausar
                </Button>
              ) : null}
              {sel.status !== 'bloqueado' ? (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setAction({ status: 'bloqueado', label: 'Bloquear' })}
                >
                  Bloquear
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  void run(() =>
                    client.rpc('admin_restaurant_set', {
                      p_restaurant: sel.id,
                      p_is_demo: !sel.is_demo,
                    }),
                  )
                }
              >
                {sel.is_demo ? 'Tirar da demonstração' : 'Marcar como demonstração'}
              </Button>
            </div>

            <div className="flex flex-col gap-2">
              <SectionLabel>Equipe</SectionLabel>
              {sel.members.length || sel.invites.length ? (
                <ul className="flex flex-col gap-1.5 text-sm">
                  {sel.members.map((m) => (
                    <li key={m.phone} className="flex justify-between gap-2">
                      <span>{m.name || phone(m.phone)}</span>
                      <span className="text-fg-secondary">{ROLE[m.role]}</span>
                    </li>
                  ))}
                  {sel.invites.map((i) => (
                    <li key={i.phone} className="flex justify-between gap-2 text-fg-secondary">
                      <span>{phone(i.phone)}</span>
                      <span>Convite pendente · {ROLE[i.role]}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-fg-secondary">Ninguém na equipe ainda.</p>
              )}
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-40 flex-1">
                  <Input
                    label="Celular"
                    placeholder="(31) 99999-0000"
                    value={invite.phone}
                    onChange={(e) => setInvite({ ...invite, phone: e.target.value })}
                  />
                </div>
                <select
                  aria-label="Papel"
                  value={invite.role}
                  onChange={(e) => setInvite({ ...invite, role: e.target.value })}
                  className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
                >
                  <option value="dono">Dono</option>
                  <option value="gerente">Gerente</option>
                  <option value="atendente">Atendente</option>
                </select>
                <Button
                  size="md"
                  variant="dark"
                  disabled={busy || invite.phone.replace(/\D/g, '').length < 10}
                  onClick={async () => {
                    if (
                      await run(() =>
                        client.rpc('invite_restaurant_member', {
                          p_restaurant: sel.id,
                          p_phone: toPhone(invite.phone),
                          p_role: invite.role,
                        }),
                      )
                    )
                      setInvite({ phone: '', role: 'gerente' });
                  }}
                >
                  Convidar
                </Button>
              </div>
              <p className="text-caption text-fg-secondary">
                A pessoa entra no painel do restaurante com este celular:{' '}
                {APP_RESTAURANTE.replace('https://', '')}
              </p>
            </div>
          </Card>
        ) : null}
      </div>

      <Dialog
        open={!!action}
        onOpenChange={(v) => !v && setAction(null)}
        title={`${action?.label ?? ''} ${sel?.name ?? ''}`}
        description="A loja sai do Food na hora e o dono recebe o motivo."
        footer={
          <Button
            variant={action?.status === 'bloqueado' ? 'danger' : 'primary'}
            disabled={busy || !reason.trim() || !sel}
            onClick={async () => {
              if (!sel || !action) return;
              if (
                await run(() =>
                  client.rpc('admin_restaurant_set', {
                    p_restaurant: sel.id,
                    p_status: action.status,
                    p_reason: reason.trim(),
                  }),
                )
              ) {
                setAction(null);
                setReason('');
              }
            }}
          >
            {action?.label}
          </Button>
        }
      >
        <Input label="Motivo" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Dialog>

      <Dialog
        open={creating}
        onOpenChange={setCreating}
        title="Cadastrar restaurante"
        description="A loja começa como rascunho. O dono recebe acesso pelo celular e completa cardápio e endereço; depois você aprova."
        footer={
          <Button
            disabled={busy || !form.name || !form.slug || !form.category || !city}
            onClick={async () => {
              if (
                await run(() =>
                  client.rpc('admin_restaurant_create', {
                    p_name: form.name,
                    p_slug: form.slug,
                    p_category: form.category,
                    p_city: city,
                    p_owner_phone: toPhone(form.owner),
                  }),
                )
              ) {
                setCreating(false);
                setForm({ name: '', slug: '', category: '', owner: '' });
              }
            }}
          >
            Cadastrar
          </Button>
        }
      >
        <Input
          label="Nome"
          value={form.name}
          onChange={(e) =>
            setForm({
              ...form,
              name: e.target.value,
              slug: e.target.value
                .normalize('NFD')
                .replace(/[̀-ͯ]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '')
                .slice(0, 40),
            })
          }
        />
        <Input
          label="Link (/food/…)"
          value={form.slug}
          onChange={(e) => setForm({ ...form, slug: e.target.value })}
        />
        <Input
          label="Categoria"
          placeholder="Lanches, Pizza, Açaí…"
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        />
        <label className="flex flex-col gap-1.5">
          <span className="text-label font-semibold text-fg-secondary">Cidade</span>
          <select
            value={city}
            onChange={(e) => setCity(e.target.value)}
            className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
          >
            {cities.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <Input
          label="Celular do dono"
          placeholder="(31) 99999-0000"
          value={form.owner}
          onChange={(e) => setForm({ ...form, owner: e.target.value })}
        />
        <ErrorNote message={err} />
      </Dialog>
    </>
  );
}

function Orders() {
  const { client } = useAuth();
  const [filter, setFilter] = useState<'ativos' | 'problemas' | 'hoje' | 'semana'>('ativos');
  const { data, error, reload } = useRpc<FoodOrder[]>(
    'admin_food_orders',
    { p_filter: filter },
    { refreshMs: 15000 },
  );
  const [cancel, setCancel] = useState<FoodOrder | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const problem = (o: FoodOrder) =>
    o.delivery?.status === 'sem_profissionais'
      ? 'Sem motoboy'
      : o.status === 'novo' && new Date(o.accept_deadline).getTime() < Date.now()
        ? 'Prazo de aceite vencido'
        : o.status === 'em_preparo' &&
            o.ready_at &&
            new Date(o.ready_at).getTime() < Date.now() - 20 * 60000
          ? 'Preparo atrasado'
          : null;

  return (
    <>
      <Segmented
        label="Filtro"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'ativos', label: 'Em andamento' },
          { value: 'problemas', label: 'Com problema' },
          { value: 'hoje', label: 'Hoje' },
          { value: 'semana', label: '7 dias' },
        ]}
      />
      <ErrorNote message={error ?? err} />
      <DataTable
        rows={data}
        rowKey={(o) => o.id}
        empty="Nenhum pedido neste filtro."
        columns={[
          {
            key: 'c',
            label: 'Pedido',
            render: (o) => (
              <div>
                <div className="font-semibold">{o.code}</div>
                <div className="text-caption text-fg-secondary">{dt(o.created_at)}</div>
              </div>
            ),
          },
          { key: 'r', label: 'Restaurante', render: (o) => o.restaurant },
          {
            key: 'cl',
            label: 'Cliente',
            render: (o) => (
              <div>
                <div>{o.customer}</div>
                <div className="text-caption text-fg-secondary">{phone(o.customer_phone)}</div>
              </div>
            ),
          },
          {
            key: 's',
            label: 'Situação',
            render: (o) => {
              const p = problem(o);
              return (
                <div className="flex flex-col items-start gap-1">
                  <Badge
                    tone={
                      o.status === 'entregue'
                        ? 'success'
                        : ['recusado', 'cancelado'].includes(o.status)
                          ? 'error'
                          : 'neutral'
                    }
                  >
                    {ORDER_LABEL[o.status] ?? o.status}
                  </Badge>
                  {p ? <Badge tone="warning">{p}</Badge> : null}
                </div>
              );
            },
          },
          {
            key: 'e',
            label: 'Entrega',
            render: (o) =>
              o.delivered_by === 'loja'
                ? 'A loja entrega'
                : o.delivery
                  ? `${o.delivery.code} · ${o.delivery.courier ?? DELIVERY[o.delivery.status] ?? o.delivery.status}`
                  : '—',
          },
          {
            key: 't',
            label: 'Total',
            render: (o) => (
              <div>
                <div className="font-semibold">{brl(o.total)}</div>
                {o.points_used ? (
                  <div className="text-caption text-fg-secondary">{o.points_used} pts usados</div>
                ) : null}
              </div>
            ),
          },
          {
            key: 'a',
            label: '',
            render: (o) =>
              ['entregue', 'recusado', 'cancelado'].includes(o.status) ? (
                <span className="text-caption text-fg-secondary">{o.cancel_reason ?? ''}</span>
              ) : (
                <Button size="sm" variant="danger" onClick={() => setCancel(o)}>
                  Cancelar
                </Button>
              ),
          },
        ]}
      />
      <Dialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        title={`Cancelar ${cancel?.code ?? ''}`}
        description="O cliente recebe o estorno e os pontos usados voltam. A entrega do motoboy é cancelada."
        footer={
          <Button
            variant="danger"
            disabled={busy || !reason.trim()}
            onClick={async () => {
              if (!cancel) return;
              setBusy(true);
              setErr(null);
              const { error: e } = await client.rpc('admin_food_cancel', {
                p_order: cancel.id,
                p_reason: reason.trim(),
              });
              setBusy(false);
              if (e) return setErr(rpcMessage(e));
              setCancel(null);
              setReason('');
              await reload();
            }}
          >
            Cancelar pedido
          </Button>
        }
      >
        <Input
          label="Motivo (o cliente vê)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </Dialog>
    </>
  );
}

function Config() {
  const { client } = useAuth();
  const { data, reload } = useRpc<Record<string, unknown>>('admin_settings');
  const [deadline, setDeadline] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (data) setDeadline(String(data.food_accept_deadline_min ?? 3));
  }, [data]);

  const set = async (key: string, value: unknown, label: string) => {
    setErr(null);
    setMsg(null);
    const { error: e } = await client.rpc('admin_set_setting', {
      p_key: key,
      p_value: value as never,
    });
    if (e) return setErr(rpcMessage(e));
    setMsg(`${label} salvo.`);
    await reload();
  };

  const toggle = (key: string, label: string, help: string) => {
    const on = data?.[key] === true;
    return (
      <div className="flex items-center justify-between gap-4 py-3">
        <div>
          <div className="font-semibold">{label}</div>
          <div className="text-sm text-fg-secondary">{help}</div>
        </div>
        <Button
          size="sm"
          variant={on ? 'dark' : 'secondary'}
          onClick={() => void set(key, !on, label)}
        >
          {on ? 'Ligado' : 'Desligado'}
        </Button>
      </div>
    );
  };

  return (
    <Card className="flex max-w-2xl flex-col divide-y divide-hairline">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-3">
        <div className="flex-1">
          <div className="font-semibold">Prazo para a loja aceitar</div>
          <div className="text-sm text-fg-secondary">
            Depois disso o pedido é recusado e estornado automaticamente.
          </div>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-24">
            <Input
              label="Minutos"
              inputMode="numeric"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
          <Button
            size="md"
            onClick={() =>
              void set('food_accept_deadline_min', Number(deadline), 'Prazo de aceite')
            }
          >
            Salvar
          </Button>
        </div>
      </div>
      {toggle(
        'food_store_delivers_enabled',
        'A loja pode entregar',
        'Quando nenhum motoboy aceita, lojas com a opção ligada podem fazer a entrega.',
      )}
      {toggle(
        'food_demo_visible',
        'Mostrar lojas de demonstração',
        'As 5 lojas de exemplo aparecem no app do cliente. Desligue quando houver lojas reais.',
      )}
      {msg ? <p className="pt-3 text-sm text-success-fg">{msg}</p> : null}
      <ErrorNote message={err} />
    </Card>
  );
}
