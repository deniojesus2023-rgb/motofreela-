'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2 } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import {
  estimateRouteKm,
  formatBRL,
  formatKm,
  isValidPhoneBR,
  maskPhoneInput,
  quoteExpress,
  toE164BR,
  type DeliveryCategory,
  type PackageSize,
} from '@motofreela/core';
import { CATEGORY_LABEL, rpcMessage, SIZE_LABEL } from '@motofreela/db';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { AddressPicker, pointText, type Point } from '@/components/address-picker';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { isoDate } from '@/lib/data';
import { useCurrentCompany } from '@/lib/company';
import { cn } from '@/lib/utils';

type When = 'agora' | 'agendar' | 'repetir';
const WEEKDAYS: [string, string][] = [
  ['MO', 'Seg'],
  ['TU', 'Ter'],
  ['WE', 'Qua'],
  ['TH', 'Qui'],
  ['FR', 'Sex'],
  ['SA', 'Sáb'],
  ['SU', 'Dom'],
];
const HOURS = Array.from({ length: 16 }, (_, i) => i + 7);
const nowHour = () =>
  Number(
    new Intl.DateTimeFormat('pt-BR', {
      hour: 'numeric',
      hourCycle: 'h23',
      timeZone: 'America/Sao_Paulo',
    }).format(new Date()),
  );

