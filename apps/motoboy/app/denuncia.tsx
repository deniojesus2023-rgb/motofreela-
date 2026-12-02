import { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fetchOrder, rpcMessage } from '@motofreela/db';
import { ReportForm } from '@motofreela/ui/native';
import { supabase } from '../src/supabase';
import { goBack } from '../src/nav';

/** Denunciar o cliente de um pedido. */
export default function Denuncia() {
  const { pedido } = useLocalSearchParams<{ pedido: string }>();
  const { profile } = useAuth();
  const [customer, setCustomer] = useState<string | null>(null);
  useEffect(() => {
    if (!pedido) return;
    void fetchOrder(supabase, pedido).then((o) => setCustomer(o?.customer_id ?? null));
  }, [pedido]);
  return (
    <ReportForm
      onBack={() => goBack()}
      who="o cliente"
      reasons={[
        'Endereço falso ou inexistente',
        'Comportamento inadequado',
        'Não pagou em dinheiro',
        'Objeto proibido ou suspeito',
        'Outro motivo',
      ]}
      onSubmit={async (reason, details) => {
        if (!customer || !profile) throw new Error('Pedido não encontrado.');
        const { error } = await supabase.from('reports').insert({
          reporter_id: profile.id,
          target_profile_id: customer,
          order_id: pedido,
          reason,
          details: details || null,
        });
        if (error) throw new Error(rpcMessage(error));
      }}
    />
  );
}
