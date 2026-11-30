'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { signInWithEmail } from '@motofreela/db';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Fase = 'senha' | 'cadastrar-totp' | 'codigo';

export function LoginForm() {
  const { client } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [fase, setFase] = useState<Fase>('senha');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get('erro') === 'restrito' ? 'Esta conta não tem acesso ao painel.' : null,
  );

  /** Depois da senha: pede o segundo fator (ou o cadastro dele, no primeiro acesso). */
  const nextFactor = async () => {
    const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal?.currentLevel === 'aal2') return router.replace('/');
    const { data: factors } = await client.auth.mfa.listFactors();
    const verified = factors?.totp.find((f) => f.status === 'verified');
    if (verified) {
      setFactorId(verified.id);
      setFase('codigo');
      return;
    }
    // Remove tentativas de cadastro não concluídas antes de criar uma nova.
    for (const f of factors?.all ?? []) {
      if (f.status !== 'verified') await client.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error: e } = await client.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Painel MotoFreela ${Date.now()}`,
    });
    if (e || !data) throw new Error('Não foi possível preparar o autenticador.');
    setFactorId(data.id);
    setQr(data.totp.qr_code);
    setSecret(data.totp.secret);
    setFase('cadastrar-totp');
  };

  // Sessão já aberta (ex.: recarregou a página no meio do login).
  useEffect(() => {
    client.auth.getSession().then(({ data }) => {
      if (data.session) void nextFactor().catch(() => undefined);
    });
  }, []);

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signInWithEmail(client, email, password);
      const { data: u } = await client.auth.getUser();
      // Admin enxerga todos os perfis: filtrar pelo próprio id.
      const { data: me } = await client
        .from('profiles')
        .select('role')
        .eq('id', u.user?.id ?? '')
        .maybeSingle();
      if (me?.role !== 'admin') {
        await client.auth.signOut();
        throw new Error('Esta conta não tem acesso ao painel.');
      }
      await nextFactor();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar.');
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const { error: err } = await client.auth.mfa.challengeAndVerify({ factorId, code });
    setBusy(false);
    if (err) {
      setError('Código incorreto ou expirado. Confira no app autenticador.');
      setCode('');
      return;
    }
    router.replace('/');
  };

  if (fase === 'senha') {
    return (
      <form onSubmit={submitPassword} className="flex flex-col gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight">Entrar no painel</h2>
          <p className="text-sm text-fg-secondary">Use seu e-mail corporativo.</p>
        </div>
        <Input
          label="E-mail"
          type="email"
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
        <Input
          label="Senha"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <p className="flex items-center gap-2 rounded-sm-plus bg-fill px-3 py-2.5 text-caption text-fg-tertiary">
          <ShieldCheck className="size-4 shrink-0" strokeWidth={1.6} />
          Depois da senha, pedimos o código do seu app autenticador.
        </p>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" size="lg" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </Button>
        <p className="text-caption text-fg-secondary">
          Esqueceu a senha?{' '}
          <span className="font-semibold text-fg underline">Fale com um administrador</span>
        </p>
      </form>
    );
  }

  return (
    <form onSubmit={submitCode} className="flex flex-col gap-4">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight">
          {fase === 'cadastrar-totp' ? 'Configure o autenticador' : 'Código de verificação'}
        </h2>
        <p className="text-sm text-fg-secondary">
          {fase === 'cadastrar-totp'
            ? 'Primeiro acesso: escaneie o QR code no Google Authenticator, 1Password ou similar e digite o código gerado.'
            : 'Digite o código de 6 dígitos do seu app autenticador.'}
        </p>
      </div>
      {fase === 'cadastrar-totp' && qr ? (
        <div className="flex items-center gap-4 rounded-lg bg-fill p-4">
          <img
            src={qr}
            alt="QR code do autenticador"
            width={148}
            height={148}
            className="rounded-md bg-white p-1"
          />
          <div className="min-w-0 text-caption text-fg-secondary">
            Não consegue escanear? Use a chave:
            <code className="mt-1 block break-all font-mono text-label text-fg">{secret}</code>
          </div>
        </div>
      ) : null}
      <Input
        label="Código"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        autoFocus
      />
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={busy || code.length !== 6}>
        {busy ? 'Conferindo…' : 'Confirmar'}
      </Button>
      <Button
        type="button"
        variant="ghost"
        onClick={async () => {
          await client.auth.signOut();
          setFase('senha');
          setCode('');
        }}
      >
        Voltar
      </Button>
    </form>
  );
}
