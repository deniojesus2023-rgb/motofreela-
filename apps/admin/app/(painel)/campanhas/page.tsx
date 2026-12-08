'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Copy, Pause, Play, Plus, Square, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Sheet } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { brl, useRpc } from '@/lib/admin';
import {
  brlInput,
  parseBrl,
  photoUrl,
  uploadCampaignBanner,
  uploadHomeBannerArt,
} from '@/lib/media';
import { BannerEditor } from '@/components/banner-editor';

type Kind = 'boas_vindas' | 'indicacao' | 'desafio' | 'bonus_entrega';
type Status = 'rascunho' | 'ativa' | 'pausada' | 'encerrada';

interface Tier {
  deliveries: number;
  amount: number;
  prize?: string;
}
interface Config {
  window_days?: number;
  max_per_referrer?: number;
  tiers?: Tier[];
  deliveries?: number;
  amount?: number;
  prize?: string;
  paid_by?: 'cliente' | 'plataforma' | 'ambos';
  platform_amount?: number;
  weekly_cap?: number;
  metric?: 'entregas' | 'ganhos';
  goal_amount?: number;
  opt_in?: boolean;
  repeat_days?: number[];
  day_start?: string;
  day_end?: string;
  activate_until?: string | null;
  slots?: number | null;
  daily_budget?: number | null;
  pay_now?: boolean;
  triggers?: {
    schedule?: { days: number[]; start: string; end: string }[];
    rain?: boolean;
    demand?: boolean;
  };
}
/** Textos, imagens e avisos do desafio. Dá para mudar a qualquer hora, mesmo no ar. */
interface Ui {
  kicker?: string;
  cta_label?: string;
  active_label?: string;
  confirm_title?: string;
  confirm_text?: string;
  success_title?: string;
  success_text?: string;
  success_image?: string | null;
  notify_at?: string | null;
  notify_title?: string;
  notify_body?: string;
  activated_title?: string;
  activated_body?: string;
  near_left?: number | null;
  near_title?: string;
  near_body?: string;
  done_title?: string;
  done_body?: string;
}
interface DayRow {
  round: string;
  activated: number;
  done: number;
  amount: number;
  paid: number;
  in_review: number;
  notice_sent_at: string | null;
  notice_recipients: number | null;
}
interface Campaign {
  id?: string;
  name: string;
  kind: Kind;
  city_id: string | null;
  city_name?: string | null;
  status?: Status;
  live?: boolean;
  starts_at: string;
  ends_at: string | null;
  budget: number;
  config: Config;
  ui?: Ui;
  banner_title: string;
  banner_text: string | null;
  banner_image: string | null;
  rules: string | null;
  spent?: number;
  paid?: number;
  winners?: number;
  to_deliver?: number;
  in_review?: number;
  bonus?: {
    orders: number;
    paid: number;
    platform: number;
    capped: number;
    couriers: number;
  } | null;
  active_now?: 'horario' | 'chuva' | 'demanda' | null;
}
const REASON = { horario: 'horário de pico', chuva: 'chuva', demanda: 'alta demanda' } as const;
interface Weather {
  raining: boolean;
  auto_raining: boolean | null;
  precip_mm: number | null;
  checked_at: string | null;
  manual: boolean | null;
  manual_until: string | null;
  demand: boolean;
}
type RewardStatus = 'aguardando' | 'em_analise' | 'pago' | 'a_entregar' | 'entregue' | 'cancelado';
interface Reward {
  id: string;
  courier: string;
  phone: string | null;
  related: string | null;
  tier: number;
  kind: 'pix' | 'brinde';
  amount: number;
  prize: string | null;
  status: RewardStatus;
  release_at: string;
  note: string | null;
  created_at: string;
}
const REWARD: Record<
  RewardStatus,
  { label: string; tone: 'success' | 'warning' | 'neutral' | 'dark' | 'error' | 'limeSoft' }
> = {
  aguardando: { label: 'Aguardando 7 dias', tone: 'neutral' },
  em_analise: { label: 'Em análise', tone: 'warning' },
  pago: { label: 'Pago na carteira', tone: 'success' },
  a_entregar: { label: 'Brinde a entregar', tone: 'limeSoft' },
  entregue: { label: 'Brinde entregue', tone: 'success' },
  cancelado: { label: 'Cancelado', tone: 'error' },
};

const KIND: Record<Kind, { label: string; hint: string }> = {
  boas_vindas: {
    label: 'Boas-vindas',
    hint: 'Motoboy novo atinge metas de entregas e ganha prêmios.',
  },
  indicacao: {
    label: 'Indique e ganhe',
    hint: 'O indicado atinge metas e os dois ganham na carteira.',
  },
  desafio: {
    label: 'Desafio',
    hint: 'Meta de entregas ou de ganhos (por dia ou no período) vale R$. Pode pedir para ativar.',
  },
  bonus_entrega: {
    label: 'Bônus por entrega',
    hint: 'R$ a mais por entrega em horário, chuva ou alta demanda.',
  },
};
const STATUS: Record<Status, { label: string; tone: 'success' | 'warning' | 'neutral' | 'dark' }> =
  {
    rascunho: { label: 'Rascunho', tone: 'neutral' },
    ativa: { label: 'Ativa', tone: 'success' },
    pausada: { label: 'Pausada', tone: 'warning' },
    encerrada: { label: 'Encerrada', tone: 'dark' },
  };
const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

