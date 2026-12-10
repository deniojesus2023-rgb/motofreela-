import { router } from 'expo-router';
import { useState } from 'react';
import { useAuth } from '@motofreela/auth';
import { isValidCPF, maskCPFInput } from '@motofreela/core';
import { rpcMessage, TERMS_VERSION } from '@motofreela/db';
import {
  AuthLayout,
  Button,
  Checkbox,
  FormError,
  Input,
  StepProgress,
  Text,
} from '@motofreela/ui/native';
import { goBack } from '../../src/nav';

export default function Dados() {
  const { client, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? '');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState(profile?.contact_email ?? '');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasCpf = Boolean(profile?.cpf_index);
  const ok = name.trim().split(/\s+/).length >= 2 && (hasCpf || isValidCPF(cpf)) && terms;

  const submit = async () => {
    if (!ok) return setError(!terms ? 'Aceite os termos para continuar.' : 'Confira os campos.');
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('complete_signup', {
      p_full_name: name,
      p_cpf: hasCpf ? undefined : cpf,
      p_email: email,
      p_terms_version: TERMS_VERSION,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    await refreshProfile();
    goBack();
  };

  return (
    <AuthLayout
      onBack={() => goBack()}
      step="Etapa 1 de 5"
      top={<StepProgress total={5} current={1} />}
      title="Seus dados"
      subtitle="Usamos o CPF para conferir a CNH e emitir seus recibos."
      footer={
        <>
          <FormError message={error} />
          <Button label="Salvar" onPress={submit} loading={busy} disabled={!terms} />
        </>
      }
    >
      <Input
        label="Nome completo"
        value={name}
        onChangeText={setName}
        placeholder="Como está na CNH"
        autoCapitalize="words"
      />
      {hasCpf ? (
        <Input
          label="CPF"
          value={profile?.cpf_masked ?? ''}
          editable={false}
          helper="Para alterar o CPF, fale com o suporte."
        />
      ) : (
        <Input
          label="CPF"
          value={cpf}
          onChangeText={(t) => setCpf(maskCPFInput(t))}
          keyboardType="number-pad"
          error={
            cpf.replace(/\D/g, '').length === 11 && !isValidCPF(cpf) ? 'CPF inválido' : undefined
          }
        />
      )}
      <Input
        label="E-mail (opcional)"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />
      <Checkbox checked={terms} onChange={setTerms}>
        <Text variant="small" tone="tertiary">
          Li e aceito os{' '}
          <Text
            variant="small"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => router.push('/legal/termos-entregador')}
          >
            Termos de Uso do Entregador
          </Text>{' '}
          e a{' '}
          <Text
            variant="small"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => router.push('/legal/privacidade')}
          >
            Política de Privacidade
          </Text>{' '}
          da MotoFreela.
        </Text>
      </Checkbox>
    </AuthLayout>
  );
}
