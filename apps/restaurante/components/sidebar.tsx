'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth, useInboxContext } from '@motofreela/auth';
import {
  Bell,
  BookOpen,
  ImageIcon,
  LayoutGrid,
  LogOut,
  Receipt,
  Store,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ROLE_LABEL, useRestaurant } from '@/lib/restaurant';
import { Logo } from '@/components/ui/logo';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Só o dono vê. */
  ownerOnly?: boolean;
  /** Ainda não disponível nesta etapa. */
  soon?: boolean;
}

const NAV: NavItem[] = [
  { href: '/', label: 'Início', icon: LayoutGrid },
  { href: '/pedidos', label: 'Pedidos', icon: Receipt },
  { href: '/notificacoes', label: 'Notificações', icon: Bell },
  { href: '/cardapio', label: 'Cardápio', icon: BookOpen },
  { href: '/loja', label: 'Perfil da loja', icon: Store },
  { href: '/banners', label: 'Banners', icon: ImageIcon },
  { href: '/equipe', label: 'Equipe', icon: Users, ownerOnly: true },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { client, profile } = useAuth();
  const { restaurants, current, select } = useRestaurant();
  const { unread } = useInboxContext();
  const name = profile?.full_name || 'Equipe da loja';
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
  const items = NAV.filter((n) => !n.ownerOnly || current?.role === 'dono');
  return (
    <aside className="flex shrink-0 print:hidden flex-col gap-4 border-b border-hairline bg-surface px-4 py-4 lg:sticky lg:top-0 lg:h-screen lg:w-[248px] lg:gap-5 lg:border-b-0 lg:border-r lg:py-6">
      <div className="flex items-center justify-between px-2">
        <Logo size={19} />
        <span className="rounded-md bg-graphite px-2 py-0.5 text-caption font-semibold text-lime">
          Restaurante
        </span>
      </div>

      {restaurants && restaurants.length > 1 ? (
        <label className="flex flex-col gap-1 px-1">
          <span className="text-caption font-semibold text-fg-secondary">Loja</span>
          <select
            value={current?.id ?? ''}
            onChange={(e) => select(e.target.value)}
            className="h-11 rounded-sm-plus border border-hairline bg-bg px-3 text-sm font-semibold"
          >
            {restaurants.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      ) : current ? (
        <div className="rounded-sm-plus border border-hairline bg-bg px-3 py-2.5">
          <div className="text-sm font-semibold">{current.name}</div>
          <div className="text-caption text-fg-secondary">{ROLE_LABEL[current.role]}</div>
        </div>
      ) : null}

      <nav
        aria-label="Principal"
        className="-mx-1 flex gap-1 overflow-x-auto px-1 lg:mx-0 lg:flex-1 lg:flex-col lg:overflow-visible lg:px-0"
      >
        {items.map(({ href, label, icon: Icon, soon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          if (soon)
            return (
              <span
                key={href}
                aria-disabled
                title="Os pedidos entram na próxima etapa"
                className="flex min-h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm font-medium text-fg-tertiary"
              >
                <Icon className="size-[18px] shrink-0" strokeWidth={1.6} />
                <span className="whitespace-nowrap">{label}</span>
                <span className="rounded-md bg-fill px-1.5 text-caption font-semibold">
                  em breve
                </span>
              </span>
            );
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
              {href === '/notificacoes' && unread ? (
                <span
                  aria-label={`${unread} não lida${unread > 1 ? 's' : ''}`}
                  className="ml-auto grid min-w-5 place-items-center rounded-full bg-graphite px-1.5 text-caption font-bold text-lime"
                >
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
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
          <div className="text-caption text-fg-secondary">Painel do restaurante</div>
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
