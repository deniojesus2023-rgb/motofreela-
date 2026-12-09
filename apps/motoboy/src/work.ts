import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { router, useFocusEffect, usePathname } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { playSound } from '@motofreela/ui/native';
import { formatBRL, haversineKm, toCents } from '@motofreela/core';
import {
  ORDER_SELECT,
  rpcMessage,
  SHIFT_SELECT,
  type OrderRow,
  type ShiftRow,
  channelName,
} from '@motofreela/db';
import { supabase } from './supabase';

/** Centro de Mateus Leme: posição usada quando o GPS não está disponível (web/teste). */
export const CITY_CENTER = { lat: -20.0019, lng: -44.4258 };
/** Só envia posições dentro da área atendida. */
const MAX_KM_FROM_CITY = 50;

export const ACTIVE_STATUSES = ['aceita', 'a_caminho_retirada', 'coletado', 'em_transito'] as const;

export interface Dashboard {
  hoje: number;
  semana: number;
  mes: number;
  saldo: number;
  entregas_hoje: number;
  /** Ofertas aceitas hoje. */
  aceitas_hoje?: number;
  ofertas_abertas: number;
  /** Minutos online hoje. */
  online_min?: number;
}

export type OfferRow = {
  id: string;
  response: 'aceita' | 'recusada' | 'expirada' | null;
  amount: number;
  distance_km: number | null;
  expires_at: string;
  created_at: string;
  order_id: string | null;
  order: OrderRow | null;
  shift_id: string | null;
  shift: ShiftRow | null;
};

const OFFER_SELECT = `id, response, amount, distance_km, expires_at, created_at, order_id, order:orders(${ORDER_SELECT}), shift_id, shift:shifts(${SHIFT_SELECT})`;

type LatLng = { lat: number; lng: number };

/**
 * No navegador, o GPS direto do aparelho, com a posição precisa e sem aproveitar posição
 * velha. (A versão web do expo-location não pede alta precisão, aceita posição antiga e,
 * em alguns celulares, perde as atualizações do acompanhamento.)
 */
function webGeo(): Geolocation | null {
  return Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.geolocation
    ? navigator.geolocation
    : null;
}
const HIGH: PositionOptions = { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 };

function webCurrent(): Promise<LatLng | null> {
  const geo = webGeo();
  if (!geo) return Promise.resolve(null);
  return new Promise((resolve) =>
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      HIGH,
    ),
  );
}

export async function currentPosition(): Promise<LatLng> {
  if (webGeo()) {
    const here = lastFix ?? (await webCurrent());
    if (here && haversineKm(here, CITY_CENTER) <= MAX_KM_FROM_CITY) return here;
    return {
      lat: CITY_CENTER.lat + (Math.random() - 0.5) * 0.01,
      lng: CITY_CENTER.lng + (Math.random() - 0.5) * 0.01,
    };
  }
  try {
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status === 'granted') {
      const p = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const here = { lat: p.coords.latitude, lng: p.coords.longitude };
      if (haversineKm(here, CITY_CENTER) <= MAX_KM_FROM_CITY) return here;
    }
  } catch {
    // Sem GPS: usa o centro da cidade.
  }
  // Pequena variação para não empilhar parceiros de teste no mesmo ponto.
  return {
    lat: CITY_CENTER.lat + (Math.random() - 0.5) * 0.01,
    lng: CITY_CENTER.lng + (Math.random() - 0.5) * 0.01,
  };
}

/** Status online do parceiro, com a posição enviada ao ficar online. */
export function useOnline() {
  const { profile, refreshProfile } = useAuth();
  const [online, setOnline] = useState(Boolean(profile?.couriers?.online));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => setOnline(Boolean(profile?.couriers?.online)), [profile?.couriers?.online]);

  const toggle = useCallback(async () => {
    if (!profile || busy) return;
    setBusy(true);
    setError(null);
    const next = !online;
    setOnline(next);
    const patch: { online: boolean; last_lat?: number; last_lng?: number } = { online: next };
    if (next) {
      const p = await currentPosition();
      patch.last_lat = p.lat;
      patch.last_lng = p.lng;
    }
    const { error: e } = await supabase.from('couriers').update(patch).eq('profile_id', profile.id);
    if (e) {
      setOnline(!next);
      setError(rpcMessage(e));
    } else {
      playSound('clique');
      await refreshProfile();
    }
    setBusy(false);
  }, [profile, online, busy, refreshProfile]);

  return { online, toggle, busy, error };
}

let lastFix: LatLng | null = null;

export type LiveStatus = 'buscando' | 'ok' | 'negado' | 'indisponivel';

