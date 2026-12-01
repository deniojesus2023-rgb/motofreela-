import { useEffect, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { AuthLayout, Button, EmptyState, Skeleton } from '@motofreela/ui/native';
import { draftStore } from '../src/orders';
import { hireIntent, type HireIntent } from '../src/hire';

const SERVICES = ['avulsa', 'turno', 'agendada', 'recorrente'] as const;

/**
 * Entrada da contratação pela página pública. Guarda o profissional e o serviço,
 * pede login se precisar (o porteiro do app traz de volta para cá) e segue para o fluxo certo.
 */
export default function Contratar() {
  const params = useLocalSearchParams<{ pro?: string; slug?: string; servico?: string }>();
  const { client, status, profile } = useAuth();
  const [error, setError] = useState<string | null>(null);

  // Veio do link: guarda antes de qualquer redirecionamento.
  if (params.pro && params.slug && SERVICES.includes(params.servico as HireIntent['servico'])) {
    const cur = hireIntent.get();
    if (!cur || cur.pro !== params.pro || cur.servico !== params.servico) {
      hireIntent.set({
        pro: params.pro,
        slug: params.slug,
        servico: params.servico as HireIntent['servico'],
      });
    }
  }

  useEffect(() => {
    if (status !== 'logado' || !profile) return;
    const it = hireIntent.get();
    if (!it) {
      router.replace('/(tabs)');
      return;
    }
    void client.rpc('public_page', { p_slug: it.slug }).then(({ data }) => {
      const d = data as {
        courier_id: string;
        name: string;
        rating: number;
        photo: string | null;
      } | null;
      if (!d || d.courier_id !== it.pro) {
        hireIntent.clear();
        setError('Este profissional não está recebendo pedidos pelo perfil agora.');
        return;
      }
      hireIntent.clear();
      if (it.servico === 'turno') {
        router.replace({
          pathname: '/turno/contratar',
          params: { courier: it.pro, slug: it.slug },
        });
        return;
      }
      draftStore.reset({
        direct: {
          courierId: it.pro,
          slug: it.slug,
          name: d.name,
          rating: Number(d.rating) || null,
          photo: d.photo,
        },
        when: it.servico === 'avulsa' ? 'agora' : 'agendar',
      });
      router.replace('/pedido/novo');
    });
  }, [client, status, profile]);

  return (
    <AuthLayout onBack={() => router.replace('/(tabs)')} headerTitle="Contratar">
      {error ? (
        <EmptyState
          icon="UserX"
          title="Profissional indisponível"
          description={error}
          actionLabel="Pedir com outro profissional"
          onAction={() => router.replace('/pedido/novo')}
        />
      ) : (
        <Skeleton height={160} rounded={18} />
      )}
      {error ? null : (
        <Button
          label="Voltar ao início"
          variant="ghost"
          size="sm"
          onPress={() => router.replace('/(tabs)')}
        />
      )}
    </AuthLayout>
  );
}
