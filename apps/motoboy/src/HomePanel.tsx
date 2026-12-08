import { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, LogoSymbol, Text, useTheme } from '@motofreela/ui/native';
import { PARTNER_THEME } from '@motofreela/ui/maps';
import { brl } from './work';
import { supabase } from './supabase';
import { pctLabel } from './indica';
import {
  brl as brlCampaign,
  campaignImage,
  roundEnd,
  tierReward,
  tiersOf,
  type Campaign,
} from './campaigns';
import { RoundPanel } from './Activation';

const HIDE_KEY = 'mf.parceiro.ocultar';
const PROMO_HIDE_KEY = 'mf.parceiro.promo.oculta';
const INK = '#3B463C';
const INK_SUB = '#687269';
const SOFT = '#F5F7F3';

function usePartnerTheme() {
  const { scheme } = useTheme();
  return PARTNER_THEME[scheme === 'dark' ? 'dark' : 'light'];
}

/** Título do bloco com o "Ver mais" à direita. */
function BlockTitle({
  title,
  extra,
  onMore,
  moreLabel,
  right,
}: {
  title: string;
  extra?: React.ReactNode;
  onMore?: () => void;
  moreLabel?: string;
  right?: React.ReactNode;
}) {
  const t = usePartnerTheme();
  return (
    <View style={styles.titleRow}>
      <View style={styles.titleLeft}>
        <Text style={[styles.blockTitle, { color: t.text }]} accessibilityRole="header">
          {title}
        </Text>
        {extra}
      </View>
      {onMore ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={moreLabel ?? `Ver mais: ${title}`}
          onPress={onMore}
          hitSlop={10}
          style={styles.more}
        >
          <Text style={[styles.moreText, { color: t.secondary }]}>Ver mais</Text>
        </Pressable>
      ) : null}
      {right}
    </View>
  );
}

const TRIGGER: Record<string, string> = {
  schedule: 'Horário de pico',
  rain: 'Chuva',
  demand: 'Alta demanda',
};

/** Condições da campanha em pares rótulo/valor (no máximo dois). */
export function promoRows(c: Campaign): [string, string][] {
  if (c.kind === 'bonus_entrega') {
    const tr = c.config.triggers ?? {};
    const when = [tr.schedule?.length ? 'schedule' : null, tr.rain ? 'rain' : null]
      .concat(tr.demand ? 'demand' : null)
      .filter((k): k is string => Boolean(k))
      .map((k) => TRIGGER[k]!);
    return [
      ['Por entrega concluída', `+ ${brl(c.config.amount ?? 0)}`],
      ['Vale com', when.join(' · ') || 'Sempre'],
    ];
  }
  const tiers = tiersOf(c);
  if (c.kind === 'indicacao') {
    const t = tiers[0];
    return t
      ? [
          ['Indicado faz', `${t.deliveries} entregas`],
          ['Vocês ganham', `${brl(t.amount)} cada`],
        ]
      : [];
  }
  if (c.kind === 'desafio' && c.round) {
    const r = c.round;
    return [
      [
        r.repeat ? 'Meta de hoje' : 'Meta',
        r.metric === 'ganhos' ? `${brlCampaign(r.goal)} em ganhos` : `${r.goal} entregas`,
      ],
      ['Prêmio', c.config.prize?.trim() || brlCampaign(c.config.amount ?? 0)],
    ];
  }
  if (c.kind === 'desafio') {
    const t = tiers[0];
    return t
      ? [
          ['Conclua', `${t.deliveries} entregas`],
          ['Você já fez', `${Math.min(c.deliveries, t.deliveries)} de ${t.deliveries}`],
        ]
      : [];
  }
  return tiers.slice(0, 2).map((t) => [`Com ${t.deliveries} entregas`, tierReward(c, t)]);
}

/** "Termina às 18:00" (hoje), "Termina em 20/12" ou "Sem data para acabar". */
export function endsText(iso: string | null): string {
  if (!iso) return 'Sem data para acabar';
  const tz = 'America/Sao_Paulo';
  const day = (d: Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: tz }).format(d);
  const end = new Date(iso);
  if (day(end) === day(new Date()))
    return `Termina às ${new Intl.DateTimeFormat('pt-BR', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(end)}`;
  return `Termina em ${new Intl.DateTimeFormat('pt-BR', { timeZone: tz, day: '2-digit', month: '2-digit' }).format(end)}`;
}