/**
 * Posição do GPS ao vivo: o ponto do mapa anda junto e o mapa acompanha.
 * Mostra a posição real em qualquer lugar; só a enviada para receber pedidos
 * fica limitada à região da cidade.
 */
export function useLivePosition(enabled = true) {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(lastFix);
  const [status, setStatus] = useState<LiveStatus>(lastFix ? 'ok' : 'buscando');
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const onFix = (here: LatLng) => {
      if (haversineKm(here, CITY_CENTER) <= MAX_KM_FROM_CITY) lastFix = here;
      setPos(here);
      setStatus('ok');
    };
    const geo = webGeo();
    if (geo) {
      // Navegador: acompanha o GPS do aparelho direto.
      const id = geo.watchPosition(
        (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude }),
        (e) => setStatus(e.code === e.PERMISSION_DENIED ? 'negado' : 'indisponivel'),
        HIGH,
      );
      return () => geo.clearWatch(id);
    }
    let sub: Location.LocationSubscription | null = null;
    let stop = false;
    void (async () => {
      try {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (stop) return;
        if (perm.status !== 'granted') {
          setStatus('negado');
          return;
        }
        sub = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.BestForNavigation,
            distanceInterval: 3,
            timeInterval: 2000,
          },
          (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude }),
        );
        if (stop) sub.remove();
      } catch {
        if (!stop) setStatus('indisponivel');
      }
    })();
    return () => {
      stop = true;
      sub?.remove();
    };
  }, [enabled, tries]);
  return { pos, status, retry: () => setTries((n) => n + 1) };
}

/** Envia a posição a cada 10 s enquanto o parceiro está online. */
export function useLocationSender(online: boolean) {
  const { profile } = useAuth();
  useEffect(() => {
    if (!online || !profile) return;
    let stop = false;
    const send = async () => {
      // No navegador, só manda a posição que o GPS ao vivo já pegou (sem pedir de novo).
      const p = Platform.OS === 'web' ? lastFix : await currentPosition();
      if (!p) return;
      if (!stop)
        await supabase
          .from('couriers')
          .update({ last_lat: p.lat, last_lng: p.lng })
          .eq('profile_id', profile.id);
    };
    const t = setInterval(() => void send(), 10_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [online, profile]);
}

/** Ganhos e contadores (RPC courier_dashboard). */
export function useDashboard() {
  const [data, setData] = useState<Dashboard | null>(null);
  const reload = useCallback(async () => {
    const { data: d } = await supabase.rpc('courier_dashboard');
    setData((d as unknown as Dashboard) ?? null);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { data, reload };
}

/** Ofertas abertas para o parceiro, em tempo real. */
export function useOffers() {
  const { profile } = useAuth();
  const [offers, setOffers] = useState<OfferRow[] | null>(null);
  const reload = useCallback(async () => {
    if (!profile) return;
    await supabase.rpc('expire_offers');
    const { data } = await supabase
      .from('order_offers')
      .select(OFFER_SELECT)
      .eq('courier_id', profile.id)
      .is('response', null)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });
    setOffers((data as unknown as OfferRow[]) ?? []);
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  useEffect(() => {
    if (!profile) return;
    const ch = supabase
      .channel(channelName(`offers-${profile.id}`))
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'order_offers',
          filter: `courier_id=eq.${profile.id}`,
        },
        () => void reload(),
      )
      .subscribe();
    // Remove da lista as que venceram enquanto a tela está aberta.
    const t = setInterval(
      () => setOffers((l) => l?.filter((o) => new Date(o.expires_at).getTime() > Date.now()) ?? l),
      1000,
    );
    return () => {
      clearInterval(t);
      void supabase.removeChannel(ch);
    };
  }, [profile, reload]);

  const respond = useCallback(
    async (offerId: string, accept: boolean) => {
      const { error } = await supabase.rpc('respond_offer', {
        p_offer_id: offerId,
        p_accept: accept,
      });
      await reload();
      if (error) throw new Error(rpcMessage(error));
    },
    [reload],
  );

  return { offers, reload, respond };
}

/**
 * Abre a tela cheia quando chega uma oferta nova (enquanto o app está aberto).
 * No Início e na entrega em andamento a oferta aparece na própria tela.
 */
export function useIncomingOffers(enabled: boolean) {
  const { profile } = useAuth();
  const shown = useRef(new Set<string>());
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => {
    if (!enabled || !profile) return;
    const ch = supabase
      .channel(channelName(`incoming-${profile.id}`))
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'order_offers',
          filter: `courier_id=eq.${profile.id}`,
        },
        (p) => {
          const id = (p.new as { id: string }).id;
          if (shown.current.has(id)) return;
          shown.current.add(id);
          const here = pathRef.current;
          if (here === '/' || here.startsWith('/entrega/')) return;
          router.push({ pathname: '/oferta/[id]', params: { id } });
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [enabled, profile]);
}

/** Entregas em andamento: a atual (a mais antiga) e a próxima da fila, se houver. */
export async function fetchActiveOrders(courierId: string): Promise<OrderRow[]> {
  const { data } = await supabase
    .from('orders')
    .select(ORDER_SELECT)
    .eq('courier_id', courierId)
    .in('status', [...ACTIVE_STATUSES])
    .order('accepted_at', { ascending: true })
    .limit(2);
  return (data as unknown as OrderRow[] | null) ?? [];
}

/** Entrega em andamento do parceiro, se houver (e a próxima da fila). */
export function useActiveOrder() {
  const { profile } = useAuth();
  const [order, setOrder] = useState<OrderRow | null | undefined>(undefined);
  const [next, setNext] = useState<OrderRow | null>(null);
  const reload = useCallback(async () => {
    if (!profile) return;
    const list = await fetchActiveOrders(profile.id);
    setOrder(list[0] ?? null);
    setNext(list[1] ?? null);
  }, [profile]);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { order, next, reload };
}

export interface DemandSpot {
  lat: number;
  lng: number;
  label: string;
}

/** Áreas com mais pedidos na última hora (atualiza a cada 2 min com o Início aberto). */
export function useDemandZones(enabled: boolean) {
  const [zones, setZones] = useState<DemandSpot[]>([]);
  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        setZones([]);
        return;
      }
      const load = () =>
        void supabase.rpc('demand_zones').then(({ data }) =>
          setZones(
            (data ?? []).map((z) => ({
              lat: Number(z.lat),
              lng: Number(z.lng),
              label: z.pedidos >= 5 ? 'Muitos pedidos' : 'Movimento',
              strong: z.pedidos >= 5,
            })),
          ),
        );
      load();
      const id = setInterval(load, 120_000);
      return () => clearInterval(id);
    }, [enabled]),
  );
  return zones;
}

