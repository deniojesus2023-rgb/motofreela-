'use client';

import Link from 'next/link';
import { CalendarClock, Send, Star } from 'lucide-react';
import { Kpi, Page, PageHeader, ErrorNote } from '@/components/page';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { brl, dt, useRpc } from '@/lib/data';
import { formatCnpj, useCurrentCompany } from '@/lib/company';

interface Dashboard {
  trade_name: string;
  cnpj: string;
  my_role: 'admin' | 'solicitante';
  my_limit: number | null;
  my_spent: number;
  members: number;
  pending_invites: number;
  entregas_hoje: number;
  em_andamento: number;
  gasto_mes: number;
  proximas: {
    kind: 'agendada' | 'recorrente' | 'turno';
    id: string;
    at: string;
    title: string;
    sub: string;
    total: number;
  }[];
  favoritos: { courier_id: string; name: string; count: number; rating: number | null }[];
}

const KIND_LABEL = { agendada: 'Agendada', recorrente: 'Recorrente', turno: 'Turno' } as const;

export default function Inicio() {
  const company = useCurrentCompany();
  const { data, error } = useRpc<Dashboard>(
    'company_dashboard',
    { p_company: company.id },
    { refreshMs: 30_000 },
  );

  return (
    <Page>
      <PageHeader
        title={company.trade_name}
        subtitle={`CNPJ ${formatCnpj(company.cnpj)}`}
        actions={
          <Button asChild size="lg">
            <Link href="/pedir">
              <Send />
              Pedir entrega
            </Link>
          </Button>
        }
      />
      <ErrorNote message={error} />

      {data ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Kpi
            tone="ink"
            label="Gasto no mês"
            value={brl(data.gasto_mes)}
            sub="Entregas e turnos"
          />
          <Kpi label="Entregas hoje" value={data.entregas_hoje} />
          <Kpi
            label="Em andamento"
            value={data.em_andamento}
            sub={
              data.em_andamento > 0 ? (
                <Link href="/entregas" className="underline">
                  Acompanhar
                </Link>
              ) : (
                'Nenhuma agora'
              )
            }
          />
          <Kpi
            label="Equipe"
            value={data.members}
            sub={
              data.pending_invites > 0
                ? `${data.pending_invites} convite(s) pendente(s)`
                : 'pessoas com acesso'
            }
          />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      )}

      {data && data.my_role !== 'admin' && data.my_limit != null ? (
        <Card className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between text-sm">
            <span className="font-semibold">Seu limite no mês</span>
            <span>
              {brl(data.my_spent)} de {brl(data.my_limit)}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-fill">
            <div
              className="h-full rounded-full bg-lime"
              style={{ width: `${Math.min(100, (data.my_spent / data.my_limit) * 100)}%` }}
            />
          </div>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <SectionLabel>Próximas</SectionLabel>
            <Link href="/agendadas" className="text-sm font-semibold underline">
              Ver todas
            </Link>
          </div>
          {!data ? (
            <Skeleton className="h-40" />
          ) : data.proximas.length === 0 ? (
            <EmptyState
              icon={<CalendarClock />}
              title="Nada agendado"
              description="Agende entregas ou crie repetições, como o malote de toda semana."
            />
          ) : (
            <ul className="flex flex-col divide-y divide-hairline">
              {data.proximas.map((p) => (
                <li key={`${p.kind}-${p.id}`} className="flex flex-wrap items-center gap-3 py-3">
                  <Badge tone={p.kind === 'turno' ? 'dark' : 'limeSoft'}>
                    {KIND_LABEL[p.kind]}
                  </Badge>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{p.title}</div>
                    <div className="truncate text-caption text-fg-secondary">{p.sub}</div>
                  </div>
                  <div className="text-right text-sm">
                    <div className="whitespace-nowrap">{dt(p.at)}</div>
                    <div className="text-caption text-fg-secondary">{brl(p.total)}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="flex flex-col gap-3">
          <SectionLabel>Motoboys que mais atendem vocês</SectionLabel>
          {!data ? (
            <Skeleton className="h-40" />
          ) : data.favoritos.length === 0 ? (
            <p className="text-sm text-fg-secondary">
              Aparecem aqui depois das primeiras entregas.
            </p>
          ) : (
            <ul className="flex flex-col gap-3">
              {data.favoritos.map((f) => (
                <li key={f.courier_id} className="flex items-center gap-3">
                  <span className="grid size-9 place-items-center rounded-full bg-lime-soft text-caption font-bold">
                    {f.name
                      .split(' ')
                      .slice(0, 2)
                      .map((w) => w[0])
                      .join('')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{f.name}</div>
                    <div className="text-caption text-fg-secondary">{f.count} entrega(s)</div>
                  </div>
                  {f.rating ? (
                    <span className="flex items-center gap-1 text-sm">
                      <Star className="size-4 fill-current" strokeWidth={1.6} />
                      {Number(f.rating).toFixed(1).replace('.', ',')}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </Page>
  );
}
