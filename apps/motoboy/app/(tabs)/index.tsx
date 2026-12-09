import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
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
import { earningsFontSize, onlineTime } from '../../src/HomeHeader';
import { useCampaigns, type Campaign } from '../../src/campaigns';
import { InlineOffer } from '../../src/InlineOffer';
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
  chuva: 'Chuva',
  horario: 'Horário de pico',
  demanda: 'Alta demanda',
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

/** A1 · Selo pequeno do bônus que está valendo, com o tempo que falta. */
function BonusChip({ c, top }: { c: Campaign; top: number }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  const end = bonusEnd(c, now);
  const name = BONUS_NAME[c.bonus_now ?? ''] ?? 'Bônus';
  return (
    <View pointerEvents="none" style={[styles.bonusWrap, { top }]}>
      <View style={styles.bonus} testID="inicio-bonus">
        <Icon name="Zap" size={13} color={palette.ink} />
        <Text style={styles.bonusText}>
          {name} +{brl(c.config.amount ?? 0)}
        </Text>
        {end ? (
          <>
            <Text style={[styles.bonusText, { opacity: 0.5 }]}>·</Text>
            <Text style={styles.bonusClock}>{clock(end.getTime() - now.getTime())}</Text>
          </>
        ) : null}
      </View>
    </View>
  );
}
/** Quanto do painel fica à mostra quando recolhido (alça + título), acima da barra. */
const PEEK = BOTTOM_TAB_BAR_CLEARANCE + 96;
const native = Platform.OS !== 'web';

