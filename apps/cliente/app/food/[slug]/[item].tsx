import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@motofreela/auth';
import { palette } from '@motofreela/ui';
import { Badge, EmptyState, Icon, Modal, Skeleton, Text, useTheme } from '@motofreela/ui/native';
import { bagStore, basePrice, brl, useBag, useMenu, type FoodGroup } from '../../../src/food';
import { FoodPhoto } from '../../../src/FoodUI';

/** 23a · Produto: foto grande, opções obrigatórias, adicionais, observação e quantidade. */
export default function Produto() {
  const { slug, item } = useLocalSearchParams<{ slug: string; item: string }>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const bag = useBag();
  const { store, items } = useMenu(client, slug);
  const it = items.find((i) => i.id === item);
  const [picked, setPicked] = useState<Record<string, string[]>>({});
  const [qty, setQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [swap, setSwap] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace(`/food/${slug}`));

  const unit = useMemo(() => {
    if (!it) return 0;
    const ids = new Set(Object.values(picked).flat());
    return (
      basePrice(it) +
      it.menu_option_groups
        .flatMap((g) => g.menu_options)
        .filter((o) => ids.has(o.id))
        .reduce((s, o) => s + Number(o.price_delta), 0)
    );
  }, [it, picked]);

  if (store === undefined || (store && !it && items.length === 0)) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.pad}>
          <Skeleton height={280} rounded={24} />
          <Skeleton height={28} width="60%" />
        </View>
      </SafeAreaView>
    );
  }
  if (!store || !it) {
    return (
      <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
        <View style={styles.pad}>
          <EmptyState
            icon="UtensilsCrossed"
            title="Produto não encontrado"
            description="Ele pode ter saído do cardápio."
            actionLabel="Voltar ao cardápio"
            onAction={close}
          />
        </View>
      </SafeAreaView>
    );
  }

  const single = (g: FoodGroup) => g.max === 1;
  const toggle = (g: FoodGroup, id: string) => {
    setError(null);
    setPicked((p) => {
      const cur = p[g.id] ?? [];
      if (single(g)) return { ...p, [g.id]: cur[0] === id && !g.required ? [] : [id] };
      if (cur.includes(id)) return { ...p, [g.id]: cur.filter((x) => x !== id) };
      if (g.max > 0 && cur.length >= g.max) return p;
      return { ...p, [g.id]: [...cur, id] };
    });
  };

  const add = (replace = false) => {
    for (const g of it.menu_option_groups) {
      const n = (picked[g.id] ?? []).length;
      const min = g.required ? Math.max(1, g.min) : g.min;
      if (n < min)
        return setError(
          min === 1 ? `Escolha ${g.name.toLowerCase()}.` : `Escolha ao menos ${min} em ${g.name}.`,
        );
    }
    const ids = it.menu_option_groups.flatMap((g) => picked[g.id] ?? []);
    const names = it.menu_option_groups.flatMap((g) =>
      g.menu_options.filter((o) => (picked[g.id] ?? []).includes(o.id)).map((o) => o.name),
    );
    const ok = bagStore.add(
      {
        id: store.id,
        slug: store.slug,
        name: store.name,
        logo_path: store.logo_path,
        prep_time_min: store.prep_time_min,
      },
      {
        item_id: it.id,
        name: it.name,
        photo_path: it.photo_path,
        qty,
        option_ids: ids,
        options_label: names.join(' · '),
        unit_price: unit,
        notes: notes.trim() || undefined,
      },
      replace,
    );
    if (!ok) return setSwap(true);
    close();
  };

  return (
    <SafeAreaView edges={['top']} style={[styles.flex, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.bleed}>
          <FoodPhoto path={it.photo_path} style={styles.photo} radius={0} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={close}
            style={styles.closeBtn}
          >
            <Icon name="X" size={20} color={palette.graphite} />
          </Pressable>
        </View>
        <View style={styles.gap6}>
          {it.is_featured ? <Badge label="Mais pedido" tone="limeSoft" /> : null}
          <Text variant="title1">{it.name}</Text>
          {it.description ? <Text tone="secondary">{it.description}</Text> : null}
          <View style={styles.inline}>
            <Text variant="title3">{brl(basePrice(it))}</Text>
            {it.promo_price != null && it.promo_price < it.price ? (
              <Text tone="secondary" style={styles.strike}>
                {brl(it.price)}
              </Text>
            ) : null}
          </View>
          {!it.is_available ? <Badge label="Esgotado agora" tone="warning" /> : null}
        </View>

        {it.menu_option_groups.map((g) => {
          const cur = picked[g.id] ?? [];
          return (
            <View key={g.id} style={styles.gap8}>
              <View style={styles.groupHead}>
                <Text variant="caption" tone="secondary" style={styles.caps}>
                  {g.name}
                </Text>
                {g.required ? (
                  <View style={styles.req}>
                    <Text variant="caption" color="#FFFFFF" style={styles.bold}>
                      Obrigatório
                    </Text>
                  </View>
                ) : (
                  <Text variant="caption" tone="secondary">
                    {g.max > 1 ? `até ${g.max}` : g.max === 0 ? 'à vontade' : 'opcional'}
                  </Text>
                )}
              </View>
              <View style={[styles.card, { backgroundColor: colors.surface }]}>
                {g.menu_options.map((o, i) => {
                  const on = cur.includes(o.id);
                  const disabled =
                    !o.is_available || (!on && !single(g) && g.max > 0 && cur.length >= g.max);
                  return (
                    <Pressable
                      key={o.id}
                      accessibilityRole={single(g) ? 'radio' : 'checkbox'}
                      accessibilityState={{ checked: on, disabled }}
                      disabled={disabled}
                      onPress={() => toggle(g, o.id)}
                      style={[
                        styles.opt,
                        i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                        disabled && !on && styles.dim,
                      ]}
                    >
                      <Text style={styles.flex}>
                        {o.name}
                        {!o.is_available ? ' · esgotado' : ''}
                      </Text>
                      {Number(o.price_delta) > 0 ? (
                        <Text tone="secondary">+ {brl(o.price_delta)}</Text>
                      ) : null}
                      {single(g) ? (
                        <View
                          style={[
                            styles.radio,
                            { borderColor: on ? colors.text : colors.inputBorder },
                          ]}
                        >
                          {on ? (
                            <View style={[styles.radioDot, { backgroundColor: colors.text }]} />
                          ) : null}
                        </View>
                      ) : (
                        <View
                          style={[
                            styles.check,
                            on
                              ? { backgroundColor: palette.graphite, borderColor: palette.graphite }
                              : { borderColor: colors.inputBorder },
                          ]}
                        >
                          {on ? <Icon name="Check" size={14} color={palette.lime} /> : null}
                        </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          );
        })}

        <View style={styles.gap8}>
          <Text variant="caption" tone="secondary" style={styles.caps}>
            Alguma observação?
          </Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            maxLength={140}
            placeholder="Ex.: sem cebola"
            placeholderTextColor={colors.placeholder}
            accessibilityLabel="Observação do item"
            style={[
              styles.notes,
              {
                backgroundColor: colors.surface,
                color: colors.text,
                borderColor: colors.inputBorder,
              },
            ]}
          />
        </View>
        {error ? (
          <Text variant="small" color={colors.error}>
            {error}
          </Text>
        ) : null}
      </ScrollView>

      <View
        style={[styles.footer, { backgroundColor: colors.surface, borderTopColor: colors.border }]}
      >
        <View style={[styles.stepper, { backgroundColor: colors.fill }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Diminuir"
            onPress={() => setQty((v) => Math.max(1, v - 1))}
            style={styles.stepBtn}
          >
            <Icon name="Minus" size={18} color={colors.text} />
          </Pressable>
          <Text variant="bodyStrong" style={styles.qty}>
            {qty}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Aumentar"
            onPress={() => setQty((v) => Math.min(50, v + 1))}
            style={styles.stepBtn}
          >
            <Icon name="Plus" size={18} color={colors.text} />
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={!it.is_available}
          onPress={() => add()}
          style={[styles.addBtn, !it.is_available && styles.dim]}
        >
          <Text variant="bodyStrong" color={palette.graphite}>
            {it.is_available ? 'Adicionar' : 'Esgotado'}
          </Text>
          <Text variant="bodyStrong" color={palette.graphite}>
            {brl(unit * qty)}
          </Text>
        </Pressable>
      </View>
      <Modal
        visible={swap}
        onClose={() => setSwap(false)}
        icon="ShoppingBag"
        title="Começar uma nova sacola?"
        description={`Sua sacola tem itens de ${bag.restaurant?.name ?? 'outra loja'}. Para pedir em ${store.name}, ela será esvaziada.`}
        confirmLabel="Esvaziar e adicionar"
        onConfirm={() => {
          setSwap(false);
          add(true);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '700' },
  strike: { textDecorationLine: 'line-through' },
  caps: { textTransform: 'uppercase', letterSpacing: 0.7, fontWeight: '600' },
  pad: { padding: 20, gap: 16 },
  content: { padding: 20, paddingTop: 16, paddingBottom: 120, gap: 18 },
  bleed: { marginHorizontal: -20, marginTop: -16 },
  photo: {
    width: '100%',
    aspectRatio: 1.2,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    left: 12,
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gap6: { gap: 6, alignItems: 'flex-start' },
  gap8: { gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  req: {
    backgroundColor: palette.graphite,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  card: { borderRadius: 20, overflow: 'hidden', borderWidth: 1, borderColor: '#EBEEE8' },
  opt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 52,
    paddingHorizontal: 14,
  },
  dim: { opacity: 0.45 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notes: { height: 48, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    padding: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    height: 56,
    paddingHorizontal: 4,
  },
  stepBtn: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 20, textAlign: 'center' },
  addBtn: {
    flex: 1,
    height: 56,
    borderRadius: 16,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
});
