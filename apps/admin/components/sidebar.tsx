'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@motofreela/auth';
import { ADMIN_ROLE_LABEL } from '@/lib/supabase';
import {
  Bike,
  Building2,
  FileText,
  GalleryHorizontal,
  Gift,
  Megaphone,
  Award,
  UtensilsCrossed,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  MapPin,
  Settings,
  SlidersHorizontal,
  Star,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/ui/logo';

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Rotas que ainda não existem ficam desabilitadas até a Etapa 9. */
  ready?: boolean;
}

const NAV: NavItem[] = [
  { href: '/', label: 'Visão geral', icon: LayoutGrid, ready: true },
  { href: '/mapa', label: 'Mapa ao vivo', icon: MapPin, ready: true },
  { href: '/motoboys', label: 'Motoboys', icon: Bike, ready: true },
  { href: '/clientes', label: 'Clientes e empresas', icon: Building2, ready: true },
  { href: '/financeiro', label: 'Financeiro', icon: Wallet, ready: true },
  { href: '/food', label: 'Food', icon: UtensilsCrossed, ready: true },
  { href: '/rewards', label: 'Rewards', icon: Award, ready: true },
  { href: '/indicacoes', label: 'Indicações', icon: Gift, ready: true },
  { href: '/campanhas', label: 'Campanhas', icon: Megaphone, ready: true },
  { href: '/banners', label: 'Banners do app', icon: GalleryHorizontal, ready: true },
  { href: '/precos', label: 'Preços e regras', icon: SlidersHorizontal, ready: true },
  { href: '/suporte', label: 'Suporte', icon: LifeBuoy, ready: true },
  { href: '/avaliacoes', label: 'Avaliações e denúncias', icon: Star, ready: true },
  { href: '/relatorios', label: 'Relatórios', icon: FileText, ready: true },
  { href: '/configuracoes', label: 'Configurações', icon: Settings, ready: true },
];

export function Sidebar() {
  const [cities, setCities] = useState<{ name: string; uf: string }[] | null>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { client, profile } = useAuth();
  useEffect(() => {
    void client
      .from('cities')
      .select('name, uf')
      .order('name')
      .then(({ data }) => setCities(data ?? []));
  }, [client]);
  const cityLabel = !cities
    ? '…'
    : cities.length === 1
      ? `${cities[0]!.name}, ${cities[0]!.uf}`
      : `${cities.length} cidades`;
  const name = profile?.full_name || 'Equipe MotoFreela';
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
  return (
    <aside className="sticky top-0 flex h-screen w-[248px] shrink-0 flex-col gap-5 border-r border-hairline bg-surface px-4 py-6">
      <div className="flex items-center justify-between px-2">
        <Logo size={19} />
        <span className="rounded-md bg-graphite px-2 py-0.5 text-caption font-semibold text-lime">
          Admin
        </span>
      </div>

      <div
        className="flex h-11 items-center gap-2.5 rounded-sm-plus border border-hairline bg-bg px-3 text-sm font-semibold"
        aria-label={`Cidades atendidas: ${cityLabel}`}
      >
        <MapPin className="size-[18px]" strokeWidth={1.6} />
        <span className="flex-1 truncate text-left">{cityLabel}</span>
      </div>

      <nav aria-label="Principal" className="flex flex-1 flex-col gap-1">
        {NAV.map(({ href, label, icon: Icon, ready }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
          const cls = cn(
            'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors',
            active ? 'bg-lime font-semibold text-graphite' : 'text-fg hover:bg-fill',
            !ready && 'cursor-not-allowed opacity-45 hover:bg-transparent',
          );
          const content = (
            <>
              <Icon className="size-[18px] shrink-0" strokeWidth={1.6} />
              <span className="flex-1">{label}</span>
            </>
          );
          return ready ? (
            <Link key={href} href={href} className={cls} aria-current={active ? 'page' : undefined}>
              {content}
            </Link>
          ) : (
            <span key={href} className={cls} aria-disabled title="Disponível na Etapa 9">
              {content}
            </span>
          );
        })}
      </nav>

      <div className="flex items-center gap-3 border-t border-hairline px-2 pt-4">
        <span className="grid size-9 place-items-center rounded-full bg-lime-soft text-caption font-bold">
          {initials}
        </span>
        <div className="flex-1 leading-tight">
          <div className="text-sm font-semibold">{name}</div>
          <div className="text-caption text-fg-secondary">
            {ADMIN_ROLE_LABEL[profile?.admin_role ?? ''] ?? 'Administrador'}
          </div>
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
