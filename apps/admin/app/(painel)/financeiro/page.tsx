'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Kpi, Page, PageHeader } from '@/components/page';
import { brl, day, downloadCsv, dt, isoDate, useRpc } from '@/lib/admin';

type Dia = {
  dia: string;
  pedidos: number;
  gmv: number;
  receita: number;
  ganhos: number;
  saques: number;
  taxas_saque: number;
  dinheiro: number;
};
type Saque = {
  id: string;
  parceiro: string;
  valor: number;
  taxa: number;
  status: string;
  chave: string | null;
  ref: string | null;
  pedido_em: string;
  pago_em: string | null;
  falha: string | null;
};
type Fin = { dias: Dia[]; saldo_parceiros: number; saques: Saque[] };

export default function Financeiro() {
  const { client } = useAuth();
  const [periodo, setPeriodo] = useState<'7' | '30' | '90'>('30');
  const fin = useRpc<Fin>('admin_finance', {
    p_from: isoDate(-Number(periodo) + 1),
    p_to: isoDate(0),
  });
  const [fail, setFail] = useState<Saque | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const sum = (k: keyof Dia) => (fin.data?.dias ?? []).reduce((s, d) => s + Number(d[k]), 0);

  const markFail = async () => {
    if (!fail) return;
    const { error: e } = await client.rpc('admin_fail_payout', {
      p_payout: fail.id,
      p_reason: reason,
    });
    if (e) return setError(rpcMessage(e));
    setFail(null);
    setReason('');
    await fin.reload();
  };

  return (
    <Page wide>
      <PageHeader
        title="Financeiro"
        subtitle="Conciliação diária, repasses e saques via Pix"
        actions={
          <>
            <Segmented
              label="Período"
              value={periodo}
              onChange={setPeriodo}
              options={[
                { value: '7', label: '7 dias' },
                { value: '30', label: '30 dias' },
                { value: '90', label: '90 dias' },
              ]}
            />
            <Button
              variant="secondary"
              onClick={() =>
                downloadCsv(`conciliacao-${isoDate(0)}.csv`, [
                  [
                    'dia',
                    'pedidos',
                    'gmv',
                    'receita_plataforma',
                    'ganhos_entregadores',
                    'saques',
                    'taxas_saque',
                    'recebido_em_dinheiro',
                  ],
                  ...(fin.data?.dias ?? []).map((d) => [
                    day(d.dia),
                    d.pedidos,
                    d.gmv,
                    d.receita,
                    d.ganhos,
                    d.saques,
                    d.taxas_saque,
                    d.dinheiro,
                  ]),
                ])
              }
            >
              <Download /> Exportar CSV
            </Button>
          </>
        }
      />
      <ErrorNote message={fin.error} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          tone="ink"
          label="Volume (GMV)"
          value={brl(sum('gmv'))}
          sub={`${sum('pedidos')} entregas`}
        />
        <Kpi
          tone="lime"
          label="Receita da plataforma"
          value={brl(sum('receita'))}
          sub="taxas de entrega e de turnos"
        />
        <Kpi
          label="Ganhos dos entregadores"
          value={brl(sum('ganhos'))}
          sub={`saques: ${brl(sum('saques'))}`}
        />
        <Kpi
          label="Saldo a pagar aos entregadores"
          value={brl(fin.data?.saldo_parceiros)}
          sub="soma das carteiras"
        />
      </div>
      <SectionLabel>Conciliação por dia</SectionLabel>
      <DataTable
        rows={fin.data?.dias ?? null}
        rowKey={(d) => d.dia}
        columns={[
          { key: 'd', label: 'Dia', render: (d) => day(d.dia) },
          { key: 'p', label: 'Entregas', render: (d) => d.pedidos, className: 'text-right' },
          { key: 'g', label: 'GMV', render: (d) => brl(d.gmv), className: 'text-right' },
          { key: 'r', label: 'Receita', render: (d) => brl(d.receita), className: 'text-right' },
          {
            key: 'h',
            label: 'Ganhos entregadores',
            render: (d) => brl(d.ganhos),
            className: 'text-right',
          },
          { key: 's', label: 'Saques Pix', render: (d) => brl(d.saques), className: 'text-right' },
          {
            key: 'm',
            label: 'Em dinheiro',
            render: (d) => brl(d.dinheiro),
            className: 'text-right',
          },
        ]}
      />
      <SectionLabel>Saques</SectionLabel>
      <DataTable
        rows={fin.data?.saques ?? null}
        rowKey={(s) => s.id}
        empty="Nenhum saque no período."
        columns={[
          {
            key: 'p',
            label: 'Entregador',
            render: (s) => (
              <div>
                <div className="font-semibold">{s.parceiro}</div>
                <div className="text-caption text-fg-secondary">{s.chave ?? '—'}</div>
              </div>
            ),
          },
          { key: 'v', label: 'Valor', render: (s) => brl(s.valor), className: 'text-right' },
          {
            key: 't',
            label: 'Taxa',
            render: (s) => (Number(s.taxa) ? brl(s.taxa) : 'Grátis'),
            className: 'text-right',
          },
          {
            key: 's',
            label: 'Situação',
            render: (s) => (
              <Badge
                tone={s.status === 'pago' ? 'success' : s.status === 'falhou' ? 'error' : 'warning'}
              >
                {s.status === 'pago'
                  ? 'Pago'
                  : s.status === 'falhou'
                    ? `Falhou: ${s.falha ?? ''}`
                    : s.status}
              </Badge>
            ),
          },
          { key: 'd', label: 'Pedido em', render: (s) => dt(s.pedido_em) },
          {
            key: 'r',
            label: 'Referência',
            render: (s) => (
              <span className="font-mono text-caption">{s.ref?.slice(0, 14) ?? '—'}</span>
            ),
          },
          {
            key: 'a',
            label: '',
            render: (s) =>
              s.status !== 'falhou' ? (
                <Button size="sm" variant="ghost" onClick={() => setFail(s)}>
                  Marcar falha
                </Button>
              ) : null,
          },
        ]}
      />
      <Dialog
        open={fail !== null}
        onOpenChange={(o) => !o && setFail(null)}
        title="Marcar saque como falho?"
        description={
          fail
            ? `${brl(fail.valor)} voltam para o saldo de ${fail.parceiro}, com a taxa.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setFail(null)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={() => void markFail()}>
              Estornar
            </Button>
          </>
        }
      >
        <Input
          label="Motivo"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ex.: chave Pix inválida no banco"
        />
        <ErrorNote message={error} />
      </Dialog>
    </Page>
  );
}
