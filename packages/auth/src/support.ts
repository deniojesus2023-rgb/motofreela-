import { useCallback, useEffect, useState } from 'react';
import { rpcMessage, type MotoFreelaClient, channelName } from '@motofreela/db';

export interface Ticket {
  id: string;
  subject: string;
  category: string;
  status: 'aberto' | 'em_andamento' | 'aguardando_usuario' | 'resolvido';
  created_at: string;
  updated_at: string;
}

export const TICKET_STATUS: Record<Ticket['status'], string> = {
  aberto: 'Aberto',
  em_andamento: 'Em andamento',
  aguardando_usuario: 'Aguardando você',
  resolvido: 'Resolvido',
};

/** Chamados da pessoa, em tempo real. */
export function useTickets(client: MotoFreelaClient, myId: string | undefined) {
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const reload = useCallback(async () => {
    if (!myId) return;
    const { data } = await client
      .from('support_tickets')
      .select('id, subject, category, status, created_at, updated_at')
      .eq('opener_id', myId)
      .order('created_at', { ascending: false })
      .limit(20);
    setTickets((data as Ticket[]) ?? []);
  }, [client, myId]);
  useEffect(() => {
    void reload();
    if (!myId) return;
    const ch = client
      .channel(channelName(`tickets-${myId}`))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'support_tickets', filter: `opener_id=eq.${myId}` },
        () => void reload(),
      )
      .subscribe();
    return () => {
      void client.removeChannel(ch);
    };
  }, [client, myId, reload]);
  return { tickets, reload };
}

/** Abre um chamado com a primeira mensagem; devolve o id do chamado. */
export async function openTicket(
  client: MotoFreelaClient,
  input: { category: string; subject: string; message: string; orderId?: string; shiftId?: string },
): Promise<string> {
  const { data, error } = await client.rpc('open_ticket', {
    p_category: input.category,
    p_subject: input.subject,
    p_message: input.message,
    p_order: input.orderId,
    p_shift: input.shiftId,
  });
  if (error) throw new Error(rpcMessage(error));
  return (data as { ticket_id: string }).ticket_id;
}
