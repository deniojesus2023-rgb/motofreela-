import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Modal as RNModal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
  type ScrollView,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import { PARTNER_THEME } from '@motofreela/ui/maps';
import {
  FormError,
  Icon,
  LogoSymbol,
  Modal,
  BOTTOM_TAB_BAR_CLEARANCE,
  PartnerMap,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { EarningsBlock, NewsBlock, PromoBlock, useHidden } from '../../src/HomePanel';
import { onlineTime } from '../../src/HomeHeader';
import { useCampaigns, type Campaign } from '../../src/campaigns';
import { InlineOffer } from '../../src/InlineOffer';
import { setTabBarHidden } from '../../src/tabs';
import {
  brl,
  CITY_CENTER,
  useActiveOrder,
  useDashboard,
  useDemandZones,
  useLivePosition,
  useOffers,
  useOnline,
} from '../../src/work';

const MAP_H = 330;
const BONUS_NAME: Record<string, string> = {
  chuva: 'Bônus de chuva',
  horario: 'Bônus de horário de pico',
  demanda: 'Bônus de alta demanda',
};

/** Quando o bônus que está valendo agora acaba (fim do horário de pico ou da campanha). */
function bonusEnd(c: Campaign, now: Date): Date | null {
  if (c.bonus_now === 'horario') {
    const tz = 'America/Sao_Paulo';
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday'));
    const hm = `${get('hour')}:${get('minute')}`;
    const slot = c.config.triggers?.schedule?.find(
      (s) => s.days.includes(dow) && s.start <= hm && hm < s.end,
    );
    if (slot) {
      const [h, m] = slot.end.split(':').map(Number);
      const [ch, cm] = hm.split(':').map(Number);
      return new Date(
        now.getTime() + ((h! - ch!) * 60 + (m! - cm!)) * 60_000 - now.getSeconds() * 1000,
      );
    }
  }
  if (c.ends_at && new Date(c.ends_at).getTime() - now.getTime() < 86_400_000)
    return new Date(c.ends_at);
  return null;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const native = Platform.OS !== 'web';

/** A1 · Selo do bônus que está valendo, com o tempo que falta. */
function BonusChip({ c, top, bg, fg }: { c: Campaign; top: number; bg: string; fg: string }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const end = bonusEnd(c, now);
  const name = BONUS_NAME[c.bonus_now ?? ''] ?? 'Bônus';
  return (
    <View
      pointerEvents="none"
      testID="inicio-bonus"
      accessibilityLabel={`${name}, mais ${brl(c.config.amount ?? 0)} por entrega`}
      style={[
        styles.bonus,
        { top, backgroundColor: bg },
        Platform.OS === 'web' ? ({ boxShadow: '0 6px 20px rgba(19,23,19,.10)' } as object) : null,
      ]}
    >
      <View style={styles.bonusIcon}>
        <Icon name="Zap" size={14} color={palette.ink} fill={palette.ink} />
      </View>
      <Text style={[styles.bonusText, { color: fg }]} numberOfLines={1}>
        {name} ·{' '}
        {end ? (
          <>
            termina em{' '}
            <Text style={[styles.bonusClock, { color: fg }]}>
              {clock(end.getTime() - now.getTime())}
            </Text>
          </>
        ) : (
          `+${brl(c.config.amount ?? 0)} por entrega`
        )}
      </Text>
    </View>
  );
}

/** Online: botão "Buscando" com a faixa correndo; um toque fica offline. */
function Buscando({
  busy,
  dark,
  onPress,
  text,
}: {
  busy: boolean;
  dark: boolean;
  onPress: () => void;
  text: string;
}) {
  const run = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const [w, setW] = useState(320);
  useEffect(() => {
    const a = Animated.loop(
      Animated.timing(run, { toValue: 1, duration: 1600, useNativeDriver: native }),
    );
    const b = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: native }),
        Animated.timing(pulse, { toValue: 0, duration: 700, useNativeDriver: native }),
      ]),
    );
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, [run, pulse]);
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel="Disponível"
      accessibilityHint="Buscando entregas. Toque para ficar offline"
      accessibilityState={{ checked: true, busy }}
      aria-checked
      disabled={busy}
      onPress={onPress}
      testID="disponibilidade"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={({ pressed }) => [
        styles.searching,
        { backgroundColor: dark ? '#1E2712' : '#F0FBD2', opacity: busy ? 0.7 : pressed ? 0.88 : 1 },
      ]}
    >
      <View style={styles.searchDotWrap}>
        <Animated.View
          style={[
            styles.searchHalo,
            {
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.45] }),
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1.3] }) },
              ],
            },
          ]}
        />
        <View style={styles.searchDot} />
      </View>
      <Text style={[styles.searchText, { color: text }]}>{busy ? 'Atualizando…' : 'Buscando'}</Text>
      <View style={styles.flex} />
      <Text style={[styles.searchStop, { color: text }]}>Ficar offline</Text>
      <Icon name="Power" size={16} strokeWidth={2} color={text} />
      <View style={styles.searchTrack} pointerEvents="none">
        <Animated.View
          style={[
            styles.searchBar,
            {
              width: w * 0.35,
              transform: [
                {
                  translateX: run.interpolate({ inputRange: [0, 1], outputRange: [-w * 0.35, w] }),
                },
              ],
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

/** Menu do topo: as outras telas (a barra de abas some com o mapa em tela cheia). */
const MENU: { label: string; icon: IconName; go: string }[] = [
  { label: 'Ofertas', icon: 'Zap', go: '/(tabs)/oportunidades' },
  { label: 'Agenda', icon: 'Calendar', go: '/(tabs)/agenda' },
  { label: 'Ganhos', icon: 'ChartColumn', go: '/(tabs)/ganhos' },
  { label: 'Promoções', icon: 'Gift', go: '/campanhas' },
  { label: 'Indique e ganhe', icon: 'Users', go: '/indica' },
  { label: 'Ajuda', icon: 'LifeBuoy', go: '/suporte' },
  { label: 'Perfil', icon: 'User', go: '/(tabs)/perfil' },
];

/** 50a–50d · Início do parceiro: mapa no topo, cartão de disponibilidade e painel que rola. */
export default function Inicio() {
  const { profile } = useAuth();
  const { scheme } = useTheme();
  const variant = scheme === 'dark' ? 'dark' : 'light';
  const t = PARTNER_THEME[variant];
  const insets = useSafeAreaInsets();
  /** Quanto do painel fica à mostra recolhido: alça, título e o botão de ficar online/offline. */
  const PEEK = 156 + insets.bottom;
  const [menu, setMenu] = useState(false);
  const { online, toggle, busy, error } = useOnline();
  const { data, reload } = useDashboard();
  const { offers, reload: reloadOffers } = useOffers();
  const { order } = useActiveOrder();
  const zones = useDemandZones(online && !order);
  // F1 · o pedido novo aparece no painel de baixo, sem sair do Início.
  const [skipped, setSkipped] = useState<string[]>([]);
  const incoming =
    online && !order
      ? ((offers ?? []).find(
          (f) =>
            f.order && !skipped.includes(f.id) && new Date(f.expires_at).getTime() > Date.now(),
        ) ?? null)
      : null;
  const { list: campaigns, reload: reloadCampaigns } = useCampaigns();
  const { unread } = useInboxContext();
  const [savedMe, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const live = useLivePosition();
  const me = live ?? savedMe;
  const [recenter, setRecenter] = useState(0);
  const [region, setRegion] = useState('Sua cidade');
  const [sos, setSos] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;
  const scrollRef = useRef<ScrollView>(null);
  const { height: winH } = useWindowDimensions();
  // Altura real da tela do Início (a faixa de instalar, no navegador, ocupa parte da janela).
  const [rootH, setRootH] = useState(0);
  const H = rootH || winH;
  // Painel recolhido: desce até deixar só o título à mostra e o mapa ocupa a tela.
  const [collapsed, setCollapsed] = useState(false);
  // Mapa em tela cheia: sem a barra de abas, como na referência (o menu do topo leva às telas).
  useFocusEffect(
    useCallback(() => {
      setTabBarHidden(collapsed);
      return () => setTabBarHidden(false);
    }, [collapsed]),
  );
  const drop = useRef(new Animated.Value(0)).current;
  const dist = Math.max(0, H - (insets.top + 300) - PEEK);
  const distRef = useRef(dist);
  distRef.current = dist;
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;
  const atTop = useRef(true);
  const settle = useCallback(
    (down: boolean) => {
      if (down) scrollRef.current?.scrollTo({ y: 0, animated: false });
      setCollapsed(down);
      Animated.spring(drop, {
        toValue: down ? distRef.current : 0,
        useNativeDriver: native,
        speed: 18,
        bounciness: 4,
      }).start();
    },
    [drop],
  );
  // A tela muda de altura (a barra de abas some ou volta): recolhido, o painel acompanha.
  useEffect(() => {
    if (collapsedRef.current) drop.setValue(dist);
  }, [dist, drop]);
  // Online e sem entrega: começa com o mapa em tela cheia e o painel recolhido (só o título).
  const autoCollapsed = useRef(false);
  useEffect(() => {
    if (autoCollapsed.current || !rootH || !online || order === undefined || order) return;
    autoCollapsed.current = true;
    scrollRef.current?.scrollTo({ y: 0, animated: false });
    drop.setValue(distRef.current);
    setCollapsed(true);
  }, [rootH, online, order, drop]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_e, g) => {
        if (Math.abs(g.dy) < 8 || Math.abs(g.dy) < Math.abs(g.dx)) return false;
        // Aberto: só puxa para baixo quando a lista está no topo. Recolhido: qualquer direção.
        return collapsedRef.current || (g.dy > 0 && atTop.current);
      },
      onPanResponderMove: (_e, g) => {
        const base = collapsedRef.current ? distRef.current : 0;
        drop.setValue(Math.min(distRef.current, Math.max(0, base + g.dy)));
      },
      onPanResponderRelease: (_e, g) => {
        const base = collapsedRef.current ? distRef.current : 0;
        const pos = base + g.dy;
        settle(g.vy > 0.5 ? true : g.vy < -0.5 ? false : pos > distRef.current / 2);
      },
      onPanResponderTerminate: () => settle(collapsedRef.current),
    }),
  ).current;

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
      const id = setInterval(() => void reload(), 60_000);
      return () => clearInterval(id);
    }, [loadMe, reload]),
  );
  useEffect(() => {
    void reload();
    loadMe();
  }, [online, offers?.length, reload, loadMe]);
  useEffect(() => {
    if (!profile?.city_id) return;
    void supabase
      .from('cities')
      .select('name')
      .eq('id', profile.city_id)
      .maybeSingle()
      .then(({ data: c }) => c?.name && setRegion(c.name));
  }, [profile?.city_id]);

  const nearby = (offers ?? [])
    .map((o) => o.order?.pickup)
    .filter((p): p is NonNullable<typeof p> => p?.lat != null && p?.lng != null)
    .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));

  // A promoção que está valendo agora vem primeiro.
  const promo =
    campaigns?.find((c) => c.kind === 'bonus_entrega' && c.bonus_now) ?? campaigns?.[0] ?? null;

  const docsPending = Boolean(profile?.couriers?.docs_pending);
  const courierStatus = profile?.couriers?.status;
  const panelTop = insets.top + 300;
  const [hide, toggleHide] = useHidden();
  const initials = (profile?.full_name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const earnings = hide ? '••••••' : brl(Number(data?.hoje ?? 0));
  const openOffers = offers?.length ?? 0;

  // Faixa de aviso: o que está acontecendo agora ou a pendência real da conta.
  const notice: {
    tone: 'soft' | 'alert' | 'neutral';
    icon: IconName;
    text: string;
    go?: () => void;
  } = order
    ? {
        tone: 'soft',
        icon: 'Navigation',
        text: 'Entrega em andamento · toque para abrir',
        go: () => router.push({ pathname: '/entrega/[id]', params: { id: order.id } }),
      }
    : online
      ? { tone: 'soft', icon: 'Search', text: 'Procurando ofertas perto de você' }
      : docsPending
        ? {
            tone: 'alert',
            icon: 'TriangleAlert',
            text: 'Documentação pendente na sua conta',
            go: () => router.push('/documentacao'),
          }
        : courierStatus && courierStatus !== 'aprovado'
          ? { tone: 'alert', icon: 'TriangleAlert', text: 'Cadastro em análise' }
          : { tone: 'neutral', icon: 'Moon', text: 'Você não está recebendo ofertas' };
  const noticeBg = notice.tone === 'soft' ? t.soft : notice.tone === 'alert' ? t.alert : t.fill;
  const noticeFg =
    notice.tone === 'soft' ? t.softText : notice.tone === 'alert' ? t.alertText : t.secondary;

  const shadow =
    Platform.OS === 'web'
      ? ({
          boxShadow:
            variant === 'dark' ? '0 10px 30px rgba(0,0,0,.45)' : '0 10px 30px rgba(19,23,19,.10)',
        } as object)
      : styles.nativeShadow;
  const round = [styles.round, { backgroundColor: t.card }, shadow];
  // Recolhido, os botões do lado ficam no meio da tela; aberto, presos em cima do painel.
  const lift = Animated.add(
    Animated.add(scrollY.interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 0, -1] }), drop),
    drop.interpolate({
      inputRange: [0, Math.max(1, dist)],
      outputRange: [0, -190],
      extrapolate: 'clamp',
    }),
  );
  // Ponto do mapa onde fica o motoboy: no meio da parte visível do mapa.
  const focusY = collapsed
    ? (insets.top + 80 + (H - PEEK)) / 2 / H
    : (insets.top + 80 + panelTop) / 2 / H;

  return (
    <View
      style={[styles.flex, { backgroundColor: t.bg }]}
      onLayout={(e) => setRootH(e.nativeEvent.layout.height)}
    >
      <StatusBar style={variant === 'dark' ? 'light' : 'dark'} />

      <View
        style={[styles.map, { height: collapsed ? H : insets.top + MAP_H + 40 }]}
        pointerEvents={collapsed ? 'auto' : 'none'}
      >
        <PartnerMap
          variant={variant}
          me={me}
          offers={nearby}
          recenter={recenter}
          pin="seta"
          focusY={collapsed ? focusY : 0.5}
          interactive={collapsed}
          zones={zones}
        />
      </View>

      <Animated.ScrollView
        ref={scrollRef}
        // Recolhido: a parte vazia em cima do painel deixa o toque passar para o mapa.
        pointerEvents={collapsed ? 'box-none' : 'auto'}
        scrollEnabled={!collapsed}
        style={[StyleSheet.absoluteFill, { transform: [{ translateY: drop }] }]}
        contentContainerStyle={{ paddingTop: panelTop }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: native,
          listener: (e: { nativeEvent: { contentOffset: { y: number } } }) => {
            atTop.current = e.nativeEvent.contentOffset.y <= 2;
          },
        })}
      >
        <View
          testID="inicio-painel"
          style={[
            styles.panel,
            {
              backgroundColor: t.bg,
              paddingBottom: BOTTOM_TAB_BAR_CLEARANCE,
            },
            Platform.OS === 'web' ? ({ boxShadow: t.barShadow } as object) : null,
          ]}
        >
          {/* Só a alça e o título puxam o painel para baixo; o resto rola normalmente. */}
          <View {...pan.panHandlers} style={styles.dragArea}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collapsed ? 'Mostrar painel' : 'Recolher painel e ver o mapa'}
              onPress={() => settle(!collapsed)}
              hitSlop={12}
              testID="inicio-alca"
              style={styles.grabHit}
            >
              <View style={[styles.grab, { backgroundColor: t.border }]} />
            </Pressable>
            {online ? (
              <>
                <Buscando
                  busy={busy}
                  dark={variant === 'dark'}
                  onPress={() => void toggle()}
                  text={t.text}
                />
                <Text style={[styles.searchSub, { color: t.secondary }]} numberOfLines={2}>
                  {zones.length
                    ? 'Vá para a área verde para receber mais'
                    : `${region} · ${openOffers} ${openOffers === 1 ? 'oferta' : 'ofertas'} na região`}
                </Text>
              </>
            ) : (
              <>
                <View style={styles.statusRow}>
                  <View style={[styles.dotHalo, { backgroundColor: t.fill }]}>
                    <View style={[styles.dot, { backgroundColor: t.secondary }]} />
                  </View>
                  <View style={styles.flex}>
                    <Text
                      style={[styles.statusTitle, { color: t.text }]}
                      accessibilityRole="header"
                    >
                      {busy ? 'Atualizando…' : 'Você está offline'}
                    </Text>
                    <Text style={[styles.statusSub, { color: t.secondary }]} numberOfLines={2}>
                      Fique online para receber entregas perto de você.
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel="Indisponível"
                  accessibilityHint="Toque para ficar disponível"
                  accessibilityState={{ checked: false, busy }}
                  aria-checked={false}
                  disabled={busy}
                  onPress={() => void toggle()}
                  testID="disponibilidade"
                  style={({ pressed }) => [
                    styles.goOnline,
                    { opacity: busy ? 0.7 : pressed ? 0.88 : 1 },
                  ]}
                >
                  <Text style={styles.goOnlineText}>{busy ? 'Atualizando…' : 'Ficar online'}</Text>
                  <Icon name="Power" size={20} strokeWidth={2} color={palette.ink} />
                </Pressable>
              </>
            )}
          </View>
          {notice.tone !== 'neutral' && !(online && !order) ? (
            <Pressable
              accessibilityRole={notice.go ? 'button' : 'text'}
              disabled={!notice.go}
              onPress={notice.go}
              testID="inicio-aviso"
              style={[styles.notice, { backgroundColor: noticeBg }]}
            >
              {notice.tone === 'soft' ? (
                <View style={styles.greenDot} />
              ) : (
                <Icon name={notice.icon} size={15} strokeWidth={2} color={noticeFg} />
              )}
              <Text style={[styles.noticeText, { color: noticeFg }]} numberOfLines={1}>
                {notice.text}
              </Text>
              {notice.go ? <Icon name="ChevronRight" size={15} color={noticeFg} /> : null}
            </Pressable>
          ) : null}
          <FormError message={error} />
          <EarningsBlock
            accepted={Number(data?.aceitas_hoje ?? 0)}
            onlineMin={onlineTime(Number(data?.online_min ?? 0))}
            hide={hide}
          />
          {promo ? (
            <PromoBlock c={promo} region={region} onChanged={() => void reloadCampaigns()} />
          ) : (
            <NewsBlock />
          )}
        </View>
      </Animated.ScrollView>

      {/* Recentralizar e emergência: ficam presos ao painel e sobem junto com ele. */}
      <Animated.View
        pointerEvents="box-none"
        style={[styles.side, { top: panelTop - 182, transform: [{ translateY: lift }] }]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Centralizar no meu local"
          onPress={() => {
            loadMe();
            setRecenter((n) => n + 1);
          }}
          style={round}
        >
          <Icon name="LocateFixed" size={22} strokeWidth={1.8} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Postos de combustível perto"
          onPress={() => {
            const at = me ? `/@${me.lat},${me.lng},15z` : '';
            void Linking.openURL(
              `https://www.google.com/maps/search/posto+de+combust%C3%ADvel${at}`,
            );
          }}
          style={round}
        >
          <Icon name="Fuel" size={22} strokeWidth={1.8} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Emergência"
          onPress={() => setSos(true)}
          style={round}
        >
          <Icon name="TriangleAlert" size={22} strokeWidth={1.9} color={palette.error} />
        </Pressable>
      </Animated.View>

      <View style={[styles.top, { top: insets.top + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir menu"
          onPress={() => setMenu(true)}
          style={[styles.topRound, { backgroundColor: t.card }, shadow]}
        >
          <Icon name="Menu" size={22} strokeWidth={1.9} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hide ? 'Mostrar valores' : 'Esconder valores'}
          onPress={toggleHide}
          style={[styles.earnPill, { backgroundColor: t.card }, shadow]}
        >
          <Text style={[styles.earnLabel, { color: t.text }]}>Hoje</Text>
          <Text
            testID="inicio-ganhos"
            numberOfLines={1}
            style={[styles.earnValue, { color: t.text }, hide && styles.earnDots]}
          >
            {earnings}
          </Text>
          <Icon name={hide ? 'EyeOff' : 'Eye'} size={18} strokeWidth={1.8} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread ? 'Notificações, há novidades' : 'Notificações'}
          onPress={() => router.push('/notificacoes')}
          style={[styles.topRound, { backgroundColor: t.card }, shadow]}
        >
          <Icon name="Bell" size={21} strokeWidth={1.8} color={t.text} />
          {unread ? <View style={[styles.unread, { borderColor: t.card }]} /> : null}
        </Pressable>
      </View>
      {promo?.kind === 'bonus_entrega' && promo.bonus_now ? (
        <BonusChip c={promo} top={insets.top + 70} bg={t.card} fg={t.text} />
      ) : null}
      {incoming ? (
        <View
          style={[
            styles.offerSheet,
            {
              backgroundColor: t.bg,
              paddingBottom: collapsed ? insets.bottom + 18 : BOTTOM_TAB_BAR_CLEARANCE + 6,
            },
            Platform.OS === 'web'
              ? ({ boxShadow: '0 -8px 30px rgba(19,23,19,.14)' } as object)
              : styles.nativeShadow,
          ]}
        >
          <View style={[styles.grab, styles.offerGrab, { backgroundColor: t.border }]} />
          <InlineOffer
            key={incoming.id}
            offer={incoming}
            mode="inicio"
            onDone={(accepted) => {
              setSkipped((l) => [...l, incoming.id]);
              void reloadOffers();
              if (accepted && incoming.order_id)
                router.push({ pathname: '/entrega/[id]', params: { id: incoming.order_id } });
            }}
          />
        </View>
      ) : null}
      <RNModal
        visible={menu}
        transparent
        animationType="fade"
        onRequestClose={() => setMenu(false)}
      >
        <Pressable
          accessibilityLabel="Fechar menu"
          onPress={() => setMenu(false)}
          style={styles.menuShade}
        />
        <View style={[styles.menu, { paddingTop: insets.top + 20, backgroundColor: t.bg }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              setMenu(false);
              router.push('/(tabs)/perfil');
            }}
            style={styles.menuHead}
          >
            <View style={[styles.avatar, { backgroundColor: t.avatar }]}>
              {initials ? (
                <Text style={[styles.initials, { color: t.text }]}>{initials}</Text>
              ) : (
                <LogoSymbol size={20} color={variant === 'dark' ? palette.lime : palette.ink} />
              )}
            </View>
            <View style={styles.flex}>
              <Text style={[styles.menuName, { color: t.text }]} numberOfLines={1}>
                {profile?.full_name ?? 'Parceiro'}
              </Text>
              <Text style={[styles.statusSub, { color: t.secondary }]}>Ver perfil</Text>
            </View>
          </Pressable>
          {MENU.map((m) => (
            <Pressable
              key={m.go}
              accessibilityRole="button"
              onPress={() => {
                setMenu(false);
                router.push(m.go as never);
              }}
              style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: t.fill }]}
            >
              <Icon name={m.icon} size={20} strokeWidth={1.8} color={t.text} />
              <Text style={[styles.menuText, { color: t.text }]}>{m.label}</Text>
            </Pressable>
          ))}
        </View>
      </RNModal>
      <Modal
        visible={sos}
        onClose={() => setSos(false)}
        title="Emergência na rua?"
        description="Acidente, assalto ou risco: ligue para a polícia. Para problemas com uma entrega, fale com o suporte."
        icon="Siren"
        tone="danger"
        confirmLabel="Ligar 190"
        cancelLabel="Fechar"
        onConfirm={() => {
          setSos(false);
          void Linking.openURL('tel:190');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  map: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  panel: {
    minHeight: 900,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: 16,
  },
  dragArea: { gap: 16 },
  grabHit: { alignSelf: 'center', paddingHorizontal: 24, paddingVertical: 6, marginTop: -6 },
  grab: { width: 40, height: 4, borderRadius: 99 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dotHalo: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(124,191,0,.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#7CBF00' },
  statusTitle: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -1,
  },
  statusSub: { fontSize: 14.5, lineHeight: 20, marginTop: 1 },
  searching: {
    height: 60,
    borderRadius: 20,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
  },
  searchDotWrap: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  searchHalo: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#7CBF00',
  },
  searchDot: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#7CBF00' },
  searchText: { fontFamily: fontFamily.display, fontSize: 20, letterSpacing: -0.6 },
  searchStop: { fontSize: 13.5, fontWeight: '600', opacity: 0.7 },
  searchTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
  searchBar: { height: 3, borderRadius: 2, backgroundColor: palette.lime },
  searchSub: { fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: -6 },
  side: { position: 'absolute', right: 14, gap: 12 },
  round: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  top: {
    position: 'absolute',
    left: 14,
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topRound: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  earnPill: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 14,
  },
  earnLabel: { fontSize: 15, fontWeight: '600' },
  earnValue: {
    fontFamily: fontFamily.display,
    fontSize: 15.5,
    letterSpacing: -0.3,
    fontVariant: ['tabular-nums'],
  },
  earnDots: { fontSize: 15, letterSpacing: 2.5 },
  nativeShadow: {
    shadowColor: '#5C7046',
    shadowOpacity: 0.16,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: fontFamily.display, fontSize: 15 },
  unread: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: palette.error,
    borderWidth: 1.5,
  },
  notice: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    height: 36,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  greenDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: palette.green },
  noticeText: { flexShrink: 1, fontSize: 14, fontWeight: '500' },
  bonus: {
    position: 'absolute',
    left: 14,
    maxWidth: '92%',
    height: 44,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingLeft: 7,
    paddingRight: 16,
  },
  bonusIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bonusText: { fontSize: 14.5, fontWeight: '600', letterSpacing: -0.1, flexShrink: 1 },
  bonusClock: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  menuShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(19,23,19,.32)' },
  menu: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: '78%',
    maxWidth: 320,
    paddingHorizontal: 14,
    gap: 2,
    borderTopRightRadius: 24,
    borderBottomRightRadius: 24,
  },
  menuHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 6,
    paddingBottom: 18,
  },
  menuName: { fontFamily: fontFamily.display, fontSize: 17, letterSpacing: -0.3 },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    height: 50,
    paddingHorizontal: 10,
    borderRadius: 14,
  },
  menuText: { fontSize: 16, fontWeight: '500' },
  offerSheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  offerGrab: { alignSelf: 'center', marginBottom: 12 },
  goOnline: {
    height: 60,
    borderRadius: 18,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  goOnlineText: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    letterSpacing: -0.3,
    color: palette.ink,
  },
});
