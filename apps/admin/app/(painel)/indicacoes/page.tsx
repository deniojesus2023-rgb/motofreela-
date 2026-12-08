'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { formatCNPJ } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Kpi, Page, PageHeader } from '@/components/page';
import { brl, day, downloadCsv, dt, isoDate, useRpc } from '@/lib/admin';

type Status =
  'aguardando_cadastro' | 'em_analise' | 'periodo_gratuito' | 'ativa' | 'encerrada' | 'recusada';
type Row = {
  id: string;
  company_id: string;
  company: string;
  cnpj: string;
  courier_id: string;
  courier: string;
  code: string;
  code_active: boolean | null;
  status: Status;
  flagged_reason: string | null;
  free_until: string | null;
  created_at: string;
  rule_version: string;
  months: number;
  month_index: number | null;
  eligible: number;
  commission: number;
};
type Rule = {
  version: string;
  pct: number;
  months: number;
  release_days: number;
  published_at: string;
};
type Audit = {
  id: number;
  admin: string | null;
  action: string;
  entity: string;
  entity_id: string | null;
  diff: Record<string, unknown> | null;
  created_at: string;
};
type Data = {
  month: string;
  eligible: number;
  eligible_prev: number;
  pending: number;
  pending_count: number;
  released: number;
  refunds: number;
  refunds_count: number;
  companies: number;
  referrers: number;
  in_review: number;
  rule: Rule;
  rows: Row[];
  audit: Audit[];
};

const LABEL: Record<Status, string> = {
  aguardando_cadastro: 'Aguardando cadastro',
  em_analise: 'Em análise',
  periodo_gratuito: 'Período gratuito',
  ativa: 'Ativa',
  encerrada: 'Período encerrado',
  recusada: 'Recusada',
};
const TONE: Record<Status, 'success' | 'warning' | 'neutral' | 'error' | 'limeSoft'> = {
  aguardando_cadastro: 'neutral',
  em_analise: 'warning',
  periodo_gratuito: 'limeSoft',
  ativa: 'success',
  encerrada: 'neutral',
  recusada: 'error',
};
const REASON: Record<string, string> = {
  cnpj_duplicado: 'CNPJ duplicado',
  fraude: 'Fraude',
  contato_ou_endereco_repetido: 'Contato ou endereço repetido',
};
const statusLabel = (r: Row) =>
  r.status === 'recusada' && r.flagged_reason
    ? (REASON[r.flagged_reason] ?? 'Recusada')
    : LABEL[r.status];

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];
const monthLabel = (iso: string) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} de ${iso.slice(0, 4)}`;
const pct = (v: number) => `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;

/** Texto curto de cada ação da auditoria. */
function auditText(a: Audit, rows: Row[]) {
  const company = rows.find((r) => r.id === a.entity_id || r.company_id === a.entity_id)?.company;
  const who = company ?? 'uma indicação';
  switch (a.action) {
    case 'aprovar':
      return `aprovou ${who}`;
    case 'duplicado':
      return `marcou ${who} como duplicado`;
    case 'fraude':
      return `marcou ${who} como fraude e bloqueou o código`;
    case 'periodo_gratuito':
      return `alterou o período gratuito de ${who}`;
    case 'desbloquear':
      return 'desbloqueou um código de indicação';
    case 'publicar':
      return `publicou o regulamento v${a.entity_id}`;
    case 'confirmar_recebimento':
      return `confirmou o recebimento de uma fatura (${String((a.diff as { pedidos?: number })?.pedidos ?? 0)} pedidos)`;
    default:
      return a.action;
  }
}

type Filter = 'todas' | 'em_analise' | 'ativa' | 'recusada';

