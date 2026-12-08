'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { downloadCsv, dt, isoDate, ORDER_STATUS_LABEL } from '@/lib/admin';

/** Relatórios em CSV (abrem no Excel/Google Planilhas). */
export default function Relatorios() {
  const { client } = useAuth();
  const [from, setFrom] = useState(isoDate(-30));
  const [to, setTo] = useState(isoDate(0));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const range = { from: `${from}T00:00:00-03:00`, to: `${to}T23:59:59-03:00` };
  const nf = (n: number | string | null) => (n == null ? '' : String(n).replace('.', ','));

  const reports: {
    key: string;
    t: string;
    d: string;
    run: () => Promise<(string | number | null)[][]>;
  }[] = [
    {
      key: 'pedidos',
      t: 'Pedidos',
      d: 'Código, situação, valores, pagamento, cliente e entregador.',
      run: async () => {
        const { data, error: e } = await client
          .from('orders')
          .select(
            'code, type, status, category, size, distance_km, price_total, courier_amount, platform_amount, payment_method, payment_status, created_at, delivered_at, cancel_reason, recipient_name',
          )
          .gte('created_at', range.from)
          .lte('created_at', range.to)
          .is('recurrence_rule', null)
          .order('created_at')
          .limit(5000);
        if (e) throw e;
        return [
          [
            'codigo',
            'tipo',
            'situacao',
            'categoria',
            'tamanho',
            'km',
            'total',
            'entregador_recebe',
            'plataforma',
            'pagamento',
            'pagamento_situacao',
            'criado',
            'entregue',
            'motivo_cancelamento',
            'destinatario',
          ],
          ...(data ?? []).map((o) => [
            o.code,
            o.type,
            ORDER_STATUS_LABEL[o.status] ?? o.status,
            o.category,
            o.size,
            nf(o.distance_km),
            nf(o.price_total),
            nf(o.courier_amount),
            nf(o.platform_amount),
            o.payment_method,
            o.payment_status,
            dt(o.created_at),
            dt(o.delivered_at),
            o.cancel_reason,
            o.recipient_name,
          ]),
        ];
      },
    },
    {
      key: 'turnos',
      t: 'Turnos',
      d: 'Contratações por turno com valores e situação.',
      run: async () => {
        const { data, error: e } = await client
          .from('shifts')
          .select(
            'date, start_time, end_time, status, courier_amount, extra_amount, fuel_amount, per_delivery_amount, fees, total, created_at, cancel_reason',
          )
          .gte('created_at', range.from)
          .lte('created_at', range.to)
          .order('date')
          .limit(5000);
        if (e) throw e;
        return [
          [
            'data',
            'inicio',
            'fim',
            'situacao',
            'profissional',
            'horas_extras',
            'combustivel',
            'por_entrega',
            'taxa_plataforma',
            'total',
            'criado',
            'motivo',
          ],
          ...(data ?? []).map((s) => [
            s.date,
            s.start_time,
            s.end_time,
            s.status,
            nf(s.courier_amount),
            nf(s.extra_amount),
            nf(s.fuel_amount),
            nf(s.per_delivery_amount),
            nf(s.fees),
            nf(s.total),
            dt(s.created_at),
            s.cancel_reason,
          ]),
        ];
      },
    },
    {
      key: 'saques',
      t: 'Saques e repasses',
      d: 'Saques Pix dos entregadores no período.',
      run: async () => {
        const { data, error: e } = await client.rpc('admin_finance', { p_from: from, p_to: to });
        if (e) throw e;
        const s = (
          data as {
            saques: {
              parceiro: string;
              valor: number;
              taxa: number;
              status: string;
              chave: string;
              ref: string;
              pedido_em: string;
              pago_em: string;
            }[];
          }
        ).saques;
        return [
          [
            'entregador',
            'valor',
            'taxa',
            'situacao',
            'chave',
            'referencia',
            'pedido_em',
            'pago_em',
          ],
          ...s.map((x) => [
            x.parceiro,
            nf(x.valor),
            nf(x.taxa),
            x.status,
            x.chave,
            x.ref,
            dt(x.pedido_em),
            dt(x.pago_em),
          ]),
        ];
      },
    },
    {
      key: 'motoboys',
      t: 'Motoboys',
      d: 'Cadastro, situação, nota e entregas de todos os entregadores.',
      run: async () => {
        const { data, error: e } = await client.rpc('admin_couriers', { p_filter: 'todos' });
        if (e) throw e;
        return [
          ['nome', 'telefone', 'situacao', 'doc_pendente', 'nota', 'entregas', 'moto'],
          ...(
            (data as {
              nome: string;
              telefone: string;
              status: string;
              docs_pending: boolean;
              rating: number;
              entregas: number;
              moto: string;
            }[]) ?? []
          ).map((c) => [
            c.nome,
            c.telefone,
            c.status,
            c.docs_pending ? 'sim' : 'não',
            nf(c.rating),
            c.entregas,
            c.moto,
          ]),
        ];
      },
    },
  ];

  const go = async (r: (typeof reports)[number]) => {
    setBusy(r.key);
    setError(null);
    try {
      downloadCsv(`motofreela-${r.key}-${from}-a-${to}.csv`, await r.run());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível gerar o relatório.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page>
      <PageHeader title="Relatórios" subtitle="Arquivos CSV para planilhas e contabilidade" />
      <div className="flex flex-wrap gap-3">
        <div className="w-48">
          <Input label="De" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="w-48">
          <Input label="Até" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </div>
      <ErrorNote message={error} />
      <div className="grid gap-4 md:grid-cols-2">
        {reports.map((r) => (
          <Card key={r.key} className="flex flex-col gap-3">
            <CardTitle>{r.t}</CardTitle>
            <CardDescription>{r.d}</CardDescription>
            <div>
              <Button variant="secondary" disabled={busy !== null} onClick={() => void go(r)}>
                <Download /> {busy === r.key ? 'Gerando…' : 'Baixar CSV'}
              </Button>
            </div>
          </Card>
        ))}
      </div>
    </Page>
  );
}
