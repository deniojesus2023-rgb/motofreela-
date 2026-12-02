import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth, useCity, useInboxContext } from '@motofreela/auth';
import { formatBRL, formatRelativeDay, toCents } from '@motofreela/core';
import { fontFamily, palette, radius } from '@motofreela/ui';
import {
  Badge,
  Card,
  Chip,
  Icon,
  IconButton,
  ListGroup,
  ListItem,
  Logo,
  MapChips,
  MiniMap,
  Modal,
  PushPromptCard,
  Screen,
  TAB_BAR_CLEARANCE,
  Text,
  type IconName,
  type LatLng,
} from '@motofreela/ui/native';
import { ACTIVE, STATUS_CHIP } from '../../src/status';
import { useCompanyMode } from '../../src/company';
import { CompanyHome } from '../../src/CompanyHome';
import { enableWebPush } from '../../src/push';
import { multLabel, useMyRewards } from '../../src/rewards';
import { RewardsHomeCard } from '../../src/RewardsUI';
import { giftStore, useGift } from '../../src/customerRef';
import { bagStore, brl } from '../../src/food';
import {
  draftStore,
  formatPoint,
  greeting,
  ORDER_SELECT,
  type OrderRow,
  type Point,
} from '../../src/orders';

interface Fav extends Point {
  id: string;
}

const FAV_ICON: Record<string, IconName> = { casa: 'House', trabalho: 'Briefcase' };

