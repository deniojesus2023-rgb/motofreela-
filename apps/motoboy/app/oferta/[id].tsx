import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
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
  Button,
  EmptyState,
  FormError,
  HeroIcon,
  Icon,
  IconButton,
  MiniMap,
  playSound,
  startLoop,
  stopLoop,
  Text,
  useTheme,
} from '@motofreela/ui/native';
import { useRoute } from '@motofreela/auth';
import { useSecondsLeft } from '../../src/OfferCard';
import { supabase } from '../../src/supabase';
import { brl, dayLabel, fetchOffer, type OfferRow } from '../../src/work';

const TOTAL = 30;
const km = (v: number | null | undefined) => `${String(v ?? 0).replace('.', ',')} km`;

function Ring({ left, total = TOTAL }: { left: number; total?: number }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, left / total));
  return (
    <View style={styles.ring} accessibilityLabel={`${left} segundos para responder`}>
      <Svg width={84} height={84} viewBox="0 0 84 84">
        <Circle cx={42} cy={42} r={r} stroke="#2E342E" strokeWidth={6} fill="none" />
        <Circle
          cx={42}
          cy={42}
          r={r}
          stroke={left <= 10 ? palette.error : palette.lime}
          strokeWidth={6}
          fill="none"
          strokeDasharray={`${c * frac} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 42 42)"
        />
      </Svg>
      <View style={styles.ringText}>
        <Text variant="title2" color="#FFFFFF">
          {left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : left}
        </Text>
        <Text variant="caption" color="#9AA09A">
          {left >= 60 ? 'min' : 'seg'}
        </Text>
      </View>
    </View>
  );
}

type Result = 'aceita' | 'recusada' | 'expirada' | 'indisponivel' | null;

/** 03 · Recebimento de oportunidade em tela cheia, com 30 s para responder. */
export default function Oferta() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [offer, setOffer] = useState<OfferRow | null | undefined>(undefined);
  const { scheme } = useTheme();
  const variant = scheme === 'dark' ? 'dark' : 'light';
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

  if (offer === null) {
    return (
      <SafeAreaView style={[styles.flex, styles.dark]}>
        <EmptyState
          icon="SearchX"
          title="Oportunidade não encontrada"
          description="Ela pode ter sido respondida por outro parceiro."
          actionLabel="Voltar"
          onAction={back}
        />
      </SafeAreaView>
    );
  }

  if (result) {
    const conf = {
      aceita: {
        icon: 'CircleCheck',
        t: offer?.shift ? 'Pronto! O turno está na sua agenda' : 'Aceita! Siga para a retirada',
        d: offer?.shift
          ? `${dayLabel(offer.shift.date)} · ${formatHourRange(offer.shift.start_time, offer.shift.end_time)} · ${brl(offer.amount)}`
          : `${o?.code ?? ''} · você recebe ${brl(offer?.amount)}`,
        btn: offer?.shift ? 'Ver agenda' : 'Iniciar entrega',
      },
      recusada: {
        icon: 'CircleX',
        t: 'Oportunidade recusada',
        d: 'Sem problema. Outras aparecem na Central.',
        btn: 'Voltar para oportunidades',
      },
      expirada: {
        icon: 'Timer',
        t: 'O tempo acabou',
        d: 'A oportunidade foi para outro parceiro.',
        btn: 'Ver outras oportunidades',
      },
      indisponivel: {
        icon: 'Info',
        t: 'Não está mais disponível',
        d: 'Outro parceiro aceitou antes ou o pedido foi cancelado.',
        btn: 'Ver outras oportunidades',
      },
    }[result];
    return (
      <SafeAreaView style={[styles.flex, styles.dark, styles.center]}>
        <StatusBar style="light" />
        <HeroIcon name={conf.icon as 'Info'} tone={result === 'aceita' ? 'lime' : 'warning'} />
        <Text variant="title1" color="#FFFFFF" align="center">
          {conf.t}
        </Text>
        <Text color="#BEC2BE" align="center">
          {conf.d}
        </Text>
        <Button
          label={conf.btn}
          iconRight={result === 'aceita' ? 'ArrowRight' : undefined}
          onPress={() =>
            result === 'aceita' && offer?.order_id
              ? router.replace({ pathname: '/entrega/[id]', params: { id: offer.order_id } })
              : result === 'aceita' && offer?.shift
                ? router.replace('/(tabs)/agenda')
                : router.replace('/(tabs)/oportunidades')
          }
          style={styles.full}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.flex, styles.dark]}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <IconButton icon="X" accessibilityLabel="Fechar" onPress={back} />
          <View style={styles.flex}>
            <Text variant="caption" color={palette.lime}>
              {offer?.shift ? 'Nova oportunidade · turno' : 'Nova entrega'}
            </Text>
            <Text variant="title2" color="#FFFFFF" numberOfLines={1}>
              {who}
            </Text>
          </View>
          <Ring left={offer ? left : TOTAL} total={offer?.shift ? 600 : TOTAL} />
        </View>

        <View style={styles.price}>
          <Text variant="caption" color="#9AA09A">
            Você recebe
          </Text>
          <Text variant="display" color={palette.lime}>
            {offer ? brl(offer.amount) : '–'}
          </Text>
          {Number(o?.campaign_bonus ?? 0) > 0 ? (
            <Text variant="bodyStrong" color={palette.lime}>
              + {brl(o?.campaign_bonus)} de bônus da campanha
            </Text>
          ) : null}
        </View>
        <View style={styles.stats}>
          {(offer?.shift
            ? [
                { t: 'Data', v: dayLabel(offer.shift.date) },
                { t: 'Horário', v: formatHourRange(offer.shift.start_time, offer.shift.end_time) },
                { t: 'Combustível', v: offer.shift.fuel_included ? 'Incluso' : 'Com ajuda' },
              ]
            : [
                { t: 'Até a retirada', v: km(offer?.distance_km) },
                { t: 'Rota total', v: km(o?.distance_km) },
                {
                  t: 'Duração',
                  v: o ? `~${estimateMinutes(Number(o.distance_km)) + 10} min` : '–',
                },
              ]
          ).map((s) => (
            <View key={s.t} style={styles.stat}>
              <Text variant="caption" color="#9AA09A">
                {s.t}
              </Text>
              <Text variant="title3" color="#FFFFFF">
                {s.v}
              </Text>
            </View>
          ))}
        </View>
        {o ? (
          <MiniMap
            pickup={o.pickup}
            dropoff={o.dropoff}
            path={route?.path}
            variant={variant}
            interactive={false}
            padding={{ top: 28, bottom: 28, left: 28, right: 28 }}
            height={170}
            rounded={18}
          />
        ) : null}
        {offer?.shift ? (
          <>
            <MiniMap
              pickup={offer.shift.address}
              variant={variant}
              interactive={false}
              height={170}
              rounded={18}
              route="none"
            />
            <View style={styles.point}>
              <Icon name="MapPin" size={16} color={palette.lime} />
              <Text color="#FFFFFF" style={styles.flex}>
                {formatPoint(offer.shift.address)}
              </Text>
            </View>
            {offer.shift.notes ? (
              <Text variant="small" color="#BEC2BE">
                Observação: {offer.shift.notes}
              </Text>
            ) : null}
          </>
        ) : null}
        {o ? (
          <View style={styles.route}>
            <View style={styles.point}>
              <Icon name="CircleDot" size={16} color={palette.lime} />
              <Text color="#FFFFFF" style={styles.flex}>
                {formatPoint(o.pickup)}
              </Text>
            </View>
            <View style={styles.point}>
              <Icon name="MapPin" size={16} color={palette.lime} />
              <Text color="#FFFFFF" style={styles.flex}>
                {formatPoint(o.dropoff)}
              </Text>
            </View>
          </View>
        ) : null}
        {o ? (
          <View style={styles.tags}>
            {[
              { i: 'Package', t: `${CATEGORY_LABEL[o.category]} · ${SIZE_LABEL[o.size]}` },
              { i: 'Fuel', t: 'Combustível seu' },
              {
                i: 'Wallet',
                t:
                  o.payment_method === 'dinheiro'
                    ? 'Receber em dinheiro'
                    : `Pago no app · ${PAYMENT_LABEL[o.payment_method]}`,
              },
            ].map((x) => (
              <View key={x.t} style={styles.tag}>
                <Icon name={x.i as 'Package'} size={14} color="#BEC2BE" />
                <Text variant="small" color="#BEC2BE">
                  {x.t}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {o?.notes ? (
          <Text variant="small" color="#BEC2BE">
            Observação: {o.notes}
          </Text>
        ) : null}
        <FormError message={error} />
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label="Recusar"
          variant="outlineLight"
          iconLeft="X"
          style={styles.flex}
          loading={busy === 'nao'}
          disabled={!offer || busy !== null}
          onPress={() => void respond(false)}
        />
        <Button
          label="Aceitar"
          iconLeft="Check"
          style={styles.flex2}
          loading={busy === 'sim'}
          disabled={!offer || busy !== null || left === 0}
          onPress={() => void respond(true)}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  flex2: { flex: 2 },
  full: { alignSelf: 'stretch' },
  dark: { backgroundColor: palette.graphite },
  center: { alignItems: 'center', justifyContent: 'center', gap: 14, padding: 24 },
  content: { padding: 20, gap: 16 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  ring: { width: 84, height: 84, alignItems: 'center', justifyContent: 'center' },
  ringText: { position: 'absolute', alignItems: 'center' },
  price: { gap: 2 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: '#232823', borderRadius: 14, padding: 12, gap: 2 },
  route: { gap: 10 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#232823',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  footer: { flexDirection: 'row', gap: 10, padding: 16 },
});