/** Modelos prontos com os valores aprovados (lucro garantido: prêmio ≤ metade da margem das entregas). */
const TEMPLATES: Record<Kind, Omit<Campaign, 'city_id'>> = {
  boas_vindas: {
    name: 'Boas-vindas · Rodou, ganhou!',
    kind: 'boas_vindas',
    starts_at: '',
    ends_at: null,
    budget: 500,
    config: {
      window_days: 90,
      tiers: [
        { deliveries: 25, prize: 'Camiseta ou capa de chuva', amount: 30 },
        { deliveries: 130, prize: 'Bag MotoFreela', amount: 120 },
        { deliveries: 300, prize: 'Capacete MotoFreela ou R$ 200 no Pix', amount: 200 },
      ],
    },
    banner_title: 'Rodou, ganhou!',
    banner_text: 'Faça suas primeiras entregas e ganhe camiseta, bag e até um capacete.',
    banner_image: null,
    rules:
      'Para motoboys aprovados durante a campanha. Contam entregas concluídas com o código do cliente em até 90 dias após a aprovação. CPF único. O prêmio é entregue em até 7 dias após a meta.',
  },
  indicacao: {
    name: 'Indique e ganhe',
    kind: 'indicacao',
    starts_at: '',
    ends_at: null,
    budget: 500,
    config: {
      window_days: 60,
      max_per_referrer: 5,
      tiers: [
        { deliveries: 40, amount: 15 },
        { deliveries: 100, amount: 25 },
        { deliveries: 200, amount: 50 },
      ],
    },
    banner_title: 'Indique e ganhe até R$ 90',
    banner_text: 'Seu indicado roda, vocês dois ganham na carteira.',
    banner_image: null,
    rules:
      'O indicado informa seu código no cadastro. Valem entregas concluídas com o código do cliente em até 60 dias. Até 5 indicações pagas por pessoa. O valor cai na carteira 7 dias após cada meta.',
  },
  desafio: {
    name: 'Bônus de hoje · seg a sex',
    kind: 'desafio',
    starts_at: '',
    ends_at: null,
    budget: 3000,
    config: {
      metric: 'entregas',
      deliveries: 15,
      amount: 15,
      opt_in: true,
      repeat_days: [1, 2, 3, 4, 5],
      day_start: '00:00',
      day_end: '23:59',
      activate_until: '18:00',
      slots: 30,
      daily_budget: 300,
      pay_now: true,
    },
    ui: {
      kicker: 'Bônus de hoje',
      cta_label: 'Ativar bônus',
      active_label: 'Bônus ativado',
      confirm_title: 'Ativar o bônus de hoje?',
      confirm_text:
        'Faça {meta} até {fim} e ganhe {premio} na carteira. Só contam as entregas feitas depois de ativar.',
      success_title: 'Bateu a meta!',
      success_text: '{premio} já está na sua carteira. Amanhã tem mais.',
      success_image: null,
      notify_at: '08:00',
      notify_title: 'Bônus de hoje: {meta} = {premio}',
      notify_body: 'Ative até 18h00 no app e comece a contar.',
      activated_title: 'Bônus ativado!',
      activated_body: 'Faça {meta} até {fim} e ganhe {premio}.',
      near_left: 3,
      near_title: 'Falta pouco!',
      near_body: 'Só mais {faltam} para ganhar {premio}.',
      done_title: 'Bateu! {premio} na carteira',
      done_body: 'Parabéns, o valor já está na sua carteira.',
    },
    banner_title: '15 entregas hoje = R$ 15 de bônus',
    banner_text: 'Ative no app, bata a meta e o bônus cai na hora.',
    banner_image: null,
    rules:
      'Vale de segunda a sexta. Ative até 18h e conte só as entregas concluídas depois de ativar, com o código do cliente. Vagas limitadas por dia. Um prêmio por dia por entregador.',
  },
  bonus_entrega: {
    name: 'Bônus de pico, chuva e alta demanda',
    kind: 'bonus_entrega',
    starts_at: '',
    ends_at: null,
    budget: 500,
    config: {
      amount: 2,
      paid_by: 'cliente',
      platform_amount: 0,
      weekly_cap: 40,
      triggers: {
        schedule: [{ days: [5, 6], start: '18:00', end: '23:00' }],
        rain: true,
        demand: true,
      },
    },
    banner_title: 'Bônus ligado: + R$ 2 por entrega',
    banner_text: 'Sexta e sábado à noite, com chuva ou com muita demanda.',
    banner_image: null,
    rules:
      'O bônus vale para entregas aceitas enquanto ele estiver ligado. Limite semanal por motoboy.',
  },
};

const toLocal = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocal = (s: string) => (s ? new Date(s).toISOString() : null);
const fmt = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
    : 'sem fim';

/** Campanhas para motoboys: criar, programar, ativar, pausar e duplicar. */
export default function Campanhas() {
  const { client } = useAuth();
  const { data, error, reload } = useRpc<Campaign[]>('admin_campaigns');
  const [cities, setCities] = useState<{ id: string; name: string }[]>([]);
  const [edit, setEdit] = useState<Campaign | null>(null);
  const [picking, setPicking] = useState(false);
  useEffect(() => {
    void client
      .from('cities')
      .select('id, name')
      .eq('active', true)
      .order('name')
      .then(({ data: d }) => setCities(d ?? []));
  }, [client]);

  const start = (k: Kind) => {
    setPicking(false);
    setEdit({
      ...structuredClone(TEMPLATES[k]),
      city_id: cities[0]?.id ?? null,
      starts_at: new Date().toISOString(),
    });
  };
  const live = (data ?? []).filter((c) => c.live).length;

  return (
    <Page wide>
      <PageHeader
        title="Campanhas"
        subtitle={`Promoções para motoboys. Ao ativar, aparecem como banner no app Entregador.${live ? ` ${live} no ar agora.` : ''}`}
        actions={
          <Button onClick={() => setPicking(true)}>
            <Plus /> Nova campanha
          </Button>
        }
      />
      <ErrorNote message={error} />
      {picking ? (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {(Object.keys(KIND) as Kind[]).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => start(k)}
              className="rounded-2xl border border-hairline bg-surface p-4 text-left hover:border-graphite"
            >
              <div className="font-semibold">{KIND[k].label}</div>
              <div className="mt-1 text-sm text-fg-secondary">{KIND[k].hint}</div>
            </button>
          ))}
        </div>
      ) : null}
      <DataTable
        rows={data}
        rowKey={(c) => c.id!}
        onRow={(c) => setEdit(structuredClone(c))}
        empty="Nenhuma campanha ainda. Comece por um modelo pronto em Nova campanha."
        columns={[
          {
            key: 'n',
            label: 'Campanha',
            render: (c) => (
              <div>
                <div className="font-semibold">{c.name}</div>
                <div className="text-caption text-fg-secondary">{KIND[c.kind].label}</div>
              </div>
            ),
          },
          { key: 'c', label: 'Cidade', render: (c) => c.city_name ?? 'Todas' },
          { key: 'p', label: 'Período', render: (c) => `${fmt(c.starts_at)} → ${fmt(c.ends_at)}` },
          {
            key: 'b',
            label: 'Gasto / teto',
            render: (c) => (
              <div>
                <div>
                  {brl(c.spent ?? 0)} / {brl(c.budget)}
                </div>
                {c.in_review || c.to_deliver ? (
                  <div className="text-caption text-warning-fg">
                    {[
                      c.in_review ? `${c.in_review} em análise` : null,
                      c.to_deliver ? `${c.to_deliver} brinde(s) a entregar` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </div>
                ) : null}
              </div>
            ),
          },
          {
            key: 's',
            label: 'Situação',
            render: (c) => (
              <div className="flex flex-col items-start gap-1">
                <Badge tone={c.live ? 'success' : STATUS[c.status!].tone} dot={c.live}>
                  {c.live ? 'No ar' : STATUS[c.status!].label}
                </Badge>
                {c.live && c.active_now ? (
                  <span className="text-caption text-fg-secondary">
                    Valendo agora: {REASON[c.active_now]}
                  </span>
                ) : null}
              </div>
            ),
          },
        ]}
      />
      {edit ? (
        <Editor
          key={edit.id ?? 'novo'}
          value={edit}
          cities={cities}
          onClose={() => setEdit(null)}
          onSaved={async (c) => {
            await reload();
            if (c) setEdit(structuredClone(c));
          }}
        />
      ) : null}
    </Page>
  );
}

