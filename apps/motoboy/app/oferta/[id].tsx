import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, useLocalSearchParams } from 'expo-router';
import { estimateMinutes } from '@motofreela/core';
import {
  CATEGORY_LABEL,
  formatHourRange,
  formatPoint,
  PAYMENT_LABEL,
  rpcMessage,
  SIZE_LABEL,
} from '@motofreela/db';
import { palette } from '@motofreela/ui';
import {
  EmptyState,
  FormError,
  Icon,
  MiniMap,
  Money,
  playSound,
  startLoop,
  StatRow,
  stopLoop,
  Text,
  TimerRing,
  useCardShadow,
  useTheme,
} from '@motofreela/ui/native';
import { useRoute } from '@motofreela/auth';
import { useSecondsLeft } from '../../src/OfferCard';
import { supabase } from '../../src/supabase';
import { brl, dayLabel, fetchOffer, type OfferRow } from '../../src/work';

const TOTAL = 30;
const km = (v: number | null | undefined) => `${String(v ?? 0).replace('.', ',')} km`;

type Result = 'aceita' | 'recusada' | 'expirada' | 'indisponivel' | null;

/** 47a–e · Oferta em tela cheia, com 30 s para responder (turno: 10 min). */
export default function Oferta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [offer, setOffer] = useState<OfferRow | null | undefined>(undefined);
  const { scheme, colors } = useTheme();
  const shadow = useCardShadow();
  const variant = scheme === 'dark' ? 'dark' : 'light';
  const dark = scheme === 'dark';
  const softBg = dark ? colors.fill : '#F3F4F1';
  const route = useRoute(supabase, offer?.order?.pickup, offer?.order?.dropoff);
  const [who, setWho] = useState<string>('Cliente MotoFreela');
  const [result, setResult] = useState<Result>(null);
  const [busy, setBusy] = useState<'sim' | 'nao' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const left = useSecondsLeft(offer?.expires_at);

  useEffect(() => {
    if (!id) return;
    void fetchOffer(id).then(async (o) => {
      setOffer(o);
      if (o?.response === 'aceita') setResult('aceita');
      else if (o?.response) setResult(o.response);
      if (o?.shift_id) {
        const { data } = await supabase.rpc('shift_parties', { p_shift: o.shift_id });
        const n = (data as { customer_name?: string } | null)?.customer_name;
        if (n) setWho(n);
      } else if (o?.order?.company_id) {
        const { data } = await supabase
          .from('companies')
          .select('trade_name')
          .eq('id', o.order.company_id)
          .maybeSingle();
        if (data?.trade_name) setWho(data.trade_name);
      }
    });
  }, [id]);
  // Alerta chamativo em repetição até responder; tique nos últimos 5 segundos.
  const pending = Boolean(offer) && !result;
  useEffect(() => {
    if (!pending) return;
    startLoop('oferta');
    return () => stopLoop();
  }, [pending]);
  useEffect(() => {
    if (pending && left > 0 && left <= 5) playSound('tique');
  }, [pending, left]);
  useEffect(() => {
    if (result === 'aceita') playSound('confirmar');
    else if (result === 'expirada' || result === 'indisponivel') playSound('suave');
  }, [result]);

  useEffect(() => {
    if (offer && left === 0 && !result && !busy) setResult('expirada');
  }, [offer, left, result, busy]);

  const respond = async (accept: boolean) => {
    if (!offer) return;
    setBusy(accept ? 'sim' : 'nao');
    setError(null);
    const { error: e } = await supabase.rpc('respond_offer', {
      p_offer_id: offer.id,
      p_accept: accept,
    });
    setBusy(null);
    if (e) {
      const msg = rpcMessage(e);
      if (/expir|venc|indispon|respondida/i.test(msg)) setResult('indisponivel');
      else setError(msg);
      return;
    }
    setResult(accept ? 'aceita' : 'recusada');
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  const o = offer?.order;

  const bg = { backgroundColor: colors.bg };
  const bar = <StatusBar style={dark ? 'light' : 'dark'} />;

  if (offer === null) {
    return (
      <SafeAreaView style={[styles.flex, bg]}>
        <EmptyState
          icon="SearchX"
          title="Oferta não encontrada"
          description="Ela pode ter sido respondida por outro parceiro."
          actionLabel="Voltar"
          onAction={back}
        />
      </SafeAreaView>
    );
  }

  const card = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border },
    shadow,
  ];

  if (result) {
    const accepted = result === 'aceita';
    const conf = {
      aceita: {
        icon: 'Check',
        t: offer?.shift ? 'Pronto! O turno está na sua agenda' : 'Aceita! Siga para a retirada',
        btn: offer?.shift ? 'Ver agenda' : 'Iniciar entrega',
      },
      recusada: {
        icon: 'X',
        t: 'Oferta recusada',
        btn: 'Voltar para ofertas',
      },
      expirada: {
        icon: 'Timer',
        t: 'O tempo acabou',
        btn: 'Ver outras ofertas',
      },
      indisponivel: {
        icon: 'Info',
        t: 'Não está mais disponível',
        btn: 'Ver outras ofertas',
      },
    }[result];
    const desc = {
      aceita: null,
      recusada: 'Sem problema. Outras aparecem em Ofertas.',
      expirada: 'A oferta foi para outro parceiro.',
      indisponivel: 'Outro parceiro aceitou antes ou o pedido foi cancelado.',
    }[result];
    return (
      <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, bg]}>
        {bar}
        <ScrollView contentContainerStyle={styles.resultContent}>
          {result === 'expirada' ? (
            <TimerRing left={0} total={TOTAL} size={96} stroke={7} />
          ) : (
            <View
              style={[
                styles.resultIcon,
                accepted ? styles.resultIconOk : { backgroundColor: softBg, boxShadow: 'none' },
              ]}
            >
              <Icon
                name={conf.icon as 'Info'}
                size={40}
                strokeWidth={2.4}
                color={accepted ? palette.graphite : colors.text}
              />
            </View>
          )}
          <Text style={[styles.resultTitle, { color: colors.text }]} accessibilityRole="header">
            {conf.t}
          </Text>
          {desc ? (
            <Text tone="secondary" align="center">
              {desc}
            </Text>
          ) : null}
          {accepted ? (
            <View style={[card, styles.full]}>
              <View style={styles.rowBetween}>
                <View>
                  <Text variant="caption" tone="secondary">
                    {offer?.shift ? 'Turno' : 'Pedido'}
                  </Text>
                  <Text style={[styles.code, { color: colors.text }]}>
                    {offer?.shift ? dayLabel(offer.shift.date) : (o?.code ?? '')}
                  </Text>
                </View>
                <View style={styles.alignEnd}>
                  <Text variant="caption" tone="secondary">
                    Você recebe
                  </Text>
                  <Money value={offer?.amount} size={22} />
                </View>
              </View>
              <View style={[styles.sep, { backgroundColor: colors.border }]} />
              <View style={styles.point}>
                <View style={[styles.pin, { backgroundColor: softBg }]}>
                  <Icon
                    name={offer?.shift ? 'CalendarDays' : 'Store'}
                    size={16}
                    color={colors.text}
                  />
                </View>
                <View style={styles.flex}>
                  <Text variant="caption" tone="secondary">
                    {offer?.shift ? 'Horário' : 'Retirada'}
                  </Text>
                  <Text style={[styles.pointText, { color: colors.text }]} numberOfLines={2}>
                    {offer?.shift
                      ? formatHourRange(offer.shift.start_time, offer.shift.end_time)
                      : o
                        ? formatPoint(o.pickup)
                        : ''}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </ScrollView>
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={conf.btn}
            onPress={() =>
              accepted && offer?.order_id
                ? router.replace({ pathname: '/entrega/[id]', params: { id: offer.order_id } })
                : accepted && offer?.shift
                  ? router.replace('/(tabs)/agenda')
                  : router.replace('/(tabs)/oportunidades')
            }
            style={[styles.primary, styles.flex]}
          >
            <Text style={styles.primaryText}>{conf.btn}</Text>
            {accepted ? <Icon name="ArrowRight" size={20} color={palette.graphite} /> : null}
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const bonus = Number(o?.campaign_bonus ?? 0);
  const kind = offer?.shift
    ? 'Novo turno'
    : o?.type === 'food'
      ? 'Nova entrega · Food'
      : 'Nova entrega';
  const minutes = o ? (o.duration_min ?? estimateMinutes(Number(o.distance_km)) + 10) : null;
  const total = offer?.shift ? 600 : TOTAL;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, bg]}>
      {bar}
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            onPress={back}
            style={[styles.close, { backgroundColor: colors.surface, borderColor: colors.border }]}
          >
            <Icon name="X" size={20} color={colors.text} />
          </Pressable>
          <View style={styles.flex}>
            <Text variant="caption" tone="secondary">
              {kind}
            </Text>
            <Text style={[styles.who, { color: colors.text }]} numberOfLines={1}>
              {who}
            </Text>
          </View>
          <TimerRing left={offer ? left : total} total={total} />
        </View>

        <View style={styles.price}>
          <Text variant="caption" tone="secondary">
            Você recebe
          </Text>
          <Money
            value={offer?.amount}
            size={52}
            color={dark ? palette.lime : colors.text}
            testID="oferta-valor"
          />
          {bonus > 0 ? (
            <View style={[styles.bonus, { backgroundColor: colors.primarySoft }]}>
              <Icon name="Sparkles" size={14} color={colors.onPrimarySoft ?? colors.text} />
              <Text style={[styles.bonusText, { color: colors.onPrimarySoft ?? colors.text }]}>
                + {brl(bonus)} de bônus da campanha
              </Text>
            </View>
          ) : null}
        </View>

        <StatRow
          items={
            offer?.shift
              ? [
                  { label: 'Data', value: dayLabel(offer.shift.date) },
                  {
                    label: 'Horário',
                    value: formatHourRange(offer.shift.start_time, offer.shift.end_time),
                  },
                  {
                    label: 'Combustível',
                    value: offer.shift.fuel_included ? 'Incluso' : 'Com ajuda',
                  },
                ]
              : [
                  { label: 'Até a retirada', value: km(offer?.distance_km) },
                  { label: 'Rota total', value: km(o?.distance_km) },
                  { label: 'Duração', value: minutes != null ? `~${minutes} min` : '–' },
                ]
          }
        />

        {o ? (
          <MiniMap
            pickup={o.pickup}
            dropoff={o.dropoff}
            path={route?.path}
            variant={variant}
            interactive={false}
            padding={{ top: 28, bottom: 28, left: 28, right: 28 }}
            height={150}
            rounded={22}
          />
        ) : null}
        {offer?.shift ? (
          <MiniMap
            pickup={offer.shift.address}
            variant={variant}
            interactive={false}
            height={150}
            rounded={22}
            route="none"
          />
        ) : null}

        {o || offer?.shift ? (
          <View style={card}>
            {(offer?.shift
              ? [
                  {
                    icon: 'MapPin',
                    label: 'Local do turno',
                    text: formatPoint(offer.shift.address),
                  },
                ]
              : o
                ? [
                    { icon: 'Store', label: 'Retirada', text: formatPoint(o.pickup) },
                    { icon: 'Flag', label: 'Entrega', text: formatPoint(o.dropoff) },
                  ]
                : []
            ).map((p, i) => (
              <View key={p.label}>
                {i > 0 ? <View style={[styles.sep, { backgroundColor: colors.border }]} /> : null}
                <View style={styles.point}>
                  <View style={[styles.pin, { backgroundColor: i === 0 ? palette.lime : softBg }]}>
                    <Icon
                      name={p.icon as 'MapPin'}
                      size={16}
                      color={i === 0 ? palette.graphite : colors.text}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Text variant="caption" tone="secondary">
                      {p.label}
                    </Text>
                    <Text style={[styles.pointText, { color: colors.text }]} numberOfLines={2}>
                      {p.text}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {o ? (
          <View style={styles.tags}>
            {[
              { i: 'Package', t: `${CATEGORY_LABEL[o.category]} · ${SIZE_LABEL[o.size]}` },
              {
                i: 'Wallet',
                t:
                  o.payment_method === 'dinheiro'
                    ? 'Receber em dinheiro'
                    : `Pago no app · ${PAYMENT_LABEL[o.payment_method]}`,
              },
              { i: 'Fuel', t: 'Combustível seu' },
            ].map((x) => (
              <View
                key={x.t}
                style={[
                  styles.tag,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Icon name={x.i as 'Package'} size={14} color={colors.textSecondary} />
                <Text style={[styles.tagText, { color: colors.text }]}>{x.t}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {o?.notes || offer?.shift?.notes ? (
          <Text variant="small" tone="secondary">
            Observação: {o?.notes ?? offer?.shift?.notes}
          </Text>
        ) : null}
        <FormError message={error} />
      </ScrollView>
      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Recusar"
          accessibilityState={{ disabled: !offer || busy !== null }}
          disabled={!offer || busy !== null}
          onPress={() => void respond(false)}
          style={[styles.refuse, { backgroundColor: softBg }]}
        >
          {busy === 'nao' ? (
            <ActivityIndicator color={colors.text} />
          ) : (
            <Text style={[styles.refuseText, { color: colors.text }]}>Recusar</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Aceitar"
          accessibilityState={{ disabled: !offer || busy !== null || left === 0 }}
          disabled={!offer || busy !== null || left === 0}
          onPress={() => void respond(true)}
          style={[styles.primary, styles.flex, { opacity: !offer || left === 0 ? 0.45 : 1 }]}
        >
          {busy === 'sim' ? (
            <ActivityIndicator color={palette.graphite} />
          ) : (
            <>
              <Icon name="Check" size={20} strokeWidth={2.4} color={palette.graphite} />
              <Text style={styles.primaryText}>Aceitar</Text>
            </>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  full: { alignSelf: 'stretch' },
  alignEnd: { alignItems: 'flex-end' },
  content: { padding: 16, gap: 14 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  close: {
    width: 44,
    height: 44,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  who: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5 },
  price: { gap: 4, alignItems: 'flex-start', paddingVertical: 4 },
  bonus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    borderRadius: 999,
    paddingHorizontal: 12,
    marginTop: 4,
  },
  bonusText: { fontSize: 12, fontWeight: '700' },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  code: { fontSize: 18, fontWeight: '800', letterSpacing: -0.4 },
  sep: { height: 1, marginVertical: 2 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pin: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  pointText: { fontSize: 14, fontWeight: '600' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 32,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  tagText: { fontSize: 12, fontWeight: '600' },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 16,
  },
  refuse: {
    width: 96,
    height: 58,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  refuseText: { fontSize: 15, fontWeight: '700' },
  primary: {
    height: 58,
    borderRadius: 19,
    backgroundColor: palette.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryText: { fontSize: 16, fontWeight: '700', color: palette.graphite },
  resultContent: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    padding: 24,
  },
  resultIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  resultIconOk: {
    backgroundColor: palette.lime,
    boxShadow: '0 0 0 12px rgba(203,250,56,.22), 0 0 0 26px rgba(203,250,56,.10)',
  },
  resultTitle: { fontSize: 24, fontWeight: '800', letterSpacing: -0.7, textAlign: 'center' },
});
