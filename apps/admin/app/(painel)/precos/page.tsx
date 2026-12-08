'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@motofreela/auth';
import { formatBRL, quoteExpress, type PricingRule } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { dt } from '@/lib/admin';

type Rule = {
  id: string;
  city_id: string;
  base: number;
  per_km: number;
  small_fee: number;
  medium_fee: number;
  large_fee: number;
  service_fee: number;
  night_mult: number;
  night_start: number;
  night_end: number;
  platform_fee_pct: number;
  min_fare: number;
  valid_from: string;
};
type City = { id: string; name: string; uf: string };
const FIELDS: { k: keyof Rule; l: string; money?: boolean; pct?: boolean }[] = [
  { k: 'base', l: 'Valor base', money: true },
  { k: 'per_km', l: 'Por km', money: true },
  { k: 'min_fare', l: 'Frete mínimo', money: true },
  { k: 'small_fee', l: 'Taxa tamanho P', money: true },
  { k: 'medium_fee', l: 'Taxa tamanho M', money: true },
  { k: 'large_fee', l: 'Taxa tamanho G', money: true },
  { k: 'service_fee', l: 'Taxa de serviço', money: true },
  { k: 'night_mult', l: 'Multiplicador noturno' },
  { k: 'night_start', l: 'Noturno começa (h)' },
  { k: 'night_end', l: 'Noturno termina (h)' },
  { k: 'platform_fee_pct', l: 'Taxa da plataforma (%)', pct: true },
];
const c = (v: number) => Math.round(Number(v) * 100);

/** Regras de preço por cidade: cada alteração cria uma versão nova (o histórico fica). */
export default function Precos() {
  const { client } = useAuth();
  const [cities, setCities] = useState<City[]>([]);
  const [city, setCity] = useState<string | null>(null);
  const [rules, setRules] = useState<Rule[] | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void client
      .from('cities')
      .select('id, name, uf')
      .order('name')
      .then(({ data }) => {
        setCities((data as City[]) ?? []);
        if (data?.[0]) setCity(data[0].id);
      });
  }, [client]);
  const load = async (id: string) => {
    const { data } = await client
      .from('pricing_rules')
      .select('*')
      .eq('city_id', id)
      .order('valid_from', { ascending: false })
      .limit(20);
    const list = (data as Rule[]) ?? [];
    setRules(list);
    const cur = list[0];
    if (cur)
      setForm(
        Object.fromEntries(
          FIELDS.map((f) => [f.k, f.pct ? String(Number(cur[f.k]) * 100) : String(cur[f.k])]),
        ),
      );
  };
  useEffect(() => {
    if (city) void load(city);
  }, [city]);

  const num = (k: string) => Number(String(form[k] ?? '0').replace(',', '.'));
  const rule: PricingRule = useMemo(
    () => ({
      base: c(num('base')),
      perKm: c(num('per_km')),
      sizeFees: { P: c(num('small_fee')), M: c(num('medium_fee')), G: c(num('large_fee')) },
      serviceFee: c(num('service_fee')),
      nightMultiplier: num('night_mult'),
      nightStartHour: num('night_start'),
      nightEndHour: num('night_end'),
      platformFeePct: num('platform_fee_pct') / 100,
      minFare: c(num('min_fare')),
    }),
    [form],
  );
  const previews = [
    { t: '1,5 km · P · dia', q: quoteExpress({ distanceKm: 1.5, size: 'P', hour: 14, rule }) },
    { t: '3,2 km · M · dia', q: quoteExpress({ distanceKm: 3.2, size: 'M', hour: 14, rule }) },
    { t: '8 km · G · noite', q: quoteExpress({ distanceKm: 8, size: 'G', hour: 23, rule }) },
  ];

  const save = async () => {
    if (!city) return;
    setError(null);
    setMsg(null);
    const row = Object.fromEntries(FIELDS.map((f) => [f.k, f.pct ? num(f.k) / 100 : num(f.k)]));
    const { error: e } = await client
      .from('pricing_rules')
      .insert({ ...row, city_id: city, valid_from: new Date().toISOString() } as never);
    if (e) return setError(rpcMessage(e));
    setMsg('Nova regra publicada. Vale para os próximos pedidos.');
    await load(city);
  };

  return (
    <Page wide>
      <PageHeader
        title="Preços e regras"
        subtitle="Cada alteração cria uma versão nova; pedidos antigos mantêm o preço que tinham"
        actions={
          <select
            className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            value={city ?? ''}
            onChange={(e) => setCity(e.target.value)}
            aria-label="Cidade"
          >
            {cities.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.uf}
              </option>
            ))}
          </select>
        }
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_380px]">
        <Card className="flex flex-col gap-4">
          <SectionLabel>Entrega Express</SectionLabel>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {FIELDS.map((f) => (
              <Input
                key={f.k}
                label={f.money ? `${f.l} (R$)` : f.l}
                value={form[f.k] ?? ''}
                inputMode="decimal"
                onChange={(e) => setForm((s) => ({ ...s, [f.k]: e.target.value }))}
              />
            ))}
          </div>
          <ErrorNote message={error} />
          {msg ? (
            <p className="rounded-xl bg-success-bg px-4 py-3 text-sm text-success-fg">{msg}</p>
          ) : null}
          <div>
            <Button onClick={() => void save()}>Publicar nova regra</Button>
          </div>
        </Card>
        <Card tone="ink" className="flex flex-col gap-3">
          <SectionLabel className="text-white/60">Como o cliente vê</SectionLabel>
          {previews.map((p) => (
            <div key={p.t} className="rounded-xl bg-white/10 p-3">
              <div className="text-sm text-white/70">{p.t}</div>
              <div className="font-display text-2xl font-bold text-lime">
                {formatBRL(p.q.total)}
              </div>
              <div className="text-caption text-white/60">
                entregador recebe {formatBRL(p.q.courierAmount)} · plataforma{' '}
                {formatBRL(p.q.platformAmount)}
              </div>
            </div>
          ))}
        </Card>
      </div>
      <SectionLabel>Histórico</SectionLabel>
      <DataTable
        rows={rules}
        rowKey={(r) => r.id}
        columns={[
          { key: 'v', label: 'Vale desde', render: (r) => dt(r.valid_from) },
          { key: 'b', label: 'Base', render: (r) => formatBRL(c(r.base)) },
          { key: 'k', label: 'Por km', render: (r) => formatBRL(c(r.per_km)) },
          { key: 'm', label: 'Mínimo', render: (r) => formatBRL(c(r.min_fare)) },
          { key: 's', label: 'Serviço', render: (r) => formatBRL(c(r.service_fee)) },
          {
            key: 'n',
            label: 'Noturno',
            render: (r) =>
              `${String(r.night_mult).replace('.', ',')}× · ${r.night_start}h–${r.night_end}h`,
          },
          {
            key: 'p',
            label: 'Plataforma',
            render: (r) => `${Math.round(Number(r.platform_fee_pct) * 100)}%`,
          },
        ]}
      />
    </Page>
  );
}
