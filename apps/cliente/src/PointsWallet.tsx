import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { fontFamily } from '@motofreela/ui';
import { Icon, Text } from '@motofreela/ui/native';
import { nextPrizeProgress, pts, type MyRewards } from './rewards';
import { visual } from './visual';
import personagem from '../assets/images/perfil-pontos.png';

/** Proporção (largura / altura) do personagem com a forma verde (já dentro do PNG). */
const ART_RATIO = 480 / 338;
const ART_MAX = 118;
const ART_MIN = 84;
/** Largura que o saldo precisa antes de o personagem começar a encolher. */
const TEXT_MIN = 120;
/** Abaixo desta largura útil do card a carteira fica compacta. */
const COMPACT_W = 290;

const SAGE = '#EEF3EA';
const SAGE_LINE = '#DCE6D5';
const TICKET_LINE = '#E3EAE0';
const NOTCH = 18;

/**
 * Carteira de pontos do Perfil → Geral: saldo à esquerda e personagem à direita, o vale do
 * próximo prêmio (recortes nas laterais e divisória pontilhada) e os atalhos Resgatar, Extrato
 * e Indicar. Só exibe os dados do Rewards; as regras ficam no banco.
 */
export function PointsWallet({ r }: { r: MyRewards | null }) {
  const [w, setW] = useState(0);
  const next = r ? nextPrizeProgress(r) : null;
  // Prêmio disponível: o próximo já cabe no saldo, ou o saldo cobre o prêmio mais barato.
  const hasPrize =
    !!r &&
    (!!next?.can ||
      (r.min_prize_cost != null && r.min_prize_cost > 0 && r.balance >= r.min_prize_cost));
  // O personagem usa a sobra ao lado do saldo; em tela estreita ele encolhe primeiro.
  const artW = Math.max(ART_MIN, Math.min(ART_MAX, w - 12 - TEXT_MIN));
  // Tela estreita: letras um pouco menores e, nos atalhos, o ícone em cima do texto.
  const compact = w > 0 && w < COMPACT_W;
  // O saldo nunca é cortado: com muitos dígitos (ou pouco espaço) a fonte diminui.
  const saldo = r ? pts(r.balance) : '…';
  const ptsSize = w
    ? Math.max(24, Math.min(36, Math.floor((w - 12 - artW) / (saldo.length * 0.6))))
    : 36;

  return (
    <View style={s.wrap}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          r ? `Meus pontos: ${pts(r.balance)} pontos, nível ${r.tier.name}` : 'Meus pontos'
        }
        onPress={() => router.push('/rewards')}
        style={s.card}
        testID="carteira-pontos"
      >
        <View style={s.top}>
          <View style={s.inline}>
            <View style={[s.star, compact && s.starSmall]}>
              <Icon name="Sparkles" size={compact ? 12 : 13} color={visual.ink} />
            </View>
            <Text style={[s.brand, compact && s.brandSmall]}>Meus pontos</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Ver benefícios"
            onPress={() => router.push('/rewards')}
            hitSlop={8}
            style={s.linkWrap}
          >
            <Text style={[s.link, compact && s.linkSmall]} numberOfLines={1}>
              Ver benefícios
            </Text>
            <Icon name="ChevronRight" size={compact ? 14 : 16} color={visual.ink} />
          </Pressable>
        </View>

        <View style={s.mid} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
          <View style={s.balance}>
            <View style={s.baseline}>
              <Text
                style={[s.pts, { fontSize: ptsSize, lineHeight: Math.round(ptsSize * 1.14) }]}
                numberOfLines={1}
              >
                {saldo}
              </Text>
              <Text style={s.ptsUnit}>pontos</Text>
            </View>
            {r && r.pending ? (
              <Text style={s.small} color={visual.sub}>
                +{pts(r.pending)} pts a confirmar
              </Text>
            ) : null}
          </View>
          {w ? (
            <Image
              testID="carteira-personagem"
              source={personagem}
              resizeMode="contain"
              style={{ width: artW, height: Math.round(artW / ART_RATIO) }}
              accessibilityIgnoresInvertColors
            />
          ) : null}
        </View>

        {next ? (
          <View style={s.ticket} testID="vale-premio">
            <View style={[s.notch, s.notchLeft]} />
            <View style={[s.notch, s.notchRight]} />
            {r?.next_prize ? (
              <>
                <View style={s.ticketRow}>
                  <View style={s.ticketLeft}>
                    <Text style={s.small} color={visual.sub}>
                      {next.can ? 'Prêmio liberado' : 'Próximo prêmio'}
                    </Text>
                    <Text style={[s.prize, compact && s.prizeSmall]} numberOfLines={2}>
                      {next.name}
                    </Text>
                  </View>
                  <View style={s.dash} />
                  <View style={s.ticketRight}>
                    {next.can ? (
                      <Text style={[s.missing, compact && s.missingSmall]}>
                        Já dá para resgatar
                      </Text>
                    ) : (
                      <Text style={[s.missing, compact && s.missingSmall]}>
                        Faltam <Text style={s.missingNum}>{pts(next.missing)}</Text> pontos
                      </Text>
                    )}
                  </View>
                </View>
                <View style={s.barRow}>
                  <View style={s.track}>
                    <View style={[s.fill, { width: `${Math.max(4, next.pct)}%` }]} />
                  </View>
                  <Text style={s.small} color={visual.ink}>
                    Meta: {pts(r.next_prize.points_cost)} pts
                  </Text>
                </View>
              </>
            ) : (
              <Text style={[s.small, s.ticketEmpty]} color={visual.sub}>
                {next.text}
              </Text>
            )}
          </View>
        ) : null}
      </Pressable>

      <View style={s.actions}>
        {(
          [
            { label: 'Resgatar', icon: 'Gift', to: '/rewards/catalogo', on: hasPrize },
            { label: 'Extrato', icon: 'ReceiptText', to: '/rewards/extrato', on: false },
            { label: 'Indicar', icon: 'UserPlus', to: '/rewards/indique', on: !hasPrize },
          ] as const
        ).map((a) => (
          <Pressable
            key={a.label}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            testID={a.on ? 'acao-destaque' : undefined}
            onPress={() => router.push(a.to)}
            style={[s.action, compact && s.actionStacked, a.on && s.actionOn]}
          >
            <Icon name={a.icon} size={16} color={visual.ink} />
            <Text
              style={[s.actionText, compact && s.actionTextSmall, a.on && s.actionTextOn]}
              numberOfLines={1}
            >
              {a.label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { gap: 8 },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: SAGE_LINE,
    backgroundColor: SAGE,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 },
  star: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: visual.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starSmall: { width: 22, height: 22, borderRadius: 6 },
  brandSmall: { fontSize: 14 },
  linkWrap: { flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 },
  linkSmall: { fontSize: 12 },
  prizeSmall: { fontSize: 14, lineHeight: 18 },
  missingSmall: { fontSize: 12, lineHeight: 16 },
  actionStacked: { flexDirection: 'column', height: 50, gap: 2 },
  actionTextSmall: { fontSize: 12 },
  brand: { fontFamily: fontFamily.display, fontSize: 15, fontWeight: '700', color: visual.ink },
  link: { fontSize: 13, fontWeight: '600', color: visual.ink },
  mid: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  balance: { flex: 1, minWidth: 0, gap: 2 },
  baseline: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', columnGap: 8 },
  pts: {
    fontFamily: fontFamily.display,
    fontSize: 36,
    lineHeight: 41,
    fontWeight: '800',
    letterSpacing: -1.2,
    color: visual.ink,
  },
  ptsUnit: { fontSize: 14, lineHeight: 18, color: visual.ink },
  small: { fontSize: 12, lineHeight: 16 },
  ticket: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: TICKET_LINE,
    paddingVertical: 10,
    paddingHorizontal: 18,
    gap: 8,
  },
  // Recortes semicirculares: círculo da cor do card com só a metade de dentro do contorno.
  notch: {
    position: 'absolute',
    top: '50%',
    marginTop: -NOTCH / 2,
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    backgroundColor: SAGE,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  notchLeft: {
    left: -NOTCH / 2 - 1,
    borderTopColor: TICKET_LINE,
    borderRightColor: TICKET_LINE,
    transform: [{ rotate: '45deg' }],
  },
  notchRight: {
    right: -NOTCH / 2 - 1,
    borderBottomColor: TICKET_LINE,
    borderLeftColor: TICKET_LINE,
    transform: [{ rotate: '45deg' }],
  },
  ticketRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ticketLeft: { flex: 1.3, minWidth: 0, gap: 2 },
  ticketRight: { flex: 1, minWidth: 0 },
  dash: {
    alignSelf: 'stretch',
    width: 0,
    borderLeftWidth: 1.5,
    borderColor: '#C9D3C4',
    borderStyle: 'dashed',
  },
  prize: {
    fontFamily: fontFamily.display,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: '700',
    color: visual.ink,
  },
  missing: { fontSize: 13, lineHeight: 17, color: visual.ink },
  missingNum: { fontSize: 15, fontWeight: '800', color: visual.ink },
  ticketEmpty: { textAlign: 'center' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  track: {
    flex: 1,
    height: 8,
    borderRadius: 999,
    backgroundColor: visual.line,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 999, backgroundColor: visual.lime },
  actions: { flexDirection: 'row', gap: 8 },
  action: {
    flex: 1,
    minWidth: 0,
    height: 40,
    borderRadius: 12,
    backgroundColor: visual.fill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  actionOn: { backgroundColor: visual.lime },
  actionText: { fontSize: 13, fontWeight: '600', color: visual.ink },
  actionTextOn: { fontWeight: '800' },
});
