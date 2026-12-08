import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth, useInboxContext } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import {
  BottomSheet,
  Chip,
  Icon,
  Logo,
  Modal,
  PushPromptCard,
  Screen,
  Text,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';
import { ACTIVE } from '../../src/status';
import { useCompanyMode } from '../../src/company';
import { CompanyHome } from '../../src/CompanyHome';
import { enableWebPush } from '../../src/push';
import { useMyRewards } from '../../src/rewards';
import { MoreServices, type ServiceItem } from '../../src/InicioUI';
import {
  ActiveOrderCard,
  CallButton,
  ModeSwitch,
  RouteCard,
  WelcomeCard,
  type HomeMode,
} from '../../src/InicioTop';
import { myLocationPoint, useMyLocation } from '../../src/location';
import { BannerCarousel, useHomeBanners, type HomeBanner } from '../../src/HomeBanners';
import { OfflineBanner, OfflineRetry, useOnline } from '../../src/Offline';
import { images, visual } from '../../src/visual';
import { giftStore, useGift } from '../../src/customerRef';
import { bagStore, brl } from '../../src/food';
import {
  draftStore,
  fetchCourier,
  useDraft,
  formatPoint,
  ORDER_SELECT,
  type CourierInfo,
  type OrderRow,
  type Point,
} from '../../src/orders';

/** Rua e número, sem o bairro (cabe nos atalhos). */
const streetLine = (p: Point) => (p.number ? `${p.street}, ${p.number}` : p.street);

interface Fav extends Point {
  id: string;
}

/** 01 · Início */
export default function Inicio() {
  const { client, profile } = useAuth();
  const online = useOnline();
  const [favs, setFavs] = useState<Fav[]>([]);
  const [recent, setRecent] = useState<OrderRow[]>([]);
  const [soon, setSoon] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const [f, o] = await Promise.all([
      client
        .from('addresses')
        .select('id, label, street, number, district, lat, lng')
        .eq('owner_profile_id', profile.id)
        .eq('is_favorite', true)
        .order('created_at')
        .limit(6),
      client
        .from('orders')
        .select(ORDER_SELECT)
        .eq('customer_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(4),
    ]);
    setFavs((f.data ?? []).map((a) => ({ ...a, address_id: a.id })));
    setRecent((o.data as unknown as OrderRow[]) ?? []);
  }, [client, profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const fetchFor = () => {
    draftStore.reset(favs[0] ? { dropoff: favs[0] } : {});
    // Só a busca do endereço: escolhido, ela troca para o pedido; voltar sai para a Início.
    router.push({ pathname: '/pedido/endereco', params: { alvo: 'pickup', seguir: 'novo' } });
  };

  const startOrder = (patch: Parameters<typeof draftStore.reset>[0] = {}) => {
    draftStore.reset(patch);
    router.push('/pedido/novo');
  };

  const initials = (profile?.full_name ?? '')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const active = recent.find((o) => ACTIVE.includes(o.status));
  const me = useMyLocation();
  // Motoboy da entrega em andamento (foto e nome no card).
  const [activeCourier, setActiveCourier] = useState<CourierInfo | null>(null);
  const activeCourierId = active?.courier_id ?? null;
  useEffect(() => {
    if (!activeCourierId) return setActiveCourier(null);
    let alive = true;
    void fetchCourier(client, activeCourierId).then((c) => alive && setActiveCourier(c));
    return () => {
      alive = false;
    };
  }, [client, activeCourierId]);
  // Enviar: retirada = minha localização. Buscar pra mim: entrega = minha localização.
  const draft = useDraft();
  const [mode, setHomeMode] = useState<HomeMode>('enviar');
  const casa = favs.find((x) => (x.label ?? '').toLowerCase() === 'casa');
  const trabalho = favs.find((x) => (x.label ?? '').toLowerCase() === 'trabalho');
  // Sem permissão de localização: usa o endereço salvo (Casa) no lugar.
  const mine: Point | null = me ? myLocationPoint(me) : (casa ?? favs[0] ?? null);
  const fromPoint = draft.pickup ?? (mode === 'enviar' ? mine : null);
  const toPoint = draft.dropoff ?? (mode === 'buscar' ? mine : null);
  const fromText = fromPoint ? streetLine(fromPoint) : null;
  const toText = toPoint ? streetLine(toPoint) : null;
  const switchMode = (m: HomeMode) => {
    if (m === mode) return;
    // Troca os lados: o endereço digitado continua valendo, agora do outro lado.
    const d = draftStore.get();
    draftStore.set({ pickup: d.dropoff, dropoff: d.pickup });
    setHomeMode(m);
  };
  const pickAddress = (alvo: 'pickup' | 'dropoff') =>
    router.push({ pathname: '/pedido/endereco', params: { alvo } });
  // Chamar motoboy: com os dois endereços, abre o resumo para conferir e procurar.
  const callCourier = () => {
    if (!fromPoint) return pickAddress('pickup');
    if (!toPoint) return pickAddress('dropoff');
    draftStore.set({
      pickup: fromPoint,
      dropoff: toPoint,
      when: 'agora',
      direct: null,
      // Buscar pra mim: quem recebe é o próprio cliente.
      ...(mode === 'buscar' ? { recipientSelf: true } : {}),
    });
    router.push('/pedido/revisar');
  };
  const savePlace = (rotulo: string) =>
    router.push({ pathname: '/pedido/endereco', params: { alvo: 'salvar', rotulo } });
  const [allServices, setAllServices] = useState(false);
  const services: ServiceItem[] = [
    {
      key: 'turno',
      label: 'Por turno',
      art: images.motoboy,
      onPress: () => router.push('/turno/catalogo'),
    },
    {
      key: 'comida',
      label: 'Comida',
      art: images.hamburguer,
      onPress: () => router.push('/(tabs)/food'),
    },
    {
      key: 'agendar',
      label: 'Agendar',
      art: images.agendar,
      onPress: () => startOrder({ when: 'agendar', ...(casa ? { pickup: casa } : {}) }),
    },
    {
      key: 'casa',
      label: 'Casa',
      art: images.casa,
      plain: true,
      onPress: () => (casa ? startOrder({ dropoff: casa }) : savePlace('Casa')),
    },
    {
      key: 'trabalho',
      label: 'Trabalho',
      art: images.trabalho,
      plain: true,
      onPress: () => (trabalho ? startOrder({ dropoff: trabalho }) : savePlace('Trabalho')),
    },
    {
      key: 'compras',
      label: 'Retirar compra',
      art: images.sacola,
      onPress: () => startOrder({ category: 'compras' }),
    },
  ];
  const { companies, company, setMode } = useCompanyMode();
  const { unread } = useInboxContext();
  const rewards = useMyRewards();
  const gift = useGift();
  // O aviso do presente espera a animação de abertura terminar.
  const [afterIntro, setAfterIntro] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setAfterIntro(true), 2600);
    return () => clearTimeout(t);
  }, []);
  const banners = useHomeBanners(client, profile?.city_id);
  const pickupFav = favs[0] ? { pickup: favs[0] } : {};
  // Cada banner dispara uma ação fixa do app (o painel não aceita link livre).
  const onBanner = (b: HomeBanner) => {
    switch (b.action) {
      case 'enviar':
        return startOrder(pickupFav);
      case 'retirar':
        return fetchFor();
      case 'agendar':
        return startOrder({ when: 'agendar', ...pickupFav });
      case 'documentos':
        return startOrder({ category: 'documentos', ...pickupFav });
      case 'compras':
        return startOrder({ category: 'compras' });
      case 'turno':
        return router.push('/turno/catalogo');
      case 'food':
        return router.push(
          b.action_value
            ? { pathname: '/(tabs)/food', params: { cat: b.action_value } }
            : '/(tabs)/food',
        );
      case 'restaurante':
        return b.action_value ? router.push(`/food/${b.action_value}`) : undefined;
      case 'rewards':
        return router.push('/rewards');
      case 'indique':
        return router.push('/rewards/indique');
      case 'missoes':
        return router.push('/rewards/missoes');
    }
  };
  const giftValue = rewards.data?.coupons.find((c) => c.code === gift?.code)?.value;

  return (
    <Screen bottomInset={BOTTOM_TAB_BAR_CLEARANCE} background={visual.bg}>
      <View style={styles.header}>
        <Logo size={20} />
        <View style={styles.row}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={unread ? `Notificações, ${unread} novas` : 'Notificações'}
            onPress={() => router.push('/notificacoes')}
            style={styles.round}
          >
            <Icon name="Bell" size={20} color={visual.ink} />
            {unread > 0 ? <View style={styles.bellDot} /> : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Perfil"
            onPress={() => router.push('/(tabs)/perfil')}
            style={[styles.round, { backgroundColor: visual.soft }]}
          >
            <Text style={styles.initials}>{initials}</Text>
          </Pressable>
        </View>
      </View>

      {companies.length && company ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.modes}
        >
          <Chip
            label="Pessoal"
            icon="User"
            size="sm"
            selected={!company}
            onPress={() => setMode(null)}
          />
          {companies.map((c) => (
            <Chip
              key={c.id}
              label={c.trade_name}
              icon="Building2"
              size="sm"
              selected={company?.id === c.id}
              onPress={() => setMode(c.id)}
            />
          ))}
        </ScrollView>
      ) : null}
      {profile ? (
        <PushPromptCard
          reason="Saiba na hora quando o motoboy aceitar, coletar e entregar."
          onEnable={() => enableWebPush(client, profile.id)}
        />
      ) : null}
      {!online ? <OfflineBanner /> : null}
      {company ? (
        <CompanyHome company={company} />
      ) : (
        <>
          <WelcomeCard name={profile?.full_name ?? null} />
          <ModeSwitch mode={mode} onChange={switchMode} />
          <RouteCard
            from={fromText}
            to={toText}
            fromPlaceholder={mode === 'enviar' ? 'Onde retirar?' : 'Onde vamos buscar?'}
            toPlaceholder={mode === 'enviar' ? 'Para onde vai?' : 'Onde entregar?'}
            onFrom={() => pickAddress('pickup')}
            onTo={() => pickAddress('dropoff')}
          />
          <CallButton onPress={callCourier} />

          {active ? (
            <ActiveOrderCard
              status={active.status}
              code={active.code}
              destination={formatPoint(active.dropoff)}
              courier={activeCourier}
              minutes={
                active.status === 'coletado' || active.status === 'em_transito'
                  ? (active.duration_min ?? null)
                  : null
              }
              onPress={() => router.push(`/pedido/${active.id}`)}
            />
          ) : null}

          {!online ? (
            <OfflineRetry
              onRetry={() => {
                if (typeof window !== 'undefined' && window.navigator?.onLine) void load();
              }}
            />
          ) : null}

          <MoreServices items={services.slice(0, 4)} onAll={() => setAllServices(true)} />

          <BannerCarousel
            title="Envios e retiradas"
            testID="banners-envios"
            banners={banners.envios}
            onPress={onBanner}
          />
          <BannerCarousel
            title="No Food"
            testID="banners-food"
            banners={banners.food}
            onPress={onBanner}
          />
        </>
      )}

      <BottomSheet
        visible={allServices}
        onClose={() => setAllServices(false)}
        title="Todos os serviços"
      >
        <View style={styles.allList}>
          {services.map((it) => (
            <Pressable
              key={it.key}
              accessibilityRole="button"
              accessibilityLabel={it.label}
              onPress={() => {
                setAllServices(false);
                it.onPress();
              }}
              style={styles.allRow}
            >
              <Image source={it.art} resizeMode="contain" style={styles.allArt} />
              <Text style={styles.allLabel}>{it.label}</Text>
              <Icon name="ChevronRight" size={18} color="#8C8C87" />
            </Pressable>
          ))}
        </View>
      </BottomSheet>
      <Modal
        visible={soon !== null}
        onClose={() => setSoon(null)}
        icon="Info"
        title="Em breve"
        description={soon ?? ''}
        cancelLabel="Entendi"
      />
      <Modal
        visible={afterIntro && !!gift && !gift.seen}
        onClose={() => giftStore.patch({ seen: true })}
        icon="Gift"
        title={`${gift?.referrer ?? 'Seu amigo'} te deu ${giftValue ? brl(giftValue) : 'um desconto'}`}
        description="Presente de boas-vindas no seu primeiro pedido do MotoFreela Food. O desconto entra sozinho no checkout."
        confirmLabel="Resgatar e pedir"
        cancelLabel="Depois"
        onConfirm={() => {
          if (gift) bagStore.set({ coupon: gift.code, redemption: null });
          giftStore.patch({ seen: true, dismissed: false });
          router.push('/(tabs)/food');
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  allList: { gap: 4, paddingBottom: 8 },
  allRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8 },
  allArt: { width: 44, height: 44 },
  allLabel: { flex: 1, fontFamily: fontFamily.bodyMedium, fontSize: 16, color: '#141414' },
  modes: { gap: 8, paddingRight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 11,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.error,
    borderWidth: 1.5,
    borderColor: visual.bg,
  },
  initials: { fontFamily: fontFamily.display, fontSize: 14, fontWeight: '700', color: visual.ink },
});
