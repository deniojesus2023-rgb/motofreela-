'use client';

import { useState } from 'react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { DataTable, ErrorNote, Page, PageHeader } from '@/components/page';
import { dt, useRpc } from '@/lib/admin';

type Data = {
  denuncias: {
    id: string;
    motivo: string;
    detalhes: string | null;
    status: string;
    criado: string;
    quem: string;
    contra: string;
    contra_id: string;
    contra_papel: string;
    pedido: string | null;
  }[];
  avaliacoes: {
    id: string;
    estrelas: number;
    comentario: string | null;
    tags: string[];
    criado: string;
    de: string;
    para: string;
    pedido: string | null;
  }[];
};
const RS: Record<string, { l: string; t: 'warning' | 'success' | 'neutral' | 'error' }> = {
  aberta: { l: 'Aberta', t: 'error' },
  em_analise: { l: 'Em análise', t: 'warning' },
  resolvida: { l: 'Resolvida', t: 'success' },
  descartada: { l: 'Descartada', t: 'neutral' },
};

export default function Avaliacoes() {
  const { client, profile } = useAuth();
  const [aba, setAba] = useState<'denuncias' | 'avaliacoes'>('denuncias');
  const { data, error, reload } = useRpc<Data>('admin_reports');
  const [err, setErr] = useState<string | null>(null);
  const run = async (p: PromiseLike<{ error: { message: string } | null }>) => {
    const { error: e } = await p;
    if (e) setErr(rpcMessage(e as never));
    else {
      setErr(null);
      await reload();
    }
  };
  const setStatus = (id: string, status: string) =>
    run(
      client
        .from('reports')
        .update({
          status: status as never,
          resolved_at: ['resolvida', 'descartada'].includes(status)
            ? new Date().toISOString()
            : null,
          resolved_by: profile?.id,
        })
        .eq('id', id),
    );
  return (
    <Page wide>
      <PageHeader
        title="Avaliações e denúncias"
        actions={
          <Segmented
            label="Aba"
            value={aba}
            onChange={setAba}
            options={[
              {
                value: 'denuncias',
                label: `Denúncias${data ? ` · ${data.denuncias.filter((d) => ['aberta', 'em_analise'].includes(d.status)).length}` : ''}`,
              },
              { value: 'avaliacoes', label: 'Avaliações baixas primeiro' },
            ]}
          />
        }
      />
      <ErrorNote message={error ?? err} />
      {aba === 'denuncias' ? (
        <DataTable
          rows={data?.denuncias ?? null}
          rowKey={(r) => r.id}
          empty="Nenhuma denúncia."
          columns={[
            {
              key: 'm',
              label: 'Motivo',
              render: (r) => (
                <div>
                  <div className="font-semibold">{r.motivo}</div>
                  <div className="text-caption text-fg-secondary">{r.detalhes ?? '—'}</div>
                </div>
              ),
            },
            {
              key: 'c',
              label: 'Contra',
              render: (r) =>
                `${r.contra} (${r.contra_papel === 'motoboy' ? 'entregador' : 'cliente'})`,
            },
            { key: 'q', label: 'Quem denunciou', render: (r) => r.quem },
            { key: 'p', label: 'Pedido', render: (r) => r.pedido ?? '—' },
            { key: 'd', label: 'Quando', render: (r) => dt(r.criado) },
            {
              key: 's',
              label: 'Situação',
              render: (r) => <Badge tone={RS[r.status]?.t}>{RS[r.status]?.l}</Badge>,
            },
            {
              key: 'a',
              label: '',
              render: (r) => (
                <div className="flex flex-wrap gap-1">
                  {r.status === 'aberta' ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => void setStatus(r.id, 'em_analise')}
                    >
                      Analisar
                    </Button>
                  ) : null}
                  {['aberta', 'em_analise'].includes(r.status) ? (
                    <>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => void setStatus(r.id, 'resolvida')}
                      >
                        Resolver
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => void setStatus(r.id, 'descartada')}
                      >
                        Descartar
                      </Button>
                      {r.contra_papel === 'motoboy' ? (
                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() =>
                            void run(
                              client.rpc('admin_set_courier_status', {
                                p_courier: r.contra_id,
                                p_status: 'bloqueado',
                                p_reason: `Denúncia: ${r.motivo}`,
                              }),
                            )
                          }
                        >
                          Bloquear entregador
                        </Button>
                      ) : null}
                    </>
                  ) : null}
                </div>
              ),
            },
          ]}
        />
      ) : (
        <DataTable
          rows={data?.avaliacoes ?? null}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'e',
              label: 'Nota',
              render: (r) => (
                <span className={r.estrelas <= 2 ? 'font-bold text-danger' : ''}>
                  {'★'.repeat(r.estrelas)}
                  {'☆'.repeat(5 - r.estrelas)}
                </span>
              ),
            },
            {
              key: 'c',
              label: 'Comentário',
              render: (r) => (
                <div>
                  <div>{r.comentario ?? '—'}</div>
                  <div className="text-caption text-fg-secondary">{r.tags?.join(' · ')}</div>
                </div>
              ),
            },
            { key: 'p', label: 'Para', render: (r) => r.para },
            { key: 'd', label: 'De', render: (r) => r.de },
            { key: 'o', label: 'Pedido', render: (r) => r.pedido ?? '—' },
            { key: 'w', label: 'Quando', render: (r) => dt(r.criado) },
            {
              key: 'a',
              label: '',
              render: (r) => (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => void run(client.from('ratings').delete().eq('id', r.id))}
                >
                  Remover
                </Button>
              ),
            },
          ]}
        />
      )}
    </Page>
  );
}
