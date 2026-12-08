import { useEffect } from 'react';
import { Image, Pressable, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import {
  DELIVERY_CATEGORIES,
  formatBRL,
  MATEUS_LEME_RULE,
  SIZE_LABELS,
  type PackageSize,
} from '@motofreela/core';
import { fontFamily } from '@motofreela/ui';
import { AuthLayout, Chip, Icon, Input, Text } from '@motofreela/ui/native';
import { draftStore, useDraft, useQuote } from '../../src/orders';
import { goBack } from '../../src/nav';
import { WhenPicker } from '../../src/WhenPicker';
import { LimeButton, PointBox, streetLine } from '../../src/PointFields';
import { visual } from '../../src/visual';
import caixaP from '../../assets/images/caixa-pequeno.png';
import caixaM from '../../assets/images/caixa-medio.png';
import caixaG from '../../assets/images/caixa-grande.png';

/** Caixa de cada tamanho (PNG transparente) e a largura em que aparece no card. */
const BOX: Record<PackageSize, { img: ImageSourcePropType; w: number; h: number }> = {
  P: { img: caixaP, w: 74, h: 41 },
  M: { img: caixaM, w: 62, h: 62 },
  G: { img: caixaG, w: 72, h: 65 },
};

/** 02 · Etapa 1 de 2 — O quê e para onde */
export default function NovoPedido() {
  const { client, profile } = useAuth();
  const d = useDraft();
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
      headerTitle={d.when === 'agendar' ? 'Agendar entrega' : 'Enviar objeto'}
      footer={
        <View style={styles.footerWrap}>
          <View style={styles.total}>
            <Text style={styles.totalLabel}>Total estimado</Text>
            <Text style={styles.totalValue}>{q ? formatBRL(q.total) : '—'}</Text>
          </View>
          <LimeButton
            label="Continuar"
            right={<Icon name="ArrowRight" size={20} color={visual.ink} />}
            disabled={!d.pickup || !d.dropoff}
            onPress={() => router.push('/pedido/revisar')}
          />
        </View>
      }
    >
      <View style={styles.gap}>
        {(['pickup', 'dropoff'] as const).map((k) => (
          <PointBox
            key={k}
            kind={k === 'pickup' ? 'from' : 'to'}
            label={k === 'pickup' ? 'Retirada' : 'Destino'}
            value={d[k] ? streetLine(d[k]) : null}
            placeholder={k === 'pickup' ? 'De onde sai?' : 'Para onde vai?'}
            accessibilityLabel={k === 'pickup' ? 'Escolher retirada' : 'Escolher destino'}
            onPress={() => router.push({ pathname: '/pedido/endereco', params: { alvo: k } })}
          />
        ))}
      </View>

      {d.when === 'agendar' ? (
        <>
          <Text style={styles.section}>Quando?</Text>
          <WhenPicker />
        </>
      ) : null}

      <Text style={styles.section}>O que vai?</Text>
      <View style={styles.chips}>
        {DELIVERY_CATEGORIES.map((c) => (
          <Chip
            key={c.id}
            label={c.label}
            selected={d.category === c.id}
            onPress={() => draftStore.set({ category: c.id })}
          />
        ))}
      </View>

      <Text style={styles.section}>Tamanho</Text>
      <View style={styles.sizes}>
        {(['P', 'M', 'G'] as const).map((s) => {
          const on = d.size === s;
          return (
            <Pressable
              key={s}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              testID={on ? 'tamanho-selecionado' : undefined}
              accessibilityLabel={`${SIZE_LABELS[s].name}, ${SIZE_LABELS[s].weight}`}
              onPress={() => draftStore.set({ size: s })}
              style={[styles.size, on && styles.sizeOn]}
            >
              <View style={styles.sizeArt}>
                <Image
                  source={BOX[s].img}
                  resizeMode="contain"
                  style={{ width: BOX[s].w, height: BOX[s].h }}
                  accessibilityIgnoresInvertColors
                />
                <View style={styles.sizeShadow} />
              </View>
              <Text style={styles.sizeName} numberOfLines={1}>
                {SIZE_LABELS[s].name}
              </Text>
              <Text style={styles.sizeWeight} numberOfLines={1}>
                {SIZE_LABELS[s].weight}
              </Text>
              <Text style={styles.sizeFee} numberOfLines={1}>
                {sizeFee(s)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.section}>
        Observações <Text style={styles.opt}>opcional</Text>
      </Text>
      <Input
        label="Para o motoboy"
        multiline
        value={d.notes}
        onChangeText={(t) => draftStore.set({ notes: t })}
        placeholder="Ex.: envelope lacrado, entregar na recepção."
        maxLength={500}
      />
      <Text style={styles.hint}>
        Até {SIZE_LABELS.G.maxKg} kg. Não transportamos passageiros, comida pronta para entrega nem
        itens proibidos.
      </Text>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap: { gap: 12 },
  footerWrap: { gap: 12 },
  total: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  totalLabel: { fontSize: 16, color: visual.sub },
  totalValue: { fontFamily: fontFamily.display, fontSize: 22, color: visual.ink },
  section: { fontFamily: fontFamily.display, fontSize: 17, color: visual.ink, marginTop: 6 },
  opt: { fontSize: 13, color: visual.sub },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizes: { flexDirection: 'row', gap: 8 },
  size: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 6,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: visual.fill,
    gap: 2,
  },
  sizeOn: { backgroundColor: '#F7FCE8', borderColor: visual.green },
  // Área fixa: as três caixas ficam apoiadas na mesma linha, com a sombra embaixo.
  sizeArt: {
    width: '100%',
    height: 70,
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 8,
  },
  sizeShadow: {
    width: '52%',
    maxWidth: 64,
    height: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(59,70,60,0.08)',
    marginTop: -3,
  },
  sizeName: { fontFamily: fontFamily.display, fontSize: 16, fontWeight: '700', color: visual.ink },
  sizeWeight: { fontSize: 13, color: visual.sub },
  sizeFee: { fontSize: 13, color: visual.sub },
  hint: { fontSize: 12.5, lineHeight: 18, color: visual.sub },
});
