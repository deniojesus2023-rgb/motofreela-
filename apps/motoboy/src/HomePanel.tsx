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
import { campaignImage, tierReward, tiersOf, type Campaign } from './campaigns';

const HIDE_KEY = 'mf.parceiro.ocultar';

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
}: {
  title: string;
  extra?: React.ReactNode;
  onMore?: () => void;
  moreLabel?: string;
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

/** Bloco Promoção (50a/50c): banner opcional, título, condições e rodapé com região e término. */
export function PromoBlock({ c, region }: { c: Campaign; region: string }) {
  const t = usePartnerTheme();
  const img = campaignImage(c.banner_image);
  const rows = promoRows(c);
  const open = () => router.push({ pathname: '/campanhas/[id]', params: { id: c.id } });
  return (
    <View style={styles.block}>
      <BlockTitle
        title="Promoção"
        onMore={() => router.push('/campanhas')}
        moreLabel="Ver todas as promoções"
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${c.banner_title}. Ver regulamento e detalhes`}
        onPress={open}
        testID="inicio-promocao"
        style={[styles.fillCard, { backgroundColor: t.fill }]}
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
            <View style={styles.gift}>
              <Icon name="Gift" size={18} color={palette.graphite} strokeWidth={2} />
            </View>
            <Text style={[styles.promoTitle, { color: t.text }]} numberOfLines={2}>
              {c.banner_title}
            </Text>
          </View>
          {rows.map(([l, v]) => (
            <View key={l} style={styles.pair}>
              <Text style={[styles.pairLabel, { color: t.secondary }]} numberOfLines={1}>
                {l}
              </Text>
              <Text style={[styles.pairValue, { color: t.text }]} numberOfLines={1}>
                {v}
              </Text>
            </View>
          ))}
          <View style={[styles.promoFoot, { borderTopColor: t.border }]}>
            <View style={styles.footLeft}>
              <Icon name="MapPin" size={14} color={t.secondary} />
              <Text style={[styles.footText, { color: t.secondary }]} numberOfLines={1}>
                {region}
              </Text>
            </View>
            <Text style={[styles.footText, { color: t.secondary }]} numberOfLines={1}>
              {endsText(c.ends_at)}
            </Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
}

/** Esconder valores fica salvo no aparelho (vale para o Início). */
function useHidden() {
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

/** Bloco Seus ganhos: ganhos do dia e ofertas aceitas, com o olho para esconder. */
export function EarningsBlock({ today, accepted }: { today: number; accepted: number }) {
  const t = usePartnerTheme();
  const [hide, toggle] = useHidden();
  return (
    <View style={styles.block}>
      <BlockTitle
        title="Seus ganhos"
        extra={
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hide ? 'Mostrar valores' : 'Esconder valores'}
            onPress={toggle}
            hitSlop={12}
            style={styles.eye}
          >
            <Icon name={hide ? 'EyeOff' : 'Eye'} size={17} color={t.secondary} />
          </Pressable>
        }
        onMore={() => router.push('/(tabs)/ganhos')}
        moreLabel="Ver mais ganhos"
      />
      <View style={styles.pairs}>
        <View style={[styles.stat, { backgroundColor: t.fill }]}>
          <Text style={[styles.statLabel, { color: t.secondary }]}>Ganhos do dia</Text>
          <Text
            style={[styles.statValue, { color: t.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            testID="inicio-ganhos"
          >
            {hide ? 'R$ ••••' : brl(today)}
          </Text>
        </View>
        <View style={[styles.stat, { backgroundColor: t.fill }]}>
          <Text style={[styles.statLabel, { color: t.secondary }]}>Aceitas</Text>
          <Text
            style={[styles.statValue, { color: t.text }]}
            numberOfLines={1}
            testID="inicio-aceitas"
          >
            {hide ? '••' : String(accepted)}
          </Text>
        </View>
      </View>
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
            style={[
              styles.news,
              { width: cardW, backgroundColor: t.bg === '#FFFFFF' ? '#131713' : '#151915' },
            ]}
          >
            <View style={styles.watermark} pointerEvents="none">
              <LogoSymbol size={170} color="rgba(255,255,255,0.07)" />
            </View>
            <Text style={styles.newsKicker}>{s.kicker}</Text>
            <Text style={styles.newsTitle}>
              {s.title}
              {s.accent ? (
                <Text style={[styles.newsTitle, { color: palette.lime }]}>{s.accent}</Text>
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
  titleLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  blockTitle: {
    fontFamily: fontFamily.displayExtrabold,
    fontSize: 17,
    letterSpacing: -0.5,
  },
  more: { minHeight: 32, justifyContent: 'center' },
  moreText: { fontSize: 13, fontWeight: '600' },
  eye: { padding: 2 },
  fillCard: { borderRadius: 20, overflow: 'hidden' },
  banner: { width: '100%', aspectRatio: 2.5 },
  promoBody: { padding: 14, gap: 10 },
  promoHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 2 },
  gift: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoTitle: {
    flex: 1,
    fontFamily: fontFamily.displayExtrabold,
    fontSize: 17,
    letterSpacing: -0.5,
  },
  pair: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  pairLabel: { fontSize: 14, flexShrink: 1 },
  pairValue: { fontSize: 14, fontWeight: '700' },
  promoFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 2,
  },
  footLeft: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  footText: { fontSize: 12 },
  pairs: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 12, gap: 2 },
  statLabel: { fontSize: 12 },
  statValue: {
    fontFamily: fontFamily.displayExtrabold,
    fontSize: 20,
    letterSpacing: -0.6,
  },
  slides: { gap: 10 },
  news: { borderRadius: 20, padding: 16, overflow: 'hidden', gap: 6, minHeight: 122 },
  watermark: { position: 'absolute', right: -34, top: -20 },
  newsKicker: { color: palette.lime, fontSize: 11, fontWeight: '800', letterSpacing: 0.9 },
  newsTitle: {
    color: '#FFFFFF',
    fontFamily: fontFamily.displayExtrabold,
    fontSize: 20,
    letterSpacing: -0.6,
    lineHeight: 24,
  },
  newsText: { color: '#BEC2BE', fontSize: 12 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
