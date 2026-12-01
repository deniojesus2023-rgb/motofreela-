'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import { isValidPhoneBR, maskPhoneInput } from '@motofreela/core';
import { sendCode, signInWithEmail, verifyCode } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';

type Modo = 'celular' | 'email';

export function LoginForm() {
  const { client, status } = useAuth();
  const router = useRouter();
  const [modo, setModo] = useState<Modo>('celular');
  const [phone, setPhone] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Já entrou: vai direto para o painel.
  useEffect(() => {
    if (status === 'logado') router.replace('/');
  }, [status, router]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  const submitPhone = (e: FormEvent) => {
    e.preventDefault();
    if (!isValidPhoneBR(phone, { mobileOnly: true })) {
      setError('Confira o número: celular com DDD.');
      return;
    }
    void run(async () => {
      const r = await sendCode(client, phone);
      setDevCode(r.devCode ?? null);
      setSent(true);
      setCode('');
    });
  };

  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    if (code.length !== 6) return;
    void run(async () => {
      await verifyCode(client, phone, code, 'empresa_membro');
    });
  };

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    void run(() => signInWithEmail(client, email, password));
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-[28px] font-bold tracking-tight">Entrar no painel</h2>
        <p className="text-sm text-fg-secondary">Use a mesma conta do app MotoFreela.</p>
      </div>

      <Segmented<Modo>
        label="Como entrar"
        value={modo}
        onChange={(m) => {
          setModo(m);
          setError(null);
        }}
        options={[
          { value: 'celular', label: 'Celular' },
          { value: 'email', label: 'E-mail e senha' },
        ]}
      />

      {modo === 'celular' && !sent ? (
        <form onSubmit={submitPhone} className="flex flex-col gap-4">
          <Input
            label="Celular com DDD"
            value={phone}
            onChange={(e) => setPhone(maskPhoneInput(e.target.value))}
            placeholder="(00) 00000-0000"
            inputMode="tel"
            autoComplete="tel-national"
            autoFocus
          />
          <Button type="submit" size="lg" disabled={busy || phone.replace(/\D/g, '').length < 10}>
            {busy ? 'Enviando…' : 'Receber código por SMS'}
          </Button>
        </form>
      ) : null}

      {modo === 'celular' && sent ? (
        <form onSubmit={submitCode} className="flex flex-col gap-4">
          <p className="text-sm text-fg-secondary">
            Enviamos um código para <strong className="text-fg">{phone}</strong>.{' '}
            <button
              type="button"
              className="font-semibold text-fg underline"
              onClick={() => setSent(false)}
            >
              Alterar
            </button>
          </p>
          {devCode ? (
            <p className="flex items-center justify-between rounded-md border border-hairline bg-surface px-4 py-3 text-sm text-fg-secondary">
              Código de teste (SMS ainda desligado)
              <strong className="font-mono text-lg tracking-[0.3em] text-fg">{devCode}</strong>
            </p>
          ) : null}
          <Input
            label="Código de 6 números"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            inputMode="numeric"
            autoComplete="one-time-code"
            autoFocus
            className="tracking-[0.4em]"
          />
          <Button type="submit" size="lg" disabled={busy || code.length !== 6}>
            {busy ? 'Conferindo…' : 'Entrar'}
          </Button>
        </form>
      ) : null}

      {modo === 'email' ? (
        <form onSubmit={submitEmail} className="flex flex-col gap-4">
          <Input
            label="E-mail"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            autoFocus
          />
          <Input
            label="Senha"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
          />
          <Button type="submit" size="lg" disabled={busy || !email || password.length < 6}>
            {busy ? 'Entrando…' : 'Entrar'}
          </Button>
        </form>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-xl bg-danger-bg px-4 py-3 text-sm text-danger-fg">
          {error}
        </p>
      ) : null}

      <p className="text-caption text-fg-secondary">
        Ainda não tem cadastro? Crie a conta da empresa no app MotoFreela (Criar conta → Empresa).
      </p>
    </div>
  );
}
