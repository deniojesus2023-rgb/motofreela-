import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { LogoSymbol } from '@/components/ui/logo';
import { LoginForm } from './login-form';

export const metadata: Metadata = { title: 'Entrar' };

/** Painel do restaurante · acesso */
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
              Restaurante
            </span>
          </div>
          <div>
            <h1 className="font-display text-[34px] font-bold leading-tight tracking-tight">
              Seu cardápio e seus pedidos,
              <br />
              num só lugar.
            </h1>
            <p className="mt-3 text-sm text-white/60">
              Atualize produtos e preços, receba pedidos e acompanhe o motoboy até o cliente.
            </p>
          </div>
          <p className="text-caption text-white/40">MotoFreela Food</p>
        </section>
        <section className="flex flex-col justify-center p-8 md:p-12">
          <Suspense>
            <LoginForm />
          </Suspense>
          <p className="mt-6 text-caption text-fg-tertiary">
            Ao entrar, você concorda com os{' '}
            <Link href="/legal/termos-loja/" className="underline">
              Termos para Lojas
            </Link>{' '}
            e a{' '}
            <Link href="/legal/privacidade/" className="underline">
              Política de Privacidade
            </Link>
            .
          </p>
        </section>
      </div>
    </div>
  );
}
