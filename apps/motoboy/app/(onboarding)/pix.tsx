import { useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  isValidCPF,
  isValidPhoneBR,
  maskCPFInput,
  maskPhoneInput,
  toE164BR,
} from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import {
  AuthLayout,
  Button,
  FormError,
  Input,
  Segmented,
  StepProgress,
} from '@motofreela/ui/native';

type PixType = 'cpf' | 'telefone' | 'email' | 'aleatoria';

export default function Pix() {
  const { client } = useAuth();
  const [type, setType] = useState<PixType>('cpf');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const valid =
    type === 'cpf'
      ? isValidCPF(key)
      : type === 'telefone'
        ? isValidPhoneBR(key)
        : type === 'email'
          ? /\S+@\S+\.\S+/.test(key)
          : /^[0-9a-f-]{32,36}$/i.test(key.trim());

  const normalized = () =>
    type === 'cpf'
      ? key.replace(/\D/g, '')
      : type === 'telefone'
        ? (toE164BR(key) ?? key)
        : key.trim().toLowerCase();

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('add_pix_key', { p_type: type, p_key: normalized() });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    router.back();
  };

  return (
    <AuthLayout
      onBack={() => router.back()}
      step="Etapa 4 de 5"
      top={<StepProgress total={5} current={4} />}
      title="Chave Pix"
      subtitle="Seus ganhos caem nesta chave. Ela precisa estar no seu CPF."
      footer={
        <>
          <FormError message={error} />
          <Button label="Salvar chave" onPress={submit} disabled={!valid} loading={busy} />
        </>
      }
    >
      <Segmented
        accessibilityLabel="Tipo de chave"
        value={type}
        onChange={(t) => {
          setType(t);
          setKey('');
        }}
        options={[
          { value: 'cpf', label: 'CPF' },
          { value: 'telefone', label: 'Celular' },
          { value: 'email', label: 'E-mail' },
          { value: 'aleatoria', label: 'Aleatória' },
        ]}
      />
      <Input
        label="Chave"
        value={key}
        onChangeText={(t) =>
          setKey(type === 'cpf' ? maskCPFInput(t) : type === 'telefone' ? maskPhoneInput(t) : t)
        }
        keyboardType={
          type === 'cpf' || type === 'telefone'
            ? 'number-pad'
            : type === 'email'
              ? 'email-address'
              : 'default'
        }
        autoCapitalize="none"
        helper="Guardamos a chave criptografada. No app aparece só parte dela."
      />
    </AuthLayout>
  );
}
