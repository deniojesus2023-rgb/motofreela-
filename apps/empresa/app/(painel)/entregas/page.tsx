'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { CATEGORY_LABEL, channelName, ORDER_SELECT, type OrderRow } from '@motofreela/db';
import { DataTable, ErrorNote, Page, PageHeader, type Column } from '@/components/page';
import { pointText } from '@/components/address-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet } from '@/components/ui/dialog';
import { Segmented } from '@/components/ui/segmented';
import {
  brl,
  currentMonth,
  downloadCsv,
  dt,
  lastMonths,
  monthLabel,
  monthRange,
  ORDER_STATUS_LABEL,
  ORDER_TONE,
  phone,
} from '@/lib/data';
import { useCurrentCompany } from '@/lib/company';
import { useTeamNames } from '@/lib/team';

type Filtro = 'todas' | 'andamento' | 'entregues' | 'canceladas';
const ACTIVE = ['buscando', 'aceita', 'a_caminho_retirada', 'coletado', 'em_transito'];

export default function Entregas() {
  const { client } = useAuth();
  const company = useCurrentCompany();
  const names = useTeamNames(company.id);
  const [month, setMonth] = useState(currentMonth());
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<OrderRow | null>(null);

  const load = useCallback(async () => {
    const { from, to } = monthRange(month);
    const { data, error: e } = await client
      .from('orders')
      .select(ORDER_SELECT)
      .eq('company_id', company.id)
      .is('recurrence_rule', null)
      .neq('status', 'pendente')
      .gte('created_at', from)
      .lt('created_at', to)
      .order('created_at', { ascending: false })
      .limit(1000);
    if (e) setError('Não foi possível carregar as entregas.');
    else {
      setError(null);
      setRows(data as unknown as OrderRow[]);
    }
  }, [client, company.id, month]);

  useEffect(() => {
    setRows(null);
    void load();
    // Status ao vivo: qualquer mudança nos pedidos da empresa recarrega a lista.
    const ch = client
      .channel(channelName(`empresa-pedidos-${company.id}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `company_id=eq.${company.id}` },
        () => void load(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, company.id, load]);

  const shown = useMemo(
    () =>
      (rows ?? []).filter((o) =>
        filtro === 'todas'
          ? true
          : filtro === 'andamento'
            ? ACTIVE.includes(o.status)
            : filtro === 'entregues'
              ? o.status === 'entregue'
              : o.status === 'cancelada' || o.status === 'sem_profissionais',
      ),
    [rows, filtro],
  );
  const total = shown
    .filter((o) => o.status !== 'cancelada' && o.status !== 'sem_profissionais')
    .reduce((s, o) => s + Number(o.price_total), 0);

  const columns: Column<OrderRow>[] = [
    {
      key: 'code',
      label: 'Pedido',
      render: (o) => <span className="whitespace-nowrap font-mono">{o.code}</span>,
    },
    {
      key: 'when',
      label: 'Data',
      render: (o) => <span className="whitespace-nowrap">{dt(o.created_at)}</span>,
    },
    {
      key: 'to',
      label: 'Destino',
      render: (o) => (
        <div className="min-w-0">
          <div className="truncate font-medium">{o.recipient_name}</div>
          <div className="truncate text-caption text-fg-secondary">
            {o.dropoff ? pointText(o.dropoff) : ''}
          </div>
        </div>
      ),
    },
    { key: 'by', label: 'Pedido por', render: (o) => names[o.customer_id] ?? '—' },
    {
      key: 'status',
      label: 'Status',
      render: (o) => (
        <Badge tone={ORDER_TONE[o.status] ?? 'neutral'} dot>
          {ORDER_STATUS_LABEL[o.status] ?? o.status}
        </Badge>
      ),
    },
    {
      key: 'price',
      label: 'Valor',
      className: 'text-right',
      render: (o) => <span className="whitespace-nowrap">{brl(o.price_total)}</span>,
    },
  ];

  const exportCsv = () =>
    downloadCsv(`entregas-${company.trade_name}-${month}.csv`, [
      [
        'Pedido',
        'Data',
        'Pedido por',
        'Retirada',
        'Destino',
        'Quem recebe',
        'Tipo',
        'Status',
        'Valor',
      ],
      ...shown.map((o) => [
        o.code,
        dt(o.created_at),
        names[o.customer_id] ?? '',
        o.pickup ? pointText(o.pickup) : '',
        o.dropoff ? pointText(o.dropoff) : '',
        o.recipient_name,
        CATEGORY_LABEL[o.category],
        ORDER_STATUS_LABEL[o.status] ?? o.status,
        Number(o.price_total).toFixed(2).replace('.', ','),
      ]),
    ]);

  return (
    <Page wide>
      <PageHeader
        title="Entregas"
        subtitle={`${shown.length} entrega(s) · ${brl(total)} em ${monthLabel(month).toLowerCase()}`}
        actions={
          <>
            <select
              aria-label="Mês"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="h-11 rounded-sm-plus border border-hairline bg-surface px-3 text-sm font-semibold"
            >
              {lastMonths(12).map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={exportCsv} disabled={!shown.length}>
              <Download />
              Baixar planilha
            </Button>
          </>
        }
      />
      <Segmented<Filtro>
        label="Filtrar"
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'todas', label: 'Todas' },
          { value: 'andamento', label: 'Em andamento' },
          { value: 'entregues', label: 'Entregues' },
          { value: 'canceladas', label: 'Canceladas' },
        ]}
        className="max-w-full flex-wrap self-start"
      />
      <ErrorNote message={error} />
      <DataTable
        rows={rows === null ? null : shown}
        columns={columns}
        rowKey={(o) => o.id}
        onRow={setOpen}
        selected={open?.id}
        empty="Nenhuma entrega neste mês."
      />

      <Sheet
        open={!!open}
        onOpenChange={(v) => !v && setOpen(null)}
        title={open ? `Pedido ${open.code}` : ''}
        description={open ? (ORDER_STATUS_LABEL[open.status] ?? open.status) : undefined}
      >
        {open ? (
          <dl className="flex flex-col gap-3 text-sm">
            {[
              ['Criado em', dt(open.created_at)],
              ['Pedido por', names[open.customer_id] ?? '—'],
              ['Retirada', open.pickup ? pointText(open.pickup) : '—'],
              ['Entrega', open.dropoff ? pointText(open.dropoff) : '—'],
              [
                'Quem recebe',
                `${open.recipient_name}${open.recipient_phone ? ` · ${phone(open.recipient_phone)}` : ''}`,
              ],
              ['Tipo', CATEGORY_LABEL[open.category]],
              ['Observações', open.notes || '—'],
              ['Entregue em', dt(open.delivered_at)],
              ['Valor', brl(open.price_total)],
              [
                'Pagamento',
                open.payment_method === 'faturado' ? 'Faturado na empresa' : open.payment_method,
              ],
            ].map(([k, v]) => (
              <div
                key={k}
                className="flex flex-col gap-0.5 border-b border-hairline pb-3 last:border-0"
              >
                <dt className="text-caption font-semibold text-fg-secondary">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </Sheet>
    </Page>
  );
}
