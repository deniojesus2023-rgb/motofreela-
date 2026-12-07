import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  View,
  type ImageSourcePropType,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { fontFamily, palette } from '@motofreela/ui';
import { Icon, LogoSymbol, ProgressRing, Text, useTheme } from '@motofreela/ui/native';
import { couponTicket, type RewardCoupon } from './rewards';

/** Cores do Rewards v2 (estilo 26c). */
export const RW = {
  card: '#FFFFFF',
  line: '#EBEEE8',
  muted: '#687269',
  fill: '#F5F7F3',
  lime: palette.lime,
  limeSoft: '#F1FCCB',
  limeInk: '#3B463C',
  ink: '#3B463C',
};

/** Cartão branco do Rewards v2: raio 22, sem borda. */
export function RCard({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Rótulo em caixa alta (11–12 px, 600, cinza). */
export function RLabel({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label} color={RW.muted}>
        {children}
      </Text>
      {right}
    </View>
  );
}

/** Pílula verde-clara dos selos e etiquetas. */
export function RPill({ label }: { label: string }) {
  return (
    <View style={styles.pill}>
      <Text style={styles.pillText} color={RW.limeInk}>
        {label}
      </Text>
    </View>
  );
}

/** Símbolo da marca em grafite para o centro verde-limão dos anéis. */
export const RingSymbol = ({ size }: { size: number }) => <LogoSymbol size={size} on="limao" />;

/** Largura mínima que o texto do resumo precisa ao lado da ilustração. */
const SUMMARY_TEXT_MIN = 130;
const SUMMARY_ART_MAX = 124;
const SUMMARY_ART_MIN = 56;
/** Abaixo desta largura do card o resumo fica compacto: espaços e título um pouco menores. */
const SUMMARY_COMPACT_W = 330;

/**
 * Resumo do topo das subtelas: anel, rótulo, título e linha de apoio na mesma linha, centralizados.
 * Com `art`, a ilustração fica à direita usando a sobra depois do anel e do texto; em tela estreita
 * ela encolhe e o resumo fica compacto, sempre lado a lado, sem cobrir nem cortar o texto.
 */
export function RSummary({
  ring,
  ringSize = 76,
  label,
  title,
  line,
  art,
}: {
  ring: ReactNode;
  ringSize?: number;
  label: string;
  title: string;
  line?: ReactNode;
  /** Ilustração opcional à direita; `ratio` = largura / altura da arte. */
  art?: { source: ImageSourcePropType; ratio: number };
}) {
  const [w, setW] = useState(0);
  const compact = !!art && w > 0 && w < SUMMARY_COMPACT_W;
  const gap = compact ? 10 : 12;
  const artW = Math.max(
    SUMMARY_ART_MIN,
    Math.min(SUMMARY_ART_MAX, w - 32 - ringSize - gap * 2 - SUMMARY_TEXT_MIN),
  );
  return (
    <RCard>
      <View
        style={[styles.summary, art ? { gap } : null]}
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
      >
        {ring}
        <View style={styles.summaryText}>
          <Text style={styles.label} color={RW.muted}>
            {label}
          </Text>
          <Text style={[styles.summaryTitle, compact && styles.summaryTitleSmall]} color={RW.ink}>
            {title}
          </Text>
          {line ? (
            <Text style={styles.small} color={RW.muted}>
              {line}
            </Text>
          ) : null}
        </View>
        {art && w > 0 ? (
          <Image
            testID="resumo-arte"
            source={art.source}
            resizeMode="contain"
            style={{ width: artW, height: Math.round(artW / art.ratio) }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
      </View>
    </RCard>
  );
}

/** Trecho em negrito grafite dentro de uma linha cinza. */
export const Strong = ({ children }: { children: ReactNode }) => (
  <Text style={[styles.small, styles.strong]} color={RW.ink}>
    {children}
  </Text>
);

/** Aviso rápido no rodapé ("Código copiado", "+250 pts"). */
export function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((m: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMsg(m);
    timer.current = setTimeout(() => setMsg(null), 2200);
  }, []);
  const el = msg ? (
    <View style={styles.toast} accessibilityLiveRegion="polite" pointerEvents="none">
      <Icon name="Check" size={16} color={palette.lime} />
      <Text variant="small" color="#FFFFFF" style={styles.strong}>
        {msg}
      </Text>
    </View>
  ) : null;
  return { show, el };
}

export async function copyText(text: string) {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard)
      await navigator.clipboard.writeText(text);
    else await Clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}

/** Cupom em formato de ticket: canhoto verde-limão, recortes, código (uma vez só) com copiar e "Usar". */
export function CouponTicket({
  coupon,
  onCopied,
  onUse,
}: {
  coupon: RewardCoupon;
  onCopied?: () => void;
  onUse?: () => void;
}) {
  const { colors } = useTheme();
  const t = couponTicket(coupon);
  return (
    <View style={styles.ticket}>
      <View style={styles.stub}>
        <Text style={[styles.stubValue, t.value.length > 5 && styles.stubValueSm]} color={RW.ink}>
          {t.value}
        </Text>
        <Text style={styles.stubUnit} color={RW.ink}>
          {t.unit}
        </Text>
      </View>
      <View style={[styles.notch, styles.notchTop, { backgroundColor: colors.bg }]} />
      <View style={[styles.notch, styles.notchBottom, { backgroundColor: colors.bg }]} />
      <View style={styles.ticketBody}>
        <View style={styles.gap2}>
          <Text style={styles.ticketTitle} color={RW.ink} numberOfLines={2}>
            {t.title}
          </Text>
          <Text style={styles.small} color={RW.muted}>
            {t.meta}
          </Text>
        </View>
        <View style={styles.ticketRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Copiar código ${coupon.code}`}
            onPress={async () => {
              if (await copyText(coupon.code)) onCopied?.();
            }}
            style={styles.code}
          >
            <Text style={styles.codeText} color={RW.ink}>
              {coupon.code}
            </Text>
            <Icon name="Copy" size={14} color={RW.ink} />
          </Pressable>
          <View style={styles.flex} />
          {onUse ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Usar cupom ${coupon.code}`}
              onPress={onUse}
              style={styles.use}
            >
              <Text variant="small" color="#FFFFFF" style={styles.strong}>
                Usar
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** Anel do resumo com o símbolo no centro verde-limão. */
export function SymbolRing({
  size,
  stroke,
  inset,
  progress,
}: {
  size: number;
  stroke: number;
  inset: number;
  progress: number;
}) {
  return (
    <ProgressRing size={size} stroke={stroke} inset={inset} progress={progress} centerBg={RW.lime}>
      <RingSymbol size={Math.round((size - inset * 2) * 0.5)} />
    </ProgressRing>
  );
}

export const rStyles = StyleSheet.create({
  title: { fontFamily: fontFamily.display, fontWeight: '700', letterSpacing: -0.5 },
});

const styles = StyleSheet.create({
  flex: { flex: 1 },
  gap2: { gap: 2 },
  strong: { fontWeight: '600' },
  card: {
    borderRadius: 20,
    backgroundColor: RW.card,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: RW.line,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: -6,
  },
  label: { fontSize: 11, fontWeight: '600', letterSpacing: 0.66, textTransform: 'uppercase' },
  small: { fontSize: 12, lineHeight: 16 },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: RW.limeSoft,
  },
  pillText: { fontSize: 11, fontWeight: '600' },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16 },
  summaryText: { flex: 1, minWidth: 0, gap: 3 },
  summaryTitle: {
    fontFamily: fontFamily.display,
    fontSize: 20,
    fontWeight: '700',
    letterSpacing: -0.5,
    lineHeight: 23,
  },
  summaryTitleSmall: { fontSize: 17, lineHeight: 20 },
  toast: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: palette.graphite,
  },
  ticket: { flexDirection: 'row', borderRadius: 20, backgroundColor: RW.card, overflow: 'hidden' },
  stub: {
    width: 84,
    backgroundColor: RW.lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  stubValue: {
    fontFamily: fontFamily.display,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.7,
    lineHeight: 26,
  },
  stubValueSm: { fontSize: 18, lineHeight: 22 },
  stubUnit: { fontSize: 10, fontWeight: '700', letterSpacing: 0.8 },
  notch: { position: 'absolute', left: 76, width: 16, height: 16, borderRadius: 8 },
  notchTop: { top: -8 },
  notchBottom: { bottom: -8 },
  ticketBody: { flex: 1, gap: 8, paddingVertical: 13, paddingRight: 14, paddingLeft: 16 },
  ticketTitle: { fontSize: 14, fontWeight: '600', lineHeight: 18 },
  ticketRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  code: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: RW.fill,
  },
  codeText: {
    fontSize: 12,
    letterSpacing: 0.5,
    fontFamily: Platform.select({
      ios: 'Menlo',
      android: 'monospace',
      default: 'ui-monospace, Menlo, monospace',
    }),
  },
  use: {
    height: 32,
    paddingHorizontal: 14,
    borderRadius: 11,
    backgroundColor: RW.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
