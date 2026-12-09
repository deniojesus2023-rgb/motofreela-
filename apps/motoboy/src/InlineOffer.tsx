import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { estimateMinutes } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { fontFamily, palette } from '@motofreela/ui';
import { playSound, startLoop, stopLoop, Text, useTheme } from '@motofreela/ui/native';
import { formatLeft, useSecondsLeft } from './OfferCard';
import { foodStore, isFood } from './food';
import { supabase } from './supabase';
import { brl, type OfferRow } from './work';

const TOTAL = 30;
const km = (v: number) => `${String(Math.round(v * 10) / 10).replace('.', ',')} km`;

/** Ganho por km e por hora da oferta (ida até a retirada + entrega). */
export function offerRates(offer: OfferRow) {
  const o = offer.order;
  const toPickup = Number(offer.distance_km ?? 0);
  const trip = Number(o?.distance_km ?? 0);
  const pickupMin = estimateMinutes(toPickup);
  const tripMin = o?.duration_min ?? estimateMinutes(trip);
  const amount = Number(offer.amount);
  const totalKm = toPickup + trip;
  const totalMin = pickupMin + tripMin;
  return {
    toPickup,
    trip,
    pickupMin,
    tripMin,
    perKm: totalKm > 0 ? amount / totalKm : null,
    perHour: totalMin > 0 ? (amount / totalMin) * 60 : null,
  };
}

async function answer(offerId: string, accept: boolean): Promise<string | null> {
  const { error } = await supabase.rpc('respond_offer', {
    p_offer_id: offerId,
    p_accept: accept,
  });
  if (!error) return null;
  const msg = rpcMessage(error);
  return /expir|venc|indispon|respondida|aceito por outro/i.test(msg)
    ? 'Esse pedido não está mais disponível.'
    : msg;
}

function Ring({ left }: { left: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={18} height={18} viewBox="0 0 18 18">
      <Circle cx={9} cy={9} r={r} stroke="#EBEEE8" strokeWidth={3} fill="none" />
      <Circle
        cx={9}
        cy={9}
        r={r}
        stroke="#9DC400"
        strokeWidth={3}
        fill="none"
        strokeDasharray={`${c}`}
        strokeDashoffset={c * (1 - Math.min(1, left / TOTAL))}
        transform="rotate(-90 9 9)"
      />
    </Svg>
  );
}

/**
 * F1 · Pedido novo no próprio Início (painel de baixo) ou
 * F2 · próximo pedido no fim da entrega (card em cima, mais compacto).
 */