function Editor({
  value,
  cities,
  onClose,
  onSaved,
}: {
  value: Campaign;
  cities: { id: string; name: string }[];
  onClose: () => void;
  onSaved: (c: Campaign | null) => Promise<void>;
}) {
  const { client } = useAuth();
  const [c, setC] = useState<Campaign>(value);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const locked = value.status === 'ativa';
  const closed = value.status === 'encerrada';
  const set = (p: Partial<Campaign>) => setC((x) => ({ ...x, ...p }));
  const setCfg = (p: Partial<Config>) => setC((x) => ({ ...x, config: { ...x.config, ...p } }));
  const setUi = (p: Partial<Ui>) => setC((x) => ({ ...x, ui: { ...(x.ui ?? {}), ...p } }));

  const run = async (key: string, fn: () => PromiseLike<{ data: unknown; error: unknown }>) => {
    setBusy(key);
    setErr(null);
    const { data, error } = await fn();
    setBusy(null);
    if (error) return setErr(rpcMessage(error as Parameters<typeof rpcMessage>[0]));
    await onSaved((data as Campaign) ?? null);
  };
  const save = () => run('salvar', () => client.rpc('admin_campaign_save', { p: c as never }));
  const status = (s: Status) =>
    run(s, () => client.rpc('admin_campaign_status', { p_id: value.id!, p_status: s }));
  const duplicate = () =>
    run('duplicar', () => client.rpc('admin_campaign_duplicate', { p_id: value.id! }));

  const [picked, setPicked] = useState<File | null>(null);
  const upload = async (blob: Blob) => {
    setErr(null);
    try {
      set({ banner_image: await uploadCampaignBanner(client, blob) });
      setPicked(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não foi possível enviar a imagem.');
    }
  };

  return (
    <Sheet
      open
      onOpenChange={(v) => !v && onClose()}
      title={value.id ? c.name : `Nova campanha · ${KIND[c.kind].label}`}
      description={KIND[c.kind].hint}
      footer={
        <div className="flex w-full flex-wrap gap-2">
          {!closed ? (
            <Button disabled={!!busy || !c.name || !c.banner_title} onClick={() => void save()}>
              {busy === 'salvar' ? 'Salvando…' : 'Salvar'}
            </Button>
          ) : null}
          {value.id && !closed && value.status !== 'ativa' ? (
            <Button variant="dark" disabled={!!busy} onClick={() => void status('ativa')}>
              <Play /> Ativar
            </Button>
          ) : null}
          {value.status === 'ativa' ? (
            <Button variant="secondary" disabled={!!busy} onClick={() => void status('pausada')}>
              <Pause /> Pausar
            </Button>
          ) : null}
          {value.id && !closed ? (
            <Button variant="ghost" disabled={!!busy} onClick={() => void status('encerrada')}>
              <Square /> Encerrar
            </Button>
          ) : null}
          {value.id ? (
            <Button variant="ghost" disabled={!!busy} onClick={() => void duplicate()}>
              <Copy /> Duplicar
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {locked ? (
          <p className="rounded-xl bg-lime-soft px-3 py-2 text-sm">
            Campanha no ar: dá para mudar textos, imagens, avisos, fim e teto. Para mudar metas e
            valores, pause antes.
          </p>
        ) : null}
        {closed ? (
          <p className="rounded-xl bg-fill px-3 py-2 text-sm">
            Encerrada. Use Duplicar para rodar de novo.
          </p>
        ) : null}

        {value.id && c.kind === 'bonus_entrega' ? <BonusSummary campaign={value} /> : null}
        {value.id &&
        c.kind === 'desafio' &&
        (value.config.opt_in || value.config.repeat_days?.length) ? (
          <DaysReport campaign={value} />
        ) : null}
        {value.id && c.kind !== 'bonus_entrega' ? (
          <Rewards campaign={value} onChanged={() => onSaved(null)} />
        ) : null}
        {c.kind === 'bonus_entrega' && c.config.triggers?.rain && c.city_id ? (
          <WeatherCard cityId={c.city_id} />
        ) : null}

        <Input
          label="Nome interno"
          value={c.name}
          onChange={(e) => set({ name: e.target.value })}
        />
        <Field label="Cidade">
          <select
            className="h-11 rounded-sm-plus border border-input-border bg-surface px-3 text-sm"
            value={c.city_id ?? ''}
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
            label="Começa em"
            type="datetime-local"
            disabled={locked}
            value={toLocal(c.starts_at)}
            onChange={(e) => set({ starts_at: fromLocal(e.target.value) ?? c.starts_at })}
          />
          <Input
            label="Termina em (opcional)"
            type="datetime-local"
            value={toLocal(c.ends_at)}
            onChange={(e) => set({ ends_at: fromLocal(e.target.value) })}
          />
        </div>
        <Input
          label="Teto da campanha (R$)"
          helper="Ao atingir, a campanha pausa sozinha e você recebe um aviso."
          value={brlInput(c.budget)}
          onChange={(e) => set({ budget: parseBrl(e.target.value) ?? 0 })}
        />

        <Card className="flex flex-col gap-3 p-4">
          <div className="font-semibold">Regras · {KIND[c.kind].label}</div>
          <RulesEditor kind={c.kind} cfg={c.config} setCfg={setCfg} disabled={locked} />
        </Card>

        {c.kind === 'desafio' ? (
          <>
            <ActivationCard c={c} setUi={setUi} />
            <NoticesCard c={c} setUi={setUi} />
          </>
        ) : null}

        <Card className="flex flex-col gap-3 p-4">
          <div className="font-semibold">Banner no app Entregador</div>
          <BannerPreview c={c} />
          <Input
            label="Título"
            maxLength={60}
            value={c.banner_title}
            onChange={(e) => set({ banner_title: e.target.value })}
          />
          <Input
            label="Texto"
            maxLength={140}
            value={c.banner_text ?? ''}
            onChange={(e) => set({ banner_text: e.target.value })}
          />
          {picked ? (
            <BannerEditor
              file={picked}
              title={c.banner_title}
              onCancel={() => setPicked(null)}
              onDone={upload}
            />
          ) : (
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-hairline px-3 text-sm font-semibold">
                  <Upload className="size-4" />{' '}
                  {c.banner_image ? 'Trocar imagem' : 'Imagem do banner (opcional)'}
                  <input
                    type="file"
                    aria-label="Imagem do banner"
                    accept="image/*,.heic,.heif,.avif,.webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) setPicked(f);
                    }}
                  />
                </label>
                {c.banner_image ? (
                  <Button variant="ghost" size="sm" onClick={() => set({ banner_image: null })}>
                    <Trash2 /> Tirar imagem
                  </Button>
                ) : null}
              </div>
              <span className="text-caption text-muted">
                Qualquer foto ou arte. Você escolhe o enquadramento e ela sai otimizada para o app
                (1200 × 480).
              </span>
            </div>
          )}
          <Field label="Regulamento (aparece no app)">
            <textarea
              rows={4}
              maxLength={4000}
              className="rounded-sm-plus border border-input-border bg-surface p-3 text-sm"
              value={c.rules ?? ''}
              onChange={(e) => set({ rules: e.target.value })}
            />
          </Field>
        </Card>
        <ErrorNote message={err} />
      </div>
    </Sheet>
  );
}

/** Bônus por entrega: quantas entregas ganharam, quanto foi pago e quanto o limite semanal cortou. */
function BonusSummary({ campaign }: { campaign: Campaign }) {
  const b = campaign.bonus ?? { orders: 0, paid: 0, platform: 0, capped: 0, couriers: 0 };
  const items: [string, string][] = [
    ['Entregas com bônus', String(b.orders)],
    ['Motoboys', String(b.couriers)],
    ['Pago aos motoboys', brl(b.paid)],
    ['Custo da MotoFreela', brl(b.platform)],
    ['Retido pelo limite semanal', brl(b.capped)],
  ];
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-bonus">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold">Bônus pagos</div>
        {campaign.live && campaign.active_now ? (
          <Badge tone="success" dot>
            Valendo agora · {REASON[campaign.active_now]}
          </Badge>
        ) : (
          <Badge tone="neutral">Sem gatilho agora</Badge>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {items.map(([l, v]) => (
          <div key={l} className="rounded-xl bg-fill px-3 py-2">
            <div className="text-caption text-fg-secondary">{l}</div>
            <div className="font-semibold">{v}</div>
          </div>
        ))}
      </div>
      <p className="text-caption text-fg-secondary">
        O motoboy recebe o bônus na carteira ao concluir a entrega. A parte paga pelo cliente entra
        no frete, sem aparecer separada.
      </p>
    </Card>
  );
}

/** Chuva na cidade (Open-Meteo a cada 10 min) com ajuste manual por 3 horas. */
function WeatherCard({ cityId }: { cityId: string }) {
  const { client } = useAuth();
  const args = useMemo(() => ({ p_city: cityId }), [cityId]);
  const {
    data: w,
    error,
    reload,
  } = useRpc<Weather | null>('admin_city_weather', args, {
    refreshMs: 60_000,
  });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = async (v: boolean | null) => {
    setBusy(true);
    setErr(null);
    const { error: e } = await client.rpc('admin_set_rain', {
      p_city: cityId,
      p_raining: v as boolean,
    });
    setBusy(false);
    if (e) return setErr(rpcMessage(e));
    await reload();
  };
  const time = (iso: string | null) =>
    iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '—';
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-chuva">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold">Chuva na cidade</div>
        <Badge tone={w?.raining ? 'limeSoft' : 'neutral'}>
          {w?.raining ? 'Chovendo' : 'Sem chuva'}
        </Badge>
      </div>
      <p className="text-sm text-fg-secondary">
        {w?.manual !== null && w?.manual !== undefined
          ? `Ajuste manual: ${w.manual ? 'chovendo' : 'sem chuva'} até ${time(w.manual_until)}.`
          : w?.checked_at
            ? `Automático (Open-Meteo): ${w.auto_raining ? `${Number(w.precip_mm ?? 0).toLocaleString('pt-BR')} mm agora` : 'sem chuva'} · conferido às ${time(w.checked_at)}.`
            : 'Automático (Open-Meteo): a primeira leitura sai em até 10 minutos depois de ativar.'}
        {w?.demand ? ' Alta demanda agora.' : ''}
      </p>
      <ErrorNote message={error ?? err} />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void set(true)}>
          Está chovendo (3 h)
        </Button>
        <Button size="sm" variant="secondary" disabled={busy} onClick={() => void set(false)}>
          Não está chovendo (3 h)
        </Button>
        {w?.manual !== null && w?.manual !== undefined ? (
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => void set(null)}>
            Voltar ao automático
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

/** Prêmios gerados: liberar análise, cancelar, marcar brinde entregue ou pagar no Pix. */
function Rewards({ campaign, onChanged }: { campaign: Campaign; onChanged: () => Promise<void> }) {
  const { client } = useAuth();
  const args = useMemo(() => ({ p_campaign: campaign.id }), [campaign.id]);
  const { data, error, reload } = useRpc<Reward[]>('admin_campaign_rewards', args);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const act = async (r: Reward, action: 'liberar' | 'cancelar' | 'entregue' | 'pagar_pix') => {
    let note: string | null = null;
    if (action === 'cancelar') {
      note = window.prompt('Motivo do cancelamento (o motoboy verá esta mensagem):')?.trim() ?? '';
      if (!note) return;
    }
    if (
      action === 'pagar_pix' &&
      !window.confirm(`Pagar ${brl(r.amount)} na carteira de ${r.courier}?`)
    )
      return;
    setBusy(r.id + action);
    setErr(null);
    const { error: e } = await client.rpc('admin_campaign_reward_action', {
      p_id: r.id,
      p_action: action,
      p_note: note ?? undefined,
    });
    setBusy(null);
    if (e) return setErr(rpcMessage(e));
    await reload();
    await onChanged();
  };
  const rows = data ?? [];
  const live = rows.filter((r) => r.status !== 'cancelado');
  const spent = live.reduce((t, r) => t + Number(r.amount), 0);
  const winners = new Set(live.map((r) => r.courier)).size;
  const pct = campaign.budget ? Math.min(100, (spent / campaign.budget) * 100) : 0;

  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-premios">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold">Prêmios</div>
        <div className="text-sm text-fg-secondary">
          {winners} ganhador(es) · {brl(spent)} de {brl(campaign.budget)}
        </div>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-fill">
        <div
          className={pct >= 90 ? 'h-full bg-danger-fg' : 'h-full bg-lime'}
          style={{ width: `${pct}%` }}
        />
      </div>
      <ErrorNote message={error ?? err} />
      {rows.length === 0 ? (
        <p className="text-sm text-fg-secondary">
          {campaign.config.pay_now
            ? 'Nenhum prêmio ainda. O valor cai na carteira assim que o entregador bate a meta.'
            : 'Nenhum prêmio ainda. Prêmios em dinheiro caem na carteira 7 dias depois da meta (para dar tempo de checar fraude).'}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-hairline">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-col gap-1.5 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{r.courier}</div>
                  <div className="text-caption text-fg-secondary">
                    Meta {r.tier + 1} ·{' '}
                    {r.kind === 'pix' ? brl(r.amount) : `${r.prize ?? 'Brinde'} (${brl(r.amount)})`}
                    {r.related ? ` · indicado: ${r.related}` : ''}
                    {r.phone ? ` · ${r.phone}` : ''}
                  </div>
                </div>
                <Badge tone={REWARD[r.status].tone}>{REWARD[r.status].label}</Badge>
              </div>
              {r.status === 'em_analise' ? (
                <p className="text-caption text-warning-fg">
                  Mais da metade das entregas foram para o mesmo cliente. Confira antes de liberar.
                </p>
              ) : null}
              {r.status === 'aguardando' ? (
                <p className="text-caption text-fg-secondary">
                  Libera em {new Date(r.release_at).toLocaleDateString('pt-BR')}
                </p>
              ) : null}
              {r.note ? <p className="text-caption text-fg-secondary">Obs.: {r.note}</p> : null}
              <div className="flex flex-wrap gap-2">
                {r.status === 'em_analise' ? (
                  <Button size="sm" disabled={!!busy} onClick={() => void act(r, 'liberar')}>
                    Liberar
                  </Button>
                ) : null}
                {r.status === 'a_entregar' ? (
                  <>
                    <Button size="sm" disabled={!!busy} onClick={() => void act(r, 'entregue')}>
                      Marcar entregue
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={!!busy}
                      onClick={() => void act(r, 'pagar_pix')}
                    >
                      Pagar {brl(r.amount)} no Pix
                    </Button>
                  </>
                ) : null}
                {['aguardando', 'em_analise', 'a_entregar'].includes(r.status) ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!!busy}
                    onClick={() => void act(r, 'cancelar')}
                  >
                    Cancelar
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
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

const int = (s: string) => {
  const n = parseInt(s.replace(/\D/g, ''), 10);
  return Number.isFinite(n) ? n : 0;
};

function RulesEditor({
  kind,
  cfg,
  setCfg,
  disabled,
}: {
  kind: Kind;
  cfg: Config;
  setCfg: (p: Partial<Config>) => void;
  disabled: boolean;
}) {
  if (kind === 'boas_vindas' || kind === 'indicacao') {
    const tiers = cfg.tiers ?? [];
    const upd = (i: number, p: Partial<Tier>) =>
      setCfg({ tiers: tiers.map((t, j) => (j === i ? { ...t, ...p } : t)) });
    return (
      <fieldset disabled={disabled} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={
              kind === 'boas_vindas' ? 'Prazo após a aprovação (dias)' : 'Prazo do indicado (dias)'
            }
            value={String(cfg.window_days ?? '')}
            onChange={(e) => setCfg({ window_days: int(e.target.value) })}
          />
          {kind === 'indicacao' ? (
            <Input
              label="Indicações pagas por pessoa"
              value={String(cfg.max_per_referrer ?? '')}
              onChange={(e) => setCfg({ max_per_referrer: int(e.target.value) })}
            />
          ) : null}
        </div>
        {tiers.map((t, i) => (
          <div key={i} className="grid grid-cols-[110px_1fr_120px_auto] items-end gap-2">
            <Input
              label={i === 0 ? 'Entregas' : undefined}
              value={String(t.deliveries)}
              onChange={(e) => upd(i, { deliveries: int(e.target.value) })}
            />
            {kind === 'boas_vindas' ? (
              <Input
                label={i === 0 ? 'Prêmio' : undefined}
                value={t.prize ?? ''}
                onChange={(e) => upd(i, { prize: e.target.value })}
              />
            ) : (
              <div className="pb-3 text-sm text-fg-secondary">cada um ganha</div>
            )}
            <Input
              label={i === 0 ? (kind === 'boas_vindas' ? 'Custo (R$)' : 'Valor (R$)') : undefined}
              value={brlInput(t.amount)}
              onChange={(e) => upd(i, { amount: parseBrl(e.target.value) ?? 0 })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Tirar meta"
              onClick={() => setCfg({ tiers: tiers.filter((_, j) => j !== i) })}
            >
              <Trash2 />
            </Button>
          </div>
        ))}
        <Button
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() =>
            setCfg({
              tiers: [
                ...tiers,
                { deliveries: (tiers.at(-1)?.deliveries ?? 0) + 50, amount: 0, prize: '' },
              ],
            })
          }
        >
          <Plus /> Adicionar meta
        </Button>
        <ProfitHint kind={kind} tiers={tiers} />
      </fieldset>
    );
  }
  if (kind === 'desafio') {
    const metric = cfg.metric ?? 'entregas';
    const days = cfg.repeat_days ?? [];
    const repeats = days.length > 0;
    return (
      <fieldset disabled={disabled} className="flex flex-col gap-4" data-testid="regras-desafio">
        <Field label="A meta é por">
          <div className="flex flex-wrap gap-2">
            <Pill on={metric === 'entregas'} onClick={() => setCfg({ metric: 'entregas' })}>
              Número de entregas
            </Pill>
            <Pill on={metric === 'ganhos'} onClick={() => setCfg({ metric: 'ganhos' })}>
              Valor ganho em R$
            </Pill>
          </div>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          {metric === 'entregas' ? (
            <Input
              label={repeats ? 'Meta de entregas por dia' : 'Meta de entregas no período'}
              value={String(cfg.deliveries ?? '')}
              onChange={(e) => setCfg({ deliveries: int(e.target.value) })}
            />
          ) : (
            <Input
              label={repeats ? 'Meta de ganhos por dia (R$)' : 'Meta de ganhos no período (R$)'}
              helper="Soma do que o entregador recebe nas entregas (frete + bônus)."
              value={brlInput(cfg.goal_amount)}
              onChange={(e) => setCfg({ goal_amount: parseBrl(e.target.value) ?? 0 })}
            />
          )}
          <Input
            label="Prêmio em R$"
            value={brlInput(cfg.amount)}
            onChange={(e) => setCfg({ amount: parseBrl(e.target.value) ?? 0 })}
          />
        </div>
        {metric === 'entregas' ? (
          <ProfitHint
            kind={kind}
            tiers={[{ deliveries: cfg.deliveries ?? 0, amount: cfg.amount ?? 0 }]}
          />
        ) : null}

        <Field label="Repetir nos dias">
          <div className="flex flex-wrap gap-1">
            {DAYS.map((d, k) => (
              <Pill
                key={d}
                on={days.includes(k)}
                onClick={() =>
                  setCfg({
                    repeat_days: days.includes(k)
                      ? days.filter((y) => y !== k)
                      : [...days, k].sort((a, b) => a - b),
                  })
                }
              >
                {d}
              </Pill>
            ))}
          </div>
          <span className="text-caption text-fg-secondary">
            {repeats
              ? 'Cada dia marcado é uma rodada nova: a contagem zera e o entregador pode ganhar de novo.'
              : 'Sem dias marcados, vale uma meta só para todo o período da campanha.'}
          </span>
        </Field>
        {repeats ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="time"
              label="Vale a partir de"
              value={cfg.day_start ?? '00:00'}
              onChange={(e) => setCfg({ day_start: e.target.value || '00:00' })}
            />
            <Input
              type="time"
              label="Até"
              value={cfg.day_end ?? '23:59'}
              onChange={(e) => setCfg({ day_end: e.target.value || '23:59' })}
            />
          </div>
        ) : null}

        <label className="flex items-start gap-3 rounded-xl bg-bg p-3">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-graphite"
            checked={!!cfg.opt_in}
            onChange={(e) => setCfg({ opt_in: e.target.checked })}
          />
          <span>
            <span className="block font-semibold">O entregador precisa ativar para participar</span>
            <span className="text-sm text-fg-secondary">
              Aparece um botão no Início do app. Só contam as entregas feitas depois de ativar.
            </span>
          </span>
        </label>
        {cfg.opt_in ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="time"
              label="Prazo para ativar (opcional)"
              helper="Depois desse horário o botão some."
              value={cfg.activate_until ?? ''}
              onChange={(e) => setCfg({ activate_until: e.target.value || null })}
            />
            <Input
              label={repeats ? 'Vagas por dia (opcional)' : 'Vagas (opcional)'}
              helper="Deixe vazio para sem limite."
              value={cfg.slots ? String(cfg.slots) : ''}
              onChange={(e) => setCfg({ slots: int(e.target.value) || null })}
            />
          </div>
        ) : null}
        {repeats ? (
          <Input
            label="Teto por dia (R$, opcional)"
            helper={
              cfg.opt_in
                ? 'Quando os prêmios possíveis do dia chegam no teto, as ativações fecham.'
                : 'Limite de prêmios pagos por dia.'
            }
            value={cfg.daily_budget ? brlInput(cfg.daily_budget) : ''}
            onChange={(e) => setCfg({ daily_budget: parseBrl(e.target.value) || null })}
          />
        ) : null}
        <label className="flex items-start gap-3 rounded-xl bg-bg p-3">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-graphite"
            checked={!!cfg.pay_now}
            onChange={(e) => setCfg({ pay_now: e.target.checked })}
          />
          <span>
            <span className="block font-semibold">Pagar na hora</span>
            <span className="text-sm text-fg-secondary">
              Bateu a meta, o valor cai na carteira na mesma hora. Desmarcado, espera 7 dias para
              conferir fraude.
            </span>
          </span>
        </label>
        <CostHint cfg={cfg} />
      </fieldset>
    );
  }
  const tr = cfg.triggers ?? {};
  const sched = tr.schedule ?? [];
  const setTr = (p: Partial<NonNullable<Config['triggers']>>) =>
    setCfg({ triggers: { ...tr, ...p } });
  return (
    <fieldset disabled={disabled} className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Input
          label="Bônus por entrega (R$)"
          value={brlInput(cfg.amount)}
          onChange={(e) => setCfg({ amount: parseBrl(e.target.value) ?? 0 })}
        />
        <Input
          label="Limite por motoboy na semana (R$)"
          value={brlInput(cfg.weekly_cap)}
          onChange={(e) => setCfg({ weekly_cap: parseBrl(e.target.value) ?? 0 })}
        />
      </div>
      <Field label="Quem paga">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['cliente', 'Cliente (entra no frete)'],
              ['plataforma', 'MotoFreela'],
              ['ambos', 'Cliente + complemento MotoFreela'],
            ] as const
          ).map(([v, l]) => (
            <Pill key={v} on={cfg.paid_by === v} onClick={() => setCfg({ paid_by: v })}>
              {l}
            </Pill>
          ))}
        </div>
      </Field>
      {cfg.paid_by === 'ambos' ? (
        <Input
          label="Complemento da MotoFreela por entrega (R$)"
          value={brlInput(cfg.platform_amount)}
          onChange={(e) => setCfg({ platform_amount: parseBrl(e.target.value) ?? 0 })}
        />
      ) : null}
      <Field label="Liga quando">
        <div className="flex flex-wrap gap-2">
          <Pill on={!!tr.rain} onClick={() => setTr({ rain: !tr.rain })}>
            🌧 Estiver chovendo na cidade
          </Pill>
          <Pill on={!!tr.demand} onClick={() => setTr({ demand: !tr.demand })}>
            🔥 Alta demanda (mais pedidos que motoboys livres)
          </Pill>
        </div>
      </Field>
      {sched.map((s, i) => (
        <div key={i} className="flex flex-wrap items-end gap-2 rounded-xl bg-bg p-3">
          <div className="flex flex-wrap gap-1">
            {DAYS.map((d, k) => (
              <Pill
                key={d}
                on={s.days.includes(k)}
                onClick={() =>
                  setTr({
                    schedule: sched.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            days: x.days.includes(k)
                              ? x.days.filter((y) => y !== k)
                              : [...x.days, k].sort(),
                          }
                        : x,
                    ),
                  })
                }
              >
                {d}
              </Pill>
            ))}
          </div>
          <Input
            type="time"
            label="Das"
            value={s.start}
            onChange={(e) =>
              setTr({
                schedule: sched.map((x, j) => (j === i ? { ...x, start: e.target.value } : x)),
              })
            }
          />
          <Input
            type="time"
            label="Até"
            value={s.end}
            onChange={(e) =>
              setTr({
                schedule: sched.map((x, j) => (j === i ? { ...x, end: e.target.value } : x)),
              })
            }
          />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Tirar horário"
            onClick={() => setTr({ schedule: sched.filter((_, j) => j !== i) })}
          >
            <Trash2 />
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        className="self-start"
        onClick={() =>
          setTr({ schedule: [...sched, { days: [5, 6], start: '18:00', end: '23:00' }] })
        }
      >
        <Plus /> Adicionar horário fixo
      </Button>
      <p className="text-sm text-fg-secondary">
        {cfg.paid_by === 'cliente'
          ? 'Sem custo para a MotoFreela: o valor entra no frete do cliente e vai 100% para o motoboy.'
          : `Custo da MotoFreela: ${brl(cfg.paid_by === 'ambos' ? (cfg.platform_amount ?? 0) : (cfg.amount ?? 0))} por entrega. Margem média por entrega: ~R$ 2,40.`}
      </p>
    </fieldset>
  );
}

/** Margem média por entrega do Food (frete − parte do motoboy), usada para checar o lucro. */
const MARGIN = 2.4;

function ProfitHint({ kind, tiers }: { kind: Kind; tiers: Tier[] }) {
  const rows = useMemo(() => {
    let paid = 0;
    return tiers.map((t) => {
      paid += kind === 'indicacao' ? t.amount * 2 : t.amount;
      const margin = t.deliveries * MARGIN;
      return { ...t, paid, margin, ok: paid <= margin / 2 };
    });
  }, [kind, tiers]);
  const bad = rows.filter((r) => !r.ok);
  return (
    <div
      className={`rounded-xl px-3 py-2 text-sm ${bad.length ? 'bg-warning-bg' : 'bg-lime-soft'}`}
    >
      {bad.length
        ? `Atenção: na meta de ${bad[0]!.deliveries} entregas o custo acumulado (${brl(bad[0]!.paid)}) passa de metade da margem gerada (${brl(bad[0]!.margin)}). Pode dar prejuízo.`
        : `Lucro garantido: em cada meta o custo acumulado fica abaixo de metade da margem que as entregas geram (~${brl(MARGIN)} por entrega).`}
    </div>
  );
}

function Pill({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`h-9 rounded-xl border px-3 text-sm font-semibold ${on ? 'border-graphite bg-graphite text-lime' : 'border-hairline bg-surface'}`}
    >
      {children}
    </button>
  );
}

/** Como a promoção aparece no Início do app Entregador (bloco Promoção, tema claro). */
function BannerPreview({ c }: { c: Campaign }) {
  const img = photoUrl(c.banner_image);
  return (
    <div className="flex max-w-[360px] flex-col gap-2 rounded-[20px] border border-hairline bg-white p-4 text-graphite">
      <div className="flex items-center justify-between">
        <span className="font-display text-[17px] font-extrabold">Promoção</span>
        <span className="text-sm font-semibold text-muted">Ver mais</span>
      </div>
      <div className="overflow-hidden rounded-[16px] bg-[#F2F3EF]">
        {img ? <img src={img} alt="" className="aspect-[5/2] w-full object-cover" /> : null}
        <div className="flex flex-col gap-0.5 p-3.5">
          <span className="font-display text-[16px] font-extrabold leading-tight">
            {c.banner_title || 'Título da promoção'}
          </span>
          {c.banner_text ? <span className="text-sm text-muted">{c.banner_text}</span> : null}
        </div>
      </div>
    </div>
  );
}

const brlText = (v: number) =>
  `R$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Mesmas variáveis que o banco troca nos avisos ({meta}, {premio}, {feito}, {faltam}, {fim}). */
function fillText(text: string, c: Campaign, done = 0) {
  const cfg = c.config;
  const ganhos = cfg.metric === 'ganhos';
  const goal = ganhos ? (cfg.goal_amount ?? 0) : (cfg.deliveries ?? 0);
  const left = Math.max(0, goal - done);
  const end = cfg.repeat_days?.length ? (cfg.day_end ?? '23:59') : null;
  return text
    .replaceAll('{meta}', ganhos ? brlText(goal) : `${goal} entregas`)
    .replaceAll('{premio}', cfg.prize?.trim() || brlText(cfg.amount ?? 0))
    .replaceAll('{feito}', ganhos ? brlText(done) : String(done))
    .replaceAll(
      '{faltam}',
      ganhos ? brlText(left) : `${left} ${left === 1 ? 'entrega' : 'entregas'}`,
    )
    .replaceAll('{fim}', end ? end.replace(':', 'h') : 'o fim da campanha');
}

/** Quanto a campanha pode custar por dia e no total. */
function CostHint({ cfg }: { cfg: Config }) {
  const amount = cfg.amount ?? 0;
  const perDay = cfg.daily_budget || (cfg.slots ? cfg.slots * amount : null) || null;
  return (
    <p className="text-sm text-fg-secondary">
      {cfg.repeat_days?.length
        ? perDay
          ? `Custo máximo por dia: ${brl(perDay)}. O teto da campanha continua valendo no total.`
          : 'Sem vagas nem teto por dia: o custo é limitado só pelo teto da campanha.'
        : `Cada entregador ganha ${brl(amount)} uma vez no período.`}
    </p>
  );
}

function TextArea({
  label,
  value,
  max,
  onChange,
  placeholder,
}: {
  label: string;
  value: string | undefined;
  max: number;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Field label={label}>
      <textarea
        rows={2}
        maxLength={max}
        aria-label={label}
        placeholder={placeholder}
        className="rounded-sm-plus border border-input-border bg-surface p-3 text-sm"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

const VARS_HINT =
  'Use {meta}, {premio}, {feito}, {faltam} e {fim} para o app trocar pelos valores (ex.: "Faltam {faltam}").';

/** Card de ativação no app do entregador: botão, confirmação e comemoração com imagem. */
function ActivationCard({ c, setUi }: { c: Campaign; setUi: (p: Partial<Ui>) => void }) {
  const { client } = useAuth();
  const ui = c.ui ?? {};
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pick = async (f: File) => {
    setBusy(true);
    setErr(null);
    try {
      setUi({ success_image: await uploadHomeBannerArt(client, f) });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Não foi possível enviar a imagem.');
    }
    setBusy(false);
  };
  const img = photoUrl(ui.success_image);
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-ativacao">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold">Botão e textos no app</div>
        <span className="text-caption text-fg-secondary">Dá para mudar mesmo no ar</span>
      </div>
      <ActivationPreview c={c} />
      <div className="grid grid-cols-3 gap-3">
        <Input
          label="Etiqueta do card"
          maxLength={24}
          placeholder="Bônus de hoje"
          value={ui.kicker ?? ''}
          onChange={(e) => setUi({ kicker: e.target.value })}
        />
        <Input
          label="Texto do botão"
          maxLength={24}
          placeholder="Ativar"
          value={ui.cta_label ?? ''}
          onChange={(e) => setUi({ cta_label: e.target.value })}
        />
        <Input
          label="Texto depois de ativar"
          maxLength={24}
          placeholder="Ativado"
          value={ui.active_label ?? ''}
          onChange={(e) => setUi({ active_label: e.target.value })}
        />
      </div>
      <Input
        label="Título da confirmação"
        maxLength={60}
        placeholder="Ativar esta promoção?"
        value={ui.confirm_title ?? ''}
        onChange={(e) => setUi({ confirm_title: e.target.value })}
      />
      <TextArea
        label="Texto da confirmação"
        max={400}
        placeholder="Faça {meta} até {fim} e ganhe {premio}. Só contam as entregas depois de ativar."
        value={ui.confirm_text}
        onChange={(v) => setUi({ confirm_text: v })}
      />
      <div className="font-semibold">Comemoração ao bater a meta</div>
      <Input
        label="Título da comemoração"
        maxLength={60}
        placeholder="Bateu a meta!"
        value={ui.success_title ?? ''}
        onChange={(e) => setUi({ success_title: e.target.value })}
      />
      <TextArea
        label="Texto da comemoração"
        max={200}
        placeholder="{premio} já está na sua carteira."
        value={ui.success_text}
        onChange={(v) => setUi({ success_text: v })}
      />
      <div className="flex flex-wrap items-center gap-3">
        {img ? (
          <img
            src={img}
            alt=""
            className="size-20 rounded-xl bg-fill object-contain"
            data-testid="comemoracao-imagem"
          />
        ) : null}
        <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-hairline px-3 text-sm font-semibold">
          <Upload className="size-4" />{' '}
          {busy ? 'Enviando…' : img ? 'Trocar imagem' : 'Imagem da comemoração (opcional)'}
          <input
            type="file"
            aria-label="Imagem da comemoração"
            accept="image/png,image/*,.webp"
            className="hidden"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void pick(f);
            }}
          />
        </label>
        {img ? (
          <Button variant="ghost" size="sm" onClick={() => setUi({ success_image: null })}>
            <Trash2 /> Tirar imagem
          </Button>
        ) : null}
      </div>
      <span className="text-caption text-muted">
        PNG com fundo transparente fica melhor (troféu, moto, dinheiro…). {VARS_HINT}
      </span>
      <ErrorNote message={err} />
    </Card>
  );
}

/** Avisos automáticos (push e central de avisos do app). */
function NoticesCard({ c, setUi }: { c: Campaign; setUi: (p: Partial<Ui>) => void }) {
  const ui = c.ui ?? {};
  const daily = !!c.config.repeat_days?.length;
  const row = (
    key: 'notify' | 'activated' | 'near' | 'done',
    title: string,
    hint: string,
    phT: string,
    phB: string,
  ) => (
    <div className="flex flex-col gap-2 rounded-xl bg-bg p-3">
      <div>
        <div className="font-semibold">{title}</div>
        <div className="text-caption text-fg-secondary">{hint}</div>
      </div>
      <Input
        label={`${title} · título`}
        maxLength={60}
        placeholder={phT}
        value={ui[`${key}_title`] ?? ''}
        onChange={(e) => setUi({ [`${key}_title`]: e.target.value })}
      />
      <Input
        label={`${title} · texto`}
        maxLength={160}
        placeholder={phB}
        value={ui[`${key}_body`] ?? ''}
        onChange={(e) => setUi({ [`${key}_body`]: e.target.value })}
      />
      {(ui[`${key}_title`] || ui[`${key}_body`]) && (
        <div className="rounded-lg bg-surface px-3 py-2 text-sm">
          <div className="font-semibold">{fillText(ui[`${key}_title`] || phT, c, 1)}</div>
          <div className="text-fg-secondary">{fillText(ui[`${key}_body`] || phB, c, 1)}</div>
        </div>
      )}
    </div>
  );
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-avisos">
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-semibold">Avisos automáticos</div>
        <span className="text-caption text-fg-secondary">Notificação no celular</span>
      </div>
      <div className="flex flex-col gap-2 rounded-xl bg-bg p-3">
        <div>
          <div className="font-semibold">{daily ? 'Aviso do dia' : 'Aviso de lançamento'}</div>
          <div className="text-caption text-fg-secondary">
            {daily
              ? 'Vai para os entregadores da cidade em cada dia marcado, no horário escolhido.'
              : 'Vai para os entregadores da cidade no horário escolhido do primeiro dia.'}{' '}
            Sem horário, sai na hora em que você ativar.
          </div>
        </div>
        <Input
          type="time"
          label="Horário do aviso"
          value={ui.notify_at ?? ''}
          onChange={(e) => setUi({ notify_at: e.target.value || null })}
        />
        <Input
          label="Aviso do dia · título"
          maxLength={60}
          placeholder={c.banner_title || 'Título do banner'}
          value={ui.notify_title ?? ''}
          onChange={(e) => setUi({ notify_title: e.target.value })}
        />
        <Input
          label="Aviso do dia · texto"
          maxLength={160}
          placeholder={c.banner_text || 'Toque para ver como participar.'}
          value={ui.notify_body ?? ''}
          onChange={(e) => setUi({ notify_body: e.target.value })}
        />
      </div>
      {c.config.opt_in
        ? row(
            'activated',
            'Ao ativar',
            'Confirma para o entregador que a contagem começou.',
            'Bônus ativado!',
            'Faça {meta} até {fim} e ganhe {premio}.',
          )
        : null}
      <div className="flex flex-col gap-2">
        {row(
          'near',
          'Falta pouco',
          'Sai uma vez quando faltar o número abaixo para a meta.',
          'Falta pouco!',
          'Faltam só {faltam} para ganhar {premio}.',
        )}
        <Input
          label={
            c.config.metric === 'ganhos'
              ? 'Avisar quando faltar (R$)'
              : 'Avisar quando faltar (entregas)'
          }
          helper="Vazio: não manda esse aviso."
          value={ui.near_left ? String(ui.near_left) : ''}
          onChange={(e) => setUi({ near_left: int(e.target.value) || null })}
        />
      </div>
      {row(
        'done',
        'Meta batida',
        'Sai na hora em que o entregador bate a meta.',
        'Meta batida: {premio}',
        c.config.pay_now
          ? 'O valor já está na sua carteira.'
          : 'O valor cai na sua carteira em 7 dias.',
      )}
      <span className="text-caption text-muted">
        Campos vazios usam o texto cinza de exemplo. {VARS_HINT}
      </span>
    </Card>
  );
}

/** Como o card de ativação aparece no Início do app do entregador. */
function ActivationPreview({ c }: { c: Campaign }) {
  const ui = c.ui ?? {};
  const img = photoUrl(c.banner_image);
  const ganhos = c.config.metric === 'ganhos';
  return (
    <div
      className="flex max-w-[360px] flex-col gap-3 rounded-[20px] border border-hairline bg-white p-4 text-graphite"
      data-testid="previa-ativacao"
    >
      {img ? (
        <img src={img} alt="" className="aspect-[5/2] w-full rounded-[14px] object-cover" />
      ) : null}
      <div className="flex flex-col gap-0.5">
        <span className="text-[12px] font-bold uppercase tracking-wide text-[#3C8F2F]">
          {ui.kicker || 'Bônus de hoje'}
        </span>
        <span className="font-display text-[17px] font-extrabold leading-tight">
          {c.banner_title || 'Título da promoção'}
        </span>
        {c.banner_text ? <span className="text-sm text-muted">{c.banner_text}</span> : null}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span className="text-muted">
          {ganhos
            ? `${brlText(0)} de ${brlText(c.config.goal_amount ?? 0)}`
            : `0 de ${c.config.deliveries ?? 0} entregas`}
        </span>
        {c.config.activate_until ? (
          <span className="text-muted">Ative até {c.config.activate_until.replace(':', 'h')}</span>
        ) : null}
      </div>
      {c.config.opt_in ? (
        <span className="flex h-11 items-center justify-center rounded-[14px] bg-[#7ED957] font-bold text-graphite">
          {ui.cta_label || 'Ativar'}
        </span>
      ) : null}
    </div>
  );
}

/** Relatório por dia: quantos ativaram, bateram e quanto foi pago. */
function DaysReport({ campaign }: { campaign: Campaign }) {
  const args = useMemo(() => ({ p_campaign: campaign.id! }), [campaign.id]);
  const { data, error } = useRpc<DayRow[]>('admin_campaign_days', args, { refreshMs: 60_000 });
  const rows = data ?? [];
  const date = (d: string) =>
    new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', {
      weekday: 'short',
      day: '2-digit',
      month: '2-digit',
    });
  return (
    <Card className="flex flex-col gap-3 p-4" data-testid="campanha-dias">
      <div className="font-semibold">Resultado por dia</div>
      <ErrorNote message={error} />
      {rows.length === 0 ? (
        <p className="text-sm text-fg-secondary">
          Ainda sem movimento. Os números aparecem aqui no primeiro dia da campanha.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-caption text-fg-secondary">
              <tr>
                <th className="py-1.5 pr-3 font-semibold">Dia</th>
                <th className="py-1.5 pr-3 font-semibold">Aviso</th>
                {campaign.config.opt_in ? (
                  <th className="py-1.5 pr-3 font-semibold">Ativaram</th>
                ) : null}
                <th className="py-1.5 pr-3 font-semibold">Bateram</th>
                <th className="py-1.5 pr-3 font-semibold">Pago</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rows.map((r) => (
                <tr key={r.round}>
                  <td className="py-2 pr-3 font-semibold capitalize">{date(r.round)}</td>
                  <td className="py-2 pr-3 text-fg-secondary">
                    {r.notice_sent_at
                      ? `${new Date(r.notice_sent_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · ${r.notice_recipients ?? 0} pessoas`
                      : '—'}
                  </td>
                  {campaign.config.opt_in ? <td className="py-2 pr-3">{r.activated}</td> : null}
                  <td className="py-2 pr-3">
                    {r.done}
                    {r.in_review ? (
                      <span className="text-caption text-warning-fg">
                        {' '}
                        · {r.in_review} em análise
                      </span>
                    ) : null}
                  </td>
                  <td className="py-2 pr-3">
                    {brl(r.paid)}
                    {Number(r.amount) > Number(r.paid) ? (
                      <span className="text-caption text-fg-secondary">
                        {' '}
                        · {brl(Number(r.amount) - Number(r.paid))} a liberar
                      </span>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
