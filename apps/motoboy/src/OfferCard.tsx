import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { formatHourRange, formatPoint } from '@motofreela/db';
import { estimateMinutes } from '@motofreela/core';
import { palette } from '@motofreela/ui';
import { Icon, Money, Text, useTheme } from '@motofreela/ui/native';
import { brl, dayLabel, type OfferRow } from './work';
import { foodStore, isFood } from './food';
import { useOrderCustomer } from './customer';

/** Segundos que faltam até a oferta vencer. */
export function useSecondsLeft(expiresAt?: string) {
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, []);
  return expiresAt
    ? Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 1000))
    : 0;
}

export const formatLeft = (left: number) =>
  left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : `${left}s`;

const kmText = (v: number | string | null | undefined) =>
  `${String(Number(v ?? 0)).replace('.', ',')} km`;

/** Card de oferta 42a: tipo · empresa, valor, chip, rota e Recusar/Aceitar. */
export function OfferCard({
  offer,
  onRespond,
  onOpen,
  highlight,
}: {
  offer: OfferRow;
  onRespond: (accept: boolean) => Promise<void>;
  onOpen?: () => void;
  /** Primeira oferta da lista: borda verde-limão. */
  highlight?: boolean;
}) {
  const { colors } = useTheme();
  const left = useSecondsLeft(offer.expires_at);
  const [busy, setBusy] = useState<'sim' | 'nao' | null>(null);
  const o = offer.order;
  const shift = offer.shift;
  const customer = useOrderCustomer(o?.id);
  const act = async (accept: boolean) => {
    setBusy(accept ? 'sim' : 'nao');
    try {
      await onRespond(accept);
    } finally {
      setBusy(null);
    }
  };
  const food = isFood(o);
  const kind = shift ? 'Turno' : food ? 'Entrega food' : 'Entrega avulsa';
  const who = (food ? foodStore(o) : null) ?? customer?.company ?? customer?.name ?? null;
  const chip = shift ? 'Turno' : food ? 'Food' : 'Avulsa';
  const lines: { icon: 'MapPin' | 'Flag' | 'CalendarDays' | 'Fuel'; text: string }[] = shift
    ? [
        {
          icon: 'CalendarDays',
          text: `${dayLabel(shift.date)} · ${formatHourRange(shift.start_time, shift.end_time)}`,
        },
        {
          icon: 'Fuel',
          text: shift.fuel_included ? 'Combustível incluso' : 'Com ajuda de combustível',
        },
        { icon: 'MapPin', text: formatPoint(shift.address) },
      ]
    : o
      ? [
          { icon: 'MapPin', text: formatPoint(o.pickup) },
          { icon: 'Flag', text: formatPoint(o.dropoff) },
        ]
      : [];
  const minutes = o ? (o.duration_min ?? estimateMinutes(Number(o.distance_km)) + 10) : null;
  const foot = shift
    ? `Responda em ${formatLeft(left)}`
    : [
        offer.distance_km != null ? kmText(offer.distance_km) : null,
        minutes != null ? `${minutes} min` : null,
      ]
        .filter(Boolean)
        .join(' · ');
  const bonus = Number(o?.campaign_bonus ?? 0);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={`Oferta ${o?.code ?? ''}`}
      testID="oferta-card"
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: colors.surface,
          borderColor: highlight ? palette.lime : colors.border,
          borderWidth: highlight ? 1.5 : 1,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary" numberOfLines={1}>
            {kind}
            {who ? ` · ${who}` : ''}
          </Text>
          <Money value={offer.amount} size={28} />
        </View>
        <View style={styles.right}>
          <View
            style={[styles.chip, { backgroundColor: highlight ? colors.primarySoft : colors.fill }]}
          >
            <Text style={[styles.chipText, { color: colors.onPrimarySoft ?? colors.text }]}>
              {chip}
            </Text>
          </View>
          <Text
            variant="caption"
            style={[styles.timer, { color: left <= 10 ? colors.error : colors.textSecondary }]}
            accessibilityLabel={`${left} segundos para responder`}
          >
            {formatLeft(left)}
          </Text>
        </View>
      </View>
      {bonus > 0 ? (
        <Text
          variant="caption"
          style={[styles.bold, { color: colors.onPrimarySoft ?? colors.text }]}
        >
          + {brl(bonus)} de bônus da campanha
        </Text>
      ) : null}
      {lines.length ? (
        <View style={styles.lines}>
          {lines.map((l) => (
            <View key={l.icon + l.text} style={styles.line}>
              {l.icon === 'MapPin' && !shift ? (
                <View style={styles.ring} />
              ) : l.icon === 'Flag' ? (
                <View style={styles.sq} />
              ) : (
                <Icon name={l.icon} size={16} color={colors.textSecondary} />
              )}
              <Text style={[styles.lineText, { color: colors.text }]} numberOfLines={1}>
                {l.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      <View style={styles.footer}>
        <Text variant="caption" tone="secondary" style={styles.flex} numberOfLines={1}>
          {foot}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recusar"
          disabled={busy !== null}
          onPress={() => void act(false)}
          style={[styles.refuse, { backgroundColor: colors.fill }]}
        >
          {busy === 'nao' ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Icon name="X" size={20} color={colors.text} />
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Aceitar"
          accessibilityState={{ disabled: busy !== null || left === 0 }}
          disabled={busy !== null || left === 0}
          onPress={() => void act(true)}
          style={[
            styles.accept,
            { opacity: left === 0 ? 0.45 : 1 },
            !highlight && { backgroundColor: colors.fill },
          ]}
        >
          {busy === 'sim' ? (
            <ActivityIndicator color={palette.ink} />
          ) : (
            <Text style={[styles.acceptText, !highlight && { color: colors.text }]}>Aceitar</Text>
          )}
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 24, padding: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  right: { alignItems: 'flex-end', gap: 6 },
  chip: { height: 24, borderRadius: 7, paddingHorizontal: 8, justifyContent: 'center' },
  chipText: { fontSize: 12, fontWeight: '600' },
  timer: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  bold: { fontWeight: '700' },
  lines: { gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lineText: { fontSize: 14, flex: 1 },
  ring: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 3.5,
    borderColor: palette.green,
    marginHorizontal: 2,
  },
  sq: {
    width: 12,
    height: 12,
    borderRadius: 3,
    backgroundColor: palette.green,
    marginHorizontal: 2,
  },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refuse: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accept: {
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 16,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptText: { fontSize: 15, fontWeight: '700', color: palette.ink },
});
