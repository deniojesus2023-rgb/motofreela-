/**
 * Componentes do estilo 42a do app Parceiro: valor com "R$" elevado, rótulo de seção,
 * linha de números, anel de contagem, deslizar para confirmar e pílula online.
 */
import { Fragment, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { fontFamily, palette } from '../tokens';
import { Icon } from './Icon';
import { Text } from './Text';
import { useCardShadow, useTheme } from './theme';

const num = (v: number) =>
  new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Math.abs(v),
  );

/** Valor em Plus Jakarta 800 (−0,04em) com o "R$" menor e elevado. Ex.: R$ 18,40. */
export function Money({
  value,
  size = 28,
  color,
  sign,
  testID,
}: {
  value: number | string | null | undefined;
  size?: number;
  color?: string;
  /** "+" para ganhos ("+ R$ 18,40"). */
  sign?: '+' | '-';
  testID?: string;
}) {
  const { colors } = useTheme();
  const c = color ?? colors.text;
  const v = Number(value ?? 0);
  const small = Math.max(11, Math.round(size * 0.46));
  return (
    <View
      style={styles.money}
      accessible
      accessibilityLabel={`${sign === '-' ? 'menos ' : ''}R$ ${num(v)}`}
      testID={testID}
    >
      {sign ? (
        <Text style={[styles.moneyText, { fontSize: size, color: c, letterSpacing: size * -0.04 }]}>
          {sign}{' '}
        </Text>
      ) : null}
      <Text
        style={[
          styles.moneyText,
          { fontSize: small, color: c, marginTop: size * 0.1, marginRight: size * 0.06 },
        ]}
      >
        R$
      </Text>
      <Text
        numberOfLines={1}
        style={[
          styles.moneyText,
          { fontSize: size, color: c, letterSpacing: size * -0.04, lineHeight: size * 1.08 },
        ]}
      >
        {num(v)}
      </Text>
    </View>
  );
}

/** Rótulo de seção 12/700 em caixa alta (letter-spacing .06em). */
export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.section, { color: colors.textSecondary }]}>
        {children.toUpperCase()}
      </Text>
      {right}
    </View>
  );
}

/** 3 colunas num cartão, com divisórias (ex.: Até a retirada · Rota total · Duração). */
export function StatRow({ items }: { items: { label: string; value: string }[] }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.stats, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {items.map((it, i) => (
        <Fragment key={it.label}>
          {i > 0 ? <View style={[styles.statDivider, { backgroundColor: colors.border }]} /> : null}
          <View style={styles.stat}>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]} numberOfLines={1}>
              {it.label}
            </Text>
            <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
              {it.value}
            </Text>
          </View>
        </Fragment>
      ))}
    </View>
  );
}

/** Anel de contagem (76 px, traço 6): verde-limão, vermelho nos últimos 10 s. */
export function TimerRing({
  left,
  total,
  size = 76,
  stroke = 6,
}: {
  /** Segundos que faltam. */
  left: number;
  /** Segundos do início (para o arco). */
  total: number;
  size?: number;
  stroke?: number;
}) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const k = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const urgent = left <= 10;
  const label =
    left >= 60 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : String(left);
  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="timer"
      accessibilityLabel={`${label} ${left >= 60 ? 'minutos' : 'segundos'} para responder`}
      testID="timer-ring"
    >
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={colors.fill}
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          opacity={k > 0 ? 1 : 0}
          stroke={urgent ? '#DC2626' : palette.lime}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${c * k} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>
        <Text
          style={[
            styles.timerNum,
            { color: urgent ? '#DC2626' : colors.text, fontSize: size * 0.27 },
          ]}
        >
          {label}
        </Text>
        <Text style={[styles.timerUnit, { color: colors.textSecondary }]}>
          {left >= 60 ? 'min' : 'seg'}
        </Text>
      </View>
    </View>
  );
}

/**
 * Deslizar para confirmar (66 px, verde-limão, botão grafite de 56 px com seta).
 * Só confirma ao chegar no fim. Desabilitado: fundo de preenchimento e texto secundário.
 */
