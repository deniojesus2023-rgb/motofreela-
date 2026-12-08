import { useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import {
  Badge,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Skeleton,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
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
import { Modal } from '@motofreela/ui/native';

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

/** 21c · Cardápio da loja (também abre pelo link /food/{slug}, sem login). */
export default function Cardapio() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const { store, cats, items, banners } = useMenu(client, slug);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('mais');
  const [swap, setSwap] = useState<FoodItem | null>(null);
  const scroll = useRef<ScrollView>(null);

  const open = store ? openNow(store) : false;
  const term = q.trim().toLowerCase();
  const featured = items.filter((i) => i.is_featured);
  const sections = useMemo(() => {
    const filt = (list: FoodItem[]) =>
      term
        ? list.filter((i) => `${i.name} ${i.description ?? ''}`.toLowerCase().includes(term))
        : list;
    const out: { id: string; name: string; list: FoodItem[] }[] = [];
    if (!term && featured.length) out.push({ id: 'mais', name: 'Mais pedidos', list: featured });
    for (const c of cats) {
      const list = filt(items.filter((i) => i.category_id === c.id));
      if (list.length) out.push({ id: c.id, name: c.name, list });
    }
    const loose = filt(items.filter((i) => !i.category_id));
    if (loose.length) out.push({ id: 'outros', name: 'Outros', list: loose });
    return out;
  }, [cats, featured, items, term]);
  const shown = cat === 'mais' || term ? sections : sections.filter((s) => s.id === cat);

  if (store === undefined) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.pad}>
          <Skeleton height={190} rounded={24} />
          <Skeleton height={28} width="60%" />
          <Skeleton height={300} rounded={18} />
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

  const openBanner = (itemId: string) => router.push(`/food/${store.slug}/${itemId}`);
  const bannerLabel = (b: { item_id: string }) =>
    `Abrir ${items.find((i) => i.id === b.item_id)?.name ?? 'produto'}`;
  const fee = store.delivery_fee_rule;
  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <ScrollView ref={scroll} contentContainerStyle={styles.content} stickyHeaderIndices={[1]}>
        <View style={styles.gap12}>
          <View style={styles.bleed}>
            <FoodPhoto path={store.cover_path} style={styles.cover} radius={0} icon="Image" />
            <View style={styles.topBtns}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar"
                style={styles.round}
                onPress={() =>
                  router.canGoBack() ? router.back() : router.replace('/(tabs)/food')
                }
              >
                <Icon name="ArrowLeft" size={20} color={palette.graphite} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Compartilhar o cardápio"
                style={styles.round}
                onPress={() => void share()}
              >
                <Icon name="Share" size={18} color={palette.graphite} />
              </Pressable>
            </View>
            <View style={styles.logoWrap}>
              <FoodPhoto
                path={store.logo_path}
                style={[styles.logo, { borderColor: colors.bg }]}
                radius={42}
                icon="Store"
              />
            </View>
          </View>
          <View style={styles.centerText}>
            <Text variant="title1" align="center">
              {store.name}
            </Text>
            <Text variant="small" tone="secondary" align="center">
              ★ {String(store.rating_avg).replace('.', ',')} ({ratingLabel(store.rating_count)}) ·{' '}
              {etaLabel(store.prep_time_min + 10)} ·{' '}
              {fee.mode === 'fixa' ? `entrega ${brl(fee.fixed ?? 0)}` : 'entrega pela distância'}
            </Text>
            <View style={styles.badges}>
              <Badge label={hoursLabel(store, open)} tone={open ? 'success' : 'neutral'} dot />
              {store.min_order > 0 ? (
                <Badge label={`Pedido mínimo ${brl(store.min_order)}`} tone="neutral" />
              ) : null}
              {fee.free_above ? (
                <Badge label={`Grátis acima de ${brl(fee.free_above)}`} tone="limeSoft" />
              ) : null}
              {store.is_demo ? <Badge label="Loja de demonstração" tone="warning" /> : null}
            </View>
          </View>
          <View style={[styles.search, { backgroundColor: colors.surface }]}>
            <Icon name="Search" size={18} color={colors.textSecondary} />
            <TextInput
              value={q}
              onChangeText={setQ}
              placeholder="Buscar no cardápio"
              placeholderTextColor={colors.placeholder}
              accessibilityLabel="Buscar no cardápio"
              style={[styles.searchInput, { color: colors.text }]}
            />
          </View>
          {!term ? (
            <FoodBanners banners={banners} slot="topo" label={bannerLabel} onOpen={openBanner} />
          ) : null}
        </View>

        <View style={{ backgroundColor: colors.bg }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {sections.map((s) => (
              <Chip
                key={s.id}
                size="sm"
                label={s.name}
                selected={cat === s.id || (cat === 'mais' && s.id === sections[0]?.id && !term)}
                onPress={() => setCat(s.id === sections[0]?.id ? 'mais' : s.id)}
              />
            ))}
          </ScrollView>
        </View>

        {!open ? (
          <View style={[styles.closedNote, { backgroundColor: colors.fill }]}>
            <Icon name="Clock" size={16} color={colors.textSecondary} />
            <Text variant="small" tone="secondary" style={styles.flex}>
              A loja está fechada agora. Você pode ver o cardápio e montar a sacola.
            </Text>
          </View>
        ) : null}

        {shown.length === 0 ? (
          <EmptyState icon="Search" title="Nada encontrado" description="Tente outro nome." />
        ) : (
          shown.map((s, si) => (
            <View key={s.id} style={styles.gap10}>
              {cat === 'mais' && !term && si === Math.min(1, shown.length - 1) ? (
                <FoodBanners
                  banners={banners}
                  slot="rodape"
                  label={bannerLabel}
                  onOpen={openBanner}
                />
              ) : null}
              <Text variant="title3">{s.name}</Text>
              <View style={styles.grid}>
                {s.list.map((it) => {
                  const qn = qtyOf(it);
                  return (
                    <Pressable
                      key={`${s.id}-${it.id}`}
                      accessibilityRole="button"
                      accessibilityLabel={`${it.name}, ${brl(basePrice(it))}`}
                      onPress={() => router.push(`/food/${store.slug}/${it.id}`)}
                      style={[
                        styles.cell,
                        { backgroundColor: colors.surface },
                        !it.is_available && styles.dim,
                      ]}
                    >
                      <View>
                        <FoodPhoto path={it.photo_path} style={styles.photo} radius={14} />
                        {it.is_featured ? (
                          <View style={[styles.tag, { backgroundColor: palette.lime }]}>
                            <Text variant="caption" color={palette.graphite} style={styles.bold}>
                              Mais pedido
                            </Text>
                          </View>
                        ) : it.tags.includes('vegetariano') ? (
                          <View style={[styles.tag, { backgroundColor: palette.lime }]}>
                            <Text variant="caption" color={palette.graphite} style={styles.bold}>
                              Vegetariano
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text variant="bodyStrong" numberOfLines={2}>
                        {it.name}
                      </Text>
                      <View style={styles.priceRow}>
                        <View style={styles.flex}>
                          <Text variant="bodyStrong">
                            {it.is_available ? brl(basePrice(it)) : 'Esgotado'}
                          </Text>
                          {it.promo_price != null &&
                          it.promo_price < it.price &&
                          it.is_available ? (
                            <Text variant="caption" tone="secondary" style={styles.strike}>
                              {brl(it.price)}
                            </Text>
                          ) : null}
                        </View>
                        {it.is_available ? (
                          <QtyPill
                            compact
                            qty={qn}
                            label={it.name}
                            onChange={(v) =>
                              qn === 0 && simple(it) ? quickAdd(it) : changeQty(it, v)
                            }
                          />
                        ) : null}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))
        )}
      </ScrollView>
      <BagBar />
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
  content: { padding: 20, paddingTop: 16, paddingBottom: 120, gap: 14 },
  bleed: { marginHorizontal: -20, marginTop: -16 },
  gap12: { gap: 12 },
  gap10: { gap: 10 },
  cover: { height: 170, width: '100%', borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
  topBtns: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  round: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: { alignItems: 'center', marginTop: -42 },
  logo: { width: 84, height: 84, borderWidth: 4 },
  centerText: { alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  searchInput: { flex: 1, fontSize: 15, height: '100%' },
  chips: { gap: 8, paddingVertical: 8, paddingRight: 16 },
  closedNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  cell: { width: '48%', flexGrow: 1, padding: 8, borderRadius: 18, gap: 6 },
  dim: { opacity: 0.5 },
  photo: { width: '100%', aspectRatio: 1.15 },
  tag: {
    position: 'absolute',
    left: 8,
    top: 8,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
