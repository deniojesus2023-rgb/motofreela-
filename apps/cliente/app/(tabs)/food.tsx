import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { fontFamily, palette } from '@motofreela/ui';
import {
  BottomSheet,
  EmptyState,
  Icon,
  Text,
  BOTTOM_TAB_BAR_CLEARANCE,
} from '@motofreela/ui/native';
import { formatPoint } from '../../src/orders';
import { bagStore, basePrice, brl, useBag, type BagLine, type FoodListing } from '../../src/food';
import { BagBar, FoodPhoto } from '../../src/FoodUI';
import { images } from '../../src/visual';
import {
  allCategoriesArt,
  categoriesFromStores,
  categoryArt,
  inCategory,
  storeKind,
  type StoreKind,
} from '../../src/foodArt';
import { BannerCarousel, useHomeBanners, type HomeBanner } from '../../src/HomeBanners';
import {
  CategoryGrid,
  F,
  FilterChip,
  FoodSkeleton,
  FoodTabs,
  HScroll,
  SectionHead,
  StoreLogo,
  StoreRow,
  type CatCell,
} from '../../src/FoodHome';

interface Dish {
  id: string;
  name: string;
  price: number;
  promo_price: number | null;
  photo_path: string | null;
  is_featured: boolean;
  restaurant: { id: string; slug: string; name: string };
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

type Tab = 'inicio' | StoreKind;
type Ordem = 'relevancia' | 'distancia' | 'tempo' | 'taxa' | 'nota';

const TAB_LABEL: Record<Tab, string> = {
  inicio: 'Início',
  restaurantes: 'Restaurantes',
  mercados: 'Mercados',
  bebidas: 'Bebidas',
};
const ORDENS: { k: Ordem; label: string }[] = [
  { k: 'relevancia', label: 'Relevância' },
  { k: 'distancia', label: 'Distância' },
  { k: 'tempo', label: 'Tempo de entrega' },
  { k: 'taxa', label: 'Taxa de entrega' },
  { k: 'nota', label: 'Nota' },
];
const DISTANCIAS = [2, 5, 10] as const;
/** Grade de categorias: 5 colunas × 2 linhas. */
const MAX_CELLS = 10;

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/** "R$ 40" quando o valor é redondo; senão "R$ 12,50". */
const brlShort = (v: number) => (Number(v) % 1 === 0 ? `R$ ${Number(v)}` : brl(v));
const temGratis = (s: FoodListing) => s.delivery.fee === 0 || s.free_above != null;

/** Aba Food: endereço, abas, busca, categorias, banners do admin, últimas lojas e lista de lojas. */
export default function Food() {
  const { client, profile } = useAuth();
  const bag = useBag();
  const [tab, setTab] = useState<Tab>('inicio');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);
  const [allCats, setAllCats] = useState(false);
  const [ordem, setOrdem] = useState<Ordem>('relevancia');
  const [gratis, setGratis] = useState(false);
  const [ate30, setAte30] = useState(false);
  const [soCupom, setSoCupom] = useState(false);
  const [maxKm, setMaxKm] = useState<number | null>(null);
  const [sheet, setSheet] = useState<'ordem' | 'distancia' | null>(null);
  const [again, setAgain] = useState(false);
  // Banner do Início pode abrir o Food já numa categoria (ex.: "Açaí").
  const { cat: catParam } = useLocalSearchParams<{ cat?: string }>();
  useEffect(() => {
    if (catParam) {
      setTab('inicio');
      setCat(catParam);
    }
  }, [catParam]);
  const [stores, setStores] = useState<FoodListing[] | null>(null);
  const [dishes, setDishes] = useState<Dish[]>([]);
  const [last, setLast] = useState<LastOrder[]>([]);
  const [coupons, setCoupons] = useState<Map<string, string>>(new Map());
  /** `null` = favoritas indisponíveis (sem login ou banco sem a tabela): o coração some. */
  const [favs, setFavs] = useState<Set<string> | null>(null);
  const banners = useHomeBanners(client, profile?.city_id).food;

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
          'id, name, price, promo_price, photo_path, is_featured, restaurant:restaurants(id, slug, name)',
        )
        .eq('is_available', true)
        .order('is_featured', { ascending: false })
        .order('position')
        .limit(200)
        .then(({ data }) => setDishes((data as unknown as Dish[]) ?? []));
      // Selo de cupom de cada loja (sem a função no banco, simplesmente não há selo).
      void client
        .rpc('food_store_coupons')
        .then(({ data }) =>
          setCoupons(
            new Map(
              ((data as unknown as { restaurant_id: string; label: string }[]) ?? []).map((c) => [
                c.restaurant_id,
                c.label,
              ]),
            ),
          ),
        );
      if (profile) {
        void client
          .rpc('food_last_orders', { p_limit: 10 })
          .then(({ data }) => setLast((data as unknown as LastOrder[]) ?? []));
        void client
          .from('food_favorites')
          .select('restaurant_id')
          .then(({ data, error }) =>
            setFavs(error ? null : new Set((data ?? []).map((f) => f.restaurant_id))),
          );
      }
    }, [client, lat, lng, profile]),
  );

  const toggleFav = (id: string) => {
    if (!favs || !profile) return;
    const on = favs.has(id);
    const next = new Set(favs);
    if (on) next.delete(id);
    else next.add(id);
    setFavs(next);
    const table = client.from('food_favorites');
    const req = on
      ? table.delete().eq('profile_id', profile.id).eq('restaurant_id', id)
      : table.insert({ profile_id: profile.id, restaurant_id: id });
    void req.then(({ error }) => {
      if (error) setFavs(favs);
    });
  };

  const all = useMemo(() => stores ?? [], [stores]);
  const storeById = useMemo(() => new Map(all.map((s) => [s.id, s])), [all]);
  // Abas: só os tipos de estabelecimento que existem no banco.
  const kinds = useMemo(() => new Set(all.map((s) => storeKind(s.category))), [all]);
  const tabs = (['inicio', 'restaurantes', 'mercados', 'bebidas'] as Tab[])
    .filter((t) => t === 'inicio' || kinds.has(t))
    .map((t) => ({ key: t, label: TAB_LABEL[t] }));
  const inTab = useMemo(
    () => (tab === 'inicio' ? all : all.filter((s) => storeKind(s.category) === tab)),
    [all, tab],
  );

  // Categorias que existem no banco, para a aba escolhida.
  const catNames = useMemo(() => categoriesFromStores(inTab.map((s) => s.category)), [inTab]);
  const catCell = (label: string): CatCell => {
    const sample = inTab.find((s) => inCategory(s.category, label));
    const art =
      categoryArt(label) ??
      (sample && storeKind(sample.category) === 'mercados' ? images.sacola : null);
    return { key: label, label, art, photo: sample?.logo_path ?? null };
  };
  const cells: CatCell[] = [
    { key: '__tudo', label: 'Tudo', art: allCategoriesArt },
    ...catNames.map(catCell),
  ];
  const gridCells =
    cells.length > MAX_CELLS && !allCats
      ? [
          ...cells.slice(0, MAX_CELLS - 1),
          { key: '__todas', label: 'Ver todas', art: null, icon: 'LayoutGrid' as const },
        ]
      : cells;
  const onCat = (c: CatCell) => {
    if (c.key === '__todas') return setAllCats(true);
    if (c.key === '__tudo') return setCat(null);
    setCat(cat === c.key ? null : c.key);
  };

  const term = norm(q.trim());
  const sorted = useMemo(() => {
    const list = inTab.filter(
      (s) =>
        (!cat || inCategory(s.category, cat)) &&
        (!gratis || temGratis(s)) &&
        (!ate30 || s.delivery.eta_min <= 30) &&
        (!soCupom || coupons.has(s.id)) &&
        (maxKm == null || (s.delivery.distance_km != null && s.delivery.distance_km <= maxKm)) &&
        (!term || norm(`${s.name} ${s.category} ${s.description ?? ''}`).includes(term)),
    );
    const key = (s: FoodListing) =>
      ordem === 'distancia'
        ? (s.delivery.distance_km ?? 9999)
        : ordem === 'tempo'
          ? s.delivery.eta_min
          : ordem === 'taxa'
            ? (s.delivery.fee ?? 9999)
            : ordem === 'nota'
              ? -Number(s.rating_avg)
              : 0;
    // Abertas sempre primeiro; dentro de cada grupo, a ordem escolhida (a do servidor é a padrão).
    return list
      .map((s, i) => ({ s, i }))
      .sort(
        (a, b) => Number(b.s.open_now) - Number(a.s.open_now) || key(a.s) - key(b.s) || a.i - b.i,
      )
      .map((x) => x.s);
  }, [inTab, cat, gratis, ate30, soCupom, maxKm, term, ordem, coupons]);

  // Busca por prato: pratos das lojas da aba, abertas primeiro.
  const foundDishes = term
    ? dishes
        .filter((d) => {
          const s = storeById.get(d.restaurant.id);
          if (!s || (tab !== 'inicio' && storeKind(s.category) !== tab)) return false;
          return norm(d.name).includes(term);
        })
        .sort(
          (a, b) =>
            Number(storeById.get(b.restaurant.id)?.open_now) -
            Number(storeById.get(a.restaurant.id)?.open_now),
        )
        .slice(0, 6)
    : [];

  // Últimas lojas: uma por restaurante, na ordem do pedido mais recente.
  const lastStores = useMemo(() => {
    const seen = new Set<string>();
    return last.filter((o) => !seen.has(o.restaurant_id) && seen.add(o.restaurant_id));
  }, [last]);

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

  // Banners do admin (seção Food): cada um dispara uma ação fixa do app.
  const onBanner = (b: HomeBanner) => {
    switch (b.action) {
      case 'food':
        setTab('inicio');
        return setCat(b.action_value || null);
      case 'restaurante':
        return b.action_value ? router.push(`/food/${b.action_value}`) : undefined;
      case 'rewards':
        return router.push('/rewards');
      case 'indique':
        return router.push('/rewards/indique');
      case 'missoes':
        return router.push('/rewards/missoes');
      default:
        return router.push('/(tabs)');
    }
  };

  const ordemLabel = ORDENS.find((o) => o.k === ordem)!.label;
  const loading = stores === null;
  const home = tab === 'inicio' && !term && !cat;
  const filtering = gratis || ate30 || soCupom || maxKm != null || !!cat || !!term;
  const clearFilters = () => {
    setGratis(false);
    setAte30(false);
    setSoCupom(false);
    setMaxKm(null);
    setCat(null);
    setQ('');
  };

  const address = bag.dropoff
    ? [bag.dropoff.street, bag.dropoff.number].filter(Boolean).join(', ') ||
      bag.dropoff.label ||
      formatPoint(bag.dropoff)
    : 'Escolher endereço';

  return (
    <SafeAreaView edges={['top']} style={styles.page}>
      <StatusBar style="dark" />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: BOTTOM_TAB_BAR_CLEARANCE + (bag.lines.length ? 96 : 0) },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* 1. Endereço */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Entregar em ${address}. Trocar endereço`}
          onPress={() =>
            router.push({
              pathname: '/pedido/endereco',
              params: { alvo: 'dropoff', destino: 'food' },
            })
          }
          style={styles.addr}
        >
          <Text style={styles.addrHint}>Entregar em</Text>
          <View style={styles.addrLine}>
            <Icon name="MapPin" size={16} color={F.ink} strokeWidth={2} />
            <Text style={styles.addrText} numberOfLines={1}>
              {address}
            </Text>
            <Icon name="ChevronDown" size={16} color={F.ink} strokeWidth={2} />
          </View>
        </Pressable>

        {/* 2. Abas */}
        {tabs.length > 1 ? (
          <FoodTabs<Tab>
            tabs={tabs}
            value={tab}
            onChange={(t) => {
              setTab(t);
              setCat(null);
              setAllCats(false);
            }}
          />
        ) : null}

        {/* 3. Busca */}
        <View style={styles.search}>
          <Icon name="Search" size={18} color={F.sub} />
          <TextInput
            value={q}
            onChangeText={setQ}
            placeholder="Buscar em Food"
            placeholderTextColor={F.sub}
            accessibilityLabel="Buscar em Food"
            style={styles.searchInput}
          />
          {q ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Limpar busca"
              onPress={() => setQ('')}
              hitSlop={8}
            >
              <Icon name="X" size={16} color={F.sub} />
            </Pressable>
          ) : null}
        </View>

        {loading ? (
          <FoodSkeleton />
        ) : !all.length ? (
          <EmptyState
            icon="Store"
            title={
              cat ? `Ainda não temos ${cat.toLowerCase()} por aqui` : 'Nenhuma loja por aqui ainda'
            }
            description="As lojas da sua região entram no Food em breve. Tente outro endereço."
          />
        ) : (
          <>
            {/* 4. Categorias */}
            {!term && catNames.length ? (
              <CategoryGrid cells={gridCells} selected={cat ?? '__tudo'} onPress={onCat} />
            ) : null}

            {/* 5. Banners do admin */}
            {home && banners.length ? (
              <BannerCarousel
                testID="food-banners"
                banners={banners}
                onPress={onBanner}
                maxCardWidth={300}
                bleed={F.gutter}
              />
            ) : null}

            {/* 6. Últimas lojas (+ Pedir de novo no Ver mais) */}
            {home && lastStores.length ? (
              <View style={styles.section}>
                <SectionHead
                  title="Últimas lojas"
                  action={again ? 'Ver menos' : 'Ver mais'}
                  onAction={() => setAgain(!again)}
                />
                <HScroll gap={16}>
                  {lastStores.map((o) => {
                    const st = storeById.get(o.restaurant_id);
                    return (
                      <Pressable
                        key={o.restaurant_id}
                        accessibilityRole="button"
                        accessibilityLabel={`Abrir ${o.restaurant}`}
                        onPress={() => router.push(`/food/${o.slug}`)}
                        style={styles.lastItem}
                      >
                        <StoreLogo
                          path={o.logo_path}
                          category={st?.category ?? ''}
                          size={68}
                          grey={st ? !st.open_now : false}
                        />
                        <Text style={styles.lastName} numberOfLines={1}>
                          {o.restaurant}
                        </Text>
                      </Pressable>
                    );
                  })}
                </HScroll>
                {again ? (
                  <View style={styles.againList}>
                    <Text style={styles.againTitle}>Pedir de novo</Text>
                    {last.map((o) => (
                      <View key={o.id} style={styles.again}>
                        <FoodPhoto
                          path={o.items[0]?.photo_path ?? o.logo_path}
                          style={styles.againPhoto}
                          radius={12}
                        />
                        <View style={styles.flex}>
                          <Text style={styles.againName} numberOfLines={1}>
                            {o.items[0]?.name}
                            {o.items.length > 1 ? ` + ${o.items.length - 1}` : ''}
                          </Text>
                          <Text style={styles.againMeta} numberOfLines={1}>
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
                  </View>
                ) : null}
              </View>
            ) : null}

            {/* Busca: pratos encontrados */}
            {foundDishes.length ? (
              <View style={styles.section}>
                <SectionHead title="Pratos" />
                {foundDishes.map((d) => {
                  const st = storeById.get(d.restaurant.id);
                  return (
                    <Pressable
                      key={d.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${d.name}, ${d.restaurant.name}, ${brl(basePrice(d))}`}
                      onPress={() => router.push(`/food/${d.restaurant.slug}/${d.id}`)}
                      style={[styles.dish, st && !st.open_now && styles.dim]}
                    >
                      <FoodPhoto path={d.photo_path} style={styles.dishPhoto} radius={12} />
                      <View style={styles.flex}>
                        <Text style={styles.againName} numberOfLines={1}>
                          {d.name}
                        </Text>
                        <Text style={styles.againMeta} numberOfLines={1}>
                          {d.restaurant.name}
                        </Text>
                      </View>
                      <Text style={styles.dishPrice}>{brl(basePrice(d))}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {/* 7. Lojas + filtros */}
            <View style={styles.section}>
              <SectionHead title="Lojas" />
              <HScroll>
                <FilterChip
                  label={ordem === 'relevancia' ? 'Ordenar' : ordemLabel}
                  caret
                  on={ordem !== 'relevancia'}
                  onPress={() => setSheet('ordem')}
                />
                <FilterChip label="Entrega grátis" on={gratis} onPress={() => setGratis(!gratis)} />
                <FilterChip label="Até 30 min" on={ate30} onPress={() => setAte30(!ate30)} />
                {coupons.size ? (
                  <FilterChip label="Cupons" on={soCupom} onPress={() => setSoCupom(!soCupom)} />
                ) : null}
                {lat != null ? (
                  <FilterChip
                    label={maxKm != null ? `Até ${maxKm} km` : 'Distância'}
                    caret
                    on={maxKm != null}
                    onPress={() => setSheet('distancia')}
                  />
                ) : null}
              </HScroll>

              {/* 8. Lista */}
              {sorted.length ? (
                <View>
                  {sorted.map((st, i) => (
                    <StoreRow
                      key={st.id}
                      store={st}
                      promo={
                        coupons.get(st.id) ??
                        (st.free_above != null && st.delivery.fee !== 0
                          ? `Frete grátis acima de ${brlShort(st.free_above)}`
                          : null)
                      }
                      fav={favs ? favs.has(st.id) : undefined}
                      onFav={() => toggleFav(st.id)}
                      onPress={() => router.push(`/food/${st.slug}`)}
                      last={i === sorted.length - 1}
                    />
                  ))}
                </View>
              ) : (
                <EmptyState
                  icon="Search"
                  title={
                    cat && !term && !inTab.some((s) => inCategory(s.category, cat))
                      ? `Ainda não temos ${cat.toLowerCase()} por aqui`
                      : 'Nada encontrado'
                  }
                  description="Tente outro nome, categoria ou filtro."
                  actionLabel={filtering ? 'Limpar filtros' : undefined}
                  onAction={filtering ? clearFilters : undefined}
                />
              )}
            </View>
          </>
        )}
      </ScrollView>
      <BagBar bottom={BOTTOM_TAB_BAR_CLEARANCE + 12} />

      <BottomSheet visible={sheet === 'ordem'} onClose={() => setSheet(null)} title="Ordenar por">
        {ORDENS.filter((o) => o.k !== 'distancia' || lat != null).map((o) => (
          <Option
            key={o.k}
            label={o.label}
            on={ordem === o.k}
            onPress={() => {
              setOrdem(o.k);
              setSheet(null);
            }}
          />
        ))}
      </BottomSheet>
      <BottomSheet visible={sheet === 'distancia'} onClose={() => setSheet(null)} title="Distância">
        {[...DISTANCIAS, null].map((d) => (
          <Option
            key={d ?? 'qualquer'}
            label={d == null ? 'Qualquer distância' : `Até ${d} km`}
            on={maxKm === d}
            onPress={() => {
              setMaxKm(d);
              setSheet(null);
            }}
          />
        ))}
      </BottomSheet>
    </SafeAreaView>
  );
}