/** 17 · Admin · Indicações: KPIs, tabela, regras versionadas e auditoria. */
export default function Indicacoes() {
  const { client } = useAuth();
  const [mes, setMes] = useState<'atual' | 'anterior'>('atual');
  const monthArg = useMemo(() => {
    const d = new Date();
    if (mes === 'anterior') d.setMonth(d.getMonth() - 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }, [mes]);
  const q = useRpc<Data>('admin_referrals', { p_month: monthArg });
  const data = q.data;
  const [filter, setFilter] = useState<Filter>('todas');
  const [manage, setManage] = useState<Row | null>(null);
  const [freeUntil, setFreeUntil] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Regras: edição local, gravada como nova versão.
  const [rulePct, setRulePct] = useState('');
  const [ruleMonths, setRuleMonths] = useState('');
  const [ruleDays, setRuleDays] = useState('');
  const [confirmRule, setConfirmRule] = useState(false);
  const [ruleError, setRuleError] = useState<string | null>(null);
  useEffect(() => {
    if (!data?.rule) return;
    setRulePct(String(Number(data.rule.pct) * 100).replace('.', ','));
    setRuleMonths(String(data.rule.months));
    setRuleDays(String(data.rule.release_days));
  }, [data?.rule]);
  const parsedPct = Number(rulePct.replace(',', '.')) / 100;
  const ruleChanged =
    !!data?.rule &&
    (parsedPct !== Number(data.rule.pct) ||
      Number(ruleMonths) !== data.rule.months ||
      Number(ruleDays) !== data.rule.release_days);
  const nextVersion = data?.rule
    ? `${data.rule.version.split('.')[0]}.${Number(data.rule.version.split('.')[1] ?? 0) + 1}`
    : '';

  const rows = (data?.rows ?? []).filter((r) =>
    filter === 'todas' ? true : filter === 'ativa' ? r.status === 'ativa' : r.status === filter,
  );

  const act = async (row: Row, action: 'aprovar' | 'duplicado' | 'fraude') => {
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('admin_referral_action', {
      p_referral: row.id,
      p_action: action,
      p_note: note || undefined,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setManage(null);
    setNote('');
    await q.reload();
  };
  const saveFree = async () => {
    if (!manage) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('admin_set_company_free_until', {
      p_company: manage.company_id,
      p_until: freeUntil || (null as unknown as string),
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setManage(null);
    await q.reload();
  };
  const unblock = async () => {
    if (!manage) return;
    const { error: e } = await client.rpc('admin_unblock_referral_code', {
      p_courier: manage.courier_id,
    });
    if (e) return setError(rpcMessage(e));
    setManage(null);
    await q.reload();
  };
  const publishRule = async () => {
    setRuleError(null);
    const { error: e } = await client.rpc('admin_publish_referral_rules', {
      p_pct: parsedPct,
      p_months: Number(ruleMonths),
      p_release_days: Number(ruleDays),
    });
    setConfirmRule(false);
    if (e) return setRuleError(rpcMessage(e));
    await q.reload();
  };

  const growth =
    data && Number(data.eligible_prev) > 0
      ? Math.round(
          ((Number(data.eligible) - Number(data.eligible_prev)) / Number(data.eligible_prev)) * 100,
        )
      : null;

  return (
    <Page wide>
      <PageHeader
        title="Indicações"
        subtitle={`MotoFreela Indica · ${data ? monthLabel(data.month) : '…'}`}
        actions={
          <>
            <Segmented
              label="Mês"
              value={mes}
              onChange={setMes}
              options={[
                { value: 'atual', label: 'Mês atual' },
                { value: 'anterior', label: 'Mês anterior' },
              ]}
            />
            <Button
              variant="secondary"
              disabled={!data}
              onClick={() =>
                data &&
                downloadCsv(`indicacoes-${isoDate(0)}.csv`, [
                  [
                    'empresa',
                    'cnpj',
                    'indicador',
                    'codigo',
                    'status',
                    'indicada_em',
                    'versao_regra',
                    'receita_elegivel_mes',
                    'comissao_mes',
                    'periodo',
                  ],
                  ...data.rows.map((r) => [
                    r.company,
                    r.cnpj,
                    r.courier,
                    r.code,
                    statusLabel(r),
                    day(r.created_at),
                    r.rule_version,
                    r.eligible,
                    r.commission,
                    r.month_index ? `${r.month_index}/${r.months}` : 'não iniciou',
                  ]),
                ])
              }
            >
              <Download /> Exportar CSV
            </Button>
          </>
        }
      />
      <ErrorNote message={q.error} />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi
          tone="ink"
          label="Receita elegível"
          value={brl(data?.eligible)}
          sub={growth === null ? 'no mês' : `${growth >= 0 ? '+' : ''}${growth}% vs mês anterior`}
        />
        <Kpi
          label="Comissões pendentes"
          value={brl(data?.pending)}
          sub={`${data?.pending_count ?? 0} lançamentos`}
        />
        <Kpi label="Comissões liberadas" value={brl(data?.released)} sub="no mês" />
        <Kpi
          label="Estornos"
          value={brl(data?.refunds)}
          sub={`${data?.refunds_count ?? 0} ajustes`}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <Badge>Empresas indicadas {data?.companies ?? '–'}</Badge>
          <Badge>Indicadores {data?.referrers ?? '–'}</Badge>
          <Badge tone={data?.in_review ? 'warning' : 'neutral'}>
            Em análise {data?.in_review ?? '–'}
          </Badge>
        </div>
        <Segmented
          label="Filtro"
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'todas', label: 'Todas' },
            { value: 'em_analise', label: 'Em análise' },
            { value: 'ativa', label: 'Ativas' },
            { value: 'recusada', label: 'Recusadas' },
          ]}
        />
      </div>

      <DataTable
        rows={data ? rows : null}
        rowKey={(r) => r.id}
        empty="Nenhuma indicação neste filtro."
        columns={[
          {
            key: 'e',
            label: 'Empresa',
            render: (r) => (
              <div>
                <div className="font-semibold">{r.company}</div>
                <div className="text-caption text-fg-secondary">
                  {formatCNPJ(r.cnpj)} · {day(r.created_at)}
                </div>
              </div>
            ),
          },
          {
            key: 'i',
            label: 'Indicador',
            render: (r) => (
              <div>
                <div className="font-semibold">{r.courier}</div>
                <div className="text-caption text-fg-secondary">
                  {r.code}
                  {r.code_active === false ? ' · código bloqueado' : ''}
                </div>
              </div>
            ),
          },
          {
            key: 's',
            label: 'Status',
            render: (r) => (
              <div className="flex flex-col items-start gap-1">
                <Badge tone={TONE[r.status]}>{statusLabel(r)}</Badge>
                {r.status === 'em_analise' && r.flagged_reason ? (
                  <span className="text-caption text-fg-secondary">
                    {REASON[r.flagged_reason] ?? r.flagged_reason}
                  </span>
                ) : null}
              </div>
            ),
          },
          {
            key: 'r',
            label: 'Receita elegível',
            render: (r) =>
              r.status === 'em_analise' || r.status === 'recusada' ? '—' : brl(r.eligible),
            className: 'text-right',
          },
          {
            key: 'c',
            label: 'Comissão',
            render: (r) =>
              r.status === 'em_analise' || r.status === 'recusada' ? '—' : brl(r.commission),
            className: 'text-right',
          },
          {
            key: 'p',
            label: 'Período',
            render: (r) =>
              r.status === 'recusada'
                ? '—'
                : r.month_index
                  ? `${r.month_index}/${r.months}`
                  : 'não iniciou',
          },
          {
            key: 'a',
            label: '',
            render: (r) => (
              <div className="flex justify-end gap-1">
                {r.status === 'em_analise' ? (
                  <Button
                    size="sm"
                    variant="dark"
                    disabled={busy}
                    onClick={() => void act(r, 'aprovar')}
                  >
                    Aprovar
                  </Button>
                ) : null}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setManage(r);
                    setError(null);
                    setNote('');
                    setFreeUntil(r.free_until ? isoFromTs(r.free_until) : '');
                  }}
                >
                  Gerenciar
                </Button>
              </div>
            ),
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <div>
            <h2 className="font-display text-lg font-bold">Regras do programa</h2>
            <p className="text-sm text-fg-secondary">
              {data?.rule
                ? `Versão ${data.rule.version} · vigente desde ${day(data.rule.published_at)} · vale para novas indicações`
                : '…'}
            </p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Percentual de comissão (%)"
              inputMode="decimal"
              value={rulePct}
              onChange={(e) => setRulePct(e.target.value)}
            />
            <Input
              label="Duração (meses)"
              inputMode="numeric"
              value={ruleMonths}
              onChange={(e) => setRuleMonths(e.target.value.replace(/\D/g, ''))}
            />
            <Input
              label="Liberação (dias após o mês)"
              inputMode="numeric"
              value={ruleDays}
              onChange={(e) => setRuleDays(e.target.value.replace(/\D/g, ''))}
            />
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-fg-secondary">Início da contagem</dt>
            <dd className="font-semibold">1ª receita recebida</dd>
            <dt className="text-fg-secondary">Elegibilidade</dt>
            <dd className="font-semibold">Empresa nova · CNPJ único</dd>
          </dl>
          <p className="text-sm text-fg-secondary">
            Mudanças criam a versão {nextVersion}. Indicações anteriores mantêm as condições
            registradas.
          </p>
          <ErrorNote message={ruleError} />
          <div>
            <Button
              disabled={!ruleChanged || !(parsedPct > 0) || !Number(ruleMonths)}
              onClick={() => setConfirmRule(true)}
            >
              Salvar nova versão
            </Button>
          </div>
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">Auditoria</h2>
          {data?.audit.length ? (
            <ul className="flex flex-col gap-2 text-sm">
              {data.audit.map((a) => (
                <li key={a.id} className="border-b border-hairline pb-2 last:border-0">
                  <span className="font-semibold">{a.admin ?? 'Sistema'}</span>{' '}
                  {auditText(a, data.rows)}{' '}
                  <span className="text-fg-secondary">· {dt(a.created_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-fg-secondary">Nenhuma ação registrada ainda.</p>
          )}
        </Card>
      </div>

      <SectionLabel>Sobre os valores</SectionLabel>
      <p className="-mt-3 text-sm text-fg-secondary">
        Receita elegível = taxas da plataforma recebidas da empresa, sem o repasse ao entregador e
        sem a taxa do gateway. Comissões liberadas entram na carteira do entregador. Pagamentos
        reais só depois de ativar a flag de produção.
      </p>

      <Dialog
        open={manage !== null}
        onOpenChange={(o) => !o && setManage(null)}
        title={manage ? `Indicação · ${manage.company}` : ''}
        description={
          manage
            ? `Indicada por ${manage.courier} (${manage.code}) · regra v${manage.rule_version}`
            : undefined
        }
        footer={
          <Button variant="secondary" onClick={() => setManage(null)}>
            Fechar
          </Button>
        }
      >
        {manage ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold">Período gratuito da empresa</span>
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <Input
                    label="Gratuito até (inclusive)"
                    type="date"
                    value={freeUntil}
                    onChange={(e) => setFreeUntil(e.target.value)}
                  />
                </div>
                <Button variant="secondary" disabled={busy} onClick={() => void saveFree()}>
                  Salvar
                </Button>
              </div>
              <span className="text-caption text-fg-secondary">
                Pedidos nesse período não contam como receita nem iniciam os {manage.months} meses.
              </span>
            </div>
            {manage.status !== 'recusada' ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">Recusar indicação</span>
                <Input
                  label="Observação (opcional)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ex.: mesmo responsável de outra empresa"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => void act(manage, 'duplicado')}
                  >
                    Marcar como duplicado
                  </Button>
                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() => void act(manage, 'fraude')}
                  >
                    Fraude: cancelar e bloquear código
                  </Button>
                </div>
                <span className="text-caption text-fg-secondary">
                  As comissões pendentes desta indicação são canceladas.
                </span>
              </div>
            ) : null}
            {manage.code_active === false ? (
              <Button variant="secondary" onClick={() => void unblock()}>
                Desbloquear código {manage.code}
              </Button>
            ) : null}
            <ErrorNote message={error} />
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={confirmRule}
        onOpenChange={setConfirmRule}
        title={`Publicar versão ${nextVersion}?`}
        description={`Comissão de ${pct(parsedPct || 0)} por ${ruleMonths} meses, liberada ${ruleDays} dias após o fim do mês. Vale só para indicações registradas a partir de agora.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmRule(false)}>
              Voltar
            </Button>
            <Button onClick={() => void publishRule()}>Publicar</Button>
          </>
        }
      />
    </Page>
  );
}

/** free_until é o início do dia seguinte (Brasília); o campo mostra o último dia gratuito. */
function isoFromTs(ts: string) {
  const d = new Date(new Date(ts).getTime() - 86_400_000 + 3 * 3_600_000);
  return d.toISOString().slice(0, 10);
}