/** 01 · Início */
export default function Inicio() {
  const { client, profile } = useAuth();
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

  const startOrder = (patch: Parameters<typeof draftStore.reset>[0] = {}) => {
    draftStore.reset(patch);
    router.push('/pedido/novo');
  };

  const first = profile?.full_name.split(' ')[0] ?? '';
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
  const giftValue = rewards.data?.coupons.find((c) => c.code === gift?.code)?.value;

  return (
    <Screen bottomInset={TAB_BAR_CLEARANCE}>
      <View style={styles.header}>
        <Logo size={20} />
        <View style={styles.row}>
          <IconButton
            icon="Bell"
            variant="plain"
            accessibilityLabel={unread ? `Notificações, ${unread} novas` : 'Notificações'}
            badge={unread > 0}
            onPress={() => router.push('/notificacoes')}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Perfil"
            onPress={() => router.push('/(tabs)/perfil')}
            style={styles.avatar}
          >
            <Text variant="bodyStrong" color={palette.lime}>
              {initials}
            </Text>
          </Pressable>
        </View>
      </View>

      {companies.length ? (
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
      {company ? (
        <CompanyHome company={company} />
      ) : (
        <>
          <View style={styles.greet}>
            {city ? (
              <View style={styles.city}>
                <Icon name="MapPin" size={15} color="#747974" />
                <Text style={styles.cityText} color="#747974">
                  {city.name}, {city.uf}
                </Text>
              </View>
            ) : null}
            <Text style={styles.hello}>
              {greeting()}
              {first ? `, ${first}` : ''}.
            </Text>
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

          <View style={styles.services}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Enviar objeto"
              onPress={() => startOrder()}
              style={styles.service}
            >
              <View style={[styles.serviceIcon, { backgroundColor: palette.lime }]}>
                <Icon name="Package" size={22} color={palette.graphite} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.serviceTitle}>Enviar objeto</Text>
                <Text style={styles.serviceSub} color="#747974">
                  Coleta em cerca de 6 min
                </Text>
              </View>
              <View style={[styles.serviceGo, { backgroundColor: palette.graphite }]}>
                <Icon name="ArrowUpRight" size={18} color="#FFFFFF" />
              </View>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Pedir comida no Food"
              onPress={() => router.push('/(tabs)/food')}
              style={[styles.service, styles.serviceLine]}
            >
              <View style={[styles.serviceIcon, { backgroundColor: '#F3F4F1' }]}>
                <Icon name="UtensilsCrossed" size={22} color={palette.graphite} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.serviceTitle}>Pedir comida</Text>
                <Text style={styles.serviceSub} color="#747974">
                  {rewards.data
                    ? `Ganhe ${multLabel(rewards.data.tier.multiplier)} pontos no Food`
                    : 'Restaurantes da cidade no Food'}
                </Text>
              </View>
              <View style={[styles.serviceGo, { backgroundColor: '#F3F4F1' }]}>
                <Icon name="ArrowUpRight" size={18} color={palette.graphite} />
              </View>
            </Pressable>
          </View>

          <View style={styles.pills}>
            {(
              [
                [
                  'ShoppingBag',
                  'Retirar',
                  'Retirar compra',
                  () => startOrder({ category: 'compras' }),
                ],
                [
                  'CalendarDays',
                  'Agendar',
                  'Agendar entrega',
                  () => startOrder({ when: 'agendar' }),
                ],
                [
                  'UserRoundPlus',
                  'Motoboy',
                  'Contratar motoboy por turno',
                  () => router.push('/turno/catalogo'),
                ],
              ] as const
            ).map(([icon, label, a11y, onPress]) => (
              <Pressable
                key={label}
                accessibilityRole="button"
                accessibilityLabel={a11y}
                onPress={onPress}
                style={styles.pill}
              >
                <Icon name={icon} size={16} color={palette.graphite} />
                <Text style={styles.pillText}>{label}</Text>
              </Pressable>
            ))}
          </View>

          {!rewards.error ? <RewardsHomeCard data={rewards.data} /> : null}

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

          {favs.length ? (
            <>
              <View style={styles.sectionHead}>
                <Text variant="title3">Endereços favoritos</Text>
              </View>
              <View style={styles.chips}>
                {favs.map((f) => (
                  <Chip
                    key={f.id}
                    label={f.label ?? f.street}
                    icon={FAV_ICON[(f.label ?? '').toLowerCase()] ?? 'Store'}
                    onPress={() => startOrder({ dropoff: f })}
                  />
                ))}
              </View>
            </>
          ) : null}

          <View style={styles.sectionHead}>
            <Text variant="title3">Entregas recentes</Text>
            <Text
              variant="small"
              style={styles.bold}
              onPress={() => router.push('/(tabs)/atividade')}
            >
              Ver tudo
            </Text>
          </View>
          {recent.length ? (
            <ListGroup>
              {recent.slice(0, 3).map((o) => (
                <ListItem
                  key={o.id}
                  icon="Package"
                  title={formatPoint(o.dropoff)}
                  subtitle={`${formatRelativeDay(new Date(o.created_at))} · ${formatBRL(toCents(Number(o.price_total)))}`}
                  right={
                    <Badge label={STATUS_CHIP[o.status].label} tone={STATUS_CHIP[o.status].tone} />
                  }
                  onPress={() => router.push(`/pedido/${o.id}`)}
                />
              ))}
            </ListGroup>
          ) : (
            <Text tone="secondary">Suas entregas aparecem aqui.</Text>
          )}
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
  greet: { gap: 6 },
  cityText: { fontSize: 13 },
  hello: {
    fontFamily: fontFamily.display,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.8,
    lineHeight: 29,
  },
  caps: { fontSize: 12, fontWeight: '600', letterSpacing: 0.72, textTransform: 'uppercase' },
  services: { borderRadius: 24, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  service: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  serviceLine: { borderTopWidth: 1, borderTopColor: '#F0F2EE' },
  serviceIcon: {
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceTitle: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.35,
  },
  serviceSub: { fontSize: 13 },
  serviceGo: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pills: { flexDirection: 'row', gap: 6 },
  pill: {
    flex: 1,
    minWidth: 0,
    height: 42,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pillText: { fontSize: 13, fontWeight: '600' },
  flex: { flex: 1 },
  modes: { gap: 8, paddingRight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bold: { fontWeight: '700' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radius.smPlus,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  city: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
