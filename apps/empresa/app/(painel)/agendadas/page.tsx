'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CalendarClock, Repeat } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { ORDER_SELECT, rpcMessage, type OrderRow } from '@motofreela/db';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { pointText } from '@/components/address-picker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState, Skeleton } from '@/components/ui/feedback';
import { brl, dt } from '@/lib/data';
import { useCurrentCompany } from '@/lib/company';
import { useTeamNames } from '@/lib/team';

const DAYS: Record<string, string> = {
  MO: 'Seg',
  TU: 'Ter',
  WE: 'Qua',
  TH: 'Qui',
  FR: 'Sex',
  SA: 'Sáb',
  SU: 'Dom',
};
const rruleLabel = (r: string) => {
  const days = /BYDAY=([A-Z,]+)/.exec(r)?.[1]?.split(',') ?? [];
  if (r.startsWith('FREQ=DAILY') || days.length === 7) return 'Todos os dias';
  return Object.keys(DAYS)
    .filter((k) => days.includes(k))
    .map((k) => DAYS[k])
    .join(', ');
};
const hourOf = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Sao_Paulo',
      }).format(new Date(iso))
    : '';

export default function Agendadas() {
  const { client } = useAuth();
  const company = useCurrentCompany();
  const names = useTeamNames(company.id);
  const [rows, setRows] = useState<OrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancel, setCancel] = useState<OrderRow | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data, error: e } = await client
      .from('orders')
      .select(ORDER_SELECT)
      .eq('company_id', company.id)
      .eq('status', 'pendente')
      .not('scheduled_for', 'is', null)
      .order('scheduled_for');
    if (e) setError('Não foi possível carregar os agendamentos.');
    else setRows(data as unknown as OrderRow[]);
  }, [client, company.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const doCancel = async () => {
    if (!cancel) return;
    setBusy(true);
    const { error: e } = await client.rpc('transition_order', {
      p_order_id: cancel.id,
      p_to: 'cancelada',
      p_reason: 'Cancelado pelo painel da empresa',
    });
    setBusy(false);
    setCancel(null);
    if (e) return setError(rpcMessage(e));
    setError(null);
    await load();
  };

  const repeats = (rows ?? []).filter((o) => o.recurrence_rule);
  const singles = (rows ?? []).filter((o) => !o.recurrence_rule);

  const Item = ({ o }: { o: OrderRow }) => (
    <li className="flex flex-wrap items-center gap-3 py-3">
      <span className="grid size-10 place-items-center rounded-xl bg-lime-soft">
        {o.recurrence_rule ? (
          <Repeat className="size-[18px]" strokeWidth={1.6} />
        ) : (
          <CalendarClock className="size-[18px]" strokeWidth={1.6} />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold">
          {o.recurrence_rule
            ? `${rruleLabel(o.recurrence_rule)} às ${hourOf(o.scheduled_for)}`
            : dt(o.scheduled_for)}
          <span className="font-normal text-fg-secondary"> · para {o.recipient_name}</span>
        </div>
        <div className="truncate text-caption text-fg-secondary">
          {o.pickup ? pointText(o.pickup) : ''} → {o.dropoff ? pointText(o.dropoff) : ''}
        </div>
        <div className="text-caption text-fg-secondary">
          Criado por {names[o.customer_id] ?? '—'} · {brl(o.price_total)}
          {o.recurrence_rule ? ' por entrega' : ''}
        </div>
      </div>
      <Button variant="danger" size="sm" onClick={() => setCancel(o)}>
        {o.recurrence_rule ? 'Encerrar' : 'Cancelar'}
      </Button>
    </li>
  );

  return (
    <Page>
      <PageHeader
        title="Agendadas"
        subtitle="Entregas com dia marcado e repetições semanais."
        actions={
          <Button asChild>
            <Link href="/pedir">Agendar entrega</Link>
          </Button>
        }
      />
      <ErrorNote message={error} />
      {rows === null ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<CalendarClock />}
            title="Nada agendado"
            description="Em Pedir entrega, escolha Agendar ou Repetir toda semana."
          />
        </Card>
      ) : (
        <>
          {repeats.length ? (
            <Card className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold">Repetições</h2>
                <Badge tone="limeSoft">{repeats.length}</Badge>
              </div>
              <ul className="divide-y divide-hairline">
                {repeats.map((o) => (
                  <Item key={o.id} o={o} />
                ))}
              </ul>
            </Card>
          ) : null}
          {singles.length ? (
            <Card className="flex flex-col">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold">Com dia marcado</h2>
                <Badge tone="limeSoft">{singles.length}</Badge>
              </div>
              <ul className="divide-y divide-hairline">
                {singles.map((o) => (
                  <Item key={o.id} o={o} />
                ))}
              </ul>
            </Card>
          ) : null}
        </>
      )}

      <Dialog
        open={!!cancel}
        onOpenChange={(v) => !v && setCancel(null)}
        title={cancel?.recurrence_rule ? 'Encerrar repetição?' : 'Cancelar agendamento?'}
        description={
          cancel?.recurrence_rule
            ? 'As próximas entregas desta repetição não serão mais criadas.'
            : 'O motoboy não será chamado para esta entrega.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancel(null)}>
              Voltar
            </Button>
            <Button variant="danger" onClick={doCancel} disabled={busy}>
              {busy ? 'Aguarde…' : 'Confirmar'}
            </Button>
          </>
        }
      />
    </Page>
  );
}
