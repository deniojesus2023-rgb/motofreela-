'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import {
  CalendarClock,
  FileText,
  LayoutGrid,
  ListChecks,
  LogOut,
  Send,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useCompany } from '@/lib/company';
import { Logo } from '@/components/ui/logo';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Só o administrador da empresa vê. */
  adminOnly?: boolean;
}

const NAV: NavItem[] = [
  { href: '/', label: 'Início', icon: LayoutGrid },
  { href: '/pedir', label: 'Pedir entrega', icon: Send },
  { href: '/entregas', label: 'Entregas', icon: ListChecks },
  { href: '/agendadas', label: 'Agendadas', icon: CalendarClock },
  { href: '/equipe', label: 'Equipe', icon: Users, adminOnly: true },
  { href: '/faturas', label: 'Faturas', icon: FileText, adminOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { client, profile } = useAuth();
  const { companies, current, select } = useCompany();
  const name = profile?.full_name || 'Colaborador';
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const signOut = async () => {
    await client.auth.signOut();
    router.replace('/login');
  };
  const items = NAV.filter((n) => !n.adminOnly || current?.role === 'admin');
  return (
    <aside className="flex shrink-0 print:hidden flex-col gap-4 border-b border-hairline bg-surface px-4 py-4 lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:gap-5 lg:border-b-0 lg:border-r lg:py-6">
      <div className="flex items-center justify-between px-2">
        <Logo size={19} />
        <span className="rounded-md bg-graphite px-2 py-0.5 text-caption font-semibold text-lime">
          Empresas
        </span>
      </div>

      {companies && companies.length > 1 ? (
        <label className="flex flex-col gap-1 px-1">
          <span className="text-caption font-semibold text-fg-secondary">Empresa</span>
          <select
            value={current?.id ?? ''}
            onChange={(e) => select(e.target.value)}
            className="h-11 rounded-sm-plus border border-hairline bg-bg px-3 text-sm font-semibold"
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.trade_name}
              </option>
            ))}
          </select>
        </label>
      ) : current ? (
        <div className="rounded-sm-plus border border-hairline bg-bg px-3 py-2.5">
          <div className="text-sm font-semibold">{current.trade_name}</div>
          <div className="text-caption text-fg-secondary">
            {current.role === 'admin' ? 'Administrador' : 'Solicitante'}
          </div>
        </div>
      ) : null}

      <nav
        aria-label="Principal"
        className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {items.map(({ href, label, icon: Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
                active ? 'bg-lime font-semibold text-graphite' : 'text-fg hover:bg-fill',
              )}
            >
              <Icon className="size-[18px] shrink-0" strokeWidth={1.6} />
              <span className="whitespace-nowrap">{label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="hidden items-center gap-3 border-t border-hairline px-2 pt-4 lg:flex">
        <span className="grid size-9 place-items-center rounded-full bg-lime-soft text-caption font-bold">
          {initials}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-sm font-semibold">{name}</div>
          <div className="text-caption text-fg-secondary">Painel da empresa</div>
        </div>
        <button
          type="button"
          onClick={signOut}
          aria-label="Sair"
          className="grid size-9 place-items-center rounded-xl text-fg-secondary hover:bg-fill"
        >
          <LogOut className="size-[18px]" strokeWidth={1.6} />
        </button>
      </div>
    </aside>
  );
}