export function InlineOffer({
  offer,
  mode,
  onDone,
}: {
  offer: OfferRow;
  mode: 'inicio' | 'proximo';
  /** Depois de responder (aceitou = true). */
  onDone: (accepted: boolean) => void;
}) {
  const { colors, scheme } = useTheme();
  const dark = scheme === 'dark';
  const left = useSecondsLeft(offer.expires_at);
  const [busy, setBusy] = useState<'sim' | 'nao' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const o = offer.order;
  const r = offerRates(offer);
  const food = isFood(o);
  const store = food ? foodStore(o) : null;
  const tag = mode === 'proximo' ? 'PRÓXIMO PEDIDO' : 'NOVO PEDIDO';

  useEffect(() => {
    startLoop('oferta');
    return () => stopLoop();
  }, []);
  useEffect(() => {
    if (left > 0 && left <= 5) playSound('tique');
  }, [left]);

  const act = async (accept: boolean) => {
    setBusy(accept ? 'sim' : 'nao');
    setError(null);
    const e = await answer(offer.id, accept);
    setBusy(null);
    if (e && accept) {
      setError(e);
      return;
    }
    if (accept) playSound('confirmar');
    onDone(accept && !e);
  };

  const ink = colors.text;
  const sub = colors.textSecondary;
  const rates = [
    r.perKm != null ? `${brl(r.perKm)}/km` : null,
    r.perHour != null ? `R$ ${Math.round(r.perHour)}/h` : null,
    store,
  ]
    .filter(Boolean)
    .join(' · ');

  const buttons = (
    <View style={styles.actions}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Recusar"
        disabled={busy != null}
        onPress={() => void act(false)}
        style={[styles.ghost, mode === 'proximo' && styles.small, { backgroundColor: colors.fill }]}
      >
        {busy === 'nao' ? (
          <ActivityIndicator color={ink} />
        ) : (
          <Text style={[styles.ghostText, { color: ink }]}>Recusar</Text>
        )}
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Aceitar"
        disabled={busy != null || left === 0}
        onPress={() => void act(true)}
        style={[styles.accept, mode === 'proximo' && styles.small, left === 0 && { opacity: 0.5 }]}
      >
        {busy === 'sim' ? (
          <ActivityIndicator color={palette.ink} />
        ) : (
          <Text style={styles.acceptText}>Aceitar</Text>
        )}
      </Pressable>
    </View>
  );

  const head = (
    <View style={styles.head}>
      <Text style={[styles.tag, { color: dark ? palette.lime : '#5E8A00' }]}>{tag}</Text>
      <View style={styles.timer} accessibilityLabel={`Responda em ${left} segundos`}>
        <Ring left={left} />
        <Text style={[styles.timerText, { color: sub }]}>{formatLeft(left)}</Text>
      </View>
    </View>
  );

  if (mode === 'proximo')
    return (
      <View
        testID="proximo-pedido"
        style={[styles.next, { backgroundColor: colors.surface, borderColor: palette.lime }]}
      >
        {head}
        <View style={styles.amountRow}>
          <Text style={[styles.nextAmount, { color: ink }]}>{brl(offer.amount)}</Text>
          {r.perKm != null ? (
            <Text style={[styles.rates, { color: sub }]}>{brl(r.perKm)}/km</Text>
          ) : null}
        </View>
        <Text style={[styles.line, { color: ink }]}>
          Retirada a {km(r.toPickup)}
          {store ? ` · ${store}` : ''}
        </Text>
        <Text style={[styles.note, { color: sub }]}>
          Começa depois que você finalizar esta entrega
        </Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        {buttons}
      </View>
    );

  return (
    <View testID="oferta-inicio" style={styles.sheet}>
      {head}
      <View style={styles.amountRow}>
        <Text style={[styles.cur, { color: ink }]}>R$</Text>
        <Text style={[styles.amount, { color: ink }]}>
          {brl(offer.amount).replace(/^R\$\s?/, '')}
        </Text>
      </View>
      {rates ? <Text style={[styles.ratesLine, { color: sub }]}>{rates}</Text> : null}
      <View style={styles.legs}>
        <View style={styles.leg}>
          <View style={[styles.num, { backgroundColor: palette.lime }]}>
            <Text style={styles.numText}>1</Text>
          </View>
          <Text style={[styles.legName, { color: ink }]}>Retirada</Text>
          <Text style={[styles.legVal, { color: ink }]}>
            {r.pickupMin} min · {km(r.toPickup)}
          </Text>
        </View>
        <View style={styles.leg}>
          <View style={[styles.num, styles.numOut, { borderColor: ink }]}>
            <Text style={[styles.numText, { color: ink }]}>2</Text>
          </View>
          <Text style={[styles.legName, { color: ink }]}>Entrega</Text>
          <Text style={[styles.legVal, { color: ink }]}>
            {r.tripMin} min · {km(r.trip)}
          </Text>
        </View>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {buttons}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: 4 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: { fontFamily: fontFamily.display, fontSize: 12.5, letterSpacing: 0.4 },
  timer: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timerText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  amountRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 4, marginTop: 4 },
  cur: { fontFamily: fontFamily.display, fontSize: 20, lineHeight: 26, marginTop: 6 },
  amount: { fontFamily: fontFamily.display, fontSize: 46, lineHeight: 52, letterSpacing: -2 },
  rates: { fontSize: 14, fontWeight: '500', alignSelf: 'flex-end', marginBottom: 2 },
  ratesLine: { fontSize: 14, fontWeight: '500' },
  legs: { gap: 10, marginTop: 12 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  num: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numOut: { borderWidth: 2 },
  numText: { fontFamily: fontFamily.display, fontSize: 11, color: palette.ink },
  legName: { flex: 1, fontSize: 15, fontWeight: '600' },
  legVal: { fontSize: 15, fontWeight: '600' },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  ghost: {
    width: 110,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostText: { fontSize: 16, fontWeight: '600' },
  accept: {
    flex: 1,
    height: 56,
    borderRadius: 18,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    letterSpacing: -0.3,
    color: palette.ink,
  },
  small: { height: 48, borderRadius: 15 },
  next: { borderRadius: 22, borderWidth: 2, padding: 14, gap: 2 },
  nextAmount: { fontFamily: fontFamily.display, fontSize: 28, letterSpacing: -1 },
  line: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  note: { fontSize: 12.5 },
  error: { color: palette.error, fontSize: 13, marginTop: 6 },
});