/** Promoção valendo: cartão grafite com selo limão, condições e término (Início). */
export function PromoBlock({
  c,
  region,
  onChanged,
}: {
  c: Campaign;
  region: string;
  onChanged?: () => void;
}) {
  const t = usePartnerTheme();
  const img = campaignImage(c.banner_image);
  const rows = promoRows(c);
  const open = () => router.push({ pathname: '/campanhas/[id]', params: { id: c.id } });
  // Quem ocultou a promoção vê só a linha do título (fica salvo por promoção).
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(PROMO_HIDE_KEY)
      .then((v) => setHidden(v === c.id))
      .catch(() => undefined);
  }, [c.id]);
  const flip = () => {
    const next = !hidden;
    setHidden(next);
    AsyncStorage.setItem(PROMO_HIDE_KEY, next ? c.id : '').catch(() => undefined);
  };
  const hideBtn = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={hidden ? 'Mostrar promoção' : 'Ocultar promoção'}
      onPress={flip}
      hitSlop={10}
      testID="promocao-ocultar"
      style={[styles.hideBtn, { backgroundColor: t.fill }]}
    >
      <Icon name={hidden ? 'ChevronDown' : 'ChevronUp'} size={16} color={t.secondary} />
    </Pressable>
  );
  if (hidden)
    return (
      <View style={styles.block}>
        <BlockTitle
          title="Promoção"
          extra={<Text style={[styles.moreText, { color: t.secondary }]}>oculta</Text>}
          right={hideBtn}
        />
      </View>
    );
  return (
    <View style={styles.block}>
      <BlockTitle
        title="Promoção"
        onMore={() => router.push('/campanhas')}
        moreLabel="Ver todas as promoções"
        right={hideBtn}
      />
      <View style={styles.inkCard} testID="inicio-promocao">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${c.banner_title}. Ver regulamento e detalhes`}
          onPress={open}
          style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}
        >
          {img ? (
            <Image
              source={{ uri: img }}
              style={styles.banner}
              resizeMode="cover"
              accessibilityIgnoresInvertColors
            />
          ) : null}
          <View style={styles.promoBody}>
            <View style={styles.promoHead}>
              <View style={styles.flex1}>
                <Text style={styles.kicker}>
                  {(c.ui?.kicker?.trim() || 'Promoção').toUpperCase()}
                </Text>
                <Text style={styles.promoTitle} numberOfLines={2}>
                  {c.banner_title}
                </Text>
              </View>
              <Icon name="ChevronRight" size={18} color={INK} />
            </View>
            {rows.map(([l, v]) => (
              <View key={l} style={styles.pair}>
                <Text style={styles.pairLabel} numberOfLines={1}>
                  {l}
                </Text>
                <Text style={styles.pairValue} numberOfLines={1}>
                  {v}
                </Text>
              </View>
            ))}
            <View style={styles.promoFoot}>
              <View style={styles.footLeft}>
                <Icon name="MapPin" size={14} color={INK_SUB} />
                <Text style={styles.footText} numberOfLines={1}>
                  {region}
                </Text>
              </View>
              <Text style={styles.footText} numberOfLines={1}>
                {c.round?.repeat && c.round.today
                  ? `Hoje até ${roundEnd(c.round)}`
                  : endsText(c.ends_at)}
              </Text>
            </View>
          </View>
        </Pressable>
        {c.round ? (
          <View style={styles.roundBox}>
            <RoundPanel c={c} onChanged={() => onChanged?.()} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Esconder valores fica salvo no aparelho (vale para o Início). */
export function useHidden() {
  const [hide, setHide] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(HIDE_KEY)
      .then((v) => setHide(v === '1'))
      .catch(() => undefined);
  }, []);
  const toggle = () => {
    setHide((h) => {
      AsyncStorage.setItem(HIDE_KEY, h ? '0' : '1').catch(() => undefined);
      return !h;
    });
  };
  return [hide, toggle] as const;
}

/** Resumo do dia em dois blocos: ofertas aceitas e tempo online (o valor fica no cabeçalho). */
export function EarningsBlock({
  accepted,
  onlineMin,
  hide,
}: {
  accepted: number;
  onlineMin: string;
  hide: boolean;
}) {
  const t = usePartnerTheme();
  return (
    <View style={styles.pairs}>
      <View style={[styles.stat, { backgroundColor: t.fill }]}>
        <Text style={[styles.statLabel, { color: t.secondary }]}>Aceitas hoje</Text>
        <Text
          style={[styles.statValue, { color: t.text }]}
          numberOfLines={1}
          testID="inicio-aceitas"
        >
          {hide ? '••' : String(accepted)}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Ver mais ganhos"
        onPress={() => router.push('/(tabs)/ganhos')}
        style={[styles.stat, { backgroundColor: t.fill }]}
      >
        <Text style={[styles.statLabel, { color: t.secondary }]}>Tempo online</Text>
        <Text style={[styles.statValue, { color: t.text }]} numberOfLines={1}>
          {onlineMin}
        </Text>
      </Pressable>
    </View>
  );
}

interface Slide {
  kicker: string;
  title: string;
  accent?: string;
  text: string;
  go: () => void;
}

/** Bloco Novidades (50b/50d, quando não há promoção): cartões grafite com paginação. */
export function NewsBlock() {
  const t = usePartnerTheme();
  const { width } = useWindowDimensions();
  const cardW = Math.min(width, 520) - 40;
  const [page, setPage] = useState(0);
  const [rule, setRule] = useState<{ pct: number; months: number } | null>(null);
  useEffect(() => {
    void supabase.rpc('my_referral_summary').then(({ data }) => {
      const r = (data as { rule?: { pct: number; months: number } } | null)?.rule;
      if (r) setRule(r);
    });
  }, []);
  const slides: Slide[] = [
    {
      kicker: 'INDICA',
      title: 'Indique uma empresa\ne ganhe ',
      accent: rule ? pctLabel(rule.pct) : 'comissão',
      text: rule
        ? `Da receita elegível, por ${rule.months} meses.`
        : 'Sobre a receita das empresas que você indicar.',
      go: () => router.push('/indica'),
    },
    {
      kicker: 'MINHA PÁGINA',
      title: 'Receba pedidos\npela sua ',
      accent: 'página',
      text: 'Compartilhe o seu link com lojas e clientes.',
      go: () => router.push('/perfil-profissional'),
    },
    {
      kicker: 'AGENDA',
      title: 'Garanta turnos\ncom ',
      accent: 'antecedência',
      text: 'Veja os horários livres perto de você.',
      go: () => router.push('/(tabs)/agenda'),
    },
  ];
  return (
    <View style={styles.block}>
      <BlockTitle title="Novidades" />
      <ScrollView
        horizontal
        pagingEnabled
        snapToInterval={cardW + 10}
        decelerationRate="fast"
        showsHorizontalScrollIndicator={false}
        onScroll={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / (cardW + 10)))}
        scrollEventThrottle={32}
        contentContainerStyle={styles.slides}
        accessibilityLabel="Novidades"
      >
        {slides.map((s) => (
          <Pressable
            key={s.kicker}
            accessibilityRole="button"
            accessibilityLabel={`${s.kicker}. ${s.title.replace('\n', ' ')}${s.accent ?? ''}. ${s.text}`}
            onPress={s.go}
            style={[styles.news, { width: cardW, backgroundColor: SOFT }]}
          >
            <View style={styles.watermark} pointerEvents="none">
              <LogoSymbol size={170} color="rgba(59,70,60,0.04)" />
            </View>
            <Text style={styles.newsKicker}>{s.kicker}</Text>
            <Text style={styles.newsTitle}>
              {s.title}
              {s.accent ? (
                <Text style={[styles.newsTitle, { color: palette.green }]}>{s.accent}</Text>
              ) : null}
            </Text>
            <Text style={styles.newsText}>{s.text}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={styles.dots} accessibilityElementsHidden>
        {slides.map((s, i) => (
          <View
            key={s.kicker}
            style={[
              styles.dot,
              i === page
                ? { width: 16, backgroundColor: palette.lime }
                : { backgroundColor: t.border },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  blockTitle: {
    fontFamily: fontFamily.display,
    fontSize: 17,
    letterSpacing: -0.5,
  },
  more: { minHeight: 32, justifyContent: 'center' },
  hideBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  moreText: { fontSize: 13, fontWeight: '600' },
  eye: { padding: 2 },
  flex1: { flex: 1, minWidth: 0 },
  inkCard: { borderRadius: 24, overflow: 'hidden', backgroundColor: SOFT },
  kicker: { color: palette.green, fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  banner: { width: '100%', aspectRatio: 2.5 },
  promoBody: { padding: 16, gap: 8 },
  roundBox: { paddingHorizontal: 16, paddingBottom: 16, marginTop: -4 },
  promoHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  promoTitle: {
    color: INK,
    fontFamily: fontFamily.display,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.5,
    marginTop: 4,
  },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  pairLabel: { fontSize: 13, flexShrink: 1, color: INK_SUB },
  pairValue: { fontSize: 13, fontWeight: '600', color: INK },
  promoFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(59,70,60,0.12)',
    paddingTop: 10,
    marginTop: 2,
  },
  footLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  footText: { fontSize: 12, color: INK_SUB },
  pairs: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  statLabel: { fontSize: 12 },
  statValue: {
    fontFamily: fontFamily.display,
    fontSize: 20,
    letterSpacing: -0.6,
  },
  slides: { gap: 10 },
  news: { borderRadius: 24, padding: 16, overflow: 'hidden', gap: 6, minHeight: 122 },
  watermark: { position: 'absolute', right: -34, top: -20 },
  newsKicker: { color: palette.green, fontSize: 11, fontWeight: '700', letterSpacing: 0.9 },
  newsTitle: {
    color: INK,
    fontFamily: fontFamily.display,
    fontSize: 20,
    letterSpacing: -0.6,
    lineHeight: 24,
  },
  newsText: { color: INK_SUB, fontSize: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
