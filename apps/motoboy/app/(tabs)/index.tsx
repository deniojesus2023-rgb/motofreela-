import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Modal as RNModal,
  Platform,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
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
  PartnerMap,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { useHidden } from '../../src/HomePanel';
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
  shadow,
}: {
  busy: boolean;
  dark: boolean;
  onPress: () => void;
  text: string;
  shadow: object;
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
        shadow,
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
      <Icon name="Power" size={20} strokeWidth={2} color={text} />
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

/** Início do parceiro: mapa em tela cheia, topo com menu, bônus e a barra Buscando embaixo. */
export default function Inicio() {
  const { profile } = useAuth();
  const { scheme } = useTheme();
  const variant = scheme === 'dark' ? 'dark' : 'light';
  const t = PARTNER_THEME[variant];
  const insets = useSafeAreaInsets();
  const [menu, setMenu] = useState(false);
  const { online, toggle, busy, error } = useOnline();
  const { data, reload } = useDashboard();
  const { offers, reload: reloadOffers } = useOffers();
  const { order } = useActiveOrder();
  const zones = useDemandZones(online && !order);
  // F1 · o pedido novo aparece embaixo, sem sair do Início.
  const [skipped, setSkipped] = useState<string[]>([]);
  const incoming =
    online && !order
      ? ((offers ?? []).find(
          (f) =>
            f.order && !skipped.includes(f.id) && new Date(f.expires_at).getTime() > Date.now(),
        ) ?? null)
      : null;
  const { list: campaigns } = useCampaigns();
  const { unread } = useInboxContext();
  const [savedMe, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const { pos: live, status: gps, retry: retryGps } = useLivePosition();
  const me = live ?? savedMe;
  const [recenter, setRecenter] = useState(0);
  const [sos, setSos] = useState(false);
  const { height: winH } = useWindowDimensions();
  // Altura real da tela (a faixa de instalar, no navegador, ocupa parte da janela).
  const [rootH, setRootH] = useState(0);
  const H = rootH || winH;
  const [dockH, setDockH] = useState(110);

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

  const nearby = (offers ?? [])
    .map((o) => o.order?.pickup)
    .filter((p): p is NonNullable<typeof p> => p?.lat != null && p?.lng != null)
    .map((p) => ({ lat: Number(p.lat), lng: Number(p.lng) }));

  // O bônus que está valendo agora aparece no selo do topo.
  const promo = campaigns?.find((c) => c.kind === 'bonus_entrega' && c.bonus_now) ?? null;

  const docsPending = Boolean(profile?.couriers?.docs_pending);
  const courierStatus = profile?.couriers?.status;
  const [hide, toggleHide] = useHidden();
  const initials = (profile?.full_name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const earnings = hide ? '••••••' : brl(Number(data?.hoje ?? 0));

  // Aviso acima da barra: entrega em andamento ou pendência real da conta.
  const gpsNotice =
    gps === 'negado' || gps === 'indisponivel'
      ? {
          alert: true,
          icon: 'MapPinOff' as IconName,
          text:
            gps === 'negado'
              ? 'Permita a localização para ver onde você está'
              : 'Não foi possível ler o GPS · toque para tentar',
          go: retryGps,
        }
      : null;
  const notice: { alert: boolean; icon: IconName; text: string; go?: () => void } | null = order
    ? {
        alert: false,
        icon: 'Navigation',
        text: 'Entrega em andamento · toque para abrir',
        go: () => router.push({ pathname: '/entrega/[id]', params: { id: order.id } }),
      }
    : !online && docsPending
      ? {
          alert: true,
          icon: 'TriangleAlert',
          text: 'Documentação pendente na sua conta',
          go: () => router.push('/documentacao'),
        }
      : !online && courierStatus && courierStatus !== 'aprovado'
        ? { alert: true, icon: 'TriangleAlert', text: 'Cadastro em análise' }
        : gpsNotice;

  const shadow =
    Platform.OS === 'web'
      ? ({
          boxShadow:
            variant === 'dark' ? '0 10px 30px rgba(0,0,0,.45)' : '0 10px 30px rgba(19,23,19,.12)',
        } as object)
      : styles.nativeShadow;
  const round = [styles.round, { backgroundColor: t.card }, shadow];
  // O ponto do entregador fica no meio da parte do mapa entre o topo e a barra de baixo.
  const focusY = (insets.top + 110 + (H - dockH)) / 2 / H;

  return (
    <View
      style={[styles.flex, { backgroundColor: t.bg }]}
      onLayout={(e) => setRootH(e.nativeEvent.layout.height)}
    >
      <StatusBar style={variant === 'dark' ? 'light' : 'dark'} />

      <View style={StyleSheet.absoluteFill}>
        <PartnerMap
          variant={variant}
          me={me}
          offers={nearby}
          recenter={recenter}
          pin="seta"
          focusY={focusY}
          zones={zones}
        />
      </View>

      {/* Centralizar, postos e emergência, no lado direito, acima da barra. */}
      <View pointerEvents="box-none" style={[styles.side, { bottom: dockH + 20 }]}>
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
      </View>

      {/* Embaixo, só a barra: Buscando (online) ou Ficar online. */}
      {!incoming ? (
        <View
          pointerEvents="box-none"
          onLayout={(e) => setDockH(e.nativeEvent.layout.height)}
          style={[styles.dock, { paddingBottom: insets.bottom + 16 }]}
        >
          {notice ? (
            <Pressable
              accessibilityRole={notice.go ? 'button' : 'text'}
              disabled={!notice.go}
              onPress={notice.go}
              testID="inicio-aviso"
              style={[styles.notice, { backgroundColor: notice.alert ? t.alert : t.card }, shadow]}
            >
              {notice.alert ? (
                <Icon name={notice.icon} size={15} strokeWidth={2} color={t.alertText} />
              ) : (
                <View style={styles.greenDot} />
              )}
              <Text
                style={[styles.noticeText, { color: notice.alert ? t.alertText : t.text }]}
                numberOfLines={1}
              >
                {notice.text}
              </Text>
              {notice.go ? (
                <Icon name="ChevronRight" size={15} color={notice.alert ? t.alertText : t.text} />
              ) : null}
            </Pressable>
          ) : null}
          <FormError message={error} />
          {online ? (
            <Buscando
              busy={busy}
              dark={variant === 'dark'}
              onPress={() => void toggle()}
              text={t.text}
              shadow={shadow}
            />
          ) : (
            <Pressable
              accessibilityRole="switch"
              accessibilityLabel="Indisponível"
              accessibilityHint="Toque para ficar online"
              accessibilityState={{ checked: false, busy }}
              aria-checked={false}
              disabled={busy}
              onPress={() => void toggle()}
              testID="disponibilidade"
              style={({ pressed }) => [
                styles.goOnline,
                shadow,
                { opacity: busy ? 0.7 : pressed ? 0.88 : 1 },
              ]}
            >
              <Icon name="Power" size={20} strokeWidth={2} color={palette.ink} />
              <Text style={styles.goOnlineText}>{busy ? 'Atualizando…' : 'Ficar online'}</Text>
            </Pressable>
          )}
        </View>
      ) : null}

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
              paddingBottom: insets.bottom + 18,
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
  grab: { width: 40, height: 4, borderRadius: 99 },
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
  searchTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3 },
  searchBar: { height: 3, borderRadius: 2, backgroundColor: palette.lime },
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
    borderRadius: 20,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dock: { position: 'absolute', left: 16, right: 16, bottom: 0, gap: 10 },
  goOnlineText: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    letterSpacing: -0.3,
    color: palette.ink,
  },
});
