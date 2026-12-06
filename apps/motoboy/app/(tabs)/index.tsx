import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { formatPoint } from '@motofreela/db';
import { palette } from '@motofreela/ui';
import { PARTNER_THEME } from '@motofreela/ui/maps';
import { FormError, Icon, PartnerMap, Text, useTheme } from '@motofreela/ui/native';
import { HomeHeader } from '../../src/HomeHeader';
import { OnlineRing } from '../../src/OnlineRing';
import { supabase } from '../../src/supabase';
import {
  brl,
  CITY_CENTER,
  dayLabel,
  initials,
  startsIn,
  useActiveOrder,
  useDashboard,
  useNextShift,
  useOffers,
  useOnline,
} from '../../src/work';

const STEP_LABEL: Record<string, string> = {
  aceita: 'Siga para a retirada',
  a_caminho_retirada: 'A caminho da retirada',
  coletado: 'Coletado · leve ao destino',
  em_transito: 'Em trânsito · peça o código',
};

/** Altura da barra 41 (76 + área do indicador de início). */
const barHeight = (bottomInset: number) => 76 + Math.max(bottomInset, 34);

/** 41a/41b · Início do parceiro: mapa em tela cheia com os controles por cima. */
export default function Inicio() {
  const { profile } = useAuth();
  const { scheme } = useTheme();
  const variant = scheme === 'dark' ? 'dark' : 'light';
  const t = PARTNER_THEME[variant];
  const insets = useSafeAreaInsets();
  const { online, toggle, busy, error } = useOnline();
  const { data, reload } = useDashboard();
  const { offers } = useOffers();
  const { order } = useActiveOrder();
  const next = useNextShift();
  const { unread } = useInboxContext();
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [recenter, setRecenter] = useState(0);

  const loadMe = useCallback(() => {
    if (!profile) return;
    void supabase
      .from('couriers')
      .select('last_lat, last_lng')
      .eq('profile_id', profile.id)
      .maybeSingle()
      .then(({ data: c }) =>
        setMe(
          c?.last_lat != null && c?.last_lng != null
            ? { lat: Number(c.last_lat), lng: Number(c.last_lng) }
            : CITY_CENTER,
        ),
      );
  }, [profile]);
  useFocusEffect(
    useCallback(() => {
      loadMe();
      // Tempo online e ganhos andam enquanto a tela está aberta.
      const id = setInterval(() => void reload(), 60_000);
      return () => clearInterval(id);
    }, [loadMe, reload]),
  );
  useEffect(() => {
    void reload();
    loadMe();
  }, [online, offers?.length, reload, loadMe]);

  const nearby = (offers ?? [])
    .map((o) => o.order?.pickup)
    .filter((p): p is NonNullable<typeof p> => p?.lat != null && p?.lng != null)
    .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));

  const bar = barHeight(insets.bottom);
  const floating = [
    styles.floating,
    { backgroundColor: t.card, borderColor: t.border },
    Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
  ];

  return (
    <View style={[styles.flex, { backgroundColor: t.map.terrain }]}>
      <StatusBar style={variant === 'dark' ? 'light' : 'dark'} />
      <PartnerMap variant={variant} me={me} offers={nearby} recenter={recenter} />

      <View style={[styles.top, { paddingTop: insets.top + 4 }]} pointerEvents="box-none">
        <HomeHeader
          initials={initials(profile?.full_name)}
          earnings={brl(data?.hoje ?? 0)}
          deliveries={data?.entregas_hoje ?? 0}
          onlineMin={data?.online_min ?? 0}
          unread={Boolean(unread)}
          onBell={() => router.push('/notificacoes')}
        />
        {online ? (
          <View
            testID="procurando-ofertas"
            style={[
              styles.searching,
              { backgroundColor: t.card, borderColor: t.border },
              Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
            ]}
          >
            <View style={[styles.pulse, Platform.OS === 'web' ? pulseWeb : null]} />
            <Text style={[styles.searchingText, { color: t.text }]}>Procurando ofertas perto</Text>
          </View>
        ) : null}
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Centralizar no meu local"
        onPress={() => {
          loadMe();
          setRecenter((n) => n + 1);
        }}
        style={[
          styles.recenter,
          { top: insets.top + 144, backgroundColor: t.card, borderColor: t.border },
          Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
        ]}
      >
        <Icon name="LocateFixed" size={22} strokeWidth={1.8} color={t.text} />
      </Pressable>

      <View style={[styles.bottom, { bottom: bar + 52 }]} pointerEvents="box-none">
        {order ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir entrega em andamento"
            onPress={() => router.push({ pathname: '/entrega/[id]', params: { id: order.id } })}
            style={floating}
          >
            <View style={[styles.badge, { backgroundColor: palette.lime }]}>
              <Icon name="Navigation" size={18} color={palette.graphite} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: t.text }]} numberOfLines={1}>
                {STEP_LABEL[order.status] ?? 'Entrega em andamento'}
              </Text>
              <Text style={[styles.cardSub, { color: t.secondary }]} numberOfLines={1}>
                {formatPoint(
                  order.status === 'coletado' || order.status === 'em_transito'
                    ? order.dropoff
                    : order.pickup,
                )}{' '}
                · {brl(order.courier_amount)}
              </Text>
            </View>
            <Icon name="ChevronRight" size={18} color={t.secondary} />
          </Pressable>
        ) : next ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver próximo turno na agenda"
            onPress={() => router.push('/(tabs)/agenda')}
            style={floating}
          >
            <View style={[styles.badge, { backgroundColor: t.bell }]}>
              <Icon name="CalendarDays" size={18} color={t.text} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: t.text }]} numberOfLines={1}>
                Turno · {next.quem} · {brl(next.amount)}
              </Text>
              <Text style={[styles.cardSub, { color: t.secondary }]} numberOfLines={1}>
                {dayLabel(next.date)} · {startsIn(next.starts_at)}
              </Text>
            </View>
            <Icon name="ChevronRight" size={18} color={t.secondary} />
          </Pressable>
        ) : null}
        <FormError message={error} />
        {profile?.couriers?.docs_pending ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Documentação pendente. Toque para enviar a foto"
            onPress={() => router.push('/documentacao')}
            style={[floating, styles.docs]}
          >
            <View style={[styles.badge, { backgroundColor: palette.warning }]}>
              <Icon name="TriangleAlert" size={18} color={palette.graphite} />
            </View>
            <View style={styles.flex}>
              <Text style={[styles.cardTitle, { color: t.text }]} numberOfLines={1}>
                Falta um documento para ficar online
              </Text>
              <Text style={[styles.cardSub, { color: t.secondary }]} numberOfLines={1}>
                Toque para enviar a foto
              </Text>
            </View>
            <Icon name="ChevronRight" size={18} color={t.secondary} />
          </Pressable>
        ) : (
          <OnlineRing
            online={online}
            busy={busy}
            earnings={Number(data?.hoje ?? 0)}
            onToggle={() => void toggle()}
          />
        )}
      </View>
    </View>
  );
}

const pulseWeb = {
  boxShadow: '0 0 8px rgba(203,250,56,.9)',
  animationKeyframes: [
    {
      '0%': { opacity: 1, transform: 'scale(1)' },
      '50%': { opacity: 0.45, transform: 'scale(.75)' },
      '100%': { opacity: 1, transform: 'scale(1)' },
    },
  ],
  animationDuration: '1.6s',
  animationIterationCount: 'infinite',
} as object;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { position: 'absolute', left: 12, right: 12, top: 0, gap: 24 },
  searching: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 36,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
  },
  pulse: { width: 9, height: 9, borderRadius: 999, backgroundColor: palette.lime },
  searchingText: { fontSize: 14, fontFamily: 'Inter_500Medium' },
  recenter: {
    position: 'absolute',
    right: 14,
    width: 44,
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottom: { position: 'absolute', left: 20, right: 20, gap: 10 },
  floating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
  },
  docs: { minHeight: 76, borderRadius: 999 },
  badge: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontSize: 14, fontFamily: 'Inter_600SemiBold' },
  cardSub: { fontSize: 12, marginTop: 2 },
});
