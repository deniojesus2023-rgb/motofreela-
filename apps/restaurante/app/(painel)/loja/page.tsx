'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { maskPhoneInput } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { canEdit, useCurrentRestaurant, useRestaurant } from '@/lib/restaurant';
import { brlInput, parseBrl, photoUrl, removePhoto, uploadPhoto } from '@/lib/media';

const DAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

interface Hours {
  open: boolean;
  from: string;
  to: string;
}
interface Form {
  name: string;
  category: string;
  description: string;
  phone: string;
  logo_path: string | null;
  cover_path: string | null;
  prep_time_min: string;
  min_order: string;
  fee_mode: 'distancia' | 'fixa';
  fee_fixed: string;
  free_above: string;
  store_delivers: boolean;
  hours: Hours[];
  street: string;
  number: string;
  district: string;
  complement: string;
}

const toPhone = (p: string | null) => (p ? maskPhoneInput(p.replace(/^\+55/, '')) : '');
const toE164 = (p: string) => {
  const d = p.replace(/\D/g, '');
  return d ? `+55${d}` : null;
};

/** Perfil da loja: identidade, horários, preparo, pedido mínimo, entrega e endereço. */
export default function Loja() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const { reload } = useRestaurant();
  const editor = canEdit(r);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState<'logo' | 'capa' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const logoRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await client
      .from('restaurants')
      .select(
        'name, category, description, phone, logo_path, cover_path, prep_time_min, min_order, delivery_fee_rule, store_delivers, opening_hours, address:addresses(street, number, district, complement)',
      )
      .eq('id', r.id)
      .single();
    if (e || !data) return setError('Não foi possível carregar a loja.');
    const d = data as unknown as {
      name: string;
      category: string;
      description: string | null;
      phone: string | null;
      logo_path: string | null;
      cover_path: string | null;
      prep_time_min: number;
      min_order: number;
      delivery_fee_rule: { mode: 'distancia' | 'fixa'; fixed?: number; free_above?: number | null };
      store_delivers: boolean;
      opening_hours: { dow: number; open: string; close: string }[];
      address: {
        street: string;
        number: string;
        district: string;
        complement: string | null;
      } | null;
    };
    setForm({
      name: d.name,
      category: d.category,
      description: d.description ?? '',
      phone: toPhone(d.phone),
      logo_path: d.logo_path,
      cover_path: d.cover_path,
      prep_time_min: String(d.prep_time_min),
      min_order: brlInput(d.min_order),
      fee_mode: d.delivery_fee_rule.mode,
      fee_fixed: brlInput(d.delivery_fee_rule.fixed ?? null),
      free_above: brlInput(d.delivery_fee_rule.free_above ?? null),
      store_delivers: d.store_delivers,
      hours: DAYS.map((_, dow) => {
        const h = d.opening_hours.find((x) => x.dow === dow);
        return h
          ? { open: true, from: h.open, to: h.close }
          : { open: false, from: '18:00', to: '23:00' };
      }),
      street: d.address?.street ?? '',
      number: d.address?.number ?? '',
      district: d.address?.district ?? '',
      complement: d.address?.complement ?? '',
    });
  }, [client, r.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!form) return <Skeleton className="h-96 max-w-[900px]" />;
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));
  const setDay = (i: number, patch: Partial<Hours>) =>
    set(
      'hours',
      form.hours.map((h, j) => (j === i ? { ...h, ...patch } : h)),
    );

  const pick = async (kind: 'logo' | 'capa', file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(kind);
    setError(null);
    try {
      const path = await uploadPhoto(client, r.id, kind, file);
      const col = kind === 'logo' ? 'logo_path' : 'cover_path';
      const old = form[col];
      const { error: e } = await client
        .from('restaurants')
        .update(kind === 'logo' ? { logo_path: path } : { cover_path: path })
        .eq('id', r.id);
      if (e) throw new Error(rpcMessage(e));
      await removePhoto(client, old);
      set(col, path);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível enviar a foto.');
    } finally {
      setPhotoBusy(null);
    }
  };

  const save = async () => {
    const prep = Number(form.prep_time_min);
    if (form.name.trim().length < 2) return setError('Informe o nome da loja.');
    if (!Number.isInteger(prep) || prep < 5 || prep > 120)
      return setError('Tempo de preparo entre 5 e 120 minutos.');
    const fixed = parseBrl(form.fee_fixed);
    if (form.fee_mode === 'fixa' && (fixed === null || fixed < 0))
      return setError('Informe a taxa fixa de entrega.');
    for (const [i, h] of form.hours.entries())
      if (h.open && (!h.from || !h.to)) return setError(`Informe os horários de ${DAYS[i]}.`);
    setBusy(true);
    setError(null);
    setSaved(false);
    const free = parseBrl(form.free_above);
    const { error: e } = await client
      .from('restaurants')
      .update({
        name: form.name.trim(),
        category: form.category.trim() || 'Restaurante',
        description: form.description.trim() || null,
        phone: toE164(form.phone),
        prep_time_min: prep,
        min_order: parseBrl(form.min_order) ?? 0,
        delivery_fee_rule: {
          mode: form.fee_mode,
          ...(form.fee_mode === 'fixa' ? { fixed } : {}),
          ...(free ? { free_above: free } : {}),
        },
        store_delivers: form.store_delivers,
        opening_hours: form.hours.flatMap((h, dow) =>
          h.open ? [{ dow, open: h.from, close: h.to }] : [],
        ),
      })
      .eq('id', r.id);
    if (!e && form.street.trim()) {
      const a = await client.rpc('restaurant_set_address', {
        p_restaurant: r.id,
        p_street: form.street,
        p_number: form.number,
        p_district: form.district,
        p_complement: form.complement || undefined,
      });
      if (a.error) {
        setBusy(false);
        return setError(rpcMessage(a.error));
      }
    }
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setSaved(true);
    await reload();
  };

  const cover = photoUrl(form.cover_path);
  const logo = photoUrl(form.logo_path);
  return (
    <Page>
      <PageHeader
        title="Perfil da loja"
        subtitle="Como sua loja aparece no app e no cardápio online."
      />
      <ErrorNote message={error} />
      {!editor ? <Card>Só o dono ou o gerente da loja alteram o perfil.</Card> : null}

      <Card className="flex flex-col gap-4 p-0">
        <div className="relative h-44 overflow-hidden rounded-t-[20px] bg-[#2B1D14] sm:h-56">
          {cover ? (
            <img src={cover} alt="Capa da loja" className="size-full object-cover" />
          ) : (
            <span className="absolute left-4 top-4 font-mono text-caption text-white/60">
              foto de capa · 1600 × 640
            </span>
          )}
          {editor ? (
            <Button
              size="sm"
              variant="secondary"
              className="absolute bottom-3 right-3"
              disabled={photoBusy !== null}
              onClick={() => coverRef.current?.click()}
            >
              <ImagePlus />{' '}
              {photoBusy === 'capa' ? 'Enviando…' : cover ? 'Trocar capa' : 'Adicionar capa'}
            </Button>
          ) : null}
        </div>
        <div className="-mt-12 flex items-end gap-4 px-5 pb-5">
          <button
            type="button"
            disabled={!editor || photoBusy !== null}
            onClick={() => logoRef.current?.click()}
            aria-label={logo ? 'Trocar logo' : 'Adicionar logo'}
            className="relative size-24 shrink-0 overflow-hidden rounded-[28px] border-[5px] border-surface bg-graphite"
          >
            {logo ? (
              <img src={logo} alt="" className="size-full object-cover" />
            ) : (
              <span className="grid size-full place-items-center font-display text-2xl font-extrabold text-lime">
                {form.name
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0])
                  .join('')
                  .toUpperCase()}
              </span>
            )}
            {editor ? (
              <span className="absolute bottom-1 right-1 grid size-7 place-items-center rounded-[10px] bg-lime">
                <ImagePlus className="size-4" />
              </span>
            ) : null}
          </button>
          <div className="pb-1 text-sm text-fg-secondary">
            {photoBusy === 'logo' ? 'Enviando a logo…' : 'Logo quadrada · mín. 300 px'}
          </div>
        </div>
        <input
          ref={logoRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => void pick('logo', e.target.files?.[0])}
        />
        <input
          ref={coverRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={(e) => void pick('capa', e.target.files?.[0])}
        />
      </Card>

      <fieldset disabled={!editor} className="flex flex-col gap-4">
        <Card className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Nome da loja"
            value={form.name}
            maxLength={60}
            onChange={(e) => set('name', e.target.value)}
          />
          <Input
            label="Tipo de comida"
            value={form.category}
            maxLength={30}
            placeholder="Lanches, Pizza, Marmita…"
            onChange={(e) => set('category', e.target.value)}
          />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="desc" className="text-label font-semibold text-fg-secondary">
              Descrição curta
            </label>
            <textarea
              id="desc"
              rows={2}
              maxLength={280}
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              className="rounded-sm-plus border border-input-border bg-surface px-3.5 py-2.5 text-sm outline-none focus:border-fg"
            />
          </div>
          <Input
            label="Telefone da loja"
            inputMode="tel"
            value={form.phone}
            placeholder="(31) 99999-9999"
            helper="Telefone comercial: o motoboy e o suporte usam para falar com a loja."
            onChange={(e) => set('phone', maskPhoneInput(e.target.value))}
          />
        </Card>

        <SectionLabel>Endereço de retirada</SectionLabel>
        <Card className="grid gap-4 sm:grid-cols-[1fr_120px]">
          <Input label="Rua" value={form.street} onChange={(e) => set('street', e.target.value)} />
          <Input
            label="Número"
            value={form.number}
            onChange={(e) => set('number', e.target.value)}
          />
          <Input
            label="Bairro"
            value={form.district}
            onChange={(e) => set('district', e.target.value)}
          />
          <Input
            label="Complemento"
            value={form.complement}
            onChange={(e) => set('complement', e.target.value)}
          />
        </Card>

        <SectionLabel>Pedidos e entrega</SectionLabel>
        <Card className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Tempo de preparo (min)"
            type="number"
            min={5}
            max={120}
            value={form.prep_time_min}
            onChange={(e) => set('prep_time_min', e.target.value)}
          />
          <Input
            label="Pedido mínimo (R$)"
            inputMode="decimal"
            value={form.min_order}
            placeholder="0,00"
            onChange={(e) => set('min_order', e.target.value)}
          />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-label font-semibold text-fg-secondary">
              Taxa de entrega cobrada do cliente
            </span>
            <Segmented
              label="Taxa de entrega"
              value={form.fee_mode}
              onChange={(v) => set('fee_mode', v)}
              options={[
                { value: 'distancia', label: 'Pela distância (MotoFreela)' },
                { value: 'fixa', label: 'Taxa fixa' },
              ]}
            />
          </div>
          {form.fee_mode === 'fixa' ? (
            <Input
              label="Taxa fixa (R$)"
              inputMode="decimal"
              value={form.fee_fixed}
              placeholder="0,00"
              onChange={(e) => set('fee_fixed', e.target.value)}
              helper="A loja cobre a diferença do repasse ao motoboy."
            />
          ) : null}
          <Input
            label="Entrega grátis acima de (R$)"
            inputMode="decimal"
            value={form.free_above}
            placeholder="opcional"
            onChange={(e) => set('free_above', e.target.value)}
          />
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-medium sm:col-span-2">
            <span>
              A loja pode entregar com equipe própria
              <span className="block text-caption font-normal text-fg-secondary">
                Usado só quando nenhum motoboy aceitar o pedido.
              </span>
            </span>
            <input
              type="checkbox"
              role="switch"
              checked={form.store_delivers}
              onChange={(e) => set('store_delivers', e.target.checked)}
              className="peer sr-only"
            />
            <span className="relative h-7 w-12 shrink-0 rounded-full bg-fill transition-colors peer-checked:bg-graphite peer-focus-visible:outline peer-focus-visible:outline-2 after:absolute after:left-1 after:top-1 after:size-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:left-6 peer-checked:after:bg-lime" />
          </label>
        </Card>

        <SectionLabel>Horário de funcionamento</SectionLabel>
        <Card className="flex flex-col p-0">
          {form.hours.map((h, i) => (
            <div
              key={i}
              className={`flex flex-wrap items-center gap-3 px-4 py-2.5 ${i ? 'border-t border-[#F0F2EE]' : ''}`}
            >
              <label className="flex w-36 items-center gap-2 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={h.open}
                  onChange={(e) => setDay(i, { open: e.target.checked })}
                />
                {DAYS[i]}
              </label>
              {h.open ? (
                <div className="flex items-center gap-2 text-sm">
                  <input
                    type="time"
                    aria-label={`${DAYS[i]} abre`}
                    value={h.from}
                    onChange={(e) => setDay(i, { from: e.target.value })}
                    className="h-10 rounded-xl border border-input-border bg-surface px-2"
                  />
                  às
                  <input
                    type="time"
                    aria-label={`${DAYS[i]} fecha`}
                    value={h.to}
                    onChange={(e) => setDay(i, { to: e.target.value })}
                    className="h-10 rounded-xl border border-input-border bg-surface px-2"
                  />
                </div>
              ) : (
                <span className="text-sm text-fg-secondary">Fechado</span>
              )}
            </div>
          ))}
        </Card>

        {editor ? (
          <div className="flex items-center justify-end gap-3">
            {saved ? (
              <span className="text-sm font-semibold text-success-fg">Alterações salvas.</span>
            ) : null}
            <Button disabled={busy} onClick={() => void save()}>
              {busy ? 'Salvando…' : 'Salvar perfil'}
            </Button>
          </div>
        ) : null}
      </fieldset>
    </Page>
  );
}
