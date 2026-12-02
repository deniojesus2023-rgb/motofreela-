import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { palette } from '../tokens';
import { useTheme } from './theme';

export interface ProgressRingProps {
  /** Lado em px (132 | 76 | 64 | 44). */
  size: number;
  /** Espessura do traço (7 | 6 | 5 | 4). */
  stroke: number;
  /** 0..1 (valores fora são limitados). */
  progress: number;
  /** Distância do miolo até a borda. */
  inset?: number;
  /** Fundo do miolo: verde-limão para o destaque, cinza para itens. */
  centerBg?: string;
  /** Símbolo, número ou ícone no centro. */
  children?: ReactNode;
  accessibilityLabel?: string;
}

const DURATION = 700;
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Anel de progresso do Rewards e do cartão do Início (26c): trilho claro, arco grafite começando no topo,
 * pontas arredondadas. Anima do valor anterior até o novo em 700 ms, exceto com "reduzir movimento".
 */
export function ProgressRing({
  size,
  stroke,
  progress,
  inset,
  centerBg,
  children,
  accessibilityLabel,
}: ProgressRingProps) {
  const { scheme } = useTheme();
  const target = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    let alive = true;
    const start = from.current;
    void AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (!alive) return;
        if (reduce || start === target) {
          from.current = target;
          setShown(target);
          return;
        }
        const t0 = Date.now();
        const tick = () => {
          const k = Math.min(1, (Date.now() - t0) / DURATION);
          const v = start + (target - start) * easeOut(k);
          from.current = v;
          setShown(v);
          if (k < 1 && alive) frame.current = requestAnimationFrame(tick);
        };
        frame.current = requestAnimationFrame(tick);
      });
    return () => {
      alive = false;
      if (frame.current != null) cancelAnimationFrame(frame.current);
    };
  }, [target]);

  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const track = scheme === 'dark' ? '#2A302A' : '#ECEEEA';
  const arc = scheme === 'dark' ? palette.lime : palette.graphite;
  const pad = inset ?? Math.round(size * 0.14);

  return (
    <View
      style={{ width: size, height: size }}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(target * 100) }}
    >
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        {shown > 0.001 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={arc}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * shown} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.center,
          { margin: pad, borderRadius: 999, backgroundColor: centerBg },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
