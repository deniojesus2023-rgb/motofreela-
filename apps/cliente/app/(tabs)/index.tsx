import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth, useCity, useInboxContext } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import {
  Badge,
  Card,
  Chip,
  Icon,
  Logo,
  MapChips,
  MiniMap,
  Modal,
  PushPromptCard,
  Screen,
  Text,
  type LatLng,
} from '@motofreela/ui/native';
import { ACTIVE, STATUS_CHIP } from '../../src/status';
import { useCompanyMode } from '../../src/company';
import { CompanyHome } from '../../src/CompanyHome';
import { enableWebPush } from '../../src/push';
import { useMyRewards } from '../../src/rewards';
import { RewardsHomeCard } from '../../src/RewardsUI';
import { MoreServices, PlaceChip } from '../../src/InicioUI';
import { SendTiles, TopPills, TrackRow } from '../../src/InicioTop';
import { BannerCarousel, useHomeBanners, type HomeBanner } from '../../src/HomeBanners';
import { OfflineBanner, OfflineRetry, useOnline } from '../../src/Offline';
import { visual } from '../../src/visual';
import { giftStore, useGift } from '../../src/customerRef';
import { bagStore, brl } from '../../src/food';
import { draftStore, formatPoint, ORDER_SELECT, type OrderRow, type Point } from '../../src/orders';
import { CLIENTE_TAB_CLEARANCE } from '../../src/ClienteTabBar';

/** Rua e número, sem o bairro (cabe nos atalhos). */
const streetLine = (p: Point) => (p.number ? `${p.street}, ${p.number}` : p.street);

interface Fav extends Point {
  id: string;
}

/** 01 · Início */
export default function Inicio() {
  const { client, profile } = useAuth();
  const online = useOnline();
  const [couriers, setCouriers] = useState<LatLng[]>([]);
  const [favs, setFavs] = useState<Fav[]>([]);
  const [recent, setRecent] = useState<OrderRow[]>([]);
  const [soon, setSoon] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!profile) return;
    const [c, f, o] = await Promise.all([
      client.rpc('nearby_couriers', { p_city: profile.city_id ?? '' }),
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
    setCouriers(c.data ?? []);
    setFavs((f.data ?? []).map((a) => ({ ...a, address_id: a.id })));
    setRecent((o.data as unknown as OrderRow[]) ?? []);
  }, [client, profile]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const [trackMsg, setTrackMsg] = useState<string | null>(null);
  const track = async (raw: string) => {
    if (!profile) return;
    const up = raw.toUpperCase().replace(/\s+/g, '');
    const code = /^\d+$/.test(up) ? `MF-${up}` : up;
    setTrackMsg(null);
    const { data } = await client
      .from('orders')
      .select('id')
      .eq('customer_id', profile.id)
      .eq('code', code)
      .maybeSingle();
    if (data?.id) router.push(`/pedido/${data.id}`);
    else setTrackMsg(`Não achamos a entrega ${code} na sua conta.`);
  };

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
  const { companies, company, setMode } = useCompanyMode();
  const { unread } = useInboxContext();
  const rewards = useMyRewards();
  const gift = useGift();
  const city = useCity(client, profile?.city_id);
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
    <Screen bottomInset={CLIENTE_TAB_CLEARANCE} background={visual.bg}>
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
          <TopPills
            city={city ? city.name : null}
            pickupMin={couriers.length ? Math.max(3, 9 - couriers.length) : null}
            mode="Pessoal"
            onMode={companies[0] ? () => setMode(companies[0]?.id ?? null) : undefined}
          />
          <SendTiles
            onSend={() => startOrder(favs[0] ? { pickup: favs[0] } : {})}
            onFetch={fetchFor}
          />
          <View>
            <TrackRow
              onTrack={(c) => void track(c)}
              onSchedule={() =>
                startOrder({ when: 'agendar', ...(favs[0] ? { pickup: favs[0] } : {}) })
              }
            />
            {trackMsg ? <Text style={styles.trackMsg}>{trackMsg}</Text> : null}
          </View>

          {active ? (
            <Card
              onPress={() => router.push(`/pedido/${active.id}`)}
              accessibilityLabel="Entrega em andamento"
              bordered
            >
              <View style={styles.row}>
                <View style={styles.flex}>
                  <Text variant="label">Entrega em andamento</Text>
                  <Text variant="bodyStrong">{formatPoint(active.dropoff)}</Text>
                </View>
                <Badge
                  label={STATUS_CHIP[active.status].label}
                  tone={STATUS_CHIP[active.status].tone}
                  dot
                />
              </View>
            </Card>
          ) : null}

          {!online ? (
            <OfflineRetry
              onRetry={() => {
                if (typeof window !== 'undefined' && window.navigator?.onLine) void load();
              }}
            />
          ) : null}

          <View style={styles.places}>
            {(['Casa', 'Trabalho'] as const).map((label) => {
              const f = favs.find((x) => (x.label ?? '').toLowerCase() === label.toLowerCase());
              return (
                <PlaceChip
                  key={label}
                  label={label}
                  address={f ? streetLine(f) : 'Adicionar endereço'}
                  onPress={() => {
                    if (f) return startOrder({ dropoff: f });
                    // Sem endereço salvo: cadastra a Casa/o Trabalho e volta para a Início.
                    router.push({
                      pathname: '/pedido/endereco',
                      params: { alvo: 'salvar', rotulo: label },
                    });
                  }}
                />
              );
            })}
          </View>

          <View style={styles.more}>
            <Text style={styles.sectionTitle}>Mais serviços</Text>
            <MoreServices
              onFood={() => router.push('/(tabs)/food')}
              onPickup={() => startOrder({ category: 'compras' })}
              onShift={() => router.push('/turno/catalogo')}
            />
          </View>

          {!rewards.error ? (
            // Afastado de "Mais serviços" para os dois blocos não ficarem colados.
            <View style={styles.rewardsGap}>
              <RewardsHomeCard data={rewards.data} />
            </View>
          ) : null}

          <View style={styles.sectionHead}>
            <Text style={styles.caps} color="#747974">
              Perto de você
            </Text>
            <Text variant="small" style={styles.bold} onPress={() => router.push('/mapa')}>
              Ver mapa
            </Text>
          </View>
          <MiniMap
            others={couriers}
            route="none"
            height={130}
            rounded={22}
            interactive={false}
            padding={{ top: 40, bottom: 24, left: 40, right: 40 }}
            onPress={() => router.push('/mapa')}
            overlay={
              <MapChips
                items={[
                  { label: `${couriers.length} disponíveis`, dot: true },
                  { label: 'Coleta ~6 min' },
                ]}
              />
            }
          />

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
  trackMsg: { marginTop: 6, fontSize: 13, color: visual.sub },
  cityText: { fontSize: 13 },
  caps: { fontSize: 12, fontWeight: '600', letterSpacing: 0.72, textTransform: 'uppercase' },
  flex: { flex: 1 },
  modes: { gap: 8, paddingRight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bold: { fontWeight: '700' },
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
  city: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  places: { flexDirection: 'row', gap: 8 },
  more: { gap: 12, marginTop: 8 },
  rewardsGap: { marginTop: 14 },
  sectionTitle: {
    fontFamily: fontFamily.display,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '700',
    letterSpacing: -0.36,
    color: visual.ink,
  },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 8,
  },
});