export async function fetchOffer(id: string): Promise<OfferRow | null> {
  const { data } = await supabase
    .from('order_offers')
    .select(OFFER_SELECT)
    .eq('id', id)
    .maybeSingle();
  return (data as unknown as OfferRow) ?? null;
}

export const firstName = (n?: string | null) => (n ?? '').trim().split(/\s+/)[0] ?? '';
export const initials = (n?: string | null) =>
  (n ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

/** Valor em reais (numeric do banco) formatado como R$. */
export const brl = (v: number | string | null | undefined) => formatBRL(toCents(Number(v ?? 0)));

export interface NextShift {
  id: string;
  date: string;
  start_time: string;
  end_time: string;
  amount: number;
  quem: string;
  endereco: string;
  lat: number;
  lng: number;
  starts_at: string;
}

/** Próximo turno confirmado (Início). */
export function useNextShift() {
  const [next, setNext] = useState<NextShift | null>(null);
  useFocusEffect(
    useCallback(() => {
      void supabase
        .rpc('courier_next_shift')
        .then(({ data }) => setNext((data as unknown as NextShift) ?? null));
    }, []),
  );
  return next;
}

/** "Começa em 2h 10min" / "Em andamento". */
export function startsIn(iso: string) {
  const min = Math.round((new Date(iso).getTime() - Date.now()) / 60000);
  if (min <= 0) return 'Em andamento';
  const d = Math.floor(min / 1440);
  if (d >= 1) return `Começa em ${d} ${d === 1 ? 'dia' : 'dias'}`;
  const h = Math.floor(min / 60);
  return `Começa em ${h ? `${h}h ` : ''}${min % 60}min`;
}

/** Data local (São Paulo) em YYYY-MM-DD, deslocada em dias. */
export function isoDay(offset = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    new Date(Date.now() + offset * 86_400_000),
  );
}

export function dayLabel(
  iso: string,
  opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', { ...opts, timeZone: 'UTC' })
    .format(new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)))
    .replace(/\./g, '');
}

/** Som para avisos que chegam com o app aberto (turno cancelado, cadastro, documento). */
export function useNotificationSounds() {
  const { profile } = useAuth();
  useEffect(() => {
    if (!profile) return;
    const ch = supabase
      .channel(channelName(`avisos-${profile.id}`))
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `profile_id=eq.${profile.id}`,
        },
        (p) => {
          const t = (p.new as { template: string }).template;
          if (t === 'cadastro_aprovado') playSound('sucesso');
          else if (t === 'cancelamento' || t === 'documento_recusado' || t.startsWith('cadastro_'))
            playSound('atencao');
        },
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [profile]);
}
