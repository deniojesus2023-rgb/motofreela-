'use client';

import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { useAuth, useOrderChat } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Segmented } from '@/components/ui/segmented';
import { ErrorNote, Page, PageHeader } from '@/components/page';
import { dt, phone, useRpc } from '@/lib/admin';
import { cn } from '@/lib/utils';

type Ticket = {
  id: string;
  assunto: string;
  categoria: string;
  status: string;
  prioridade: string;
  criado: string;
  quem: string;
  papel: string;
  telefone: string | null;
  pedido: string | null;
  responsavel: string | null;
  ultima: string | null;
};
const STATUS: Record<string, string> = {
  aberto: 'Aberto',
  em_andamento: 'Em andamento',
  aguardando_usuario: 'Aguardando usuário',
  resolvido: 'Resolvido',
};
const QUICK = [
  'Já estamos verificando, um momento.',
  'Pode me mandar uma foto, por favor?',
  'Resolvido! Qualquer coisa, é só chamar.',
];

function Conversation({ ticket, onChanged }: { ticket: Ticket; onChanged: () => void }) {
  const { client, profile } = useAuth();
  const { messages, send } = useOrderChat(client, ticket.id, profile?.id, 'ticket');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);
  const setStatus = async (status: string) => {
    const { error: e } = await client
      .from('support_tickets')
      .update({ status: status as never, assignee_id: profile?.id })
      .eq('id', ticket.id);
    if (e) setError(rpcMessage(e));
    onChanged();
  };
  const reply = async (t: string) => {
    if (!t.trim()) return;
    setText('');
    await send(t);
    if (ticket.status === 'aberto') await setStatus('em_andamento');
  };
  return (
    <Card className="flex h-[640px] flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold">{ticket.assunto}</h2>
          <p className="text-sm text-fg-secondary">
            {ticket.quem} ({ticket.papel === 'motoboy' ? 'entregador' : 'cliente'}) ·{' '}
            {phone(ticket.telefone)}
            {ticket.pedido ? ` · pedido ${ticket.pedido}` : ''}
          </p>
        </div>
        <select
          className="h-10 rounded-xl border border-input-border bg-surface px-3 text-sm"
          value={ticket.status}
          onChange={(e) => void setStatus(e.target.value)}
          aria-label="Situação"
        >
          {Object.entries(STATUS).map(([k, l]) => (
            <option key={k} value={k}>
              {l}
            </option>
          ))}
        </select>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto rounded-xl bg-fill p-3">
        {messages.map((m) => (
          <div
            key={m.id}
            className={cn(
              'max-w-[75%] rounded-2xl px-3 py-2 text-sm',
              m.sender_id === profile?.id ? 'self-end bg-lime' : 'self-start bg-surface',
            )}
          >
            {m.body}
            <div className="mt-1 text-right text-caption text-fg-secondary">{dt(m.created_at)}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q}
            onClick={() => void reply(q)}
            className="rounded-full border border-hairline px-3 py-1.5 text-caption hover:bg-fill"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void reply(text);
        }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Responder"
          aria-label="Resposta"
          className="h-11 flex-1 rounded-sm-plus border border-input-border bg-surface px-3.5 text-sm outline-none focus:border-fg"
        />
        <Button type="submit" aria-label="Enviar">
          <Send />
        </Button>
      </form>
      <ErrorNote message={error} />
    </Card>
  );
}

export default function Suporte() {
  const [filtro, setFiltro] = useState<'abertos' | 'resolvidos' | 'todos'>('abertos');
  const { data, error, reload } = useRpc<Ticket[]>(
    'admin_tickets',
    { p_status: filtro },
    { refreshMs: 20_000 },
  );
  const [sel, setSel] = useState<string | null>(null);
  const ticket = data?.find((t) => t.id === sel) ?? null;
  return (
    <Page wide>
      <PageHeader
        title="Suporte"
        subtitle="Chamados de clientes e entregadores, com conversa em tempo real"
        actions={
          <Segmented
            label="Filtro"
            value={filtro}
            onChange={setFiltro}
            options={[
              { value: 'abertos', label: 'Abertos' },
              { value: 'resolvidos', label: 'Resolvidos' },
              { value: 'todos', label: 'Todos' },
            ]}
          />
        }
      />
      <ErrorNote message={error} />
      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <div className="flex max-h-[640px] flex-col gap-2 overflow-y-auto">
          {(data ?? []).map((t) => (
            <button
              key={t.id}
              onClick={() => setSel(t.id)}
              className={cn(
                'flex flex-col gap-1 rounded-lg p-4 text-left',
                sel === t.id ? 'bg-lime-soft' : 'bg-surface hover:bg-fill',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-sm">{t.assunto}</strong>
                <Badge
                  tone={
                    t.prioridade === 'alta'
                      ? 'error'
                      : t.status === 'resolvido'
                        ? 'success'
                        : 'warning'
                  }
                >
                  {t.prioridade === 'alta' && t.status !== 'resolvido'
                    ? 'Urgente'
                    : STATUS[t.status]}
                </Badge>
              </div>
              <span className="line-clamp-1 text-sm text-fg-secondary">{t.ultima ?? '—'}</span>
              <span className="text-caption text-fg-secondary">
                {t.quem} · {t.categoria} · {dt(t.criado)}
                {t.responsavel ? ` · com ${t.responsavel}` : ''}
              </span>
            </button>
          ))}
          {data && !data.length ? (
            <p className="text-sm text-fg-secondary">Nenhum chamado aqui.</p>
          ) : null}
        </div>
        {ticket ? (
          <Conversation key={ticket.id} ticket={ticket} onChanged={() => void reload()} />
        ) : (
          <Card>
            <p className="text-sm text-fg-secondary">Escolha um chamado para responder.</p>
          </Card>
        )}
      </div>
    </Page>
  );
}
