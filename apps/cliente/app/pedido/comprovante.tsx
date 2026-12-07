import { useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAuth } from '@motofreela/auth';
import { formatBRL, formatTime, toCents } from '@motofreela/core';
import { rpcMessage } from '@motofreela/db';
import { fontFamily } from '@motofreela/ui';
import {
  AuthLayout,
  Button,
  Chip,
  FormError,
  Icon,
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
import { LimeButton } from '../../src/PointFields';
import { visual } from '../../src/visual';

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
      <Text key="p" style={styles.v}>
        #{order.code}
      </Text>,
    ],
    [
      'Código de entrega',
      <View key="c" style={styles.inline}>
        <Text style={[styles.v, { color: '#2E7D32' }]}>{code} confirmado</Text>
      </View>,
    ],
    [
      `Pago com ${PAYMENT_LABEL[order.payment_method]}`,
      <Text key="v" style={styles.v}>
        {formatBRL(toCents(Number(order.price_total)))}
      </Text>,
    ],
  ];

  return (
    <AuthLayout
      onBack={() => goBack()}
      backIcon="X"
      headerTitle="Entrega concluída"
      footer={
        sent ? (
          <>
            <LimeButton label="Voltar ao início" onPress={() => router.replace('/(tabs)')} />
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
            <LimeButton
              label="Enviar avaliação"
              right={<Icon name="ArrowRight" size={20} color={visual.ink} />}
              disabled={!stars || busy}
              onPress={rate}
            />
            <Button
              label="Compartilhar comprovante"
              variant="ghost"
              size="sm"
              onPress={() =>
                void Share.share({
                  message: `Entrega #${order.code} concluída às ${delivered ? formatTime(delivered) : ''} · MotoFreela`,
                })
              }
            />
          </>
        )
      }
    >
      {sent ? (
        <View style={[styles.thanks, { backgroundColor: colors.primarySoft }]}>
          <Icon name="Heart" size={18} color={visual.ink} />
          <Text style={styles.thanksText}>Obrigado! Sua avaliação ajuda outros clientes.</Text>
        </View>
      ) : (
        <>
          <View>
            <Text style={styles.title}>Como foi com {first}?</Text>
            <Text style={styles.sub}>
              Entregue{delivered ? ` às ${formatTime(delivered)}` : ''} para {order.recipient_name}.
            </Text>
          </View>
          <StarRating value={stars} onChange={setStars} />
          <View style={styles.tags}>
            {TAGS.map((t) => (
              <Chip
                key={t}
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

      <Text style={styles.section}>Comprovante</Text>
      <View>
        {rows.map(([k, v]) => (
          <View key={k} style={styles.kv}>
            <Text style={styles.k}>{k}</Text>
            {v}
          </View>
        ))}
        <View style={styles.kv}>
          <Text style={styles.k}>Foto da entrega</Text>
          <Text style={styles.v}>Ver foto</Text>
        </View>
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: fontFamily.display, fontSize: 28, lineHeight: 34, color: visual.ink },
  sub: { fontSize: 15, color: visual.sub, marginTop: 4 },
  section: { fontFamily: fontFamily.display, fontSize: 18, color: visual.ink, marginTop: 4 },
  kv: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 13,
  },
  k: { fontSize: 16, color: visual.sub },
  v: { fontFamily: fontFamily.bodySemibold, fontSize: 16, color: visual.ink },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thanks: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: 18,
  },
  thanksText: { fontFamily: fontFamily.bodySemibold, fontSize: 15, color: visual.ink },
});