export default function PedirEntrega() {
  const { client } = useAuth();
  const company = useCurrentCompany();
  const [pickup, setPickup] = useState<Point | null>(null);
  const [dropoff, setDropoff] = useState<Point | null>(null);
  const [category, setCategory] = useState<DeliveryCategory>('documentos');
  const [size, setSize] = useState<PackageSize>('M');
  const [recipient, setRecipient] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [when, setWhen] = useState<When>('agora');
  const [day, setDay] = useState(isoDate(1));
  const [hour, setHour] = useState(9);
  const [days, setDays] = useState<string[]>(['MO', 'WE', 'FR']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ code: string; when: When } | null>(null);

  const km = pickup && dropoff ? estimateRouteKm(pickup, dropoff) : null;
  const quote = km != null ? quoteExpress({ distanceKm: km, size, hour: nowHour() }) : null;
  const phoneOk = recipientPhone === '' || isValidPhoneBR(recipientPhone);
  const hourOk = when === 'agora' || day !== isoDate(0) || hour > nowHour();
  const ok =
    !!pickup &&
    !!dropoff &&
    recipient.trim().length >= 2 &&
    phoneOk &&
    hourOk &&
    (when !== 'repetir' || days.length > 0);

  const reset = () => {
    setDropoff(null);
    setRecipient('');
    setRecipientPhone('');
    setNotes('');
    setDone(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok || !pickup || !dropoff) return;
    setBusy(true);
    setError(null);
    const point = (p: Point) =>
      p.address_id
        ? { address_id: p.address_id }
        : { street: p.street, number: p.number, district: p.district, lat: p.lat, lng: p.lng };
    // Com mapas reais ligados, a distância de rota vai para o cache usado no preço do servidor.
    await Promise.race([
      client.functions
        .invoke('maps', {
          body: {
            action: 'route',
            from: { lat: pickup.lat, lng: pickup.lng },
            to: { lat: dropoff.lat, lng: dropoff.lng },
          },
        })
        .catch(() => undefined),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
    const at = `${when === 'repetir' ? isoDate(0) : day}T${String(hour).padStart(2, '0')}:00:00-03:00`;
    const { data, error: err } = await client.rpc('create_express_order', {
      p_pickup: point(pickup),
      p_dropoff: point(dropoff),
      p_category: category,
      p_size: size,
      p_recipient_name: recipient.trim(),
      p_recipient_phone: recipientPhone ? (toE164BR(recipientPhone) ?? undefined) : undefined,
      p_notes: notes.trim() || undefined,
      p_payment_method: 'faturado',
      p_company_id: company.id,
      p_scheduled_for: when === 'agora' ? undefined : at,
      p_rrule: when === 'repetir' ? `FREQ=WEEKLY;BYDAY=${days.join(',')}` : undefined,
    });
    setBusy(false);
    if (err || !data) return setError(rpcMessage(err));
    setDone({ code: data.code, when });
  };

  if (done) {
    return (
      <Page>
        <Card className="mx-auto mt-6 flex max-w-lg flex-col items-center gap-3 p-8 text-center">
          <CheckCircle2 className="size-12 text-success" strokeWidth={1.6} />
          <h1 className="font-display text-2xl font-bold tracking-tight">
            {done.when === 'agora'
              ? 'Pedido enviado aos motoboys'
              : done.when === 'agendar'
                ? 'Entrega agendada'
                : 'Repetição criada'}
          </h1>
          <p className="text-sm text-fg-secondary">
            Pedido <strong className="text-fg">{done.code}</strong>, faturado na{' '}
            {company.trade_name}.
            {done.when === 'agora'
              ? ' Acompanhe em Entregas: o status muda sozinho.'
              : ' Ele aparece em Agendadas.'}
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button asChild variant="dark">
              <Link href={done.when === 'agora' ? '/entregas' : '/agendadas'}>
                {done.when === 'agora' ? 'Acompanhar' : 'Ver agendadas'}
              </Link>
            </Button>
            <Button variant="secondary" onClick={reset}>
              Pedir outra (mesma retirada)
            </Button>
          </div>
        </Card>
      </Page>
    );
  }

  return (
    <Page>
      <PageHeader
        title="Pedir entrega"
        subtitle={`Faturado na ${company.trade_name}. O valor entra na fatura do mês.`}
      />
      <form
        onSubmit={submit}
        className="grid items-start gap-4 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
      >
        <div className="flex flex-col gap-4">
          <Card className="flex flex-col gap-4">
            <SectionLabel>Trajeto</SectionLabel>
            <AddressPicker label="Retirar em" value={pickup} onChange={setPickup} />
            <AddressPicker label="Entregar em" value={dropoff} onChange={setDropoff} />
          </Card>

          <Card className="flex flex-col gap-4">
            <SectionLabel>O que vai</SectionLabel>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de item">
              {(Object.keys(CATEGORY_LABEL) as DeliveryCategory[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={category === c}
                  onClick={() => setCategory(c)}
                  className={cn(
                    'h-10 rounded-xl border px-3.5 text-sm font-medium',
                    category === c
                      ? 'border-graphite bg-graphite text-lime'
                      : 'border-hairline bg-surface hover:bg-fill',
                  )}
                >
                  {CATEGORY_LABEL[c]}
                </button>
              ))}
            </div>
            <Segmented<PackageSize>
              label="Tamanho"
              value={size}
              onChange={setSize}
              options={(['P', 'M', 'G'] as PackageSize[]).map((s) => ({
                value: s,
                label: `${SIZE_LABEL[s]} (${s})`,
              }))}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Quem recebe"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder="Nome de quem vai receber"
              />
              <Input
                label="Celular de quem recebe (opcional)"
                value={recipientPhone}
                onChange={(e) => setRecipientPhone(maskPhoneInput(e.target.value))}
                placeholder="(00) 00000-0000"
                inputMode="tel"
                error={phoneOk ? undefined : 'Confira o número com DDD.'}
              />
            </div>
            <Input
              label="Observações para o motoboy (opcional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: falar com a recepção, pegar assinatura"
              maxLength={300}
            />
          </Card>

          <Card className="flex flex-col gap-4">
            <SectionLabel>Quando</SectionLabel>
            <Segmented<When>
              label="Quando"
              value={when}
              onChange={setWhen}
              options={[
                { value: 'agora', label: 'Agora' },
                { value: 'agendar', label: 'Agendar' },
                { value: 'repetir', label: 'Repetir toda semana' },
              ]}
            />
            {when !== 'agora' ? (
              <div className="flex flex-wrap items-end gap-4">
                {when === 'agendar' ? (
                  <label className="flex flex-col gap-1.5">
                    <span className="text-label font-semibold text-fg-secondary">Dia</span>
                    <input
                      type="date"
                      value={day}
                      min={isoDate(0)}
                      max={isoDate(60)}
                      onChange={(e) => setDay(e.target.value)}
                      className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
                    />
                  </label>
                ) : (
                  <div className="flex flex-col gap-1.5">
                    <span className="text-label font-semibold text-fg-secondary">Dias</span>
                    <div className="flex flex-wrap gap-1.5">
                      {WEEKDAYS.map(([k, l]) => {
                        const on = days.includes(k);
                        return (
                          <button
                            key={k}
                            type="button"
                            aria-pressed={on}
                            onClick={() => setDays(on ? days.filter((d) => d !== k) : [...days, k])}
                            className={cn(
                              'h-10 w-12 rounded-xl border text-sm font-semibold',
                              on ? 'border-graphite bg-lime' : 'border-hairline bg-surface',
                            )}
                          >
                            {l}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <label className="flex flex-col gap-1.5">
                  <span className="text-label font-semibold text-fg-secondary">Horário</span>
                  <select
                    value={hour}
                    onChange={(e) => setHour(Number(e.target.value))}
                    className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
                  >
                    {HOURS.map((h) => (
                      <option key={h} value={h}>
                        {String(h).padStart(2, '0')}:00
                      </option>
                    ))}
                  </select>
                </label>
                {!hourOk ? (
                  <p className="text-sm text-danger">Escolha um horário depois de agora.</p>
                ) : null}
              </div>
            ) : null}
          </Card>
        </div>

        <Card tone="ink" className="flex flex-col gap-4 lg:sticky lg:top-6">
          <SectionLabel className="text-white/60">Resumo</SectionLabel>
          <dl className="flex flex-col gap-2 text-sm">
            <div>
              <dt className="text-white/60">Retirada</dt>
              <dd>{pickup ? pointText(pickup) : '—'}</dd>
            </div>
            <div>
              <dt className="text-white/60">Entrega</dt>
              <dd>{dropoff ? pointText(dropoff) : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-white/60">Distância estimada</dt>
              <dd>{km != null ? formatKm(km) : '—'}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-white/60">Pagamento</dt>
              <dd>Faturado na empresa</dd>
            </div>
          </dl>
          <div className="flex items-baseline justify-between border-t border-white/15 pt-4">
            <span className="text-sm text-white/60">
              {when === 'repetir' ? 'Por entrega' : 'Valor estimado'}
            </span>
            <span className="font-display text-[32px] font-bold tracking-tight text-lime">
              {quote ? formatBRL(quote.total) : '—'}
            </span>
          </div>
          <p className="text-caption text-white/50">
            O valor final é calculado na hora do pedido, pela rota e pelo horário.
          </p>
          <ErrorNote message={error} />
          <Button type="submit" size="lg" disabled={!ok || busy}>
            {busy
              ? 'Enviando…'
              : when === 'agora'
                ? 'Chamar motoboy'
                : when === 'agendar'
                  ? 'Agendar entrega'
                  : 'Criar repetição'}
          </Button>
        </Card>
      </form>
    </Page>
  );
}
