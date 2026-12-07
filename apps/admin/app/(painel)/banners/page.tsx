'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ImageOff, Plus, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Sheet } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { photoUrl, uploadHomeBannerArt } from '@/lib/media';

type Section = 'envios' | 'food';
type Action =
  | 'enviar'
  | 'retirar'
  | 'agendar'
  | 'documentos'
  | 'compras'
  | 'turno'
  | 'food'
  | 'restaurante'
  | 'rewards'
  | 'indique'
  | 'missoes';
type Bg = 'cinza' | 'branco' | 'pessego' | 'ceu' | 'lavanda' | 'areia';

interface Banner {
  id?: string;
  section: Section;
  title: string;
  body: string | null;
  cta: string;
  action: Action;
  action_value: string | null;
  image: string | null;
  bg: Bg;
  city_id: string | null;
  sort: number;
  active: boolean;
  starts_at: string | null;
  ends_at: string | null;
}

const SECTION: Record<Section, { label: string; hint: string }> = {
  envios: { label: 'Envios e retiradas', hint: 'Primeiro carrossel do Início' },
  food: { label: 'No Food', hint: 'Segundo carrossel do Início' },
};

/** O que o toque no banner faz no app (as mesmas ações aceitas pelo banco). */
const ACTION: Record<Action, { label: string; value?: string }> = {
  enviar: { label: 'Abrir novo envio' },
  retirar: { label: 'Abrir retirada (buscar pra mim)' },
  agendar: { label: 'Abrir envio agendado' },
  documentos: { label: 'Abrir envio de documento' },
  compras: { label: 'Abrir envio de compras' },
  turno: { label: 'Abrir motoboy por turno' },
  food: { label: 'Abrir o Food', value: 'Categoria (opcional, ex.: Açaí, Pizza, Marmita)' },
  restaurante: { label: 'Abrir um restaurante', value: 'Endereço do restaurante (slug)' },
  rewards: { label: 'Abrir MotoFreela Rewards' },
  indique: { label: 'Abrir Indique e ganhe' },
  missoes: { label: 'Abrir Missões' },
};

/** Fundos claros (mesma paleta do app). */
const BG: Record<Bg, { label: string; hex: string }> = {
  cinza: { label: 'Cinza', hex: '#F5F7F3' },
  branco: { label: 'Branco', hex: '#FFFFFF' },
  pessego: { label: 'Pêssego', hex: '#FFF1E6' },
  ceu: { label: 'Céu', hex: '#EAF3FB' },
  lavanda: { label: 'Lavanda', hex: '#F1EEFB' },
  areia: { label: 'Areia', hex: '#FBF6E9' },
};

const LIMITS = { title: 48, body: 70, cta: 22 };

const SELECT =
  'id, section, title, body, cta, action, action_value, image, bg, city_id, sort, active, starts_at, ends_at';

const blank = (section: Section, sort: number): Banner => ({
  section,
  title: '',
  body: '',
  cta: 'Ver mais',
  action: section === 'food' ? 'food' : 'enviar',
  action_value: null,
  image: null,
  bg: 'cinza',
  city_id: null,
  sort,
  active: true,
  starts_at: null,
  ends_at: null,
});

/** "No ar", "Agendado", "Encerrado" ou "Desligado", pelo interruptor e pelo período. */
function situation(b: Banner): { label: string; tone: 'success' | 'neutral' | 'warning' } {
  const now = Date.now();
  if (!b.active) return { label: 'Desligado', tone: 'neutral' };
  if (b.starts_at && new Date(b.starts_at).getTime() > now)
    return { label: 'Agendado', tone: 'warning' };
  if (b.ends_at && new Date(b.ends_at).getTime() <= now)
    return { label: 'Encerrado', tone: 'neutral' };
  return { label: 'No ar', tone: 'success' };
}

