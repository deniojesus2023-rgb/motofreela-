'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { BookOpen, Check, Copy, Download, ExternalLink, Store } from 'lucide-react';
import { useAuth } from '@motofreela/auth';
import { rpcMessage } from '@motofreela/db';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, SectionLabel } from '@/components/ui/card';
import { Page, PageHeader, ErrorNote } from '@/components/page';
import { Skeleton } from '@/components/ui/feedback';
import { menuUrl, useCurrentRestaurant, useRestaurant } from '@/lib/restaurant';
import { photoUrl } from '@/lib/media';

interface Summary {
  items: number;
  unavailable: number;
  noPhoto: number;
  categories: number;
  is_open: boolean;
  status: string;
  hasAddress: boolean;
}

/** 21e (topo) · Início do painel: abrir/fechar, link do cardápio com QR e o que falta ajustar. */
export default function Inicio() {
  const { client } = useAuth();
  const r = useCurrentRestaurant();
  const { reload } = useRestaurant();
  const [s, setS] = useState<Summary | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = menuUrl(r.slug);

  const load = useCallback(async () => {
    const [items, cats, rest] = await Promise.all([
      client.from('menu_items').select('is_available, photo_path').eq('restaurant_id', r.id),
      client
        .from('menu_categories')
        .select('id', { count: 'exact', head: true })
        .eq('restaurant_id', r.id),
      client.from('restaurants').select('is_open, status, address_id').eq('id', r.id).single(),
    ]);
    const list = items.data ?? [];
    setS({
      items: list.length,
      unavailable: list.filter((i) => !i.is_available).length,
      noPhoto: list.filter((i) => !i.photo_path).length,
      categories: cats.count ?? 0,
      is_open: rest.data?.is_open ?? false,
      status: rest.data?.status ?? r.status,
      hasAddress: Boolean(rest.data?.address_id),
    });
  }, [client, r.id, r.status]);

  useEffect(() => {
    void load();
    void QRCode.toDataURL(url, {
      margin: 1,
      width: 480,
      color: { dark: '#131713', light: '#FFFFFF' },
    }).then(setQr);
  }, [load, url]);

  const toggleOpen = async () => {
    if (!s) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.rpc('restaurant_set_open', {
      p_restaurant: r.id,
      p_open: !s.is_open,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    await Promise.all([load(), reload()]);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Não foi possível copiar. Selecione o link e copie.');
    }
  };

  return (
    <Page>
      <PageHeader
        title={r.name}
        subtitle="Painel do restaurante"
        actions={r.is_demo ? <Badge tone="warning">Loja de demonstração</Badge> : undefined}
      />
      <ErrorNote message={error} />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card tone="ink" className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            {photoUrl(r.logo_path) ? (
              <img
                src={photoUrl(r.logo_path)!}
                alt=""
                className="size-12 rounded-[15px] object-cover"
              />
            ) : (
              <span className="grid size-12 place-items-center rounded-[15px] bg-lime text-graphite">
                <Store className="size-6" strokeWidth={1.6} />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-sm text-white/60">Sua loja agora</div>
              {s ? (
                <div className="font-display text-2xl font-bold">
                  {s.is_open ? 'Aberta para pedidos' : 'Fechada'}
                </div>
              ) : (
                <Skeleton className="h-7 w-40 bg-white/10" />
              )}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={s?.is_open ?? false}
              aria-label="Loja aberta"
              disabled={!s || busy}
              onClick={() => void toggleOpen()}
              className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${s?.is_open ? 'bg-lime' : 'bg-white/20'}`}
            >
              <span
                className={`absolute top-1 size-6 rounded-full transition-all ${s?.is_open ? 'left-7 bg-graphite' : 'left-1 bg-white'}`}
              />
            </button>
          </div>
          <p className="text-sm text-white/60">
            Fechada, a loja continua aparecendo no app, mas não recebe pedidos. Abra quando a
            cozinha estiver pronta.
          </p>
          {s && s.status !== 'ativo' ? (
            <p className="rounded-xl bg-white/10 px-3 py-2 text-sm">
              {s.status === 'rascunho'
                ? 'Sua loja ainda está em revisão pela equipe MotoFreela e não aparece para os clientes.'
                : s.status === 'pausado'
                  ? 'Sua loja foi pausada pela equipe MotoFreela. Fale com o suporte.'
                  : 'Sua loja está bloqueada. Fale com o suporte.'}
            </p>
          ) : null}
        </Card>

        <Card className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Cardápio online</span>
            <Badge tone={s?.status === 'ativo' ? 'success' : 'neutral'}>
              {s?.status === 'ativo' ? 'Publicado' : 'Não publicado'}
            </Badge>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-fill px-3 py-2.5">
            <span className="min-w-0 flex-1 truncate font-mono text-[13px]">
              {url.replace('https://', '')}
            </span>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void copy()}
              aria-label="Copiar link do cardápio"
            >
              {copied ? <Check /> : <Copy />} {copied ? 'Copiado' : 'Copiar'}
            </Button>
          </div>
          <div className="flex items-center gap-4">
            {qr ? (
              <img
                src={qr}
                alt={`QR Code do cardápio de ${r.name}`}
                className="size-28 rounded-xl border border-hairline"
              />
            ) : (
              <Skeleton className="size-28" />
            )}
            <div className="flex flex-col gap-2 text-sm text-fg-secondary">
              <span>Imprima o QR Code para o balcão, as mesas ou a embalagem.</span>
              <div className="flex flex-wrap gap-2">
                {qr ? (
                  <Button asChild size="sm" variant="secondary">
                    <a href={qr} download={`cardapio-${r.slug}.png`}>
                      <Download /> Baixar QR
                    </a>
                  </Button>
                ) : null}
                <Button asChild size="sm" variant="ghost">
                  <a href={url} target="_blank" rel="noreferrer">
                    <ExternalLink /> Abrir
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>

      <SectionLabel>Seu cardápio</SectionLabel>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['Produtos', s?.items],
          ['Categorias', s?.categories],
          ['Esgotados agora', s?.unavailable],
          ['Sem foto', s?.noPhoto],
        ].map(([label, value]) => (
          <Card key={String(label)} className="flex flex-col gap-1">
            <span className="text-sm text-fg-secondary">{label}</span>
            {value === undefined ? (
              <Skeleton className="h-8 w-12" />
            ) : (
              <span className="font-display text-[28px] font-bold">{String(value)}</span>
            )}
          </Card>
        ))}
      </div>
      {s && (s.noPhoto > 0 || !s.hasAddress) ? (
        <Card className="flex flex-wrap items-center gap-3">
          <span className="min-w-0 flex-1 text-sm">
            {!s.hasAddress
              ? 'Cadastre o endereço da loja: é de lá que o motoboy retira os pedidos.'
              : `${s.noPhoto} produto${s.noPhoto === 1 ? '' : 's'} sem foto. Produto com foto vende mais.`}
          </span>
          <Button asChild variant="dark">
            <Link href={!s.hasAddress ? '/loja/' : '/cardapio/'}>
              <BookOpen /> {!s.hasAddress ? 'Completar perfil' : 'Abrir cardápio'}
            </Link>
          </Button>
        </Card>
      ) : null}
    </Page>
  );
}
