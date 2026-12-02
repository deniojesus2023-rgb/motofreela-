'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Download, Plus } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Kpi, Page, PageHeader } from '@/components/page';
import { brl, day, downloadCsv, dt, isoDate, phone, useRpc } from '@/lib/admin';
import { photoUrl, uploadPrizePhoto } from '@/lib/media';

type Tab = 'relatorio' | 'regras' | 'niveis' | 'premios' | 'missoes' | 'cupons' | 'ajustes';

const pts = (n: number | string | null | undefined) =>
  Math.round(Number(n ?? 0)).toLocaleString('pt-BR');
const num = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
const lines = (s: string) =>
  s
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

/** Rewards: relatório, regras (com versão), níveis, prêmios, missões, cupons e ajustes manuais. */
export default function Rewards() {
  const [tab, setTab] = useState<Tab>('relatorio');
  return (
    <Page wide>
      <PageHeader
        title="MotoFreela Rewards"
        subtitle="Pontos, prêmios e fidelidade. Toda alteração fica registrada na auditoria."
      />
      <Segmented<Tab>
        label="Seção"
        value={tab}
        onChange={setTab}
        className="max-w-full overflow-x-auto"
        options={[
          { value: 'relatorio', label: 'Relatório' },
          { value: 'regras', label: 'Regras' },
          { value: 'niveis', label: 'Níveis' },
          { value: 'premios', label: 'Prêmios' },
          { value: 'missoes', label: 'Missões' },
          { value: 'cupons', label: 'Cupons' },
          { value: 'ajustes', label: 'Ajustes' },
        ]}
      />
      {tab === 'relatorio' ? (
        <Report />
      ) : tab === 'regras' ? (
        <Rules />
      ) : tab === 'niveis' ? (
        <Tiers />
      ) : tab === 'premios' ? (
        <Prizes />
      ) : tab === 'missoes' ? (
        <Missions />
      ) : tab === 'cupons' ? (
        <Coupons />
      ) : (
        <Adjust />
      )}
    </Page>
  );
}

/* ─── Relatório ──────────────────────────────────────────────────────────── */

interface ReportData {
  food: {
    orders: number;
    delivered: number;
    cancelled: number;
    refused: number;
    gmv: number;
    delivery_fees: number;
    discounts: number;
    avg_ticket: number;
    store_delivered: number;
  };
  by_restaurant: { name: string; orders: number; cancelled: number; gmv: number }[];
  points: {
    issued: number;
    used: number;
    used_checkout: number;
    used_redeem: number;
    expired: number;
    adjusted: number;
    by_source: Record<string, number>;
  };
  liability: { points: number; pending: number; brl: number; accounts: number };
  tiers: { name: string; accounts: number }[];
  redemptions: {
    name: string;
    count: number;
    points: number;
    used: number;
    stock: number | null;
  }[];
  missions: {
    title: string;
    participants: number;
    completed: number;
    claimed: number;
    points: number;
  }[];
  referrals: { total: number; rewarded: number; waiting: number; invalid: number };
}

const SOURCE: Record<string, string> = {
  pedido_food: 'Pedidos do Food',
  missao: 'Missões',
  indicacao: 'Indicações',
  admin: 'Ajustes do admin',
  checkout: 'Estornos',
  entrega: 'Entregas',
};

