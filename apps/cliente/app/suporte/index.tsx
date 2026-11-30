import { router } from 'expo-router';
import { TICKET_STATUS, useAuth, useTickets } from '@motofreela/auth';
import { formatRelativeDay } from '@motofreela/core';
import { SupportHome } from '@motofreela/ui/native';
import { CATEGORIES, EMERGENCY, FAQS, TOPICS } from '../../src/supportContent';

/** Suporte: dúvidas frequentes e chamados. */
export default function Suporte() {
  const { client, profile } = useAuth();
  const { tickets } = useTickets(client, profile?.id);
  return (
    <SupportHome
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
      emergency={EMERGENCY}
      topics={TOPICS}
      faqs={FAQS}
      tickets={(tickets ?? []).map((t) => ({
        id: t.id,
        subject: t.subject,
        statusLabel: TICKET_STATUS[t.status],
        done: t.status === 'resolvido',
        when: `${CATEGORIES.find((c) => c.value === t.category)?.label ?? 'Chamado'} · ${formatRelativeDay(new Date(t.created_at))}`,
      }))}
      onTopic={(category) =>
        router.push({ pathname: '/suporte/novo', params: { categoria: category } })
      }
      onNew={() => router.push('/suporte/novo')}
      onOpenTicket={(id) => router.push({ pathname: '/suporte/[id]', params: { id } })}
    />
  );
}
