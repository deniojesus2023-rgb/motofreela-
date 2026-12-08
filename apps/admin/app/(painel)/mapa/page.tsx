'use client';

import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, SectionLabel } from '@/components/ui/card';
import { CityMap } from '@/components/city-map';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { brl, dt, ORDER_STATUS_LABEL, useRpc } from '@/lib/admin';

type Live = {
  couriers: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    busy: boolean;
    seen: string;
    rating: number;
  }[];
  orders: {
    id: string;
    code: string;
    status: string;
    total: number;
    created_at: string;
    courier: string | null;
    customer: string;
    pickup: { lat: number; lng: number; label: string };
    dropoff: { lat: number; lng: number; label: string };
  }[];
};

export default function Mapa() {
  const { data, error } = useRpc<Live>('admin_live', {}, { refreshMs: 10_000 });
  const [sel, setSel] = useState<string | null>(null);
  const free = data?.couriers.filter((c) => !c.busy).length ?? 0;
  return (
    <Page wide>
      <PageHeader
        title="Mapa ao vivo"
        subtitle="Atualiza a cada 10 segundos"
        actions={
          <>
            <Badge tone="lime" dot>
              {free} livres
            </Badge>
            <Badge tone="dark" dot>
              {(data?.couriers.length ?? 0) - free} em entrega
            </Badge>
            <Badge tone="neutral">{data?.orders.length ?? 0} pedidos ativos</Badge>
          </>
        }
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <CityMap
          couriers={data?.couriers ?? []}
          orders={data?.orders ?? []}
          onSelect={setSel}
          selected={sel}
          height={560}
        />
        <Card className="flex max-h-[560px] flex-col gap-2 overflow-y-auto">
          <SectionLabel>Pedidos ativos</SectionLabel>
          {(data?.orders ?? []).map((o) => (
            <button
              key={o.id}
              onClick={() => setSel(o.id)}
              className={`flex flex-col gap-1 rounded-xl px-3 py-3 text-left ${sel === o.id ? 'bg-lime-soft' : 'bg-fill hover:bg-lime-soft'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{o.code}</strong>
                <Badge
                  tone={
                    o.status === 'sem_profissionais'
                      ? 'error'
                      : o.status === 'buscando'
                        ? 'warning'
                        : 'success'
                  }
                >
                  {ORDER_STATUS_LABEL[o.status]}
                </Badge>
              </div>
              <span className="text-sm">
                {o.pickup.label} → {o.dropoff.label}
              </span>
              <span className="text-caption text-fg-secondary">
                {o.customer} · {o.courier ?? 'sem entregador'} · {brl(o.total)} · {dt(o.created_at)}
              </span>
            </button>
          ))}
          {data && !data.orders.length ? (
            <p className="text-sm text-fg-secondary">Nenhum pedido em andamento.</p>
          ) : null}
        </Card>
      </div>
    </Page>
  );
}
