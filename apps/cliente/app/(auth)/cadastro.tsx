import { useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { isValidCPF, maskCPFInput } from '@motofreela/core';
import { rpcMessage, TERMS_VERSION } from '@motofreela/db';
import { AuthLayout, Button, Checkbox, FormError, Input, Text } from '@motofreela/ui/native';
import { goBack } from '../../src/nav';

/** B1 · Seus dados (cliente e administrador de empresa) */
export default function Cadastro() {
  const { client, profile, refreshProfile } = useAuth();
  const empresa = profile?.role === 'empresa_membro';
  const [name, setName] = useState('');
  const [cpf, setCpf] = useState('');
  const [email, setEmail] = useState('');
  const [terms, setTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const nameOk = name.trim().split(/\s+/).length >= 2;
  const cpfOk = isValidCPF(cpf);
  const emailOk = email === '' || /\S+@\S+\.\S+/.test(email);
  const ok = nameOk && cpfOk && emailOk && terms;

  const submit = async () => {
    if (!ok) {
      setError(!terms ? 'Aceite os termos para continuar.' : 'Confira os campos destacados.');
      return;
    }
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('complete_signup', {
      p_full_name: name,
      p_cpf: cpf,
      p_email: email,
      p_terms_version: TERMS_VERSION,
    });
    if (e) {
      setError(rpcMessage(e));
      setBusy(false);
      return;
    }
    const updated = await refreshProfile();
    // Colaborador convidado já entra na empresa; quem escolheu "Tenho uma empresa" cadastra a dele.
    const { count } = await client
      .from('company_members')
      .select('company_id', { count: 'exact', head: true })
      .eq('profile_id', updated?.id ?? '');
    router.replace(
      updated?.role === 'empresa_membro' && !count ? '/(auth)/empresa' : '/(auth)/pronto',
    );
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(auth)')}
      step={empresa ? '3 de 5' : '3 de 3'}
      title="Seus dados"
      subtitle="Usamos o CPF só para emitir recibos."
      footer={
        <>
          <FormError message={error} />
          <Button
            label={empresa ? 'Continuar' : 'Criar minha conta'}
            onPress={submit}
            loading={busy}
            disabled={!terms}
          />
        </>
      }
    >
      <Input
        label="Nome completo"
        value={name}
        onChangeText={setName}
        placeholder="Como está no documento"
        autoComplete="name"
        autoCapitalize="words"
      />
      <Input
        label="CPF"
        value={cpf}
        onChangeText={(t) => setCpf(maskCPFInput(t))}
        keyboardType="number-pad"
        error={cpf.replace(/\D/g, '').length === 11 && !cpfOk ? 'CPF inválido' : undefined}
      />
      <Input
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        placeholder="voce@email.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={!emailOk ? 'E-mail inválido' : undefined}
      />
      <Checkbox checked={terms} onChange={setTerms}>
        <Text variant="small" tone="tertiary">
          Li e aceito os{' '}
          <Text
            variant="small"
            style={{ textDecorationLine: 'underline' }}
            onPress={() => router.push('/legal/termos')}
          >
            Termos de Uso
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
