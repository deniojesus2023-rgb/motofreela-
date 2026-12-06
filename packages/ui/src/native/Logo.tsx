import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { fontFamily, palette } from '../tokens';
import { Text } from './Text';

export type LogoOn = 'claro' | 'escuro' | 'limao';

/**
 * Símbolo "Traço" (arco + pílula inclinada + ponto), grid 48×48, traço 7.
 * Sobre branco: grafite. Sobre grafite: branco com ponto verde-limão. Sobre limão: grafite.
 */
export function LogoSymbol({
  size = 34,
  on = 'claro',
  dot: showDot = true,
  color,
}: {
  size?: number;
  on?: LogoOn;
  /** Uma cor só para o traço e o ponto (ex.: símbolo verde-limão no escuro). */
  color?: string;
  /** false = sem o ponto (a animação de abertura desenha o ponto à parte). */
  dot?: boolean;
}) {
  const stroke = color ?? (on === 'escuro' ? palette.white : palette.graphite);
  const dot = color ?? (on === 'escuro' ? palette.lime : palette.graphite);
  return (
    <Svg viewBox="0 0 48 48" width={size} height={size} accessibilityElementsHidden>
      <Path
        d="M8 25 C8 16 12 11 18 11 L26.5 36"
        fill="none"
        stroke={stroke}
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path d="M31.5 11 L40 36" fill="none" stroke={stroke} strokeWidth={7} strokeLinecap="round" />
      {showDot ? <Circle cx={8} cy={37} r={4} fill={dot} /> : null}
    </Svg>
  );
}

/** Wordmark "moto" ExtraBold 800 + "freela" Regular 400, letter-spacing −0,04em. */
export function Logo({
  size = 22,
  on = 'claro',
  symbol = true,
}: {
  size?: number;
  on?: LogoOn;
  symbol?: boolean;
}) {
  const color = on === 'escuro' ? palette.white : palette.graphite;
  const ls = size * -0.04;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="MotoFreela" style={styles.row}>
      {symbol ? <LogoSymbol size={size * 1.3} on={on} /> : null}
      <View style={styles.word}>
        <Text
          style={{
            fontFamily: fontFamily.displayExtrabold,
            fontSize: size,
            letterSpacing: ls,
            color,
          }}
        >
          moto
        </Text>
        <Text
          style={{
            fontFamily: fontFamily.displayRegular,
            fontSize: size,
            letterSpacing: ls,
            color,
          }}
        >
          freela
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  word: { flexDirection: 'row' },
});
