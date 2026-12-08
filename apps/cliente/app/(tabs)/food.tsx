import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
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
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { formatPoint } from '../../src/orders';
import {
  bagStore,
  basePrice,
  brl,
  etaLabel,
  hoursLabel,
  ratingLabel,
  useBag,
  type BagLine,
  type FoodListing,
} from '../../src/food';
import { BagBar, FoodPhoto } from '../../src/FoodUI';
import { screenTitle, visual } from '../../src/visual';
import { allCategoriesArt, categoryArt, categoryRow, inCategory } from '../../src/foodArt';
import { CLIENTE_TAB_CLEARANCE } from '../../src/ClienteTabBar';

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
type Ordem = 'relevancia' | 'perto' | 'rapido' | 'avaliado';

const ORDENS: {
  k: Exclude<Ordem, 'relevancia'>;
  label: string;
  icon: 'MapPin' | 'Clock' | 'Star';
}[] = [
  { k: 'perto', label: 'Mais perto', icon: 'MapPin' },
  { k: 'rapido', label: 'Mais rápido', icon: 'Clock' },
  { k: 'avaliado', label: 'Melhor avaliado', icon: 'Star' },
];

const temGratis = (s: FoodListing) => s.delivery.fee === 0 || s.free_above != null;

/** Situação da loja agora: "Aberto até 23h", "Abre às 18h"… */
const situacao = (s: FoodListing) =>
  s.opening_hours
    ? hoursLabel({ opening_hours: s.opening_hours, is_open: s.is_open ?? true }, s.open_now)
    : s.open_now
      ? 'Aberto agora'
      : 'Fechado agora';

/** Taxa de entrega no cartão da loja. */
const taxaLabel = (s: FoodListing) =>
  s.delivery.fee === 0 ? 'Entrega grátis' : s.delivery.fee != null ? brl(s.delivery.fee) : null;

