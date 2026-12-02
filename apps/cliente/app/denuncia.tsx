import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { ReportForm } from '@motofreela/ui/native';
import { fetchCourier, fetchOrder } from '../src/orders';
import { goBack } from '../src/nav';

/** Denunciar o motoboy de um pedido. */
export default function Denuncia() {
  const { pedido } = useLocalSearchParams<{ pedido: string }>();
  const { client, profile } = useAuth();
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    if (!pedido) return;
    void fetchOrder(client, pedido).then(async (o) => {
      if (!o?.courier_id) return;
      const c = await fetchCourier(client, o.courier_id);
      setTarget({ id: o.courier_id, name: c?.name ?? 'o motoboy' });
    });
  }, [client, pedido]);
  return (
    <ReportForm
      onBack={() => goBack()}
      who={target?.name ?? 'o motoboy'}
      reasons={[
        'Atraso muito grande',
        'Objeto danificado ou violado',
        'Comportamento inadequado',
        'Cobrança indevida',
        'Direção perigosa',
        'Outro motivo',
      ]}
      onSubmit={async (reason, details) => {
        if (!target || !profile) throw new Error('Pedido sem motoboy.');
        const { error } = await client.from('reports').insert({
          reporter_id: profile.id,
          target_profile_id: target.id,
          order_id: pedido,
          reason,
          details: details || null,
        });
        if (error) throw new Error(rpcMessage(error));
      }}
    />
  );
}
