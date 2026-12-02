import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth, useRoute } from '@motofreela/auth';
import {
  DELIVERY_CATEGORIES,
  formatBRL,
  MATEUS_LEME_RULE,
  SIZE_LABELS,
  type PackageSize,
} from '@motofreela/core';
import { palette, radius } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Chip,
  Icon,
  IconButton,
  Input,
  MiniMap,
  StepProgress,
  Text,
  useTheme,
  type IconName,
} from '@motofreela/ui/native';
import { draftStore, formatPoint, useDraft, useQuote } from '../../src/orders';
import { goBack } from '../../src/nav';

/** 02 · Etapa 1 de 2 — O quê e para onde */
export default function NovoPedido() {
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const d = useDraft();
  const route = useRoute(client, d.pickup, d.dropoff);
  const q = useQuote();

  // Retirada padrão: endereço "Casa" do cliente.
  useEffect(() => {
    if (d.pickup || !profile) return;
    client
      .from('addresses')
      .select('id, label, street, number, district, lat, lng')
      .eq('owner_profile_id', profile.id)
      .eq('is_favorite', true)
      .order('created_at')
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (data && !draftStore.get().pickup)
          draftStore.set({ pickup: { ...data, address_id: data.id } });
      });
  }, [client, profile, d.pickup]);

  const sizeFee = (s: PackageSize) => {
    const fee = MATEUS_LEME_RULE.sizeFees[s];
    return fee ? `+ ${formatBRL(fee)}` : 'Incluso';
  };

  return (
    <AuthLayout
      onBack={() => goBack()}
      step="1/2"
      headerTitle="Enviar objeto"
      top={<StepProgress total={2} current={1} done={0} />}
      footer={
        <View style={styles.footer}>
          <View>
            <Text variant="caption" tone="secondary">
              Total estimado
            </Text>
            <Text variant="number">{q ? formatBRL(q.total) : '—'}</Text>
          </View>
          <Button
            label="Continuar"
            iconRight="ArrowRight"
            fullWidth={false}
            disabled={!d.pickup || !d.dropoff}
            onPress={() => router.push('/pedido/revisar')}
            style={styles.cta}
          />
        </View>
      }
    >
      <View
        style={[styles.points, { backgroundColor: colors.surface, borderColor: colors.border }]}
      >
        <View style={styles.flex}>
          {(['pickup', 'dropoff'] as const).map((k, i) => (
            <Pressable
              key={k}
              accessibilityRole="button"
              accessibilityLabel={k === 'pickup' ? 'Escolher retirada' : 'Escolher destino'}
              onPress={() => router.push({ pathname: '/pedido/endereco', params: { alvo: k } })}
              style={[
                styles.point,
                i === 0 ? { borderBottomWidth: 1, borderBottomColor: colors.border } : null,
              ]}
            >
              {k === 'pickup' ? (
                <View style={[styles.ring, { borderColor: colors.text }]} />
              ) : (
                <View style={styles.square} />
              )}
              <View style={styles.flex}>
                <Text variant="caption" tone="secondary">
                  {k === 'pickup' ? 'Retirada' : 'Destino'}
                </Text>
                <Text variant="bodyMedium" tone={d[k] ? 'primary' : 'secondary'} numberOfLines={1}>
                  {d[k] ? formatPoint(d[k]) : k === 'pickup' ? 'De onde sai?' : 'Para onde vai?'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
        <IconButton
          icon="ArrowUpDown"
          accessibilityLabel="Inverter retirada e destino"
          onPress={() => draftStore.set({ pickup: d.dropoff, dropoff: d.pickup })}
        />
      </View>

      <MiniMap
        pickup={d.pickup}
        dropoff={d.dropoff}
        route={d.pickup && d.dropoff ? 'solid' : 'none'}
        path={route?.path}
        interactive={false}
        padding={{ top: 24, bottom: 24, left: 24, right: 24 }}
        height={110}
        rounded={radius.lg}
      />

      <Text variant="title3">O que vai ser entregue?</Text>
      <View style={styles.chips}>
        {DELIVERY_CATEGORIES.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            icon={c.icon as IconName}
            selected={d.category === c.id}
            onPress={() => draftStore.set({ category: c.id })}
          />
        ))}
      </View>

      <Text variant="title3">Tamanho e peso</Text>
      <View style={styles.sizes}>
        {(['P', 'M', 'G'] as const).map((s) => {
          const on = d.size === s;
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={`${SIZE_LABELS[s].name}, ${SIZE_LABELS[s].weight}`}
              onPress={() => draftStore.set({ size: s })}
              style={[
                styles.size,
                {
                  backgroundColor: on ? colors.primarySoft : colors.surface,
                  borderColor: on ? colors.text : colors.border,
                  borderWidth: on ? 1.5 : 1,
                },
              ]}
            >
              <Text variant="title2" color={on ? palette.graphite : undefined}>
                {s}
              </Text>
              <Text variant="small" style={styles.bold} color={on ? palette.graphite : undefined}>
                {SIZE_LABELS[s].name} · {SIZE_LABELS[s].weight}
              </Text>
              <Text variant="caption" tone="secondary">
                {sizeFee(s)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text variant="title3">
        Observações{' '}
        <Text variant="small" tone="secondary">
          opcional
        </Text>
      </Text>
      <Input
        label="Para o motoboy"
        multiline
        value={d.notes}
        onChangeText={(t) => draftStore.set({ notes: t })}
        placeholder="Ex.: envelope lacrado, entregar na recepção."
        maxLength={500}
      />
      <View style={styles.hint}>
        <Icon name="Info" size={14} color={colors.textSecondary} />
        <Text variant="caption" tone="secondary">
          Até {SIZE_LABELS.G.maxKg} kg. Não transportamos passageiros, comida pronta para entrega
          nem itens proibidos.
        </Text>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  cta: { paddingHorizontal: 0, minWidth: 170 },
  points: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, minHeight: 52 },
  ring: { width: 14, height: 14, borderRadius: 999, borderWidth: 4 },
  square: {
    width: 14,
    height: 14,
    borderRadius: 4,
    backgroundColor: palette.lime,
    borderWidth: 2.5,
    borderColor: palette.graphite,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizes: { flexDirection: 'row', gap: 8 },
  size: { flex: 1, padding: 12, borderRadius: radius.lg, gap: 4, minHeight: 110 },
  hint: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
});