/** 22d · Food: busca, Pedir de novo, Pratos e Restaurantes. */
export default function Food() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const [aba, setAba] = useState<Aba>('restaurantes');
  const [ordem, setOrdem] = useState<Ordem>('relevancia');
  const [gratis, setGratis] = useState(false);
  const [filtros, setFiltros] = useState(false);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  // Banner do Início pode abrir o Food já numa categoria (ex.: "Açaí").
  const { cat: catParam } = useLocalSearchParams<{ cat?: string }>();
  useEffect(() => {
    if (catParam) {
      setAba('restaurantes');
      setCat(catParam);
    }
  }, [catParam]);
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
  const categories = useMemo(() => categoryRow((stores ?? []).map((s) => s.category)), [stores]);
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const term = norm(q.trim());

  const sortedStores = useMemo(() => {
    const list = (stores ?? []).filter((s) => !gratis || temGratis(s));
    const key = (s: FoodListing) =>
      ordem === 'perto'
        ? (s.delivery.distance_km ?? 9999)
        : ordem === 'rapido'
          ? s.delivery.eta_min
          : ordem === 'avaliado'
            ? -Number(s.rating_avg)
            : 0;
    // Abertas sempre primeiro; dentro de cada grupo, a ordem escolhida (a do servidor é a padrão).
    return list
      .map((s, i) => ({ s, i }))
      .sort(
        (a, b) => Number(b.s.open_now) - Number(a.s.open_now) || key(a.s) - key(b.s) || a.i - b.i,
      )
      .map((x) => x.s);
  }, [stores, gratis, ordem]);
  const rank = useMemo(() => new Map(sortedStores.map((s, i) => [s.id, i])), [sortedStores]);

  const shownStores = sortedStores.filter(
    (s) =>
      (!cat || inCategory(s.category, cat)) &&
      (!term || norm(`${s.name} ${s.category} ${s.description ?? ''}`).includes(term)),
  );
  const openStores = shownStores.filter((s) => s.open_now);
  const closedStores = shownStores.filter((s) => !s.open_now);
  const shownDishes = (dishes ?? [])
    .filter((d) => {
      const s = storeById.get(d.restaurant.id);
      if (!s || !rank.has(s.id)) return false;
      if (cat && !inCategory(s.category, cat)) return false;
      return !term || norm(`${d.name} ${d.restaurant.name} ${s.category}`).includes(term);
    })
    .map((d, i) => ({ d, i }))
    .sort(
      (a, b) =>
        (rank.get(a.d.restaurant.id) ?? 0) - (rank.get(b.d.restaurant.id) ?? 0) || a.i - b.i,
    )
    .map((x) => x.d);
  const destaques = (dishes ?? [])
    .filter((d) => d.is_featured && openIds.has(d.restaurant.id))
    .slice(0, 8);
  /** Foto que representa cada categoria: o logo (ou a capa) da primeira loja dela. */
  const catPhoto = (c: string) => {
    const s = (stores ?? []).find((x) => x.category === c && (x.logo_path || x.cover_path));
    return s ? (s.logo_path ?? s.cover_path) : null;
  };
  const filtrando = ordem !== 'relevancia' || gratis;
  /** Categoria escolhida que ainda não tem nenhuma loja na cidade. */
  const catVazia = !!cat && !term && !(stores ?? []).some((x) => inCategory(x.category, cat));
  const vazioCat = {
    title: `Ainda não temos ${cat?.toLowerCase()} por aqui`,
    description: 'Novas lojas entram no Food com frequência. Veja as outras categorias.',
  };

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

  const storeCard = (s: FoodListing) => {
    const taxa = taxaLabel(s);
    return (
      <Pressable
        key={s.id}
        accessibilityRole="button"
        accessibilityLabel={`${s.name}, ${s.category}, ${situacao(s)}`}
        onPress={() => router.push(`/food/${s.slug}`)}
        style={[styles.store, !s.open_now && styles.closed]}
      >
        <View>
          <FoodPhoto path={s.cover_path} style={styles.cover} radius={0} icon="Store" />
          <View style={styles.logo}>
            <FoodPhoto path={s.logo_path} style={styles.logoImg} radius={22} icon="Store" />
          </View>
          <View style={styles.status}>
            <View
              style={[styles.dot, { backgroundColor: s.open_now ? palette.green : '#B4BDB2' }]}
            />
            <Text style={styles.statusText} numberOfLines={1}>
              {s.open_now && s.free_above ? `Grátis acima de ${brl(s.free_above)}` : situacao(s)}
            </Text>
          </View>
        </View>
        <View style={styles.storeBody}>
          <View style={styles.inline}>
            <Text style={styles.storeName} numberOfLines={1}>
              {s.name}
            </Text>
            {s.is_demo ? <Badge label="Demonstração" tone="neutral" /> : null}
          </View>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {s.category}
            {s.description ? ` · ${s.description}` : ''}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.meta}>
              <Icon name="Star" size={13} color={visual.ink} />
              <Text style={styles.metaText}>
                {String(s.rating_avg).replace('.', ',')}
                {s.rating_count ? ` (${ratingLabel(s.rating_count)})` : ''}
              </Text>
            </View>
            {s.open_now ? (
              <View style={styles.meta}>
                <Icon name="Clock" size={13} color={visual.ink} />
                <Text style={styles.metaText}>{etaLabel(s.delivery.eta_min)}</Text>
              </View>
            ) : null}
            {taxa ? (
              <View style={styles.meta}>
                <Icon name="Bike" size={13} color={visual.ink} />
                <Text style={styles.metaText}>{taxa}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.flex}>
      <Screen bottomInset={CLIENTE_TAB_CLEARANCE + (bag.lines.length ? 96 : 0)}>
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

        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: visual.fill }]}>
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
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ordenar e filtrar"
            accessibilityState={{ expanded: filtros }}
            onPress={() => setFiltros(!filtros)}
            style={[styles.filterBtn, { backgroundColor: filtros ? visual.lime : visual.fill }]}
          >
            <Icon name="SlidersHorizontal" size={18} color={visual.ink} />
            {filtrando && !filtros ? <View style={styles.filterDot} /> : null}
          </Pressable>
        </View>

        {filtros ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.row8}
          >
            {ORDENS.map((o) => (
              <Chip
                key={o.k}
                size="sm"
                icon={o.icon}
                label={o.label}
                selected={ordem === o.k}
                onPress={() => setOrdem(ordem === o.k ? 'relevancia' : o.k)}
              />
            ))}
            <Chip
              size="sm"
              icon="Bike"
              label="Entrega grátis"
              selected={gratis}
              onPress={() => setGratis(!gratis)}
            />
          </ScrollView>
        ) : null}

        {stores?.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.bleed}
            contentContainerStyle={styles.cats}
          >
            {[null, ...categories].map((c) => {
              const on = cat === c;
              return (
                <Pressable
                  key={c ?? 'tudo'}
                  accessibilityRole="button"
                  accessibilityLabel={c ?? 'Todas as categorias'}
                  accessibilityState={{ selected: on }}
                  onPress={() => setCat(on ? null : c)}
                  style={styles.cat}
                >
                  <View style={[styles.catRing, on && styles.catRingOn]}>
                    {(() => {
                      const art = c ? categoryArt(c) : allCategoriesArt;
                      return art ? (
                        <View style={styles.catBubble}>
                          <Image
                            source={art}
                            resizeMode="contain"
                            style={styles.catArt}
                            accessibilityIgnoresInvertColors
                          />
                        </View>
                      ) : (
                        <FoodPhoto
                          path={c ? catPhoto(c) : null}
                          style={styles.catImg}
                          radius={28}
                          icon="Store"
                        />
                      );
                    })()}
                  </View>
                  <Text style={[styles.catText, on && styles.catTextOn]} numberOfLines={1}>
                    {c ?? 'Tudo'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {destaques.length && !term && !cat ? (
          <>
            <Text variant="title3">Destaques perto de você</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.row12}
            >
              {destaques.map((d) => {
                const s = storeById.get(d.restaurant.id);
                return (
                  <Pressable
                    key={d.id}
                    accessibilityRole="button"
                    accessibilityLabel={`Destaque: ${d.name}, ${d.restaurant.name}, ${brl(basePrice(d))}`}
                    onPress={() => router.push(`/food/${d.restaurant.slug}/${d.id}`)}
                    style={styles.hl}
                  >
                    <View>
                      <FoodPhoto path={d.photo_path} style={styles.hlPhoto} radius={18} />
                      <View style={styles.tag}>
                        <Text variant="caption" color={visual.ink} style={styles.bold}>
                          Mais pedido
                        </Text>
                      </View>
                    </View>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {d.name}
                    </Text>
                    <View style={styles.hlFoot}>
                      <Text
                        variant="caption"
                        tone="secondary"
                        numberOfLines={1}
                        style={styles.flex}
                      >
                        {d.restaurant.name}
                        {s ? ` · ${s.delivery.eta_min} min` : ''}
                      </Text>
                      <Text variant="bodyStrong">{brl(basePrice(d))}</Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}

        {last.length && !term ? (
          <>
            <Text variant="title3">Pedir de novo</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.bleed}
              contentContainerStyle={styles.row10}
            >
              {last.map((o) => (
                <View key={o.id} style={[styles.again, { backgroundColor: visual.fill }]}>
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
          accessibilityLabel="Ver restaurantes ou pratos"
          size="sm"
          value={aba}
          onChange={setAba}
          options={[
            { value: 'restaurantes', label: 'Restaurantes' },
            { value: 'pratos', label: 'Pratos' },
          ]}
        />

        {stores === null || dishes === null ? (
          <View style={styles.gap12}>
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} height={200} rounded={20} />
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
                          <Text variant="caption" color={visual.ink} style={styles.bold}>
                            Mais pedido
                          </Text>
                        </View>
                      ) : freeAbove ? (
                        <View style={styles.tag}>
                          <Text variant="caption" color={visual.ink} style={styles.bold}>
                            Entrega grátis
                          </Text>
                        </View>
                      ) : null}
                      {open ? (
                        <View style={styles.add}>
                          <Icon name="Plus" size={18} color={palette.graphite} />
                        </View>
                      ) : null}
                    </View>
                    <Text variant="bodyStrong" numberOfLines={1}>
                      {d.name}
                    </Text>
                    <Text variant="caption" tone="secondary" numberOfLines={1}>
                      {d.restaurant.name} · {open ? `${s.delivery.eta_min} min` : situacao(s)}
                    </Text>
                    <Text variant="bodyStrong">{brl(basePrice(d))}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <EmptyState
              icon="Search"
              title={catVazia ? vazioCat.title : 'Nada encontrado'}
              description={
                catVazia ? vazioCat.description : 'Tente outro nome de prato, loja ou filtro.'
              }
            />
          )
        ) : shownStores.length ? (
          <View style={styles.gap12}>
            {openStores.map(storeCard)}
            {closedStores.length ? (
              <View style={styles.closedHead}>
                <Text variant="title3">Fechados agora</Text>
                <Text variant="caption" tone="secondary">
                  Veja o cardápio e volte no horário de abertura.
                </Text>
              </View>
            ) : null}
            {closedStores.map(storeCard)}
          </View>
        ) : (
          <EmptyState
            icon="Store"
            title={
              catVazia
                ? vazioCat.title
                : stores.length
                  ? 'Nada encontrado'
                  : 'Nenhuma loja por aqui ainda'
            }
            description={
              catVazia
                ? vazioCat.description
                : stores.length
                  ? 'Tente outro nome, categoria ou filtro.'
                  : 'Os restaurantes da cidade entram em breve.'
            }
          />
        )}
      </Screen>
      <BagBar bottom={CLIENTE_TAB_CLEARANCE + 12} />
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
  searchRow: { flexDirection: 'row', gap: 8 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterDot: {
    position: 'absolute',
    top: 11,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: visual.green,
  },
  bleed: { marginHorizontal: -20, flexGrow: 0 },
  row8: { gap: 8, paddingHorizontal: 20 },
  row10: { gap: 10, paddingHorizontal: 20 },
  row12: { gap: 12, paddingHorizontal: 20 },
  gap12: { gap: 12 },
  cats: { gap: 14, paddingHorizontal: 20 },
  cat: { width: 64, alignItems: 'center', gap: 6 },
  catRing: { padding: 2, borderRadius: 32, borderWidth: 2, borderColor: 'transparent' },
  catRingOn: { borderColor: visual.lime },
  catImg: { width: 56, height: 56 },
  catBubble: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: visual.fill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // A ilustração passa um pouco do círculo, como na referência.
  catArt: { width: 60, height: 60, marginTop: -6 },
  catText: { fontSize: 12, lineHeight: 16, color: visual.sub, fontWeight: '500' },
  catTextOn: { color: visual.ink, fontWeight: '700' },
  hl: { width: 232, gap: 2 },
  hlPhoto: { width: 232, height: 140, marginBottom: 6 },
  hlFoot: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
  closed: { opacity: 0.6 },
  dishPhoto: { width: '100%', aspectRatio: 1.25, marginBottom: 6 },
  tag: {
    position: 'absolute',
    left: 8,
    top: 8,
    backgroundColor: palette.lime,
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
    borderColor: visual.line,
    backgroundColor: '#FFFFFF',
  },
  cover: { height: 120, width: '100%' },
  logo: {
    position: 'absolute',
    left: 14,
    bottom: -22,
    padding: 3,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
  },
  logoImg: { width: 44, height: 44 },
  status: {
    position: 'absolute',
    right: 10,
    top: 10,
    maxWidth: '70%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '600', color: visual.ink, flexShrink: 1 },
  storeBody: { gap: 4, paddingHorizontal: 14, paddingTop: 28, paddingBottom: 14 },
  storeName: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: 16,
    color: visual.ink,
    flexShrink: 1,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: visual.fill,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  metaText: { fontSize: 12, fontWeight: '600', color: visual.ink },
  closedHead: { gap: 2, marginTop: 8 },
});
