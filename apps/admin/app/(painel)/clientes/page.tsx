'use client';

import { useState } from 'react';
import { Search } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { formatCNPJ } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { brl, day, phone, useRpc } from '@/lib/admin';

type Data = {
  clientes: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
    desde: string;
    excluido: boolean;
    pedidos: number;
    gasto: number;
    empresas: string | null;
  }[];
  empresas: {
    id: string;
    nome: string;
    razao: string;
    cnpj: string;
    desde: string;
    membros: number;
    pedidos_mes: number;
    faturar_mes: number;
  }[];
};

export default function Clientes() {
  const [aba, setAba] = useState<'clientes' | 'empresas'>('clientes');
  const [q, setQ] = useState('');
  const { data, error, reload } = useRpc<Data>('admin_customers', { p_q: q.trim() || null });
  const { client } = useAuth();
  // Financeiro: confirmar recebimento da fatura mensal de uma empresa.
  const [invoice, setInvoice] = useState<Data['empresas'][number] | null>(null);
  const [invMonth, setInvMonth] = useState<'anterior' | 'atual'>('anterior');
  const [invBusy, setInvBusy] = useState(false);
  const [invError, setInvError] = useState<string | null>(null);
  const [invResult, setInvResult] = useState<string | null>(null);
  const openInvoice = (r: Data['empresas'][number]) => {
    setInvoice(r);
    setInvError(null);
    setInvResult(null);
  };
  const confirmInvoice = async () => {
    if (!invoice) return;
    const d = new Date();
    if (invMonth === 'anterior') d.setMonth(d.getMonth() - 1);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
    setInvBusy(true);
    setInvError(null);
    const { data: n, error: e } = await client.rpc('admin_confirm_invoice', {
      p_company: invoice.id,
      p_month: month,
    });
    setInvBusy(false);
    if (e) return setInvError(rpcMessage(e));
    setInvResult(
      n
        ? `${n} pedido${n === 1 ? '' : 's'} marcado${n === 1 ? '' : 's'} como pago${n === 1 ? '' : 's'}.`
        : 'Nenhum pedido faturado em aberto nesse mês.',
    );
    await reload();
  };
  return (
    <Page wide>
      <PageHeader title="Clientes e empresas" subtitle="Quem pede entregas e contrata turnos" />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Tipo"
          value={aba}
          onChange={setAba}
          options={[
            { value: 'clientes', label: `Clientes${data ? ` · ${data.clientes.length}` : ''}` },
            { value: 'empresas', label: `Empresas${data ? ` · ${data.empresas.length}` : ''}` },
          ]}
        />
        <div className="w-72">
          <Input
            placeholder={aba === 'clientes' ? 'Nome ou telefone' : 'Nome ou CNPJ'}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            icon={<Search className="size-4" />}
          />
        </div>
      </div>
      <ErrorNote message={error} />
      {aba === 'clientes' ? (
        <DataTable
          rows={data?.clientes ?? null}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'n',
              label: 'Cliente',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.nome}</div>
                  <div className="text-caption text-fg-secondary">{r.email ?? '—'}</div>
                </div>
              ),
            },
            { key: 't', label: 'Celular', render: (r) => phone(r.telefone) },
            { key: 'e', label: 'Empresas', render: (r) => r.empresas ?? '—' },
            { key: 'p', label: 'Pedidos', render: (r) => r.pedidos, className: 'text-right' },
            { key: 'g', label: 'Gasto', render: (r) => brl(r.gasto), className: 'text-right' },
            {
              key: 'd',
              label: 'Desde',
              render: (r) =>
                r.excluido ? <Badge tone="error">Conta excluída</Badge> : day(r.desde),
            },
          ]}
        />
      ) : (
        <DataTable
          rows={data?.empresas ?? null}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'n',
              label: 'Empresa',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.nome}</div>
                  <div className="text-caption text-fg-secondary">{r.razao}</div>
                </div>
              ),
            },
            { key: 'c', label: 'CNPJ', render: (r) => formatCNPJ(r.cnpj) },
            { key: 'm', label: 'Colaboradores', render: (r) => r.membros, className: 'text-right' },
            {
              key: 'p',
              label: 'Pedidos no mês',
              render: (r) => r.pedidos_mes,
              className: 'text-right',
            },
            {
              key: 'f',
              label: 'A faturar no mês',
              render: (r) => brl(r.faturar_mes),
              className: 'text-right',
            },
            { key: 'd', label: 'Desde', render: (r) => day(r.desde) },
            {
              key: 'a',
              label: '',
              render: (r) => (
                <Button size="sm" variant="ghost" onClick={() => openInvoice(r)}>
                  Confirmar recebimento
                </Button>
              ),
            },
          ]}
        />
      )}
      <Dialog
        open={invoice !== null}
        onOpenChange={(o) => !o && setInvoice(null)}
        title="Confirmar recebimento da fatura?"
        description={
          invoice
            ? `Os pedidos entregues e faturados de ${invoice.nome} no mês escolhido passam a pagos. Isso conta como receita elegível para o MotoFreela Indica.`
            : undefined
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setInvoice(null)}>
              Voltar
            </Button>
            <Button disabled={invBusy} onClick={() => void confirmInvoice()}>
              Confirmar recebimento
            </Button>
          </>
        }
      >
        <Segmented
          label="Mês da fatura"
          value={invMonth}
          onChange={setInvMonth}
          options={[
            { value: 'anterior', label: 'Mês anterior' },
            { value: 'atual', label: 'Mês atual' },
          ]}
        />
        {invResult ? <p className="text-sm text-fg-secondary">{invResult}</p> : null}
        <ErrorNote message={invError} />
      </Dialog>
    </Page>
  );
}