/** 50a–50d · Início do parceiro: mapa no topo, cartão de disponibilidade e painel que rola. */
export default function Inicio() {
  const { profile } = useAuth();
  const { scheme } = useTheme();
  const variant = scheme === 'dark' ? 'dark' : 'light';
  const t = PARTNER_THEME[variant];
  const insets = useSafeAreaInsets();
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
  const earnings = hide ? 'R$ ••••' : brl(Number(data?.hoje ?? 0));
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
  const round = [styles.round, { backgroundColor: t.card, borderColor: t.border }, shadow];
  const lift = Animated.add(
    scrollY.interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 0, -1] }),
    drop,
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
          pin="simbolo"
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
            <View style={styles.statusRow}>
              <View style={styles.flex}>
                <Text style={[styles.statusTitle, { color: t.text }]} accessibilityRole="header">
                  {busy ? 'Atualizando…' : online ? 'Procurando ofertas' : 'Você está offline'}
                </Text>
                <Text style={[styles.statusSub, { color: t.secondary }]} numberOfLines={2}>
                  {online && zones.length
                    ? 'Vá para a área verde para receber mais'
                    : online
                      ? `${region} · ${openOffers} ${openOffers === 1 ? 'oferta' : 'ofertas'} na região`
                      : 'Fique online para receber ofertas perto de você.'}
                </Text>
              </View>
              {online ? (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityLabel="Disponível"
                  accessibilityHint="Toque para ficar indisponível"
                  accessibilityState={{ checked: true, busy }}
                  aria-checked
                  disabled={busy}
                  onPress={() => void toggle()}
                  testID="disponibilidade"
                  hitSlop={8}
                  style={[
                    styles.switch,
                    { backgroundColor: palette.green },
                    busy && { opacity: 0.7 },
                  ]}
                >
                  <View style={[styles.knob, { left: 25 }]} />
                </Pressable>
              ) : null}
            </View>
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
          {!online ? (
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
        style={[styles.side, { top: panelTop - 162, transform: [{ translateY: lift }] }]}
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
          <Icon name="LocateFixed" size={19} strokeWidth={1.8} color={t.text} />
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
          <Icon name="Fuel" size={19} strokeWidth={1.8} color={t.text} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Emergência"
          onPress={() => setSos(true)}
          style={round}
        >
          <Icon name="TriangleAlert" size={19} strokeWidth={1.9} color={palette.error} />
        </Pressable>
      </Animated.View>

      <View
        style={[
          styles.card,
          { top: insets.top + 12, backgroundColor: t.card, borderColor: t.border },
          shadow,
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir perfil"
          onPress={() => router.push('/(tabs)/perfil')}
          style={[styles.avatar, { backgroundColor: t.avatar }]}
        >
          {initials ? (
            <Text style={[styles.initials, { color: t.text }]}>{initials}</Text>
          ) : (
            <LogoSymbol size={20} color={variant === 'dark' ? palette.lime : palette.ink} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hide ? 'Mostrar valores' : 'Esconder valores'}
          onPress={toggleHide}
          style={styles.earn}
        >
          <View style={styles.earnLabel}>
            <Text style={[styles.small, { color: t.secondary }]} numberOfLines={1}>
              Ganhos de hoje
            </Text>
            <Icon name={hide ? 'EyeOff' : 'Eye'} size={13} color={t.secondary} />
          </View>
          <Text
            testID="inicio-ganhos"
            numberOfLines={1}
            style={[styles.earnValue, { color: t.text, fontSize: earningsFontSize(earnings) }]}
          >
            {earnings}
          </Text>
        </Pressable>
        {online ? (
          <View style={styles.today}>
            <Text style={[styles.todayText, { color: t.text }]} numberOfLines={1}>
              {Number(data?.entregas_hoje ?? 0)}{' '}
              {Number(data?.entregas_hoje ?? 0) === 1 ? 'entrega' : 'entregas'}
            </Text>
            <Text style={[styles.todaySub, { color: t.secondary }]} numberOfLines={1}>
              {onlineTime(Number(data?.online_min ?? 0))}
            </Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={unread ? 'Notificações, há novidades' : 'Notificações'}
          onPress={() => router.push('/notificacoes')}
          style={[styles.bell, { backgroundColor: t.bell }]}
        >
          <Icon name="Bell" size={19} strokeWidth={1.7} color={t.text} />
          {unread ? <View style={[styles.unread, { borderColor: t.bell }]} /> : null}
        </Pressable>
      </View>
      {promo?.kind === 'bonus_entrega' && promo.bonus_now ? (
        <BonusChip c={promo} top={insets.top + 90} />
      ) : null}
      {incoming ? (
        <View
          style={[
            styles.offerSheet,
            { backgroundColor: t.bg, paddingBottom: BOTTOM_TAB_BAR_CLEARANCE + 6 },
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
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statusTitle: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.8,
  },
  statusSub: { fontSize: 14, lineHeight: 20, marginTop: 2 },
  switch: { width: 52, height: 30, borderRadius: 99 },
  knob: {
    position: 'absolute',
    top: 3,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  side: { position: 'absolute', right: 12, gap: 10 },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    height: 68,
    borderRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  nativeShadow: {
    shadowColor: '#5C7046',
    shadowOpacity: 0.18,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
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
  earn: { flex: 1, minWidth: 0, gap: 1 },
  earnLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  small: { fontSize: 12 },
  earnValue: { fontFamily: fontFamily.display, letterSpacing: -0.6, lineHeight: 26 },
  today: { alignItems: 'flex-end', gap: 2, marginRight: 4 },
  todayText: { fontSize: 12, fontWeight: '600' },
  todaySub: { fontSize: 12 },
  bell: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  unread: {
    position: 'absolute',
    top: 10,
    right: 11,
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
  bonusWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  bonus: {
    height: 34,
    borderRadius: 17,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 13,
    boxShadow: '0 3px 10px rgba(60,80,0,.22)',
  },
  bonusText: {
    fontFamily: fontFamily.display,
    fontSize: 13.5,
    letterSpacing: -0.2,
    color: palette.ink,
  },
  bonusClock: {
    fontSize: 13.5,
    fontWeight: '600',
    color: palette.ink,
    fontVariant: ['tabular-nums'],
  },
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
