'use client';

import Link from 'next/link';
import { AlertTriangle, ArrowRight, Bike, LifeBuoy, Star } from 'lucide-react';
import { Card, SectionLabel } from '@/components/ui/card';
import { ErrorNote, Kpi, Page, PageHeader } from '@/components/page';
import { brl, ORDER_STATUS_LABEL, useRpc } from '@/lib/admin';

type Overview = {
  entregas_hoje: number;
  concluidas_hoje: number;
  em_andamento: number;
  sem_profissionais: number;
  online: number;
  aprovados: number;
  fila_aprovacao: number;
  docs_pendentes: number;
  chamados_abertos: number;
  denuncias_abertas: number;
  gmv_mes: number;
  receita_mes: number;
  serie: { dia: string; pedidos: number; gmv: number; receita: number }[];
  por_status: Record<string, number> | null;
};

export default function VisaoGeral() {
  const { data, error } = useRpc<Overview>('admin_overview', {}, { refreshMs: 30_000 });
  const max = Math.max(1, ...(data?.serie ?? []).map((s) => Number(s.gmv)));
  const alerts = data
    ? [
        {
          n: data.fila_aprovacao,
          t: 'cadastros esperando aprovação',
          href: '/motoboys',
          icon: Bike,
        },
        {
          n: data.docs_pendentes,
          t: 'entregadores com documento pendente',
          href: '/motoboys',
          icon: AlertTriangle,
        },
        {
          n: data.chamados_abertos,
          t: 'chamados abertos no suporte',
          href: '/suporte',
          icon: LifeBuoy,
        },
        {
          n: data.denuncias_abertas,
          t: 'denúncias para analisar',
          href: '/avaliacoes',
          icon: Star,
        },
        {
          n: data.sem_profissionais,
          t: 'pedidos sem profissionais',
          href: '/mapa',
          icon: AlertTriangle,
        },
      ].filter((a) => a.n > 0)
    : [];
  return (
    <Page>
      <PageHeader title="Visão geral" subtitle="Todas as cidades · atualiza a cada 30 segundos" />
      <ErrorNote message={error} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          tone="ink"
          label="Entregas hoje"
          value={data?.entregas_hoje ?? '–'}
          sub={`${data?.concluidas_hoje ?? 0} concluídas · ${data?.em_andamento ?? 0} em andamento`}
        />
        <Kpi
          label="Entregadores online"
          value={data ? `${data.online}/${data.aprovados}` : '–'}
          sub="aprovados"
        />
        <Kpi
          label="Volume no mês (GMV)"
          value={data ? brl(data.gmv_mes) : '–'}
          sub="entregas e turnos concluídos"
        />
        <Kpi
          tone="lime"
          label="Receita da plataforma"
          value={data ? brl(data.receita_mes) : '–'}
          sub="no mês"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <SectionLabel>Faturamento · últimos 14 dias</SectionLabel>
            <span className="text-sm text-fg-secondary">GMV por dia</span>
          </div>
          <div className="flex h-48 items-end gap-2">
            {(data?.serie ?? []).map((s) => (
              <div
                key={s.dia}
                className="flex flex-1 flex-col items-center gap-1"
                title={`${brl(s.gmv)} · ${s.pedidos} pedidos · receita ${brl(s.receita)}`}
              >
                <div
                  className="w-full rounded-md bg-graphite"
                  style={{ height: `${8 + (Number(s.gmv) / max) * 160}px` }}
                />
                <span className="text-caption text-fg-secondary">{s.dia.slice(8, 10)}</span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="flex flex-col gap-3">
          <SectionLabel>Precisa de atenção</SectionLabel>
          {alerts.length ? (
            alerts.map((a) => (
              <Link
                key={a.t}
                href={a.href}
                className="flex items-center gap-3 rounded-xl bg-fill px-3 py-3 hover:bg-lime-soft"
              >
                <a.icon className="size-[18px]" strokeWidth={1.6} />
                <span className="flex-1 text-sm">
                  <strong>{a.n}</strong> {a.t}
                </span>
                <ArrowRight className="size-4" />
              </Link>
            ))
          ) : (
            <p className="text-sm text-fg-secondary">Tudo em dia.</p>
          )}
        </Card>
      </div>
      <Card>
        <SectionLabel className="mb-3">Pedidos dos últimos 30 dias por situação</SectionLabel>
        <div className="flex flex-wrap gap-3">
          {Object.entries(data?.por_status ?? {}).map(([k, n]) => (
            <div key={k} className="rounded-xl bg-fill px-4 py-3">
              <div className="text-caption text-fg-secondary">{ORDER_STATUS_LABEL[k] ?? k}</div>
              <div className="font-display text-xl font-bold">{n}</div>
            </div>
          ))}
        </div>
      </Card>
    </Page>
  );
}