function Option({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected: on }}
      onPress={onPress}
      style={styles.option}
    >
      <Text style={[styles.optionText, on && styles.optionOn]}>{label}</Text>
      {on ? <Icon name="Check" size={18} color={F.ink} strokeWidth={2.2} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  flex: { flex: 1 },
  content: { paddingHorizontal: F.gutter, paddingTop: 6, gap: 18 },
  dim: { opacity: 0.55 },
  addr: { alignItems: 'center', alignSelf: 'center', maxWidth: '86%', gap: 1, minHeight: 44 },
  addrHint: { fontFamily: fontFamily.body, fontSize: 12, color: F.sub },
  addrLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  addrText: { fontFamily: fontFamily.display, fontSize: 15, color: F.ink, flexShrink: 1 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: F.fill,
  },
  searchInput: { flex: 1, height: '100%', fontFamily: fontFamily.body, fontSize: 15, color: F.ink },
  section: { gap: 12 },
  lastItem: { width: 72, alignItems: 'center', gap: 6 },
  lastName: { fontFamily: fontFamily.body, fontSize: 12, color: F.ink, maxWidth: 72 },
  againList: { gap: 8 },
  againTitle: { fontFamily: fontFamily.bodySemibold, fontSize: 14, color: F.ink },
  again: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 16,
    backgroundColor: F.fill,
  },
  againPhoto: { width: 44, height: 44 },
  againName: { fontFamily: fontFamily.bodySemibold, fontSize: 14, color: F.ink },
  againMeta: { fontFamily: fontFamily.body, fontSize: 12, color: F.sub },
  againBtn: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: F.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dish: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dishPhoto: { width: 52, height: 52 },
  dishPrice: { fontFamily: fontFamily.bodySemibold, fontSize: 14, color: F.ink },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    borderBottomWidth: 1,
    borderBottomColor: F.line,
  },
  optionText: { fontFamily: fontFamily.body, fontSize: 15, color: F.ink },
  optionOn: { fontFamily: fontFamily.bodySemibold },
});
