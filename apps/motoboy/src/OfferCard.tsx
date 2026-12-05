import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CATEGORY_LABEL,
  formatHourRange,
  formatPoint,
  PAYMENT_LABEL,
  SIZE_LABEL,
} from '@motofreela/db';
import { Avatar, Badge, Button, Card, Icon, Text, useTheme } from '@motofreela/ui/native';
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

/** Card de oportunidade (Central e Início): valor, rota e Recusar/Aceitar. */
export function OfferCard({
  offer,
  onRespond,
  onOpen,
  compact,
}: {
  offer: OfferRow;
  onRespond: (accept: boolean) => Promise<void>;
  onOpen?: () => void;
  compact?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const left = useSecondsLeft(offer.expires_at);
  const [busy, setBusy] = useState<'sim' | 'nao' | null>(null);
  const o = offer.order;
  const customer = useOrderCustomer(o?.id);
  const act = async (accept: boolean) => {
    setBusy(accept ? 'sim' : 'nao');
    try {
      await onRespond(accept);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card onPress={onOpen} accessibilityLabel={`Oportunidade ${o?.code ?? ''}`}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <Text variant="caption" tone="secondary">
            Você recebe
          </Text>
          <Text variant="title2">{brl(offer.amount)}</Text>
          {Number(o?.campaign_bonus ?? 0) > 0 ? (
            <Text variant="small" style={styles.bold}>
              + {brl(o?.campaign_bonus)} de bônus da campanha
            </Text>
          ) : null}
        </View>
        <Badge
          label={
            left >= 60
              ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
              : `${left}s`
          }
          tone={left <= 10 ? 'error' : 'warning'}
          icon="Timer"
        />
      </View>
      {o && customer ? (
        <View style={styles.customer}>
          <Avatar url={customer.avatar_url} name={customer.name} size={32} radius={10} />
          <Text variant="small" tone="secondary" style={styles.flex} numberOfLines={1}>
            Pedido de{' '}
            <Text variant="small" style={styles.bold}>
              {customer.name}
            </Text>
            {customer.company ? ` · ${customer.company}` : ''}
          </Text>
        </View>
      ) : null}
      <View style={styles.tags}>
        {isFood(o) ? (
          <Badge
            label={`Food · ${foodStore(o) ?? 'Restaurante'}`}
            tone={scheme === 'dark' ? 'lime' : 'dark'}
            icon="UtensilsCrossed"
          />
        ) : (
          <Badge label={offer.shift ? 'Turno' : 'Entrega avulsa'} tone="limeSoft" />
        )}
        {offer.shift ? (
          <Badge
            label={`${dayLabel(offer.shift.date)} · ${formatHourRange(offer.shift.start_time, offer.shift.end_time)}`}
            tone="neutral"
          />
        ) : null}
        {o ? (
          <Badge label={`${CATEGORY_LABEL[o.category]} · ${SIZE_LABEL[o.size]}`} tone="neutral" />
        ) : null}
        {offer.distance_km != null ? (
          <Badge
            label={`${String(offer.distance_km).replace('.', ',')} km até a retirada`}
            tone="neutral"
          />
        ) : null}
      </View>
      {offer.shift && !compact ? (
        <View style={styles.route}>
          <View style={styles.point}>
            <Icon name="MapPin" size={16} color={colors.text} />
            <Text variant="small" style={styles.flex} numberOfLines={1}>
              {formatPoint(offer.shift.address)}
            </Text>
          </View>
          <View style={styles.point}>
            <Icon name="Info" size={14} color={colors.textSecondary} />
            <Text variant="caption" tone="secondary" style={styles.flex}>
              {offer.shift.fuel_included
                ? 'Combustível incluso no seu preço'
                : 'Com ajuda de combustível'}
              {offer.shift.per_delivery_fee_included ? ' · com taxa por entrega' : ''}
              {offer.shift.notes ? ` · ${offer.shift.notes}` : ''}
            </Text>
          </View>
        </View>
      ) : null}
      {o && !compact ? (
        <View style={styles.route}>
          <View style={styles.point}>
            <Icon name="CircleDot" size={16} color={colors.text} />
            <Text variant="small" style={styles.flex} numberOfLines={1}>
              {formatPoint(o.pickup)}
            </Text>
          </View>
          <View style={styles.point}>
            <Icon name="MapPin" size={16} color={colors.text} />
            <Text variant="small" style={styles.flex} numberOfLines={1}>
              {formatPoint(o.dropoff)}
            </Text>
          </View>
          <View style={[styles.point, { opacity: 0.8 }]}>
            <Icon name="Info" size={14} color={colors.textSecondary} />
            <Text variant="caption" tone="secondary" style={styles.flex}>
              {String(o.distance_km).replace('.', ',')} km de rota ·{' '}
              {PAYMENT_LABEL[o.payment_method]}
              {o.payment_method === 'dinheiro' ? ' (receber do cliente)' : ' · pago no app'}
            </Text>
          </View>
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          label="Recusar"
          variant="outline"
          size="sm"
          iconLeft="X"
          style={styles.flex}
          loading={busy === 'nao'}
          disabled={busy !== null}
          onPress={() => void act(false)}
        />
        <Button
          label="Aceitar"
          size="sm"
          iconLeft="Check"
          style={styles.flex}
          loading={busy === 'sim'}
          disabled={busy !== null || left === 0}
          onPress={() => void act(true)}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  customer: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
  bold: { fontWeight: '700' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  route: { gap: 8, marginTop: 12 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 14 },
});
