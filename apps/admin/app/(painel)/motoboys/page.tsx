'use client';

import { useEffect, useState } from 'react';
import { Check, ExternalLink, Search, ShieldOff, X } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { brl, day, dt, phone, useRpc } from '@/lib/admin';

type Row = {
  id: string;
  nome: string;
  telefone: string;
  status: string;
  docs_pending: boolean;
  online: boolean;
  rating: number;
  entregas: number;
  moto: string | null;
  docs_em_analise: number;
};
type Doc = {
  id: string;
  tipo: string;
  status: string;
  path: string;
  motivo: string | null;
  validade: string | null;
  enviado: string;
};
type Detail = {
  id: string;
  nome: string;
  telefone: string;
  cpf: string | null;
  email: string | null;
  status: string;
  docs_pending: boolean;
  online: boolean;
  rating: number;
  avaliacoes: number;
  entregas: number;
  comparece: number;
  bio: string | null;
  desde: string;
  moto: { modelo: string; placa: string; cor: string | null; ano: number | null } | null;
  pix: { tipo: string; chave: string; verificada: boolean } | null;
  saldo: number;
  docs: Doc[];
  denuncias: number;
};
const DOC_LABEL: Record<string, string> = {
  cnh_frente: 'CNH · frente',
  cnh_verso: 'CNH · verso',
  crlv: 'CRLV da moto',
  selfie: 'Selfie com a CNH',
};
const STATUS: Record<string, { l: string; t: 'success' | 'warning' | 'error' | 'neutral' }> = {
  aprovado: { l: 'Aprovado', t: 'success' },
  em_analise: { l: 'Em análise', t: 'warning' },
  pendente: { l: 'Cadastro incompleto', t: 'neutral' },
  bloqueado: { l: 'Bloqueado', t: 'error' },
  enviado: { l: 'Enviado', t: 'warning' },
  recusado: { l: 'Recusado', t: 'error' },
};

