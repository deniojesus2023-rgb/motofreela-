import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import {
  Badge,
  Chip,
  EmptyState,
  Icon,
  Screen,
  Segmented,
  Skeleton,
  TAB_BAR_CLEARANCE,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { formatPoint } from '../../src/orders';
import {
  bagStore,
  basePrice,
  brl,
  etaLabel,
  useBag,
  type BagLine,
  type FoodListing,
} from '../../src/food';
import { BagBar, FoodPhoto } from '../../src/FoodUI';
import { screenTitle } from '../../src/visual';

interface Dish {
  id: string;
  name: string;
  price: number;
  promo_price: number | null;
  photo_path: string | null;
  is_featured: boolean;
  restaurant: {
    id: string;
    slug: string;
    name: string;
    prep_time_min: number;
    delivery_fee_rule: { free_above?: number };
  };
}
interface LastOrder {
  id: string;
  restaurant_id: string;
  slug: string;
  restaurant: string;
  logo_path: string | null;
  items: {
    item_id: string;
    name: string;
    qty: number;
    unit_price: number;
    photo_path: string | null;
    options: { id: string; name: string }[];
    notes: string | null;
  }[];
  total: number;
}

type Aba = 'pratos' | 'restaurantes';

/** 22d · Food: busca, Pedir de novo, Pratos e Restaurantes. */
export default function Food() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const [aba, setAba] = useState<Aba>('pratos');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [stores, setStores] = useState<FoodListing[] | null>(null);
  const [dishes, setDishes] = useState<Dish[] | null>(null);
  const [last, setLast] = useState<LastOrder[]>([]);

  // Endereço padrão: o último usado no Food ou o favorito da conta.
  useEffect(() => {
    if (bag.dropoff || !profile) return;
    void client
      .from('addresses')
      .select('id, label, street, number, district, lat, lng')
      .eq('owner_profile_id', profile.id)
      .order('is_favorite', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data)
          bagStore.set({
            dropoff: {
              address_id: data.id,
              label: data.label,
              street: data.street,
              number: data.number,
              district: data.district,
              lat: data.lat,
              lng: data.lng,
            },
          });
      });
  }, [bag.dropoff, client, profile]);

  const lat = bag.dropoff?.lat ?? null;
  const lng = bag.dropoff?.lng ?? null;
  useFocusEffect(
    useCallback(() => {
      void client
        .rpc('food_restaurants', { p_lat: lat ?? undefined, p_lng: lng ?? undefined })
        .then(({ data }) => setStores((data as unknown as FoodListing[]) ?? []));
      void client
        .from('menu_items')
        .select(
          'id, name, price, promo_price, photo_path, is_featured, restaurant:restaurants(id, slug, name, prep_time_min, delivery_fee_rule)',
        )
        .eq('is_available', true)
        .order('is_featured', { ascending: false })
        .order('position')
        .limit(60)
        .then(({ data }) => setDishes((data as unknown as Dish[]) ?? []));
      if (profile)
        void client
          .rpc('food_last_orders', { p_limit: 5 })
          .then(({ data }) => setLast((data as unknown as LastOrder[]) ?? []));
    }, [client, lat, lng, profile]),
  );

  const openIds = useMemo(
    () => new Set((stores ?? []).filter((s) => s.open_now).map((s) => s.id)),
    [stores],
  );
  const storeById = useMemo(() => new Map((stores ?? []).map((s) => [s.id, s])), [stores]);
  const categories = useMemo(() => [...new Set((stores ?? []).map((s) => s.category))], [stores]);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const term = norm(q.trim());

  const shownStores = (stores ?? []).filter(
    (s) =>
      (!cat || s.category === cat) &&
      (!term || norm(`${s.name} ${s.category} ${s.description ?? ''}`).includes(term)),
  );
  const shownDishes = (dishes ?? []).filter((d) => {
    const s = storeById.get(d.restaurant.id);
    if (!s) return false;
    if (cat && s.category !== cat) return false;
    return !term || norm(`${d.name} ${d.restaurant.name} ${s.category}`).includes(term);
  });

  const reorder = (o: LastOrder) => {
    const s = storeById.get(o.restaurant_id);
    const lines: Omit<BagLine, 'key'>[] = o.items.map((i) => ({
      item_id: i.item_id,
      name: i.name,
      photo_path: i.photo_path,
      qty: i.qty,
      option_ids: i.options.map((x) => x.id),
      options_label: i.options.map((x) => x.name).join(' · '),
      unit_price: Number(i.unit_price),
      notes: i.notes ?? undefined,
    }));
    bagStore.clear();
    for (const l of lines)
      bagStore.add(
        {
          id: o.restaurant_id,
          slug: o.slug,
          name: o.restaurant,
          logo_path: o.logo_path,
          prep_time_min: s?.prep_time_min ?? 30,
        },
        l,
        true,
      );
    router.push('/food/sacola');
  };

  return (
    <View style={styles.flex}>
      <Screen bottomInset={TAB_BAR_CLEARANCE + (bag.lines.length ? 76 : 0)}>
        <View style={styles.head}>
          <Text style={screenTitle}>Food</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Trocar endereço de entrega"
            onPress={() =>
              router.push({
                pathname: '/pedido/endereco',
                params: { alvo: 'dropoff', destino: 'food' },
              })
            }
            style={styles.addr}
          >
            <Icon name="MapPin" size={16} color={colors.text} />
            <Text variant="small" numberOfLines={1} style={styles.addrText}>
              Entregar em{' '}
              <Text variant="small" style={styles.underline}>
                {bag.dropoff ? bag.dropoff.label || formatPoint(bag.dropoff) : 'escolher'}
              </Text>
            </Text>
            <Icon name="ChevronDown" size={16} color={colors.text} />
          </Pressable>
        </View>

        <View style={[styles.search, { backgroundColor: colors.surface }]}>
          <Icon name="Search" size={18} color={colors.textSecondary} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Buscar “pizza”, “açaí”, “marmita”…"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Buscar no Food"
            style={[styles.searchInput, { color: colors.text }]}
          />
          {q ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
              onPress={() => setQ('')}
              hitSlop={8}
            >
              <Icon name="X" size={16} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {last.length && !term ? (
          <>
            <Text variant="title3">Pedir de novo</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.row10}
            >
              {last.map((o) => (
                <View key={o.id} style={[styles.again, { backgroundColor: colors.surface }]}>
                  <FoodPhoto
                    path={o.items[0]?.photo_path ?? o.logo_path}
                    style={styles.againPhoto}
                    radius={12}
                  />
                  <View style={styles.flex}>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {o.items[0]?.name}
                      {o.items.length > 1 ? ` + ${o.items.length - 1}` : ''}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {o.restaurant} · {brl(o.total)}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Pedir de novo em ${o.restaurant}`}
                    onPress={() => reorder(o)}
                    style={styles.againBtn}
                  >
                    <Icon name="RefreshCw" size={16} color={palette.graphite} />
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </>
        ) : null}

        <Segmented<Aba>
          accessibilityLabel="Ver pratos ou restaurantes"
          size="sm"
          value={aba}
          onChange={setAba}
          options={[
            { value: 'pratos', label: 'Pratos' },
            { value: 'restaurantes', label: 'Restaurantes' },
          ]}
        />
        {categories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row8}
          >
            <Chip size="sm" label="Tudo" selected={!cat} onPress={() => setCat(null)} />
            {categories.map((c) => (
              <Chip
                key={c}
                size="sm"
                label={c}
                selected={cat === c}
                onPress={() => setCat(cat === c ? null : c)}
              />
            ))}
          </ScrollView>
        ) : null}

        {stores === null || dishes === null ? (
          <View style={styles.grid}>
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={210} rounded={18} style={styles.cell} />
            ))}
          </View>
        ) : aba === 'pratos' ? (
          shownDishes.length ? (
            <View style={styles.grid}>
              {shownDishes.map((d) => {
                const s = storeById.get(d.restaurant.id)!;
                const open = openIds.has(d.restaurant.id);
                const freeAbove = d.restaurant.delivery_fee_rule?.free_above;
                return (
                  <Pressable
                    key={d.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${d.name}, ${d.restaurant.name}, ${brl(basePrice(d))}`}
                    onPress={() => router.push(`/food/${d.restaurant.slug}/${d.id}`)}
                    style={[styles.cell, !open && styles.closed]}
                  >
                    <View>
                      <FoodPhoto path={d.photo_path} style={styles.dishPhoto} radius={16} />
                      {d.is_featured ? (
                        <View style={styles.tag}>
                          <Text variant="caption" color="#FFFFFF" style={styles.bold}>
                            Mais pedido
                          </Text>
                        </View>
                      ) : freeAbove ? (
                        <View style={styles.tag}>
                          <Text variant="caption" color="#FFFFFF" style={styles.bold}>
                            Entrega grátis
                          </Text>
                        </View>
                      ) : null}
                      <View style={styles.add}>
                        <Icon name="Plus" size={18} color={palette.graphite} />
                      </View>
                    </View>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {d.name}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {d.restaurant.name} · {open ? `${s.delivery.eta_min} min` : 'fechado'}
                    </Text>
                    <Text variant="bodyStrong">{brl(basePrice(d))}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="Search"
              title="Nada encontrado"
              description="Tente outro nome de prato ou loja."
            />
          )
        ) : shownStores.length ? (
          <View style={styles.gap12}>
            {shownStores.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityLabel={`${s.name}, ${s.category}, ${s.open_now ? 'aberto' : 'fechado'}`}
                onPress={() => router.push(`/food/${s.slug}`)}
                style={[styles.store, !s.open_now && styles.closed]}
              >
                <FoodPhoto path={s.cover_path} style={styles.cover} radius={0} icon="Store" />
                <View style={styles.storeBody}>
                  <View style={styles.flex}>
                    <View style={styles.inline}>
                      <Text style={styles.storeName} numberOfLines={1}>
                        {s.name}
                      </Text>
                      {s.is_demo ? <Badge label="Demonstração" tone="neutral" /> : null}
                    </View>
                    <Text variant="caption" tone="secondary" numberOfLines={2}>
                      {s.category} · ★ {String(s.rating_avg).replace('.', ',')} ·{' '}
                      {s.open_now ? etaLabel(s.delivery.eta_min) : 'Fechado agora'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.storeTag,
                      { backgroundColor: s.open_now ? '#F1FCCB' : colors.fill },
                    ]}
                  >
                    <Text style={styles.storeTagText}>
                      {!s.open_now
                        ? 'Fechado'
                        : s.free_above
                          ? `Grátis acima de ${brl(s.free_above)}`
                          : s.delivery.fee === 0
                            ? 'Entrega grátis'
                            : 'Aberto'}
                    </Text>
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        ) : (
          <EmptyState
            icon="Store"
            title={stores.length ? 'Nada encontrado' : 'Nenhuma loja por aqui ainda'}
            description={
              stores.length
                ? 'Tente outro nome ou categoria.'
                : 'Os restaurantes da cidade entram em breve.'
            }
          />
        )}
      </Screen>
      <BagBar bottom={TAB_BAR_CLEARANCE - 8} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  underline: { textDecorationLine: 'underline', fontWeight: '600' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 12,
  },
  addr: { flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '62%', minHeight: 44 },
  addrText: { flexShrink: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  row10: { gap: 10, paddingRight: 20 },
  row8: { gap: 8, paddingRight: 20 },
  gap12: { gap: 12 },
  again: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: 260,
    padding: 10,
    borderRadius: 18,
  },
  againPhoto: { width: 48, height: 48 },
  againBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  cell: { width: '47.5%', flexGrow: 1, gap: 2 },
  closed: { opacity: 0.55 },
  dishPhoto: { width: '100%', aspectRatio: 1.25, marginBottom: 6 },
  tag: {
    position: 'absolute',
    left: 8,
    top: 8,
    backgroundColor: palette.graphite,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  add: {
    position: 'absolute',
    right: 8,
    bottom: 14,
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  store: {
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#EBEEE8',
    backgroundColor: '#FFFFFF',
  },
  cover: { height: 104, width: '100%' },
  storeBody: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14 },
  storeName: { fontFamily: fontFamily.bodySemibold, fontSize: 16, color: '#3B463C', flexShrink: 1 },
  storeTag: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, maxWidth: '50%' },
  storeTagText: { fontSize: 12, fontWeight: '600', color: '#3B463C' },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