/** Banners do Início do app Cliente: dois carrosséis, com textos, ilustração, cor e ação. */
export default function Banners() {
  const { client } = useAuth();
  const [rows, setRows] = useState<Banner[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [edit, setEdit] = useState<Banner | null>(null);

  const load = useCallback(async () => {
    const { data, error: e } = await client.from('home_banners').select(SELECT).order('sort');
    if (e) return setError('Não foi possível carregar os banners.');
    setError(null);
    setRows((data ?? []) as unknown as Banner[]);
  }, [client]);

  useEffect(() => {
    void load();
    void client
      .from('cities')
      .select('id, name')
      .eq('active', true)
      .order('name')
      .then(({ data }) => setCities(data ?? []));
  }, [client, load]);

  // Troca a posição com o vizinho e renumera a seção de 10 em 10.
  const move = async (list: Banner[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j]!, next[i]!];
    const res = await Promise.all(
      next.map((b, k) =>
        client
          .from('home_banners')
          .update({ sort: (k + 1) * 10 })
          .eq('id', b.id!),
      ),
    );
    if (res.some((r) => r.error)) setError('Não foi possível mudar a ordem.');
    await load();
  };

  const toggle = async (b: Banner) => {
    const { error: e } = await client
      .from('home_banners')
      .update({ active: !b.active })
      .eq('id', b.id!);
    if (e) setError('Não foi possível ligar/desligar o banner.');
    await load();
  };

  return (
    <Page wide>
      <PageHeader
        title="Banners do app"
        subtitle="Carrosséis do Início do app Cliente. As mudanças aparecem no app na próxima vez que a tela abrir."
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 xl:grid-cols-2">
        {(Object.keys(SECTION) as Section[]).map((sec) => {
          const list = (rows ?? []).filter((b) => b.section === sec);
          return (
            <Card key={sec} className="flex flex-col gap-3 p-4" data-testid={`secao-${sec}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold">{SECTION[sec].label}</h2>
                  <p className="text-sm text-fg-secondary">
                    {SECTION[sec].hint} ·{' '}
                    {list.filter((b) => situation(b).label === 'No ar').length} no ar
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    setEdit(blank(sec, ((list[list.length - 1]?.sort ?? 0) as number) + 10))
                  }
                >
                  <Plus /> Novo banner
                </Button>
              </div>
              {rows && !list.length ? (
                <p className="text-sm text-fg-secondary">
                  Nenhum banner. Sem banners no ar, o carrossel some do app.
                </p>
              ) : null}
              {list.map((b, i) => {
                const st = situation(b);
                return (
                  <div
                    key={b.id}
                    className="flex items-center gap-3 rounded-2xl border border-hairline p-2"
                  >
                    <button
                      type="button"
                      onClick={() => setEdit({ ...b })}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                      aria-label={`Editar banner ${b.title}`}
                    >
                      <Thumb banner={b} />
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{b.title}</div>
                        <div className="truncate text-caption text-fg-secondary">
                          {ACTION[b.action].label}
                          {b.action_value ? ` · ${b.action_value}` : ''}
                        </div>
                        <Badge tone={st.tone} dot={st.tone === 'success'} className="mt-1">
                          {st.label}
                        </Badge>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Subir"
                        disabled={i === 0}
                        onClick={() => void move(list, i, -1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label="Descer"
                        disabled={i === list.length - 1}
                        onClick={() => void move(list, i, 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => void toggle(b)}>
                        {b.active ? 'Desligar' : 'Ligar'}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </Card>
          );
        })}
      </div>
      {edit ? (
        <Editor
          key={edit.id ?? 'novo'}
          value={edit}
          cities={cities}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            setEdit(null);
            await load();
          }}
        />
      ) : null}
    </Page>
  );
}

function Thumb({ banner }: { banner: Banner }) {
  const src = photoUrl(banner.image);
  return (
    <div
      className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-hairline"
      style={{ background: BG[banner.bg].hex }}
    >
      {src ? (
        <img src={src} alt="" className="size-12 object-contain" />
      ) : (
        <ImageOff className="size-5 text-fg-secondary" aria-hidden />
      )}
    </div>
  );
}

/** Como o card aparece no carrossel do app (texto à esquerda, ilustração à direita). */
function AppPreview({ b, width }: { b: Banner; width: number }) {
  const src = photoUrl(b.image);
  const art = Math.round(Math.min(132, width * (width < 280 ? 0.3 : 0.36)));
  return (
    <div
      className="flex min-h-[148px] items-center gap-2 rounded-[22px] border border-[#EBEEE8] py-4 pl-[18px] pr-3"
      style={{ width, background: BG[b.bg].hex, color: '#3B463C' }}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <div className="line-clamp-2 font-display text-[17px] font-bold leading-[21px] tracking-tight">
          {b.title || 'Título do banner'}
        </div>
        {b.body ? (
          <div className="line-clamp-3 text-[13px] leading-[18px] text-[#687269]">{b.body}</div>
        ) : null}
        <span className="mt-1 self-start rounded-full bg-[#CBFA38] px-3.5 py-1.5 text-[13px] font-bold">
          {b.cta || 'Ver mais'}
        </span>
      </div>
      <div
        className="flex shrink-0 items-center justify-center rounded-xl text-center text-[11px] text-[#687269]"
        style={{ width: art, height: art }}
      >
        {src ? (
          <img src={src} alt="" className="size-full object-contain" />
        ) : (
          'Ilustração padrão do app'
        )}
      </div>
    </div>
  );
}

const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null);

function Editor({
  value,
  cities,
  onClose,
  onSaved,
}: {
  value: Banner;
  cities: { id: string; name: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { client } = useAuth();
  const [b, setB] = useState<Banner>(value);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const set = (p: Partial<Banner>) => setB((x) => ({ ...x, ...p }));
  const needsValue = b.action === 'restaurante' && !b.action_value?.trim();
  const invalid =
    b.title.trim().length < 3 ||
    b.cta.trim().length < 2 ||
    needsValue ||
    (!!b.starts_at && !!b.ends_at && b.ends_at <= b.starts_at);

  const save = async () => {
    setBusy('salvar');
    setErr(null);
    const row = {
      section: b.section,
      title: b.title.trim(),
      body: b.body?.trim() || null,
      cta: b.cta.trim(),
      action: b.action,
      action_value: ACTION[b.action].value ? b.action_value?.trim() || null : null,
      image: b.image,
      bg: b.bg,
      city_id: b.city_id,
      sort: b.sort,
      active: b.active,
      starts_at: b.starts_at,
      ends_at: b.ends_at,
    };
    const { error } = value.id
      ? await client.from('home_banners').update(row).eq('id', value.id)
      : await client.from('home_banners').insert(row);
    setBusy(null);
    if (error) return setErr('Não foi possível salvar. Confira os campos e tente de novo.');
    await onSaved();
  };

  const remove = async () => {
    if (!value.id || !window.confirm('Apagar este banner? Não dá para desfazer.')) return;
    setBusy('apagar');
    const { error } = await client.from('home_banners').delete().eq('id', value.id);
    setBusy(null);
    if (error) return setErr('Não foi possível apagar.');
    await onSaved();
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setErr(null);
    setBusy('imagem');
    try {
      set({ image: await uploadHomeBannerArt(client, file) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não foi possível enviar a imagem.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={value.id ? 'Editar banner' : 'Novo banner'}
      description={`Carrossel: ${SECTION[b.section].label}`}
      footer={
        <div className="flex w-full flex-wrap gap-2">
          <Button disabled={!!busy || invalid} onClick={() => void save()}>
            {busy === 'salvar' ? 'Salvando…' : 'Salvar'}
          </Button>
          {value.id ? (
            <Button variant="ghost" disabled={!!busy} onClick={() => void remove()}>
              <Trash2 /> Apagar
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Prévia no app">
          <div className="flex flex-col gap-3 rounded-2xl bg-fill p-3">
            <AppPreview b={b} width={320} />
            <AppPreview b={b} width={252} />
            <span className="text-caption text-fg-secondary">
              Em cima, celular comum; embaixo, celular pequeno.
            </span>
          </div>
        </Field>

        <Field label="Carrossel">
          <Segmented
            label="Carrossel"
            value={b.section}
            onChange={(v) => set({ section: v })}
            options={[
              { value: 'envios', label: 'Envios e retiradas' },
              { value: 'food', label: 'No Food' },
            ]}
          />
        </Field>

        <Input
          label={`Título (${b.title.length}/${LIMITS.title})`}
          maxLength={LIMITS.title}
          value={b.title}
          onChange={(e) => set({ title: e.target.value })}
          helper="Curto e direto: até 2 linhas no app."
        />
        <Input
          label={`Texto (${(b.body ?? '').length}/${LIMITS.body})`}
          maxLength={LIMITS.body}
          value={b.body ?? ''}
          onChange={(e) => set({ body: e.target.value })}
          helper="Opcional. Até 3 linhas no app: se cortar na prévia, resuma."
        />
        <Input
          label={`Botão (${b.cta.length}/${LIMITS.cta})`}
          maxLength={LIMITS.cta}
          value={b.cta}
          onChange={(e) => set({ cta: e.target.value })}
        />

        <Field label="Ao tocar">
          <select
            className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            value={b.action}
            onChange={(e) => set({ action: e.target.value as Action, action_value: null })}
          >
            {(Object.keys(ACTION) as Action[]).map((a) => (
              <option key={a} value={a}>
                {ACTION[a].label}
              </option>
            ))}
          </select>
        </Field>
        {ACTION[b.action].value ? (
          <Input
            label={ACTION[b.action].value}
            value={b.action_value ?? ''}
            onChange={(e) => set({ action_value: e.target.value })}
            error={needsValue ? 'Informe o restaurante' : undefined}
          />
        ) : null}

        <Field label="Ilustração (PNG com fundo transparente)">
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm-plus border border-input-border bg-surface px-3 text-sm font-semibold">
              <Upload className="size-4" />
              {busy === 'imagem' ? 'Enviando…' : b.image ? 'Trocar imagem' : 'Enviar imagem'}
              <input
                type="file"
                accept="image/png,image/webp"
                className="sr-only"
                onChange={(e) => void pick(e.target.files?.[0])}
              />
            </label>
            {b.image ? (
              <Button variant="ghost" size="sm" onClick={() => set({ image: null })}>
                Usar ilustração padrão
              </Button>
            ) : null}
          </div>
          <span className="text-caption text-fg-secondary">
            Quadrada ou quase quadrada fica melhor. Sem imagem, o app usa uma ilustração padrão da
            ação escolhida.
          </span>
        </Field>

        <Field label="Cor de fundo">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cor de fundo">
            {(Object.keys(BG) as Bg[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={b.bg === k}
                onClick={() => set({ bg: k })}
                className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                  b.bg === k ? 'border-fg font-semibold' : 'border-hairline'
                }`}
              >
                <span
                  className="size-4 rounded-full border border-hairline"
                  style={{ background: BG[k].hex }}
                />
                {BG[k].label}
              </button>
            ))}
          </div>
        </Field>

        <Field label="Cidade">
          <select
            className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            value={b.city_id ?? ''}
            onChange={(e) => set({ city_id: e.target.value || null })}
          >
            <option value="">Todas as cidades</option>
            {cities.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Input
            type="datetime-local"
            label="Começa (opcional)"
            value={toLocal(b.starts_at)}
            onChange={(e) => set({ starts_at: fromLocal(e.target.value) })}
          />
          <Input
            type="datetime-local"
            label="Termina (opcional)"
            value={toLocal(b.ends_at)}
            onChange={(e) => set({ ends_at: fromLocal(e.target.value) })}
            error={
              b.starts_at && b.ends_at && b.ends_at <= b.starts_at
                ? 'Precisa ser depois do início'
                : undefined
            }
          />
        </div>

        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={b.active}
            onChange={(e) => set({ active: e.target.checked })}
            className="size-4"
          />
          Ligado (aparece no app dentro do período)
        </label>

        <ErrorNote message={err} />
      </div>
    </Sheet>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-label font-semibold text-fg-secondary">{label}</span>
      {children}
    </div>
  );
}
