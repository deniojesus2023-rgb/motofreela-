import { useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Badge,
  Button,
  FormError,
  ListGroup,
  ListItem,
  StepProgress,
  type IconName,
} from '@motofreela/ui/native';
import { sentDocs, useOnboarding } from '../../src/onboarding';

type StepKey = 'dados' | 'moto' | 'documentos' | 'pix' | 'precos';

/** C2 · Etapas do cadastro */
export default function Etapas() {
  const { client, profile, refreshProfile } = useAuth();
  const { data } = useOnboarding();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const docs = sentDocs(data);

  const steps: { key: StepKey; title: string; sub: string; icon: IconName; done: boolean }[] = [
    {
      key: 'dados',
      title: 'Seus dados',
      sub: 'Nome, CPF e celular',
      icon: 'UserRound',
      done: Boolean(data?.dados),
    },
    {
      key: 'moto',
      title: 'Sua moto',
      sub: data?.moto_resumo ?? 'Modelo e placa',
      icon: 'Bike',
      done: Boolean(data?.moto),
    },
    {
      key: 'documentos',
      title: 'Documentos',
      sub: `${docs} de 4 enviados`,
      icon: 'FileText',
      done: docs === 4,
    },
    {
      key: 'pix',
      title: 'Chave Pix',
      sub: 'Para receber seus ganhos',
      icon: 'KeyRound',
      done: Boolean(data?.pix),
    },
    {
      key: 'precos',
      title: 'Seus preços',
      sub: 'Você pode ajustar depois',
      icon: 'Wallet',
      done: Boolean(data?.precos),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const next = steps.find((s) => !s.done);
  const first = profile?.full_name.split(' ')[0];

  const submit = async () => {
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('submit_courier_application');
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    await refreshProfile();
    router.replace('/(onboarding)/analise');
  };

  return (
    <AuthLayout
      top={<StepProgress total={5} current={Math.min(doneCount + 1, 5)} done={doneCount} />}
      title={first ? `Falta pouco, ${first}` : 'Falta pouco'}
      subtitle="Complete as etapas para ficar online."
      footer={
        <>
          <FormError message={error} />
          {next ? (
            <Button label="Continuar" onPress={() => router.push(`/(onboarding)/${next.key}`)} />
          ) : (
            <Button label="Enviar para análise" onPress={submit} loading={busy} />
          )}
        </>
      }
    >
      <ListGroup>
        {steps.map((s) => (
          <ListItem
            key={s.key}
            icon={s.done ? 'Check' : s.icon}
            title={s.title}
            subtitle={s.sub}
            right={
              <Badge label={s.done ? 'Feito' : 'Pendente'} tone={s.done ? 'limeSoft' : 'warning'} />
            }
            onPress={() => router.push(`/(onboarding)/${s.key}`)}
          />
        ))}
      </ListGroup>
    </AuthLayout>
  );
}
