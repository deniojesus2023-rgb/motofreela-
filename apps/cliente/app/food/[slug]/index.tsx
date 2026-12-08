import { useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import {
  BottomSheet,
  Button,
  EmptyState,
  Icon,
  IconButton,
  Modal,
  Skeleton,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  bagCount,
  bagStore,
  basePrice,
  brl,
  etaLabel,
  hoursLabel,
  ratingLabel,
  useBag,
  useMenu,
  type FoodItem,
  type FoodStore,
} from '../../../src/food';
import { BagBar, FoodPhoto, QtyPill } from '../../../src/FoodUI';
import { FoodBanners } from '../../../src/FoodBanners';

/** Aberta agora (mesma regra do banco: chave + horário de hoje, Brasília). */
function openNow(s: FoodStore): boolean {
  if (!s.is_open) return false;
  if (!s.opening_hours.length) return true;
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return s.opening_hours.some((h) => {
    const o = toMin(h.open);
    const c = toMin(h.close);
    if (h.dow === now.getDay()) return c > o ? mins >= o && mins < c : mins >= o || mins < c;
    if (h.dow === (now.getDay() + 6) % 7) return c < o && mins < c;
    return false;
  });
}

/** Ícone da categoria pelo nome (o restaurante escreve livre: "Combos", "Burgers", "Bebidas"…). */
const CAT_ICONS: [RegExp, IconName][] = [
  [/combo|kit|promo/i, 'ShoppingBag'],
  [/burg|lanche|hamb|sandu|smash/i, 'Sandwich'],
  [/pizza/i, 'Pizza'],
  [/por[cç]|petisc|frit|acompanh|salgad/i, 'Popcorn'],
  [/bebid|suco|refri|drink|água|agua/i, 'CupSoda'],
  [/cerve|chopp/i, 'Beer'],
  [/a[cç]a[ií]|sorvet|gelad/i, 'IceCreamBowl'],
  [/doce|sobremes|bolo|torta/i, 'Cake'],
  [/caf[eé]|padar/i, 'Coffee'],
  [/salad|veg|fit/i, 'Salad'],
  [/frango|galet|asinha/i, 'Drumstick'],
  [/peixe|sushi|japon|temaki/i, 'Fish'],
  [/carne|churras|espet/i, 'Beef'],
  [/sopa|caldo|marmit|prato|almo[cç]|executiv/i, 'Soup'],
];
const catIcon = (name: string): IconName =>
  CAT_ICONS.find(([re]) => re.test(name))?.[1] ?? 'UtensilsCrossed';

/** Selo do produto: promoção, mais pedido, novo ou vegetariano. */
function itemBadge(it: FoodItem): string | null {
  if (it.promo_price != null && it.promo_price < it.price) {
    const pct = Math.round((1 - it.promo_price / it.price) * 100);
    if (pct > 0) return `-${pct}%`;
  }
  if (it.is_featured) return 'MAIS PEDIDO';
  const tags = it.tags.map((t) => t.toLowerCase());
  if (tags.includes('novo')) return 'NOVO';
  if (tags.includes('vegetariano')) return 'VEGETARIANO';
  return null;
}

type Sort = 'relevancia' | 'menor' | 'maior';
const GRID_PREVIEW = 4;

/** 21c · Cardápio da loja no modelo da referência (também abre pelo link /food/{slug}, sem login). */
export default function Cardapio() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const { store, cats, items, banners } = useMenu(client, slug);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('todos');
  const [swap, setSwap] = useState<FoodItem | null>(null);
  const [filters, setFilters] = useState(false);
  const [sort, setSort] = useState<Sort>('relevancia');
  const [onlyPromo, setOnlyPromo] = useState(false);

  const open = store ? openNow(store) : false;
  const term = q.trim().toLowerCase();
  const filtering = onlyPromo || sort !== 'relevancia';

  const sections = useMemo(() => {
    const filt = (list: FoodItem[]) => {
      let out = list;
      if (term)
        out = out.filter((i) => `${i.name} ${i.description ?? ''}`.toLowerCase().includes(term));
      if (onlyPromo) out = out.filter((i) => i.promo_price != null && i.promo_price < i.price);
      if (sort !== 'relevancia')
        out = [...out].sort((a, b) =>
          sort === 'menor' ? basePrice(a) - basePrice(b) : basePrice(b) - basePrice(a),
        );
      return out;
    };
    const out: { id: string; name: string; list: FoodItem[] }[] = [];
    for (const c of cats) {
      const list = filt(items.filter((i) => i.category_id === c.id));
      if (list.length) out.push({ id: c.id, name: c.name, list });
    }
    const loose = filt(items.filter((i) => !i.category_id));
    if (loose.length) out.push({ id: 'outros', name: 'Outros', list: loose });
    return out;
  }, [cats, items, term, onlyPromo, sort]);
  const popular = useMemo(() => items.filter((i) => i.is_featured), [items]);

  if (store === undefined) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.pad}>
          <Skeleton height={56} rounded={16} />
          <Skeleton height={48} rounded={16} />
          <Skeleton height={190} rounded={24} />
          <Skeleton height={260} rounded={18} />
        </View>
      </SafeAreaView>
    );
  }
  if (store === null) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.pad}>
          <IconButton
            icon="ArrowLeft"
            accessibilityLabel="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/food'))}
          />
          <EmptyState
            icon="Store"
            title="Loja não encontrada"
            description="O link pode estar errado ou a loja saiu do MotoFreela Food."
          />
        </View>
      </SafeAreaView>
    );
  }

  const restaurant = {
    id: store.id,
    slug: store.slug,
    name: store.name,
    logo_path: store.logo_path,
    prep_time_min: store.prep_time_min,
  };
  const qtyOf = (it: FoodItem) =>
    bag.lines
      .filter((l) => l.item_id === it.id && bag.restaurant?.id === store.id)
      .reduce((s, l) => s + l.qty, 0);
  const simple = (it: FoodItem) => it.menu_option_groups.length === 0;

  const quickAdd = (it: FoodItem, replace = false) => {
    const ok = bagStore.add(
      restaurant,
      {
        item_id: it.id,
        name: it.name,
        photo_path: it.photo_path,
        qty: 1,
        option_ids: [],
        options_label: '',
        unit_price: basePrice(it),
      },
      replace,
    );
    if (!ok) setSwap(it);
  };
  const changeQty = (it: FoodItem, q2: number) => {
    if (!simple(it)) return router.push(`/food/${store.slug}/${it.id}`);
    const line = bag.lines.find((l) => l.item_id === it.id && l.option_ids.length === 0);
    if (!line) return quickAdd(it);
    bagStore.setQty(line.key, q2);
  };

  const share = async () => {
    const url =
      Platform.OS === 'web' && typeof window !== 'undefined'
        ? window.location.href
        : `https://motofreela-cliente.deniojesus2023.workers.dev/food/${store.slug}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && 'share' in navigator)
        await navigator.share({ title: store.name, url });
      else await Share.share({ message: `${store.name} no MotoFreela Food: ${url}` });
    } catch {
      // compartilhamento cancelado
    }
  };

  const openItem = (id: string) => router.push(`/food/${store.slug}/${id}`);
  const bannerLabel = (b: { item_id: string }) =>
    `Abrir ${items.find((i) => i.id === b.item_id)?.name ?? 'produto'}`;
  const fee = store.delivery_fee_rule;
  const bagN = bag.restaurant?.id === store.id ? bagCount(bag) : 0;
  const plain = !term && !filtering;
  const shown = cat === 'todos' ? sections : sections.filter((s) => s.id === cat);
  const showPopular = plain && cat === 'todos' && popular.length > 0;
  const info = [
    `★ ${String(store.rating_avg).replace('.', ',')} (${ratingLabel(store.rating_count)})`,
    fee.mode === 'fixa' ? `Entrega ${brl(fee.fixed ?? 0)}` : 'Entrega pela distância',
    store.min_order > 0 ? `Mínimo ${brl(store.min_order)}` : null,
    fee.free_above ? `Grátis acima de ${brl(fee.free_above)}` : null,
  ].filter(Boolean);

  const card = (it: FoodItem, key: string, wide?: boolean) => {
    const qn = qtyOf(it);
    const badge = itemBadge(it);
    const promo = it.promo_price != null && it.promo_price < it.price;
    return (
      <Pressable
        key={key}
        accessibilityRole="button"
        accessibilityLabel={`${it.name}, ${brl(basePrice(it))}`}
        onPress={() => openItem(it.id)}
        style={[
          styles.card,
          wide ? styles.cardRail : styles.cardGrid,
          { backgroundColor: colors.surface, borderColor: colors.border },
          !it.is_available && styles.dim,
        ]}
      >
        <View>
          <FoodPhoto path={it.photo_path} style={styles.photo} radius={14} />
          {badge ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.cardBody}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {it.name}
          </Text>
          {it.description ? (
            <Text variant="caption" tone="secondary" numberOfLines={2}>
              {it.description}
            </Text>
          ) : null}
        </View>
        <View style={styles.priceRow}>
          <View style={styles.flex}>
            <Text style={[styles.price, { color: colors.text }]}>
              {it.is_available ? brl(basePrice(it)) : 'Esgotado'}
            </Text>
            {promo && it.is_available ? (
              <Text variant="caption" tone="secondary" style={styles.strike}>
                {brl(it.price)}
              </Text>
            ) : null}
          </View>
          {it.is_available ? (
            <QtyPill
              round
              qty={qn}
              label={it.name}
              onChange={(v) => (qn === 0 && simple(it) ? quickAdd(it) : changeQty(it, v))}
            />
          ) : null}
        </View>
      </Pressable>
    );
  };

  const sectionHead = (title: string, more?: () => void) => (
    <View style={styles.sectionHead}>
      <Text style={[styles.sectionTitle, { color: colors.text }]} accessibilityRole="header">
        {title}
      </Text>
      {more ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Ver todos: ${title}`}
          onPress={more}
          hitSlop={8}
          style={styles.more}
        >
          <Text style={[styles.moreText, { color: colors.text }]}>Ver todos</Text>
          <Icon name="ArrowRight" size={16} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
  );

  const pickCat = (id: string) => {
    setCat(id);
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content} testID="cardapio">
        {/* Topo: voltar, loja e sacola */}
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/food'))}
            style={[styles.square, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Icon name="ChevronLeft" size={22} color={colors.text} />
          </Pressable>
          <FoodPhoto path={store.logo_path} style={styles.logo} radius={14} icon="Store" />
          <View style={styles.flex}>
            <Text style={[styles.storeName, { color: colors.text }]} numberOfLines={1}>
              {store.name}
            </Text>
            <Text variant="caption" tone="secondary" numberOfLines={1} testID="cardapio-status">
              {hoursLabel(store, open)} · {etaLabel(store.prep_time_min + 10)}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              bagN ? `Sacola, ${bagN} ${bagN === 1 ? 'item' : 'itens'}` : 'Sacola'
            }
            onPress={() => router.push('/food/sacola')}
            style={[styles.square, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Icon name="ShoppingBag" size={19} color={colors.text} />
            {bagN ? (
              <View style={styles.count}>
                <Text style={styles.countText}>{bagN}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>
        <View style={styles.infoRow}>
          <Text variant="caption" tone="secondary" numberOfLines={2} style={styles.flex}>
            {info.join(' · ')}
            {store.is_demo ? ' · Loja de demonstração' : ''}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compartilhar o cardápio"
            onPress={() => void share()}
            hitSlop={8}
            style={styles.shareBtn}
          >
            <Icon name="Share" size={16} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Busca e filtros */}
        <View style={styles.searchRow}>
          <View style={[styles.search, { backgroundColor: colors.fill }]}>
            <View style={styles.noShrink}>
              <Icon name="Search" size={18} color={colors.textSecondary} />
            </View>
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Buscar no cardápio"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Buscar no cardápio"
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={filtering ? 'Filtros (ligados)' : 'Filtros'}
            onPress={() => setFilters(true)}
            style={[
              styles.filterBtn,
              { backgroundColor: colors.surface, borderColor: colors.border },
              filtering && styles.filterOn,
            ]}
          >
            <Icon name="SlidersHorizontal" size={18} color={colors.text} />
          </Pressable>
        </View>

        {!open ? (
          <View style={[styles.closedNote, { backgroundColor: colors.fill }]}>
            <Icon name="Clock" size={16} color={colors.textSecondary} />
            <Text variant="small" tone="secondary" style={styles.flex}>
              A loja está fechada agora. Você pode ver o cardápio e montar a sacola.
            </Text>
          </View>
        ) : null}

        {/* A · Banner de cima (só a imagem; tocar abre o produto) */}
        {plain && cat === 'todos' ? (
          <FoodBanners banners={banners} slot="topo" label={bannerLabel} onOpen={openItem} />
        ) : null}

        {/* Categorias em ícones */}
        {!term && sections.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.cats}
            style={styles.bleed}
          >
            {[{ id: 'todos', name: 'Todos' }, ...sections].map((s) => {
              const on = cat === s.id;
              return (
                <Pressable
                  key={s.id}
                  accessibilityRole="button"
                  accessibilityLabel={s.name}
                  accessibilityState={{ selected: on }}
                  testID={on ? 'categoria-ativa' : undefined}
                  onPress={() => pickCat(s.id)}
                  style={styles.catItem}
                >
                  <View
                    style={[
                      styles.catCircle,
                      { backgroundColor: on ? '#F1FBD9' : colors.fill },
                      on && styles.catOn,
                    ]}
                  >
                    <Icon
                      name={s.id === 'todos' ? 'LayoutGrid' : catIcon(s.name)}
                      size={24}
                      color={colors.text}
                    />
                  </View>
                  <Text
                    style={[
                      styles.catLabel,
                      { color: on ? colors.text : colors.textSecondary },
                      on && styles.bold,
                    ]}
                    numberOfLines={1}
                  >
                    {s.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {sections.length === 0 ? (
          <EmptyState
            icon="Search"
            title="Nada encontrado"
            description={onlyPromo ? 'Nenhum produto em promoção agora.' : 'Tente outro nome.'}
          />
        ) : (
          <>
            {/* Populares em faixa que rola para o lado */}
            {showPopular ? (
              <View style={styles.gap10} testID="cardapio-populares">
                {sectionHead('Mais pedidos')}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.rail}
                  style={styles.bleed}
                >
                  {popular.map((it) => card(it, `pop-${it.id}`, true))}
                </ScrollView>
              </View>
            ) : null}

            {shown.map((s, si) => {
              const preview = cat === 'todos' && plain && s.list.length > GRID_PREVIEW;
              const list = preview ? s.list.slice(0, GRID_PREVIEW) : s.list;
              // B · Banner de baixo: depois dos populares (ou da primeira seção).
              const bannerB =
                plain &&
                cat === 'todos' &&
                si === (showPopular ? 0 : Math.min(1, shown.length - 1));
              return (
                <View key={s.id} style={styles.gap10}>
                  {bannerB ? (
                    <FoodBanners
                      banners={banners}
                      slot="rodape"
                      label={bannerLabel}
                      onOpen={openItem}
                    />
                  ) : null}
                  {sectionHead(s.name, preview ? () => pickCat(s.id) : undefined)}
                  <View style={styles.grid}>
                    {list.map((it) => card(it, `${s.id}-${it.id}`))}
                    {/* Vaga vazia: com número ímpar o último card não estica. */}
                    {list.length % 2 ? <View style={styles.cardGrid} /> : null}
                  </View>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
      <BagBar />

      <BottomSheet visible={filters} onClose={() => setFilters(false)} title="Filtrar cardápio">
        <View style={styles.sheet}>
          <Text variant="caption" tone="secondary">
            Ordenar por
          </Text>
          <View style={styles.pills}>
            {(
              [
                ['relevancia', 'Do restaurante'],
                ['menor', 'Menor preço'],
                ['maior', 'Maior preço'],
              ] as const
            ).map(([v, l]) => (
              <Pressable
                key={v}
                accessibilityRole="button"
                accessibilityState={{ selected: sort === v }}
                onPress={() => setSort(v)}
                style={[styles.pill, { borderColor: colors.border }, sort === v && styles.pillOn]}
              >
                <Text style={[styles.pillText, sort === v && styles.pillTextOn]}>{l}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: onlyPromo }}
            onPress={() => setOnlyPromo((v) => !v)}
            style={[styles.check, { backgroundColor: colors.fill }]}
          >
            <View style={[styles.box, onlyPromo && styles.boxOn, { borderColor: colors.border }]}>
              {onlyPromo ? <Icon name="Check" size={14} color={palette.graphite} /> : null}
            </View>
            <Text variant="bodyStrong">Só produtos em promoção</Text>
          </Pressable>
          <Button label="Ver resultados" onPress={() => setFilters(false)} />
          {filtering ? (
            <Button
              label="Limpar filtros"
              variant="ghost"
              onPress={() => {
                setSort('relevancia');
                setOnlyPromo(false);
                setFilters(false);
              }}
            />
          ) : null}
        </View>
      </BottomSheet>

      <Modal
        visible={swap !== null}
        onClose={() => setSwap(null)}
        icon="ShoppingBag"
        title="Começar uma nova sacola?"
        description={`Sua sacola tem itens de ${bag.restaurant?.name ?? 'outra loja'}. Para pedir em ${store.name}, ela será esvaziada.`}
        confirmLabel="Esvaziar e adicionar"
        onConfirm={() => {
          if (swap) quickAdd(swap, true);
          setSwap(null);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  pad: { padding: 20, gap: 16 },
  content: { padding: 16, paddingTop: 12, paddingBottom: 120, gap: 16 },
  bleed: { marginHorizontal: -16 },
  gap10: { gap: 10 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  square: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: 44, height: 44 },
  storeName: { fontSize: 17, fontWeight: '700', letterSpacing: -0.3 },
  count: {
    position: 'absolute',
    top: -5,
    right: -5,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 5,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: -8 },
  shareBtn: { padding: 4 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  search: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
  },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOn: { backgroundColor: '#F1FBD9', borderColor: palette.lime },
  closedNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  cats: { gap: 14, paddingHorizontal: 16 },
  catItem: { alignItems: 'center', gap: 6, width: 72 },
  catCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catOn: { borderWidth: 2, borderColor: palette.lime },
  catLabel: { fontSize: 13 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
  more: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  moreText: { fontSize: 14, fontWeight: '600' },
  rail: { gap: 12, paddingHorizontal: 16 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { borderWidth: 1, borderRadius: 18, padding: 8, gap: 8 },
  cardRail: { width: 168 },
  cardGrid: { width: '47%', flexGrow: 1 },
  dim: { opacity: 0.5 },
  noShrink: { flexShrink: 0 },
  photo: { width: '100%', aspectRatio: 1.25 },
  badge: {
    position: 'absolute',
    left: 8,
    top: 8,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: palette.graphite,
  },
  badgeText: { color: palette.lime, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  cardBody: { gap: 2, paddingHorizontal: 2, minHeight: 50 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 2 },
  price: { fontSize: 16, fontWeight: '800' },
  sheet: { gap: 12 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: {
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  pillOn: { backgroundColor: palette.graphite, borderColor: palette.graphite },
  pillText: { fontSize: 14, fontWeight: '600', color: '#3B463C' },
  pillTextOn: { color: '#FFFFFF' },
  check: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 14 },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: palette.lime, borderColor: palette.lime },
});