export function SwipeAction({
  label,
  onConfirm,
  disabled,
  busy,
  testID,
}: {
  label: string;
  onConfirm: () => void;
  disabled?: boolean;
  busy?: boolean;
  testID?: string;
}) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const x = useRef(new Animated.Value(0)).current;
  const state = useRef({ end: 0, off: false, confirm: onConfirm });
  state.current.end = Math.max(0, w - 56 - 10);
  state.current.off = Boolean(disabled || busy);
  state.current.confirm = onConfirm;
  const back = () =>
    Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !state.current.off,
      onMoveShouldSetPanResponder: (_, g) => !state.current.off && Math.abs(g.dx) > 4,
      onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(state.current.end, g.dx))),
      onPanResponderRelease: (_, g) => {
        const done = state.current.end > 0 && g.dx >= state.current.end - 6;
        if (!done) return back();
        Animated.timing(x, {
          toValue: state.current.end,
          duration: 120,
          useNativeDriver: false,
        }).start(() => {
          state.current.confirm();
          back();
        });
      },
      onPanResponderTerminate: back,
    }),
  ).current;
  const off = Boolean(disabled || busy);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${label}. Deslize até o fim para confirmar`}
      accessibilityState={{ disabled: off, busy }}
      aria-disabled={off}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() => !off && onConfirm()}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[styles.swipe, { backgroundColor: off ? colors.fill : palette.lime }]}
    >
      <Text
        style={[styles.swipeLabel, { color: off ? colors.textSecondary : palette.graphite }]}
        numberOfLines={1}
      >
        {busy ? 'Aguarde…' : label}
      </Text>
      <Animated.View
        {...pan.panHandlers}
        testID={testID ? `${testID}-botao` : undefined}
        style={[
          styles.swipeKnob,
          {
            backgroundColor: off ? colors.textSecondary : palette.graphite,
            transform: [{ translateX: x }],
          },
          Platform.OS === 'web'
            ? ({ cursor: off ? 'default' : 'grab', touchAction: 'none' } as object)
            : null,
        ]}
      >
        <Icon
          name="ArrowRight"
          size={22}
          color={off ? colors.fill : palette.lime}
          strokeWidth={2.2}
        />
      </Animated.View>
    </View>
  );
}

/** Pílula flutuante online/offline (50 px) das abas Ofertas, Agenda e Ganhos. */
export function OnlineQuickToggle({
  online,
  busy,
  onToggle,
  style,
}: {
  online: boolean;
  busy?: boolean;
  onToggle: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const shadow = useCardShadow();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: online, busy }}
      accessibilityLabel={online ? 'Online. Toque para pausar' : 'Offline. Toque para ficar online'}
      disabled={busy}
      onPress={onToggle}
      testID="online-pilula"
      style={[
        styles.quick,
        { backgroundColor: colors.surface, borderColor: colors.border },
        shadow,
        style,
      ]}
    >
      <View
        style={[styles.quickPower, { backgroundColor: online ? palette.lime : palette.graphite }]}
      >
        <Icon
          name="Power"
          size={18}
          strokeWidth={2.2}
          color={online ? palette.graphite : palette.lime}
        />
      </View>
      <View>
        <Text style={[styles.quickTitle, { color: colors.text }]}>
          {busy ? 'Atualizando…' : online ? 'Online' : 'Offline'}
        </Text>
        <Text style={[styles.quickHint, { color: colors.textSecondary }]}>
          {online ? 'toque para pausar' : 'toque para ficar online'}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  money: { flexDirection: 'row', alignItems: 'flex-start' },
  moneyText: { fontFamily: fontFamily.displayExtrabold },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { fontFamily: fontFamily.bodyBold, fontSize: 12, letterSpacing: 0.72 },
  stats: { flexDirection: 'row', borderRadius: 18, borderWidth: 1, paddingVertical: 10 },
  stat: { flex: 1, paddingHorizontal: 10, gap: 4 },
  statDivider: { width: 1, marginVertical: 2 },
  statLabel: { fontSize: 11 },
  statValue: { fontFamily: fontFamily.display, fontSize: 15 },
  center: { alignItems: 'center', justifyContent: 'center' },
  timerNum: { fontFamily: fontFamily.displayExtrabold, lineHeight: 24 },
  timerUnit: { fontSize: 9, marginTop: -2 },
  swipe: {
    height: 66,
    borderRadius: 999,
    justifyContent: 'center',
    paddingHorizontal: 5,
  },
  swipeLabel: {
    position: 'absolute',
    left: 66,
    right: 20,
    textAlign: 'center',
    fontFamily: fontFamily.bodyBold,
    fontSize: 16,
  },
  swipeKnob: {
    width: 56,
    height: 56,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 50,
    paddingLeft: 6,
    paddingRight: 16,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickPower: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTitle: { fontFamily: fontFamily.bodySemibold, fontSize: 14 },
  quickHint: { fontSize: 11 },
});
