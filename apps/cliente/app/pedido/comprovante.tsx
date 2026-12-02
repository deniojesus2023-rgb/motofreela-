import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatBRL, formatDateTime, formatTime, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { palette, radius } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Chip,
  FormError,
  HeroIcon,
  Icon,
  IconButton,
  StarRating,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import {
  fetchCourier,
  fetchOrder,
  PAYMENT_LABEL,
  type CourierInfo,
  type OrderRow,
} from '../../src/orders';
import { goBack } from '../../src/nav';

const TAGS = ['Pontual', 'Cuidadoso', 'Educado', 'Boa comunicação', 'Rápido'];

/** 03 · Comprovante e avaliação */
export default function Comprovante() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { client, profile } = useAuth();
  const { colors } = useTheme();
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [courier, setCourier] = useState<CourierInfo | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [stars, setStars] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const o = await fetchOrder(client, id);
      setOrder(o);
      if (o?.courier_id) setCourier(await fetchCourier(client, o.courier_id));
      const { data } = await client.rpc('get_security_code', { p_order_id: id });
      setCode(data ?? null);
      const { count } = await client
        .from('ratings')
        .select('id', { count: 'exact', head: true })
        .eq('order_id', id)
        .eq('from_profile', profile?.id ?? '');
      setSent(Boolean(count));
    })();
  }, [client, id, profile?.id]);

  if (!order) return null;
  const first = courier?.name.split(' ')[0] ?? 'o motoboy';
  const delivered = order.delivered_at ? new Date(order.delivered_at) : null;

  const rate = async () => {
    if (!order.courier_id || !profile || !stars) return;
    setBusy(true);
    setError(null);
    const { error: e } = await client.from('ratings').insert({
      order_id: order.id,
      from_profile: profile.id,
      to_profile: order.courier_id,
      stars,
      tags,
    });
    setBusy(false);
    if (e) return setError(rpcMessage(e));
    setSent(true);
  };

  const rows: [string, React.ReactNode][] = [
    [
      'Pedido',
      <Text key="p" variant="bodyStrong">
        #{order.code}
      </Text>,
    ],
    [
      'Código de entrega',
      <View key="c" style={styles.inline}>
        <Icon name="CircleCheck" size={15} color={palette.success} />
        <Text variant="bodyStrong" tone="success">
          {code} confirmado
        </Text>
      </View>,
    ],
    [
      'Data e hora',
      <Text key="d" variant="bodyStrong">
        {delivered ? formatDateTime(delivered) : '—'}
      </Text>,
    ],
    [
      `Pago com ${PAYMENT_LABEL[order.payment_method]}`,
      <Text key="v" variant="bodyStrong">
        {formatBRL(toCents(Number(order.price_total)))}
      </Text>,
    ],
  ];

  return (
    <AuthLayout
      top={
        <View style={styles.bar}>
          <Button
            label="Compartilhar"
            variant="secondary"
            size="sm"
            iconLeft="Share2"
            fullWidth={false}
            style={styles.share}
            onPress={() =>
              void Share.share({
                message: `Entrega #${order.code} concluída às ${delivered ? formatTime(delivered) : ''} · MotoFreela`,
              })
            }
          />
          <IconButton icon="X" accessibilityLabel="Fechar" onPress={() => goBack()} />
        </View>
      }
      footer={
        sent ? (
          <>
            <Button
              label="Voltar ao início"
              variant="secondary"
              onPress={() => router.replace('/(tabs)')}
            />
            <Button
              label="Algo deu errado? Denunciar"
              variant="ghost"
              size="sm"
              onPress={() => router.push({ pathname: '/denuncia', params: { pedido: order.id } })}
            />
          </>
        ) : (
          <>
            <FormError message={error} />
            <Button label="Enviar avaliação" disabled={!stars} loading={busy} onPress={rate} />
          </>
        )
      }
    >
      <HeroIcon name="Check" tone="success" />
      <Text variant="title1">Entrega concluída</Text>
      <Text tone="secondary">
        Entregue para {order.recipient_name}
        {delivered ? ` às ${formatTime(delivered)}` : ''}.
      </Text>

      <View>
        {rows.map(([k, v], i) => (
          <View
            key={k}
            style={[
              styles.kv,
              i < rows.length - 1
                ? { borderBottomWidth: 1, borderBottomColor: colors.border }
                : null,
            ]}
          >
            <Text tone="tertiary">{k}</Text>
            {v}
          </View>
        ))}
      </View>

      <View style={[styles.photo, { borderColor: colors.inputBorder }]}>
        <Icon name="Camera" size={20} color={colors.textSecondary} />
        <Text variant="caption" tone="secondary">
          foto da entrega · enviada pelo motoboy
        </Text>
      </View>

      {sent ? (
        <View style={[styles.thanks, { backgroundColor: colors.primarySoft }]}>
          <Icon name="Heart" size={18} color={palette.graphite} />
          <Text variant="bodyStrong" color={palette.graphite}>
            Obrigado! Sua avaliação ajuda outros clientes.
          </Text>
        </View>
      ) : (
        <>
          <Text variant="title3">Como foi com {first}?</Text>
          <StarRating value={stars} onChange={setStars} />
          <View style={styles.tags}>
            {TAGS.map((t) => (
              <Chip
                key={t}
                size="sm"
                label={t}
                selected={tags.includes(t)}
                onPress={() =>
                  setTags((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t]))
                }
              />
            ))}
          </View>
        </>
      )}
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  share: { paddingHorizontal: 14 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
  },
  photo: {
    height: 96,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thanks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.lg,
  },
});
