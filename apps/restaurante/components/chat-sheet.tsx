'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, CheckCheck, ImageIcon, Lock, SendHorizontal } from 'lucide-react';
import { useAuth, useChatPhoto, useOrderChat, type ChatMessage } from '@motofreela/auth';
import { Sheet } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const hhmm = (iso: string) =>
  new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const QUICK = [
  'Seu pedido já está em preparo!',
  'Saiu para entrega.',
  'Anotado, obrigado!',
  'Vai atrasar uns minutos, desculpe.',
];

interface Info {
  thread_id: string;
  code: string;
  customer: string;
  customer_id: string;
  read_only: boolean;
}

/** Conversa da loja com o cliente de um pedido (aberta ao lado da lista). */
export function ChatSheet({
  orderId,
  onOpenChange,
}: {
  orderId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { client, profile } = useAuth();
  const { messages, send } = useOrderChat(client, orderId ?? undefined, profile?.id, 'food');
  const [info, setInfo] = useState<Info | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setInfo(null);
    if (!orderId) return;
    void client
      .rpc('restaurant_chat', { p_food_order: orderId })
      .then(({ data }) => setInfo((data as unknown as Info) ?? null));
  }, [client, orderId]);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  const submit = async (t: string) => {
    if (!t.trim()) return;
    setError(null);
    setText('');
    try {
      await send(t);
    } catch (e) {
      setText(t);
      setError(e instanceof Error ? e.message : 'Não foi possível enviar.');
    }
  };

  return (
    <Sheet
      open={!!orderId}
      onOpenChange={onOpenChange}
      title={info ? `${info.customer} · ${info.code}` : 'Mensagens'}
      description="O cliente vê as respostas no app, em Mensagens."
      footer={
        info?.read_only ? (
          <p className="flex flex-1 items-center justify-center gap-2 text-sm text-fg-secondary">
            <Lock className="size-4" /> Conversa encerrada (24 h depois da entrega).
          </p>
        ) : (
          <div className="flex flex-1 flex-col gap-2">
            {error ? <p className="text-sm text-error">{error}</p> : null}
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void submit(q)}
                  className="rounded-full border border-hairline bg-surface px-3 py-1.5 text-sm hover:bg-fill"
                >
                  {q}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                void submit(text);
              }}
            >
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Responder ao cliente"
                aria-label="Mensagem"
                className="h-11 flex-1 rounded-xl bg-fill px-3 text-base outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar"
                disabled={!text.trim()}
                className={cn(
                  'grid size-11 place-items-center rounded-xl',
                  text.trim() ? 'bg-lime text-graphite' : 'bg-fill text-fg-tertiary',
                )}
              >
                <SendHorizontal className="size-5" strokeWidth={1.8} />
              </button>
            </form>
          </div>
        )
      }
    >
      <div className="flex min-h-full flex-col justify-end gap-2.5 py-2">
        {!messages.length ? (
          <p className="text-center text-sm text-fg-secondary">
            Nenhuma mensagem ainda. Escreva para o cliente sobre o pedido.
          </p>
        ) : null}
        {messages.map((m) => (
          <Bubble key={m.id} m={m} mine={!!info && m.sender_id !== info.customer_id} />
        ))}
        <div ref={end} />
      </div>
    </Sheet>
  );
}

function Bubble({ m, mine }: { m: ChatMessage; mine: boolean }) {
  return (
    <div
      className={cn('flex max-w-[78%] flex-col gap-1', mine ? 'items-end self-end' : 'self-start')}
    >
      <div
        className={cn(
          'px-3.5 py-2.5 text-base leading-snug',
          mine
            ? 'rounded-[18px_18px_6px_18px] bg-graphite text-white'
            : 'rounded-[18px_18px_18px_6px] bg-fill text-fg',
        )}
      >
        {m.attachment_path ? <Photo path={m.attachment_path} /> : m.body}
      </div>
      <span className="flex items-center gap-1 px-1 text-xs text-fg-tertiary">
        {hhmm(m.created_at)}
        {mine ? (
          m.read_at ? (
            <CheckCheck className="size-3.5 text-success" />
          ) : (
            <Check className="size-3.5" />
          )
        ) : null}
      </span>
    </div>
  );
}

function Photo({ path }: { path: string }) {
  const { client } = useAuth();
  const url = useChatPhoto(client, path);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      <img src={url} alt="Foto enviada pelo cliente" className="max-h-60 rounded-xl object-cover" />
    </a>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <ImageIcon className="size-4" /> Carregando foto…
    </span>
  );
}
