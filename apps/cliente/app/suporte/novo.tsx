import { router, useLocalSearchParams } from 'expo-router';
import { openTicket, useAuth } from '@motofreela/auth';
import { SupportNew } from '@motofreela/ui/native';
import { CATEGORIES } from '../../src/supportContent';
import { goBack } from '../../src/nav';

/** Novo chamado (pode vir ligado a um pedido ou turno). */
export default function NovoChamado() {
  const { client } = useAuth();
  const { categoria, pedido, turno, codigo } = useLocalSearchParams<{
    categoria?: string;
    pedido?: string;
    turno?: string;
    codigo?: string;
  }>();
  return (
    <SupportNew
      onBack={() => goBack('/suporte')}
      categories={CATEGORIES}
      initialCategory={categoria ?? (pedido ? 'entrega' : turno ? 'turno' : undefined)}
      context={
        codigo ? `Sobre o pedido ${codigo}. Respondemos por aqui, 24 horas por dia.` : undefined
      }
      onSubmit={async ({ category, subject, message }) => {
        const id = await openTicket(client, {
          category,
          subject,
          message,
          orderId: pedido,
          shiftId: turno,
        });
        router.replace({ pathname: '/suporte/[id]', params: { id } });
      }}
    />
  );
}
