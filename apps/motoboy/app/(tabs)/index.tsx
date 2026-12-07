import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import { PARTNER_THEME } from '@motofreela/ui/maps';
import {
  FormError,
  Icon,
  LogoSymbol,
  Modal,
  PARTNER_TAB_BAR_CLEARANCE,
  PartnerMap,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { supabase } from '../../src/supabase';
import { EarningsBlock, NewsBlock, PromoBlock } from '../../src/HomePanel';
import { useCampaigns } from '../../src/campaigns';
import { CITY_CENTER, useActiveOrder, useDashboard, useOffers, useOnline } from '../../src/work';

const MAP_H = 330;

/** 50a–50d · Início do parceiro: mapa no topo, cartão de disponibilidade e painel que rola. */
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
  const { list: campaigns } = useCampaigns();
  const { unread } = useInboxContext();
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [recenter, setRecenter] = useState(0);
  const [region, setRegion] = useState('Sua cidade');
  const [sos, setSos] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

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
  const panelTop = insets.top + (online ? 352 : 300);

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
  const lift = scrollY.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: [1, 0, -1],
  });

  return (
    <View style={[styles.flex, { backgroundColor: t.bg }]}>
      <StatusBar style={variant === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.map, { height: insets.top + MAP_H + 40 }]} pointerEvents="none">
        <PartnerMap
          variant={variant}
          me={me}
          offers={nearby}
          recenter={recenter}
          pin="simbolo"
          focusY={0.5}
          interactive={false}
        />
      </View>

      <Animated.ScrollView
        style={StyleSheet.absoluteFill}
        contentContainerStyle={{ paddingTop: panelTop }}
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
          useNativeDriver: Platform.OS !== 'web',
        })}
      >
        <View
          testID="inicio-painel"
          style={[
            styles.panel,
            {
              backgroundColor: t.bg,
              borderColor: t.border,
              paddingBottom: PARTNER_TAB_BAR_CLEARANCE,
            },
          ]}
        >
          {promo ? <PromoBlock c={promo} region={region} /> : <NewsBlock />}
          <EarningsBlock
            today={Number(data?.hoje ?? 0)}
            accepted={Number(data?.aceitas_hoje ?? 0)}
          />
        </View>
      </Animated.ScrollView>

      {/* Recentralizar e emergência: ficam presos ao painel e sobem junto com ele. */}
      <Animated.View
        pointerEvents="box-none"
        style={[styles.side, { top: panelTop - 108, transform: [{ translateY: lift }] }]}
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
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Abrir perfil"
            onPress={() => router.push('/(tabs)/perfil')}
            style={[styles.avatar, { backgroundColor: t.fill }]}
          >
            <LogoSymbol size={22} color={variant === 'dark' ? palette.lime : palette.graphite} />
          </Pressable>
          <Pressable
            accessibilityRole="switch"
            accessibilityLabel={online ? 'Disponível' : 'Indisponível'}
            accessibilityHint={
              online ? 'Toque para ficar indisponível' : 'Toque para ficar disponível'
            }
            accessibilityState={{ checked: online, busy }}
            aria-checked={online}
            disabled={busy}
            onPress={() => void toggle()}
            testID="disponibilidade"
            style={[
              styles.toggle,
              online
                ? { backgroundColor: palette.lime, borderColor: palette.lime }
                : { backgroundColor: t.fill, borderColor: t.border },
              busy && { opacity: 0.7 },
            ]}
          >
            <Icon
              name="Power"
              size={17}
              strokeWidth={2.3}
              color={online ? palette.graphite : t.text}
            />
            <Text
              style={[styles.toggleText, { color: online ? palette.graphite : t.text }]}
              numberOfLines={1}
            >
              {busy ? 'Atualizando…' : online ? 'Disponível' : 'Indisponível'}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unread ? 'Notificações, há novidades' : 'Notificações'}
            onPress={() => router.push('/notificacoes')}
            style={styles.bell}
          >
            <Icon name="Bell" size={21} strokeWidth={1.8} color={t.text} />
            {unread ? <View style={[styles.unread, { borderColor: t.card }]} /> : null}
          </Pressable>
        </View>
        <Pressable
          accessibilityRole={notice.go ? 'button' : 'text'}
          disabled={!notice.go}
          onPress={notice.go}
          testID="inicio-aviso"
          style={[styles.notice, { backgroundColor: noticeBg }]}
        >
          <Icon name={notice.icon} size={15} strokeWidth={2} color={noticeFg} />
          <Text style={[styles.noticeText, { color: noticeFg }]} numberOfLines={1}>
            {notice.text}
          </Text>
          {notice.go ? <Icon name="ChevronRight" size={15} color={noticeFg} /> : null}
        </Pressable>
        <FormError message={error} />
      </View>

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
  flex: { flex: 1 },
  map: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden' },
  panel: {
    minHeight: 900,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 22,
    gap: 22,
  },
  side: { position: 'absolute', right: 12, gap: 10 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    position: 'absolute',
    left: 12,
    right: 12,
    borderRadius: 24,
    borderWidth: 1,
    padding: 10,
    gap: 10,
  },
  nativeShadow: {
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggle: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  toggleText: { fontSize: 15, fontWeight: '700', letterSpacing: -0.2 },
  bell: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center' },
  unread: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: palette.error,
    borderWidth: 1.5,
  },
  notice: {
    height: 36,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  noticeText: { flex: 1, fontSize: 13, fontWeight: '700' },
});
