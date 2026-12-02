import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LogoSymbol } from '@/components/ui/logo';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar' };

/** D · Painel admin · acesso da equipe */
export default function LoginPage() {
  return (
    <div className="grid min-h-screen place-items-center bg-bg p-6">
      <div className="grid w-full max-w-[900px] overflow-hidden rounded-2xl bg-surface md:grid-cols-2">
        <section className="hidden flex-col justify-between bg-graphite p-10 text-white md:flex">
          <div className="flex items-center gap-2">
            <LogoSymbol size={26} on="escuro" />
            <span className="font-display text-lg tracking-tighter">
              <span className="font-extrabold">moto</span>freela
            </span>
            <span className="rounded-md bg-lime px-2 py-0.5 text-caption font-semibold text-graphite">
              Admin
            </span>
          </div>
          <div>
            <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight">
              Conectando pessoas.
              <br />
              Movimentando cidades.
            </h1>
            <p className="mt-3 text-sm text-white/60">Acesso restrito à equipe MotoFreela.</p>
          </div>
          <p className="text-caption text-white/40">Painel MotoFreela · v1.0</p>
        </section>
        <section className="flex flex-col justify-center p-8 md:p-12">
          <Suspense>
            <LoginForm />
          </Suspense>
        </section>
      </div>
    </div>
  );
}