export default function Motoboys() {
  const { client } = useAuth();
  const [filtro, setFiltro] = useState<'fila' | 'aprovados' | 'bloqueados' | 'todos'>('fila');
  const [q, setQ] = useState('');
  const list = useRpc<Row[]>('admin_couriers', { p_filter: filtro, p_q: q.trim() || null });
  const [sel, setSel] = useState<string | null>(null);
  const [d, setD] = useState<Detail | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [view, setView] = useState<Doc | null>(null);
  const [ask, setAsk] = useState<
    | null
    | { kind: 'recusar'; doc: Doc }
    | { kind: 'aprovar'; doc: Doc }
    | { kind: 'status'; status: 'bloqueado' | 'pendente' | 'aprovado' }
  >(null);
  const [reason, setReason] = useState('');
  const [expires, setExpires] = useState('');
  const [error, setError] = useState<string | null>(null);

  const loadDetail = async (id: string) => {
    const { data } = await client.rpc('admin_courier_detail', { p_courier: id });
    const det = data as unknown as Detail;
    setD(det);
    const signed: Record<string, string> = {};
    for (const doc of det?.docs ?? []) {
      const { data: s } = await client.storage.from('documentos').createSignedUrl(doc.path, 600);
      if (s?.signedUrl) signed[doc.id] = s.signedUrl;
    }
    setUrls(signed);
  };
  useEffect(() => {
    if (sel) void loadDetail(sel);
  }, [sel]);

  const act = async () => {
    if (!ask || !d) return;
    setError(null);
    const r =
      ask.kind === 'status'
        ? await client.rpc('admin_set_courier_status', {
            p_courier: d.id,
            p_status: ask.status,
            p_reason: reason || undefined,
          })
        : await client.rpc('admin_review_document', {
            p_doc: ask.doc.id,
            p_approve: ask.kind === 'aprovar',
            p_reason: reason || undefined,
            p_expires: expires || undefined,
          });
    if (r.error) return setError(rpcMessage(r.error));
    setAsk(null);
    setReason('');
    setExpires('');
    await loadDetail(d.id);
    await list.reload();
  };

  const latest = (d?.docs ?? []).filter(
    (x, i, arr) => arr.findIndex((y) => y.tipo === x.tipo) === i,
  );
  return (
    <Page wide>
      <PageHeader
        title="Motoboys"
        subtitle="Fila de aprovação, documentos e situação dos entregadores"
      />
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Filtro"
          value={filtro}
          onChange={setFiltro}
          options={[
            { value: 'fila', label: 'Fila de aprovação' },
            { value: 'aprovados', label: 'Aprovados' },
            { value: 'bloqueados', label: 'Bloqueados' },
            { value: 'todos', label: 'Todos' },
          ]}
        />
        <div className="w-72">
          <Input
            placeholder="Nome ou telefone"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            icon={<Search className="size-4" />}
          />
        </div>
      </div>
      <ErrorNote message={list.error} />
      <div className="grid gap-4 xl:grid-cols-[1fr_460px]">
        <DataTable
          rows={list.data}
          rowKey={(r) => r.id}
          selected={sel}
          onRow={(r) => setSel(r.id)}
          empty="Ninguém na fila. 🎉"
          columns={[
            {
              key: 'n',
              label: 'Entregador',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.nome}</div>
                  <div className="text-caption text-fg-secondary">{phone(r.telefone)}</div>
                </div>
              ),
            },
            {
              key: 's',
              label: 'Situação',
              render: (r) => (
                <div className="flex flex-wrap gap-1">
                  <Badge tone={STATUS[r.status]?.t}>{STATUS[r.status]?.l ?? r.status}</Badge>
                  {r.docs_pending ? <Badge tone="error">Doc. pendente</Badge> : null}
                  {r.docs_em_analise ? (
                    <Badge tone="warning">{r.docs_em_analise} doc. p/ revisar</Badge>
                  ) : null}
                </div>
              ),
            },
            { key: 'm', label: 'Moto', render: (r) => r.moto ?? '—' },
            {
              key: 'r',
              label: 'Nota',
              render: (r) => `★ ${Number(r.rating).toFixed(1).replace('.', ',')} · ${r.entregas}`,
            },
          ]}
        />
        <Card className="flex flex-col gap-4">
          {!d ? (
            <p className="text-sm text-fg-secondary">
              Selecione um entregador para ver documentos e dados.
            </p>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold">{d.nome}</h2>
                  <p className="text-sm text-fg-secondary">
                    {phone(d.telefone)} · CPF {d.cpf ?? '—'} · desde {day(d.desde)}
                  </p>
                </div>
                <Badge tone={STATUS[d.status]?.t}>{STATUS[d.status]?.l}</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center text-sm">
                <div className="rounded-xl bg-fill p-2">
                  <div className="font-bold">★ {Number(d.rating).toFixed(1)}</div>
                  {d.avaliacoes} aval.
                </div>
                <div className="rounded-xl bg-fill p-2">
                  <div className="font-bold">{d.entregas}</div>entregas
                </div>
                <div className="rounded-xl bg-fill p-2">
                  <div className="font-bold">{brl(d.saldo)}</div>saldo
                </div>
              </div>
              <p className="text-sm">
                <strong>Moto:</strong>{' '}
                {d.moto
                  ? `${d.moto.modelo} ${d.moto.ano ?? ''} · ${d.moto.cor ?? ''} · ${d.moto.placa}`
                  : '—'}
                <br />
                <strong>Pix:</strong>{' '}
                {d.pix
                  ? `${d.pix.tipo.toUpperCase()} ${d.pix.chave} ${d.pix.verificada ? '(verificada)' : '(não verificada)'}`
                  : '—'}
                <br />
                <strong>Denúncias:</strong> {d.denuncias}
              </p>
              <SectionLabel>Documentos</SectionLabel>
              <div className="flex flex-col gap-2">
                {['cnh_frente', 'cnh_verso', 'crlv', 'selfie'].map((k) => {
                  const doc = latest.find((x) => x.tipo === k);
                  return (
                    <div key={k} className="flex items-center gap-3 rounded-xl bg-fill p-3">
                      {doc && urls[doc.id] ? (
                        <button
                          onClick={() => setView(doc)}
                          className="size-14 shrink-0 overflow-hidden rounded-lg bg-white"
                          aria-label={`Ver ${DOC_LABEL[k]}`}
                        >
                          <img src={urls[doc.id]} alt="" className="size-full object-cover" />
                        </button>
                      ) : (
                        <div className="grid size-14 shrink-0 place-items-center rounded-lg bg-white text-caption text-fg-secondary">
                          sem foto
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold">{DOC_LABEL[k]}</div>
                        <div className="text-caption text-fg-secondary">
                          {doc
                            ? `${STATUS[doc.status]?.l ?? doc.status}${doc.validade ? ` · vence ${day(doc.validade)}` : ''}${doc.motivo ? ` · ${doc.motivo}` : ''}`
                            : 'Não enviado'}
                        </div>
                      </div>
                      {doc && doc.status !== 'aprovado' ? (
                        <div className="flex gap-1">
                          <Button
                            size="icon"
                            variant="secondary"
                            aria-label="Recusar"
                            onClick={() => setAsk({ kind: 'recusar', doc })}
                          >
                            <X />
                          </Button>
                          <Button
                            size="icon"
                            aria-label="Aprovar"
                            onClick={() => setAsk({ kind: 'aprovar', doc })}
                          >
                            <Check />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-2">
                {d.status !== 'aprovado' ? (
                  <Button onClick={() => setAsk({ kind: 'status', status: 'aprovado' })}>
                    <Check /> Aprovar cadastro
                  </Button>
                ) : null}
                {d.status === 'em_analise' ? (
                  <Button
                    variant="secondary"
                    onClick={() => setAsk({ kind: 'status', status: 'pendente' })}
                  >
                    Pedir ajustes
                  </Button>
                ) : null}
                {d.status !== 'bloqueado' ? (
                  <Button
                    variant="danger"
                    onClick={() => setAsk({ kind: 'status', status: 'bloqueado' })}
                  >
                    <ShieldOff /> Bloquear
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    onClick={() => setAsk({ kind: 'status', status: 'aprovado' })}
                  >
                    Desbloquear
                  </Button>
                )}
              </div>
            </>
          )}
        </Card>
      </div>

      <Dialog
        open={ask !== null}
        onOpenChange={(o) => !o && setAsk(null)}
        title={
          ask?.kind === 'aprovar'
            ? `Aprovar ${DOC_LABEL[ask.doc.tipo]}?`
            : ask?.kind === 'recusar'
              ? `Recusar ${DOC_LABEL[ask.doc.tipo]}`
              : ask?.status === 'aprovado'
                ? 'Aprovar o entregador?'
                : ask?.status === 'bloqueado'
                  ? 'Bloquear o entregador?'
                  : 'Pedir ajustes no cadastro'
        }
        description={
          ask?.kind === 'status' && ask.status === 'aprovado'
            ? 'Ele poderá ficar online e receber oportunidades.'
            : 'O entregador é avisado pelo app e pelo WhatsApp.'
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setAsk(null)}>
              Voltar
            </Button>
            <Button
              variant={
                ask?.kind === 'recusar' || (ask?.kind === 'status' && ask.status === 'bloqueado')
                  ? 'danger'
                  : 'primary'
              }
              onClick={() => void act()}
            >
              Confirmar
            </Button>
          </>
        }
      >
        {ask?.kind === 'aprovar' && ask.doc.tipo.startsWith('cnh') ? (
          <Input
            label="Validade da CNH"
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
          />
        ) : null}
        {ask && ask.kind !== 'aprovar' && !(ask.kind === 'status' && ask.status === 'aprovado') ? (
          <Input
            label="Motivo (o entregador vê)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: foto desfocada, envie de novo"
          />
        ) : null}
        <ErrorNote message={error} />
      </Dialog>

      <Dialog
        open={view !== null}
        onOpenChange={(o) => !o && setView(null)}
        title={view ? (DOC_LABEL[view.tipo] ?? '') : ''}
        description={view ? `Enviado ${dt(view.enviado)}` : undefined}
        footer={
          view && urls[view.id] ? (
            <Button asChild variant="secondary">
              <a href={urls[view.id]} target="_blank" rel="noreferrer">
                <ExternalLink /> Abrir em nova aba
              </a>
            </Button>
          ) : null
        }
      >
        {view && urls[view.id] ? (
          <img
            src={urls[view.id]}
            alt={DOC_LABEL[view.tipo]}
            className="max-h-[60vh] w-full rounded-xl object-contain"
          />
        ) : null}
      </Dialog>
    </Page>
  );
}