function Report() {
  const [from, setFrom] = useState(isoDate(-29));
  const [to, setTo] = useState(isoDate(0));
  const { data, error } = useRpc<ReportData>('admin_food_rewards_report', {
    p_from: from,
    p_to: to,
  });
  const f = data?.food;
  const p = data?.points;
  const cancelRate = f && f.orders ? Math.round((f.cancelled / f.orders) * 100) : 0;

  const csv = () => {
    if (!data) return;
    downloadCsv(`food-rewards-${from}-a-${to}.csv`, [
      ['Período', `${day(from)} a ${day(to)}`],
      [],
      ['Food'],
      ['Pedidos', f?.orders],
      ['Entregues', f?.delivered],
      ['Cancelados/recusados', f?.cancelled],
      ['Vendas (subtotal entregue)', f?.gmv],
      ['Ticket médio', f?.avg_ticket],
      ['Descontos', f?.discounts],
      [],
      ['Restaurante', 'Entregues', 'Cancelados', 'Vendas'],
      ...data.by_restaurant.map((r) => [r.name, r.orders, r.cancelled, r.gmv]),
      [],
      ['Rewards'],
      ['Pontos emitidos', p?.issued],
      ['Pontos usados', p?.used],
      ['Usados no checkout', p?.used_checkout],
      ['Usados em resgates', p?.used_redeem],
      ['Pontos vencidos', p?.expired],
      ['Passivo (pontos)', data.liability.points],
      ['Passivo (R$)', data.liability.brl],
      [],
      ['Prêmio', 'Resgates', 'Pontos', 'Usados', 'Estoque'],
      ...data.redemptions.map((r) => [r.name, r.count, r.points, r.used, r.stock ?? 'sem limite']),
      [],
      ['Missão', 'Participantes', 'Concluídas', 'Recebidas', 'Pontos'],
      ...data.missions.map((m) => [m.title, m.participants, m.completed, m.claimed, m.points]),
    ]);
  };

  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-44">
          <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="w-44">
          <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button variant="secondary" onClick={csv} disabled={!data}>
          <Download /> Exportar CSV
        </Button>
      </div>
      <ErrorNote message={error} />

      <SectionLabel>Rewards</SectionLabel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          tone="ink"
          label="Passivo em pontos"
          value={brl(data?.liability.brl)}
          sub={`${pts(data?.liability.points)} pts em ${data?.liability.accounts ?? 0} contas · ${pts(data?.liability.pending)} pendentes`}
        />
        <Kpi label="Pontos emitidos" value={pts(p?.issued)} sub="recebidos, ajustes e estornos" />
        <Kpi
          label="Pontos usados"
          value={pts(p?.used)}
          sub={`${pts(p?.used_checkout)} no checkout · ${pts(p?.used_redeem)} em prêmios`}
        />
        <Kpi label="Pontos vencidos" value={pts(p?.expired)} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <SectionLabel>Resgates por prêmio</SectionLabel>
          <SimpleTable
            head={['Prêmio', 'Resgates', 'Pontos', 'Usados']}
            rows={(data?.redemptions ?? []).map((r) => [r.name, r.count, pts(r.points), r.used])}
          />
        </Card>
        <Card className="flex flex-col gap-3">
          <SectionLabel>Conversão das missões</SectionLabel>
          <SimpleTable
            head={['Missão', 'Participantes', 'Concluídas', 'Recebidas']}
            rows={(data?.missions ?? []).map((m) => [
              m.title,
              m.participants,
              m.completed,
              `${m.claimed}${m.participants ? ` (${Math.round((m.claimed / m.participants) * 100)}%)` : ''}`,
            ])}
          />
        </Card>
        <Card className="flex flex-col gap-3">
          <SectionLabel>Origem dos pontos emitidos</SectionLabel>
          <SimpleTable
            head={['Origem', 'Pontos']}
            rows={Object.entries(p?.by_source ?? {}).map(([k, v]) => [SOURCE[k] ?? k, pts(v)])}
          />
        </Card>
        <Card className="flex flex-col gap-3">
          <SectionLabel>Clientes por nível · indicações</SectionLabel>
          <SimpleTable
            head={['Nível', 'Contas']}
            rows={(data?.tiers ?? []).map((t) => [t.name, t.accounts])}
          />
          <p className="text-sm text-fg-secondary">
            Indicações no período: {data?.referrals.total ?? 0} · recompensadas{' '}
            {data?.referrals.rewarded ?? 0} · aguardando pedido {data?.referrals.waiting ?? 0} · não
            elegíveis {data?.referrals.invalid ?? 0}
          </p>
        </Card>
      </div>

      <SectionLabel>Food</SectionLabel>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Pedidos" value={f?.orders ?? 0} sub={`${f?.delivered ?? 0} entregues`} />
        <Kpi
          label="Vendas entregues"
          value={brl(f?.gmv)}
          sub={`ticket médio ${brl(f?.avg_ticket)}`}
        />
        <Kpi
          label="Cancelados ou recusados"
          value={`${cancelRate}%`}
          sub={`${f?.cancelled ?? 0} pedidos · ${f?.refused ?? 0} recusados pela loja`}
        />
        <Kpi
          label="Descontos concedidos"
          value={brl(f?.discounts)}
          sub="cupons, prêmios, pontos e frete"
        />
      </div>
      <Card className="flex flex-col gap-3">
        <SectionLabel>Por restaurante</SectionLabel>
        <SimpleTable
          head={['Restaurante', 'Entregues', 'Cancelados', 'Vendas']}
          rows={(data?.by_restaurant ?? []).map((r) => [r.name, r.orders, r.cancelled, brl(r.gmv)])}
        />
      </Card>
    </>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return rows.length ? (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="text-label uppercase tracking-label text-fg-secondary">
          {head.map((h) => (
            <th key={h} className="pb-2 font-semibold">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-hairline">
            {r.map((c, j) => (
              <td key={j} className="py-2">
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <p className="text-sm text-fg-secondary">Sem dados no período.</p>
  );
}

/* ─── Regras ─────────────────────────────────────────────────────────────── */

interface Rule {
  id: string;
  version: string;
  points_per_real: number;
  expiry_months: number;
  redeem_value_cents_per_point: number;
  min_points_redeem: number;
  max_points_pct_order: number;
  valid_from: string;
}

function Rules() {
  const { client } = useAuth();
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = async () => {
    const { data } = await client
      .from('reward_rules')
      .select('*')
      .order('valid_from', { ascending: false });
    const list = (data as unknown as Rule[]) ?? [];
    setRules(list);
    const cur = list.find((r) => new Date(r.valid_from) <= new Date()) ?? list[0];
    if (cur)
      setForm({
        points_per_real: String(cur.points_per_real),
        expiry_months: String(cur.expiry_months),
        cents_per_point: String(cur.redeem_value_cents_per_point),
        min_points_redeem: String(cur.min_points_redeem),
        max_points_pct_order: String(cur.max_points_pct_order),
      });
  };
  useEffect(() => {
    void load();
  }, []);

  const save = async () => {
    setErr(null);
    setOk(null);
    const body = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, num(v)]));
    const { data, error } = await client.rpc('admin_reward_rule_new', { p_rule: body });
    if (error) return setErr(rpcMessage(error));
    setOk(`Versão ${(data as unknown as Rule).version} publicada. Vale para os próximos pedidos.`);
    await load();
  };

  const F: [string, string, string][] = [
    ['points_per_real', 'Pontos por R$ 1', 'Antes do multiplicador do nível'],
    ['cents_per_point', 'Valor de 1 ponto (centavos)', '1 = R$ 0,01'],
    ['min_points_redeem', 'Mínimo para usar no checkout', 'pontos'],
    ['max_points_pct_order', 'Máximo do subtotal pago com pontos (%)', '0 a 100'],
    ['expiry_months', 'Validade dos pontos (meses)', 'Black não expira'],
  ];
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[420px_1fr]">
      <Card className="flex flex-col gap-3">
        <SectionLabel>Nova versão da regra</SectionLabel>
        <p className="text-sm text-fg-secondary">
          A regra nunca é editada: cada mudança vira uma versão nova, e o histórico fica guardado.
        </p>
        {F.map(([k, l, h]) => (
          <Input
            key={k}
            label={l}
            helper={h}
            inputMode="decimal"
            value={form[k] ?? ''}
            onChange={(e) => setForm({ ...form, [k]: e.target.value })}
          />
        ))}
        <Button onClick={() => void save()}>Publicar nova versão</Button>
        {ok ? <p className="text-sm text-success-fg">{ok}</p> : null}
        <ErrorNote message={err} />
      </Card>
      <DataTable
        rows={rules}
        rowKey={(r) => r.id}
        columns={[
          {
            key: 'v',
            label: 'Versão',
            render: (r) => <span className="font-semibold">{r.version}</span>,
          },
          { key: 'f', label: 'Vale desde', render: (r) => dt(r.valid_from) },
          { key: 'p', label: 'Pts/R$', render: (r) => Number(r.points_per_real) },
          {
            key: 'c',
            label: '1 pt',
            render: (r) => brl(Number(r.redeem_value_cents_per_point) / 100),
          },
          { key: 'm', label: 'Mínimo', render: (r) => pts(r.min_points_redeem) },
          { key: 'x', label: 'Máx.', render: (r) => `${r.max_points_pct_order}%` },
          { key: 'e', label: 'Validade', render: (r) => `${r.expiry_months} meses` },
        ]}
      />
    </div>
  );
}

/* ─── Níveis ─────────────────────────────────────────────────────────────── */

interface Tier {
  id: string;
  name: string;
  min_points_12m: number;
  multiplier: number;
  free_deliveries_month: number | null;
  free_delivery_min_order: number | null;
  points_expire: boolean;
  benefits: string[];
  color: string | null;
  position: number;
}

function Tiers() {
  const { client } = useAuth();
  const [rows, setRows] = useState<Tier[] | null>(null);
  const [edit, setEdit] = useState<Tier | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    const { data } = await client.from('reward_tiers').select('*').order('min_points_12m');
    setRows((data as unknown as Tier[]) ?? []);
  };
  useEffect(() => {
    void load();
  }, []);
  const open = (t: Tier) => {
    setEdit(t);
    setErr(null);
    setF({
      min: String(t.min_points_12m),
      mult: String(t.multiplier),
      quota: t.free_deliveries_month === null ? '' : String(t.free_deliveries_month),
      minOrder: t.free_delivery_min_order === null ? '' : String(t.free_delivery_min_order),
      expire: t.points_expire ? 'sim' : 'nao',
      benefits: t.benefits.join('\n'),
    });
  };
  const save = async () => {
    if (!edit) return;
    const { error } = await client
      .from('reward_tiers')
      .update({
        min_points_12m: num(f.min ?? '') ?? 0,
        multiplier: num(f.mult ?? '') ?? 1,
        free_deliveries_month: num(f.quota ?? ''),
        free_delivery_min_order: num(f.minOrder ?? ''),
        points_expire: f.expire === 'sim',
        benefits: lines(f.benefits ?? ''),
      })
      .eq('id', edit.id);
    if (error) return setErr(rpcMessage(error));
    setEdit(null);
    await load();
  };
  return (
    <>
      <DataTable
        rows={rows}
        rowKey={(t) => t.id}
        onRow={open}
        columns={[
          {
            key: 'n',
            label: 'Nível',
            render: (t) => (
              <span className="flex items-center gap-2 font-semibold">
                <span
                  className="size-4 rounded-md border border-hairline"
                  style={{ background: t.color ?? '#eee' }}
                />
                {t.name}
              </span>
            ),
          },
          {
            key: 'm',
            label: 'A partir de (12 meses)',
            render: (t) => `${pts(t.min_points_12m)} pts`,
          },
          { key: 'x', label: 'Multiplicador', render: (t) => `${Number(t.multiplier)}×` },
          {
            key: 'e',
            label: 'Entregas grátis',
            render: (t) =>
              t.free_deliveries_month === null
                ? `sem limite acima de ${brl(t.free_delivery_min_order)}`
                : `${t.free_deliveries_month} por mês`,
          },
          { key: 'v', label: 'Pontos vencem', render: (t) => (t.points_expire ? 'Sim' : 'Não') },
        ]}
      />
      <Dialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={`Nível ${edit?.name ?? ''}`}
        description="Mudanças valem já. O nível de cada cliente é recalculado na rotina diária."
        footer={<Button onClick={() => void save()}>Salvar</Button>}
      >
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="A partir de (pts em 12 meses)"
            value={f.min ?? ''}
            onChange={(e) => setF({ ...f, min: e.target.value })}
          />
          <Input
            label="Multiplicador"
            value={f.mult ?? ''}
            onChange={(e) => setF({ ...f, mult: e.target.value })}
          />
          <Input
            label="Entregas grátis por mês"
            helper="Vazio = sem limite"
            value={f.quota ?? ''}
            onChange={(e) => setF({ ...f, quota: e.target.value })}
          />
          <Input
            label="Sem limite acima de (R$)"
            value={f.minOrder ?? ''}
            onChange={(e) => setF({ ...f, minOrder: e.target.value })}
          />
        </div>
        <Choice
          label="Pontos vencem"
          value={f.expire ?? 'sim'}
          onChange={(v) => setF({ ...f, expire: v })}
          options={[
            ['sim', 'Sim'],
            ['nao', 'Não'],
          ]}
        />
        <TextArea
          label="Benefícios (um por linha; explicação depois de |, ex.: 1 entrega grátis por mês | Aplicada sozinha no checkout)"
          value={f.benefits ?? ''}
          onChange={(v) => setF({ ...f, benefits: v })}
        />
        <ErrorNote message={err} />
      </Dialog>
    </>
  );
}

/* ─── Prêmios ────────────────────────────────────────────────────────────── */

interface Prize {
  id: string;
  category: 'comida' | 'entregas' | 'cupons' | 'produtos';
  name: string;
  partner_restaurant_id: string | null;
  partner_name: string | null;
  description: string | null;
  photo_path: string | null;
  points_cost: number;
  conditions: string[];
  validity_days: number;
  benefit: {
    type?: string;
    max_km?: number;
    value?: number;
    min_order?: number;
    item_ids?: string[];
  } | null;
  stock: number | null;
  active: boolean;
  position: number;
}
interface Store {
  id: string;
  name: string;
}
interface Item {
  id: string;
  name: string;
}

const CAT: Record<Prize['category'], string> = {
  comida: 'Comida',
  entregas: 'Entregas',
  cupons: 'Cupons',
  produtos: 'Produtos',
};

function Prizes() {
  const { client } = useAuth();
  const [rows, setRows] = useState<Prize[] | null>(null);
  const [stores, setStores] = useState<Store[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [edit, setEdit] = useState<Partial<Prize> | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    const [p, s] = await Promise.all([
      client.from('reward_prizes').select('*').order('position'),
      client.from('restaurants').select('id, name').order('name'),
    ]);
    setRows((p.data as unknown as Prize[]) ?? []);
    setStores((s.data as Store[]) ?? []);
  };
  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (!f.partner) return setItems([]);
    void client
      .from('menu_items')
      .select('id, name')
      .eq('restaurant_id', f.partner)
      .order('name')
      .then(({ data }) => setItems((data as Item[]) ?? []));
  }, [client, f.partner]);

  const open = (p: Partial<Prize>) => {
    setErr(null);
    setEdit(p);
    setItemIds(p.benefit?.item_ids ?? []);
    setF({
      category: p.category ?? 'comida',
      name: p.name ?? '',
      partner: p.partner_restaurant_id ?? '',
      partnerName: p.partner_name ?? '',
      description: p.description ?? '',
      cost: p.points_cost ? String(p.points_cost) : '',
      conditions: (p.conditions ?? []).join('\n'),
      validity: String(p.validity_days ?? 30),
      stock: p.stock === null || p.stock === undefined ? '' : String(p.stock),
      active: p.active === false ? 'nao' : 'sim',
      benefit: p.benefit?.type ?? (p.category === 'comida' ? 'item' : ''),
      maxKm: p.benefit?.max_km ? String(p.benefit.max_km) : '8',
      value: p.benefit?.value ? String(p.benefit.value) : '',
      minOrder: p.benefit?.min_order ? String(p.benefit.min_order) : '',
      photo: p.photo_path ?? '',
    });
  };

  const save = async () => {
    if (!edit) return;
    setBusy(true);
    setErr(null);
    const benefit =
      f.benefit === 'frete'
        ? { type: 'frete', max_km: num(f.maxKm ?? '') ?? 8 }
        : f.benefit === 'valor'
          ? { type: 'valor', value: num(f.value ?? '') ?? 0, min_order: num(f.minOrder ?? '') ?? 0 }
          : f.benefit === 'item'
            ? { type: 'item', item_ids: itemIds }
            : null;
    const body = {
      category: f.category as Prize['category'],
      name: (f.name ?? '').trim(),
      partner_restaurant_id: f.partner || null,
      partner_name: (f.partnerName ?? '').trim() || null,
      description: (f.description ?? '').trim() || null,
      photo_path: f.photo || null,
      points_cost: num(f.cost ?? '') ?? 0,
      conditions: lines(f.conditions ?? ''),
      validity_days: num(f.validity ?? '') ?? 30,
      stock: num(f.stock ?? ''),
      active: f.active === 'sim',
      benefit,
    };
    const { error } = edit.id
      ? await client.from('reward_prizes').update(body).eq('id', edit.id)
      : await client.from('reward_prizes').insert({ ...body, position: (rows?.length ?? 0) + 1 });
    setBusy(false);
    if (error) return setErr(rpcMessage(error));
    setEdit(null);
    await load();
  };

  return (
    <>
      <div className="flex justify-end">
        <Button onClick={() => open({})}>
          <Plus /> Novo prêmio
        </Button>
      </div>
      <DataTable
        rows={rows}
        rowKey={(p) => p.id}
        onRow={open}
        columns={[
          {
            key: 'n',
            label: 'Prêmio',
            render: (p) => (
              <div className="flex items-center gap-3">
                {p.photo_path ? (
                  <img
                    src={photoUrl(p.photo_path) ?? ''}
                    alt=""
                    className="size-10 rounded-lg object-cover"
                  />
                ) : (
                  <span className="size-10 rounded-lg bg-fill" />
                )}
                <div>
                  <div className="font-semibold">{p.name}</div>
                  <div className="text-caption text-fg-secondary">
                    {stores.find((s) => s.id === p.partner_restaurant_id)?.name ??
                      p.partner_name ??
                      'MotoFreela'}
                  </div>
                </div>
              </div>
            ),
          },
          { key: 'c', label: 'Categoria', render: (p) => CAT[p.category] },
          { key: 'p', label: 'Custo', render: (p) => `${pts(p.points_cost)} pts` },
          { key: 'v', label: 'Validade', render: (p) => `${p.validity_days} dias` },
          {
            key: 's',
            label: 'Estoque',
            render: (p) => (p.stock === null ? 'Sem limite' : p.stock),
          },
          {
            key: 'a',
            label: 'Situação',
            render: (p) => (
              <Badge tone={p.active ? 'success' : 'neutral'}>
                {p.active ? 'Ativo' : 'Inativo'}
              </Badge>
            ),
          },
        ]}
      />
      <Dialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit?.id ? `Editar ${edit.name}` : 'Novo prêmio'}
        footer={
          <Button disabled={busy || !f.name || !num(f.cost ?? '')} onClick={() => void save()}>
            Salvar
          </Button>
        }
      >
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pr-1">
          <div className="flex items-center gap-3">
            {f.photo ? (
              <img
                src={photoUrl(f.photo) ?? ''}
                alt=""
                className="size-16 rounded-xl object-cover"
              />
            ) : (
              <span className="size-16 rounded-xl bg-fill" />
            )}
            <label className="cursor-pointer text-sm font-semibold underline">
              {busy
                ? 'Enviando…'
                : f.photo
                  ? 'Trocar foto'
                  : 'Adicionar foto (quadrada, mín. 800 px)'}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setBusy(true);
                  setErr(null);
                  try {
                    const path = await uploadPrizePhoto(client, file);
                    setF((x) => ({ ...x, photo: path }));
                  } catch (x) {
                    setErr((x as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </label>
          </div>
          <Input
            label="Nome"
            value={f.name ?? ''}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
          <Choice
            label="Categoria"
            value={f.category ?? 'comida'}
            onChange={(v) =>
              setF({
                ...f,
                category: v,
                benefit:
                  v === 'comida'
                    ? 'item'
                    : v === 'entregas'
                      ? 'frete'
                      : v === 'cupons'
                        ? 'valor'
                        : '',
              })
            }
            options={Object.entries(CAT)}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-label font-semibold text-fg-secondary">Restaurante parceiro</span>
            <select
              value={f.partner ?? ''}
              onChange={(e) => {
                setF({ ...f, partner: e.target.value });
                setItemIds([]);
              }}
              className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            >
              <option value="">Nenhum (MotoFreela)</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          {!f.partner ? (
            <Input
              label="Parceiro (texto)"
              placeholder="MotoFreela, Loja MotoFreela…"
              value={f.partnerName ?? ''}
              onChange={(e) => setF({ ...f, partnerName: e.target.value })}
            />
          ) : null}
          <TextArea
            label="Descrição"
            value={f.description ?? ''}
            onChange={(v) => setF({ ...f, description: v })}
          />
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Custo (pts)"
              value={f.cost ?? ''}
              onChange={(e) => setF({ ...f, cost: e.target.value })}
            />
            <Input
              label="Validade (dias)"
              value={f.validity ?? ''}
              onChange={(e) => setF({ ...f, validity: e.target.value })}
            />
            <Input
              label="Estoque"
              helper="Vazio = sem limite"
              value={f.stock ?? ''}
              onChange={(e) => setF({ ...f, stock: e.target.value })}
            />
          </div>
          <Choice
            label="Como vale no Food"
            value={f.benefit ?? ''}
            onChange={(v) => setF({ ...f, benefit: v })}
            options={[
              ['item', 'Produto da loja'],
              ['frete', 'Entrega grátis'],
              ['valor', 'Desconto em R$'],
              ['', 'Não vale no Food'],
            ]}
          />
          {f.benefit === 'item' ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-label font-semibold text-fg-secondary">
                Produtos que valem (1 unidade, sem adicionais)
              </span>
              {!f.partner ? (
                <p className="text-sm text-warning-fg">Escolha o restaurante parceiro.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {items.map((i) => {
                    const on = itemIds.includes(i.id);
                    return (
                      <button
                        key={i.id}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setItemIds(on ? itemIds.filter((x) => x !== i.id) : [...itemIds, i.id])
                        }
                        className={`h-9 rounded-xl border px-3 text-sm font-semibold ${on ? 'border-graphite bg-lime' : 'border-hairline bg-bg'}`}
                      >
                        {i.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ) : f.benefit === 'frete' ? (
            <Input
              label="Até quantos km"
              value={f.maxKm ?? ''}
              onChange={(e) => setF({ ...f, maxKm: e.target.value })}
            />
          ) : f.benefit === 'valor' ? (
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Desconto (R$)"
                value={f.value ?? ''}
                onChange={(e) => setF({ ...f, value: e.target.value })}
              />
              <Input
                label="Pedido mínimo (R$)"
                value={f.minOrder ?? ''}
                onChange={(e) => setF({ ...f, minOrder: e.target.value })}
              />
            </div>
          ) : null}
          <TextArea
            label="Condições (uma por linha)"
            value={f.conditions ?? ''}
            onChange={(v) => setF({ ...f, conditions: v })}
          />
          <Choice
            label="Situação"
            value={f.active ?? 'sim'}
            onChange={(v) => setF({ ...f, active: v })}
            options={[
              ['sim', 'Ativo no catálogo'],
              ['nao', 'Inativo'],
            ]}
          />
          <ErrorNote message={err} />
        </div>
      </Dialog>
    </>
  );
}

/* ─── Missões ────────────────────────────────────────────────────────────── */

interface Mission {
  id: string;
  title: string;
  description: string;
  icon: string;
  goal: number;
  metric: string;
  reward_points: number;
  period: 'mensal' | 'unica';
  active: boolean;
  position: number;
}
const METRIC: [string, string][] = [
  ['pedidos', 'Pedidos entregues'],
  ['restaurantes_distintos', 'Restaurantes diferentes'],
  ['primeiro_pedido', 'Primeiro pedido'],
  ['fim_de_semana', 'Pedidos de sexta a domingo'],
  ['indicacoes', 'Indicações recompensadas'],
];
const ICONS = [
  'Flag',
  'Repeat',
  'Store',
  'UserPlus',
  'CalendarDays',
  'Star',
  'Gift',
  'Pizza',
  'Coffee',
  'Trophy',
];

function Missions() {
  const { client } = useAuth();
  const [rows, setRows] = useState<Mission[] | null>(null);
  const [edit, setEdit] = useState<Partial<Mission> | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    const { data } = await client.from('reward_missions').select('*').order('position');
    setRows((data as unknown as Mission[]) ?? []);
  };
  useEffect(() => {
    void load();
  }, []);
  const open = (m: Partial<Mission>) => {
    setErr(null);
    setEdit(m);
    setF({
      title: m.title ?? '',
      description: m.description ?? '',
      icon: m.icon ?? 'Flag',
      goal: String(m.goal ?? 1),
      metric: m.metric ?? 'pedidos',
      points: String(m.reward_points ?? 100),
      period: m.period ?? 'mensal',
      active: m.active === false ? 'nao' : 'sim',
    });
  };
  const save = async () => {
    if (!edit) return;
    const body = {
      title: (f.title ?? '').trim(),
      description: (f.description ?? '').trim(),
      icon: f.icon ?? 'Flag',
      goal: num(f.goal ?? '') ?? 1,
      metric: f.metric ?? 'pedidos',
      reward_points: num(f.points ?? '') ?? 0,
      period: (f.period ?? 'mensal') as Mission['period'],
      active: f.active === 'sim',
    };
    const { error } = edit.id
      ? await client.from('reward_missions').update(body).eq('id', edit.id)
      : await client.from('reward_missions').insert({ ...body, position: (rows?.length ?? 0) + 1 });
    if (error) return setErr(rpcMessage(error));
    setEdit(null);
    await load();
  };
  return (
    <>
      <div className="flex justify-end">
        <Button onClick={() => open({})}>
          <Plus /> Nova missão
        </Button>
      </div>
      <DataTable
        rows={rows}
        rowKey={(m) => m.id}
        onRow={open}
        columns={[
          {
            key: 't',
            label: 'Missão',
            render: (m) => (
              <div>
                <div className="font-semibold">{m.title}</div>
                <div className="text-caption text-fg-secondary">{m.description}</div>
              </div>
            ),
          },
          {
            key: 'g',
            label: 'Meta',
            render: (m) => `${m.goal} · ${METRIC.find((x) => x[0] === m.metric)?.[1] ?? m.metric}`,
          },
          { key: 'p', label: 'Prêmio', render: (m) => `+${pts(m.reward_points)} pts` },
          {
            key: 'r',
            label: 'Período',
            render: (m) => (m.period === 'mensal' ? 'Todo mês' : 'Uma vez'),
          },
          {
            key: 'a',
            label: 'Situação',
            render: (m) => (
              <Badge tone={m.active ? 'success' : 'neutral'}>
                {m.active ? 'Ativa' : 'Inativa'}
              </Badge>
            ),
          },
        ]}
      />
      <Dialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit?.id ? 'Editar missão' : 'Nova missão'}
        footer={
          <Button disabled={!f.title || !f.description} onClick={() => void save()}>
            Salvar
          </Button>
        }
      >
        <Input
          label="Título"
          value={f.title ?? ''}
          onChange={(e) => setF({ ...f, title: e.target.value })}
        />
        <Input
          label="Descrição"
          value={f.description ?? ''}
          onChange={(e) => setF({ ...f, description: e.target.value })}
        />
        <Choice
          label="O que conta"
          value={f.metric ?? 'pedidos'}
          onChange={(v) => setF({ ...f, metric: v })}
          options={METRIC}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Meta"
            value={f.goal ?? ''}
            onChange={(e) => setF({ ...f, goal: e.target.value })}
          />
          <Input
            label="Pontos"
            value={f.points ?? ''}
            onChange={(e) => setF({ ...f, points: e.target.value })}
          />
        </div>
        <Choice
          label="Período"
          value={f.period ?? 'mensal'}
          onChange={(v) => setF({ ...f, period: v })}
          options={[
            ['mensal', 'Todo mês'],
            ['unica', 'Uma vez'],
          ]}
        />
        <Choice
          label="Ícone"
          value={f.icon ?? 'Flag'}
          onChange={(v) => setF({ ...f, icon: v })}
          options={ICONS.map((i) => [i, i])}
        />
        <Choice
          label="Situação"
          value={f.active ?? 'sim'}
          onChange={(v) => setF({ ...f, active: v })}
          options={[
            ['sim', 'Ativa'],
            ['nao', 'Inativa'],
          ]}
        />
        <ErrorNote message={err} />
      </Dialog>
    </>
  );
}

/* ─── Cupons ─────────────────────────────────────────────────────────────── */

interface Coupon {
  id: string;
  code: string;
  description: string | null;
  type: 'frete' | 'valor' | 'percentual';
  value: number;
  min_order: number;
  tier_id: string | null;
  restaurant_id: string | null;
  first_order_only: boolean;
  restricted: boolean;
  starts_at: string | null;
  ends_at: string | null;
  usage_limit_per_user: number;
  active: boolean;
}

function Coupons() {
  const { client } = useAuth();
  const [rows, setRows] = useState<Coupon[] | null>(null);
  const [tiers, setTiers] = useState<{ id: string; name: string }[]>([]);
  const [stores, setStores] = useState<Store[]>([]);
  const [edit, setEdit] = useState<Partial<Coupon> | null>(null);
  const [f, setF] = useState<Record<string, string>>({});
  const [err, setErr] = useState<string | null>(null);
  const load = async () => {
    const [c, t, s] = await Promise.all([
      client.from('reward_coupons').select('*').order('created_at', { ascending: false }),
      client.from('reward_tiers').select('id, name').order('min_points_12m'),
      client.from('restaurants').select('id, name').order('name'),
    ]);
    setRows((c.data as unknown as Coupon[]) ?? []);
    setTiers(t.data ?? []);
    setStores((s.data as Store[]) ?? []);
  };
  useEffect(() => {
    void load();
  }, []);
  const open = (c: Partial<Coupon>) => {
    setErr(null);
    setEdit(c);
    setF({
      code: c.code ?? '',
      description: c.description ?? '',
      type: c.type ?? 'valor',
      value: c.value !== undefined ? String(c.value) : '',
      minOrder: c.min_order ? String(c.min_order) : '0',
      tier: c.tier_id ?? '',
      store: c.restaurant_id ?? '',
      first: c.first_order_only ? 'sim' : 'nao',
      starts: c.starts_at?.slice(0, 10) ?? '',
      ends: c.ends_at?.slice(0, 10) ?? '',
      limit: String(c.usage_limit_per_user ?? 1),
      active: c.active === false ? 'nao' : 'sim',
    });
  };
  const save = async () => {
    if (!edit) return;
    const body = {
      code: (f.code ?? '').trim().toUpperCase(),
      description: (f.description ?? '').trim() || null,
      type: (f.type ?? 'valor') as Coupon['type'],
      value: num(f.value ?? '') ?? 0,
      min_order: num(f.minOrder ?? '') ?? 0,
      tier_id: f.tier || null,
      restaurant_id: f.store || null,
      first_order_only: f.first === 'sim',
      starts_at: f.starts ? `${f.starts}T00:00:00-03:00` : null,
      ends_at: f.ends ? `${f.ends}T23:59:59-03:00` : null,
      usage_limit_per_user: num(f.limit ?? '') ?? 1,
      active: f.active === 'sim',
    };
    const { error } = edit.id
      ? await client.from('reward_coupons').update(body).eq('id', edit.id)
      : await client.from('reward_coupons').insert(body);
    if (error)
      return setErr(
        error.code === '23505' ? 'Já existe um cupom com este código.' : rpcMessage(error),
      );
    setEdit(null);
    await load();
  };
  const val = (c: Coupon) =>
    c.type === 'frete'
      ? 'Entrega grátis'
      : c.type === 'percentual'
        ? `${Number(c.value)}%`
        : brl(c.value);
  return (
    <>
      <div className="flex justify-end">
        <Button onClick={() => open({})}>
          <Plus /> Novo cupom
        </Button>
      </div>
      <DataTable
        rows={rows}
        rowKey={(c) => c.id}
        onRow={open}
        columns={[
          {
            key: 'c',
            label: 'Código',
            render: (c) => (
              <div>
                <div className="font-semibold tracking-wider">{c.code}</div>
                <div className="text-caption text-fg-secondary">{c.description}</div>
              </div>
            ),
          },
          { key: 'v', label: 'Desconto', render: val },
          { key: 'm', label: 'Mínimo', render: (c) => brl(c.min_order) },
          {
            key: 'r',
            label: 'Para quem',
            render: (c) =>
              [
                c.restricted ? 'Contas liberadas' : null,
                c.first_order_only ? '1º pedido' : null,
                tiers.find((t) => t.id === c.tier_id)?.name,
                stores.find((s) => s.id === c.restaurant_id)?.name,
              ]
                .filter(Boolean)
                .join(' · ') || 'Todos',
          },
          {
            key: 'p',
            label: 'Validade',
            render: (c) => (c.ends_at ? `até ${day(c.ends_at)}` : 'Sem prazo'),
          },
          {
            key: 'a',
            label: 'Situação',
            render: (c) => (
              <Badge tone={c.active ? 'success' : 'neutral'}>
                {c.active ? 'Ativo' : 'Inativo'}
              </Badge>
            ),
          },
        ]}
      />
      <Dialog
        open={!!edit}
        onOpenChange={(v) => !v && setEdit(null)}
        title={edit?.id ? `Cupom ${edit.code}` : 'Novo cupom'}
        footer={
          <Button disabled={!f.code} onClick={() => void save()}>
            Salvar
          </Button>
        }
      >
        <div className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto pr-1">
          <Input
            label="Código"
            value={f.code ?? ''}
            disabled={!!edit?.id}
            onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })}
          />
          <Input
            label="Descrição"
            value={f.description ?? ''}
            onChange={(e) => setF({ ...f, description: e.target.value })}
          />
          <Choice
            label="Tipo"
            value={f.type ?? 'valor'}
            onChange={(v) => setF({ ...f, type: v })}
            options={[
              ['valor', 'Valor (R$)'],
              ['percentual', 'Percentual'],
              ['frete', 'Entrega grátis'],
            ]}
          />
          <div className="grid grid-cols-3 gap-3">
            {f.type !== 'frete' ? (
              <Input
                label={f.type === 'percentual' ? '%' : 'R$'}
                value={f.value ?? ''}
                onChange={(e) => setF({ ...f, value: e.target.value })}
              />
            ) : null}
            <Input
              label="Pedido mínimo"
              value={f.minOrder ?? ''}
              onChange={(e) => setF({ ...f, minOrder: e.target.value })}
            />
            <Input
              label="Usos por cliente"
              value={f.limit ?? ''}
              onChange={(e) => setF({ ...f, limit: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Começa em"
              type="date"
              value={f.starts ?? ''}
              onChange={(e) => setF({ ...f, starts: e.target.value })}
            />
            <Input
              label="Termina em"
              type="date"
              value={f.ends ?? ''}
              onChange={(e) => setF({ ...f, ends: e.target.value })}
            />
          </div>
          <Choice
            label="Só para o nível"
            value={f.tier ?? ''}
            onChange={(v) => setF({ ...f, tier: v })}
            options={[['', 'Todos'], ...tiers.map((t) => [t.id, t.name] as [string, string])]}
          />
          <label className="flex flex-col gap-1.5">
            <span className="text-label font-semibold text-fg-secondary">Só na loja</span>
            <select
              value={f.store ?? ''}
              onChange={(e) => setF({ ...f, store: e.target.value })}
              className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            >
              <option value="">Todas</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <Choice
            label="Só no primeiro pedido"
            value={f.first ?? 'nao'}
            onChange={(v) => setF({ ...f, first: v })}
            options={[
              ['nao', 'Não'],
              ['sim', 'Sim'],
            ]}
          />
          <Choice
            label="Situação"
            value={f.active ?? 'sim'}
            onChange={(v) => setF({ ...f, active: v })}
            options={[
              ['sim', 'Ativo'],
              ['nao', 'Inativo'],
            ]}
          />
          <ErrorNote message={err} />
        </div>
      </Dialog>
    </>
  );
}

/* ─── Ajustes manuais ────────────────────────────────────────────────────── */

interface Account {
  id: string;
  name: string;
  phone: string | null;
  balance: number;
  pending: number;
  points_12m: number;
  tier: string | null;
  ledger: { kind: string; amount: number; description: string; created_at: string }[];
}

function Adjust() {
  const { client } = useAuth();
  const [q, setQ] = useState('');
  const [list, setList] = useState<Account[] | null>(null);
  const [sel, setSel] = useState<Account | null>(null);
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<'credito' | 'debito'>('credito');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const search = async () => {
    setErr(null);
    const { data, error } = await client.rpc('admin_reward_accounts', { p_search: q });
    if (error) return setErr(rpcMessage(error));
    const rows = (data as unknown as Account[]) ?? [];
    setList(rows);
    if (sel) setSel(rows.find((r) => r.id === sel.id) ?? null);
  };

  const apply = async () => {
    if (!sel) return;
    setErr(null);
    setOk(null);
    const n = Math.round(num(amount) ?? 0) * (kind === 'debito' ? -1 : 1);
    const { error } = await client.rpc('admin_reward_adjust', {
      p_profile: sel.id,
      p_amount: n,
      p_reason: reason,
    });
    if (error) return setErr(rpcMessage(error));
    setOk(`${n > 0 ? '+' : ''}${pts(n)} pts lançados para ${sel.name}.`);
    setAmount('');
    setReason('');
    await search();
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[1fr_420px]">
      <div className="flex flex-col gap-3">
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <Input
              label="Cliente (nome ou celular)"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void search()}
            />
          </div>
          <Button variant="dark" onClick={() => void search()} disabled={q.trim().length < 3}>
            Buscar
          </Button>
        </div>
        <DataTable
          rows={list ?? []}
          rowKey={(a) => a.id}
          onRow={setSel}
          selected={sel?.id}
          empty={list ? 'Nenhum cliente encontrado.' : 'Busque pelo nome ou pelo celular.'}
          columns={[
            {
              key: 'n',
              label: 'Cliente',
              render: (a) => (
                <div>
                  <div className="font-semibold">{a.name}</div>
                  <div className="text-caption text-fg-secondary">{phone(a.phone)}</div>
                </div>
              ),
            },
            { key: 't', label: 'Nível', render: (a) => a.tier ?? 'Bronze' },
            { key: 'b', label: 'Saldo', render: (a) => `${pts(a.balance)} pts` },
            { key: 'p', label: 'Pendente', render: (a) => `${pts(a.pending)} pts` },
          ]}
        />
      </div>
      {sel ? (
        <Card className="flex flex-col gap-3">
          <div>
            <div className="font-display text-xl font-bold">{sel.name}</div>
            <div className="text-sm text-fg-secondary">
              {pts(sel.balance)} pts · {sel.tier ?? 'Bronze'} · {pts(sel.points_12m)} pts em 12
              meses
            </div>
          </div>
          <Choice
            label="Lançamento"
            value={kind}
            onChange={(v) => setKind(v as 'credito' | 'debito')}
            options={[
              ['credito', 'Crédito'],
              ['debito', 'Débito'],
            ]}
          />
          <Input
            label="Pontos"
            inputMode="numeric"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
          <Input
            label="Motivo (obrigatório, vai para a auditoria)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          <Button disabled={!num(amount) || reason.trim().length < 5} onClick={() => void apply()}>
            Lançar ajuste
          </Button>
          {ok ? <p className="text-sm text-success-fg">{ok}</p> : null}
          <ErrorNote message={err} />
          <SectionLabel>Últimos lançamentos</SectionLabel>
          <ul className="flex flex-col gap-1.5 text-sm">
            {sel.ledger.map((l, i) => (
              <li key={i} className="flex justify-between gap-2">
                <span className="truncate">
                  {l.description}
                  <span className="text-fg-secondary"> · {dt(l.created_at)}</span>
                </span>
                <span
                  className={
                    Number(l.amount) > 0 ? 'font-semibold text-success-fg' : 'font-semibold'
                  }
                >
                  {Number(l.amount) > 0 ? '+' : ''}
                  {pts(l.amount)}
                </span>
              </li>
            ))}
            {!sel.ledger.length ? <li className="text-fg-secondary">Sem lançamentos.</li> : null}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

/* ─── Campos ─────────────────────────────────────────────────────────────── */

function Choice({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-label font-semibold text-fg-secondary">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
        {options.map(([v, l]) => (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={value === v}
            onClick={() => onChange(v)}
            className={`h-9 rounded-xl border px-3 text-sm font-semibold ${value === v ? 'border-graphite bg-graphite text-lime' : 'border-hairline bg-bg'}`}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );
}

function TextArea({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-label font-semibold text-fg-secondary">{label}</span>
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="rounded-sm-plus border border-input-border bg-surface px-3 py-2 text-sm"
      />
    </label>
  );
}
