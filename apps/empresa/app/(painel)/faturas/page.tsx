'use client';

import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { ORDER_SELECT, type OrderRow } from '@motofreela/db';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { pointText } from '@/components/address-picker';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/feedback';
import { Logo } from '@/components/ui/logo';
import {
  brl,
  currentMonth,
  day,
  downloadCsv,
  dt,
  lastMonths,
  monthLabel,
  monthRange,
} from '@/lib/data';
import { formatCnpj, useCurrentCompany } from '@/lib/company';
import { useTeamNames } from '@/lib/team';

interface ShiftRow {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  total: number;
  status: string;
}

interface Line {
  key: string;
  date: string;
  ref: string;
  desc: string;
  by: string;
  value: number;
}

export default function Faturas() {
  const { client } = useAuth();
  const company = useCurrentCompany();
  const names = useTeamNames(company.id);
  const [month, setMonth] = useState(currentMonth());
  const [orders, setOrders] = useState<OrderRow[] | null>(null);
  const [shifts, setShifts] = useState<ShiftRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { from, to } = monthRange(month);
    setOrders(null);
    setShifts(null);
    void Promise.all([
      client
        .from('orders')
        .select(ORDER_SELECT)
        .eq('company_id', company.id)
        .eq('payment_method', 'faturado')
        .eq('status', 'entregue')
        .is('recurrence_rule', null)
        .gte('delivered_at', from)
        .lt('delivered_at', to)
        .order('delivered_at'),
      client
        .from('shifts')
        .select('id, date, start_time, end_time, total, status')
        .eq('company_id', company.id)
        .in('status', ['confirmado', 'concluido'])
        .gte('date', from.slice(0, 10))
        .lt('date', to.slice(0, 10))
        .order('date'),
    ]).then(([o, s]) => {
      if (o.error || s.error) setError('Não foi possível carregar a fatura.');
      else setError(null);
      setOrders((o.data ?? []) as unknown as OrderRow[]);
      setShifts((s.data ?? []) as ShiftRow[]);
    });
  }, [client, company.id, month]);

  const lines: Line[] = [
    ...(orders ?? []).map((o) => ({
      key: o.id,
      date: o.delivered_at ?? o.created_at,
      ref: o.code,
      desc: `Entrega para ${o.recipient_name}${o.dropoff ? ` · ${pointText(o.dropoff)}` : ''}`,
      by: names[o.customer_id] ?? '—',
      value: Number(o.price_total),
    })),
    ...(shifts ?? []).map((s) => ({
      key: s.id,
      date: `${s.date}T${s.start_time}-03:00`,
      ref: 'Turno',
      desc: `Motoboy por turno · ${s.start_time.slice(0, 5)}–${s.end_time.slice(0, 5)}`,
      by: '—',
      value: Number(s.total),
    })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  const total = lines.reduce((s, l) => s + l.value, 0);
  const loading = orders === null || shifts === null;
  const open = month === currentMonth();

  const exportCsv = () =>
    downloadCsv(`fatura-${company.trade_name}-${month}.csv`, [
      ['Data', 'Referência', 'Descrição', 'Pedido por', 'Valor'],
      ...lines.map((l) => [dt(l.date), l.ref, l.desc, l.by, l.value.toFixed(2).replace('.', ',')]),
      ['', '', '', 'Total', total.toFixed(2).replace('.', ',')],
    ]);

  return (
    <Page>
      <div className="print:hidden">
        <PageHeader
          title="Faturas"
          subtitle="Tudo o que foi pedido com pagamento faturado, mês a mês."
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
              <Button variant="secondary" onClick={exportCsv} disabled={!lines.length}>
                <Download />
                Planilha
              </Button>
              <Button variant="dark" onClick={() => window.print()} disabled={loading}>
                <Printer />
                Imprimir ou salvar PDF
              </Button>
            </>
          }
        />
      </div>
      <ErrorNote message={error} />

      <Card className="flex flex-col gap-6 p-6 sm:p-8 print:rounded-none print:p-0">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-6">
          <div className="flex flex-col gap-2">
            <Logo size={20} />
            <span className="text-caption text-fg-secondary">MotoFreela para empresas</span>
          </div>
          <div className="text-right">
            <div className="font-display text-2xl font-bold tracking-tight">
              Fatura · {monthLabel(month)}
            </div>
            <div className="text-sm text-fg-secondary">
              {open ? 'Mês em andamento (parcial)' : 'Mês fechado'}
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <div className="text-caption font-semibold text-fg-secondary">Empresa</div>
            <div className="font-semibold">{company.trade_name}</div>
            <div className="text-sm text-fg-secondary">CNPJ {formatCnpj(company.cnpj)}</div>
          </div>
          <div className="sm:text-right">
            <div className="text-caption font-semibold text-fg-secondary">Período</div>
            <div className="font-semibold">
              {day(monthRange(month).from)} a{' '}
              {day(new Date(new Date(monthRange(month).to).getTime() - 86_400_000).toISOString())}
            </div>
            <div className="text-sm text-fg-secondary">{lines.length} item(ns)</div>
          </div>
        </div>

        {loading ? (
          <Skeleton className="h-48" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-hairline text-label uppercase tracking-label text-fg-secondary">
                  <th className="py-2 pr-3 font-semibold">Data</th>
                  <th className="py-2 pr-3 font-semibold">Ref.</th>
                  <th className="py-2 pr-3 font-semibold">Descrição</th>
                  <th className="py-2 pr-3 font-semibold">Pedido por</th>
                  <th className="py-2 text-right font-semibold">Valor</th>
                </tr>
              </thead>
              <tbody>
                {lines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-fg-secondary">
                      Nenhuma entrega faturada neste mês.
                    </td>
                  </tr>
                ) : (
                  lines.map((l) => (
                    <tr key={l.key} className="border-b border-hairline align-top">
                      <td className="whitespace-nowrap py-2.5 pr-3">{dt(l.date)}</td>
                      <td className="py-2.5 pr-3 font-mono">{l.ref}</td>
                      <td className="py-2.5 pr-3">{l.desc}</td>
                      <td className="py-2.5 pr-3">{l.by}</td>
                      <td className="whitespace-nowrap py-2.5 text-right">{brl(l.value)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-baseline justify-end gap-6 border-t border-hairline pt-4">
          <span className="text-sm text-fg-secondary">Total do mês</span>
          <span className="font-display text-[28px] font-bold tracking-tight">{brl(total)}</span>
        </div>
        <p className="text-caption text-fg-secondary">
          Inclui entregas concluídas e turnos confirmados com pagamento faturado. Entregas
          canceladas não entram.
        </p>
      </Card>
    </Page>
  );
}
