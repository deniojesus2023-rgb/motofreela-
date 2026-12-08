import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { palette } from '@motofreela/ui';
import { Icon, Text, useCardShadow, useTheme, type IconName } from '@motofreela/ui/native';
import {
  BONUS_REASON,
  KIND_LABEL,
  blockText,
  brl,
  campaignImage,
  roundProgress,
  tiersOf,
  type Campaign,
} from './campaigns';
import { Tile } from './Visual';

const KIND_ICON: Record<Campaign['kind'], IconName> = {
  boas_vindas: 'PartyPopper',
  indicacao: 'Gift',
  desafio: 'Trophy',
  bonus_entrega: 'Zap',
};

/** Barra de progresso fina (limão sobre o trilho). */
export function ProgressBar({ value }: { value: number }) {
  const { colors, scheme } = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: scheme === 'dark' ? colors.fill : '#ECEEEA' }]}>
      <View
        style={[styles.fill, { width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }]}
      />
    </View>
  );
}

/** 48c/48d · Cartão de promoção: limão quando o bônus está valendo agora. */
export function PromoCard({ c }: { c: Campaign }) {
  const { colors } = useTheme();
  const shadow = useCardShadow();
  const live = c.kind === 'bonus_entrega' && !!c.bonus_now;
  const fg = live ? palette.graphite : colors.text;
  const sub = live ? 'rgba(19,23,19,0.75)' : colors.textSecondary;
  const tiers = tiersOf(c);
  const next = tiers.find((t) => c.deliveries < t.deliveries);
  const showBar =
    !c.round && (c.kind === 'desafio' || c.kind === 'boas_vindas') && c.eligible && tiers.length;
  const r = c.round;
  const goal = next ?? tiers[tiers.length - 1];
  const kicker = live
    ? `Valendo agora · ${BONUS_REASON[c.bonus_now!]}`
    : c.ui?.kicker?.trim() || KIND_LABEL[c.kind];
  const text = live
    ? `+ ${brl(c.config.amount ?? 0)} por entrega concluída. Direto na carteira.`
    : c.banner_text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${kicker}. ${c.banner_title}. ${text ?? ''} Ver detalhes`}
      onPress={() => router.push({ pathname: '/campanhas/[id]', params: { id: c.id } })}
      style={({ pressed }) => [
        styles.card,
        live
          ? { backgroundColor: palette.lime, borderColor: palette.lime }
          : [{ backgroundColor: colors.surface, borderColor: colors.border }, shadow],
        { opacity: pressed ? 0.9 : 1 },
      ]}
    >
      {campaignImage(c.banner_image) ? (
        <Image
          source={{ uri: campaignImage(c.banner_image)! }}
          style={styles.banner}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <View style={styles.head}>
        {live ? (
          <View style={styles.liveTile}>
            <Icon
              name={c.bonus_now === 'chuva' ? 'CloudRain' : 'Zap'}
              size={18}
              color={palette.ink}
            />
          </View>
        ) : (
          <Tile icon={KIND_ICON[c.kind]} />
        )}
        <View style={styles.flex}>
          <Text style={[styles.kicker, { color: sub }]} numberOfLines={1}>
            {kicker.toUpperCase()}
          </Text>
          <Text style={[styles.title, { color: fg }]} numberOfLines={2}>
            {c.banner_title}
          </Text>
        </View>
        <Icon name="ChevronRight" size={18} color={sub} />
      </View>
      {text ? (
        <Text style={[styles.text, { color: live ? palette.graphite : colors.textSecondary }]}>
          {text}
        </Text>
      ) : null}
      {showBar && goal && goal.deliveries > 0 ? (
        <View style={styles.progress}>
          <ProgressBar value={c.deliveries / goal.deliveries} />
          <Text style={[styles.progressText, { color: colors.text }]}>
            {Math.min(c.deliveries, goal.deliveries)} de {goal.deliveries} entregas
            {next ? ` · faltam ${next.deliveries - c.deliveries}` : ' · meta batida'}
          </Text>
        </View>
      ) : null}
      {r ? (
        <View style={styles.progress} testID="promocao-rodada-resumo">
          {r.done ? (
            <Text style={[styles.progressText, { color: colors.text }]}>Meta batida hoje ✓</Text>
          ) : r.counting && (r.activated_at || !r.opt_in) ? (
            <>
              <ProgressBar value={roundProgress(c).value} />
              <Text style={[styles.progressText, { color: colors.text }]}>
                {roundProgress(c).label} · {roundProgress(c).left}
              </Text>
            </>
          ) : r.can_activate ? (
            <Text style={[styles.progressText, { color: colors.text }]}>
              Toque para {(c.ui?.cta_label?.trim() || 'ativar').toLowerCase()}
            </Text>
          ) : blockText(c) ? (
            <Text style={[styles.progressText, { color: colors.textSecondary }]}>
              {blockText(c)}
            </Text>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 12 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  liveTile: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: '#F5F7F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { fontSize: 11, fontWeight: '700', letterSpacing: 0.6 },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.3, marginTop: 1 },
  text: { fontSize: 13, lineHeight: 19 },
  progress: { gap: 8 },
  progressText: { fontSize: 12, fontWeight: '700' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  banner: { width: '100%', aspectRatio: 2.5, borderRadius: 16 },
  fill: { height: 6, borderRadius: 3, backgroundColor: palette.lime },
});
