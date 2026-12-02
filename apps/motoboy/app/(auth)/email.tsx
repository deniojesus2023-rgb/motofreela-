import { useState } from 'react';
import { signInWithEmail } from '@motofreela/db';
import { AuthLayout, Button, FormError, Input } from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { goBack } from '../../src/nav';

/** Entrar com e-mail e senha (alternativa ao celular), para quem tem conta com e-mail. */
export default function Email() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ok = /\S+@\S+\.\S+/.test(email) && password.length >= 6;

  const submit = async () => {
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(supabase, email, password);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      onBack={() => goBack('/(auth)')}
      title="Entrar com e-mail"
      subtitle="Use o e-mail e a senha cadastrados na sua conta."
      footer={<Button label="Entrar" onPress={submit} disabled={!ok} loading={busy} />}
    >
      <Input
        label="E-mail"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
      />
      <Input
        label="Senha"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="password"
        onSubmitEditing={submit}
      />
      <FormError message={error} />
    </AuthLayout>
  );
}
