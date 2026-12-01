import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { fontFamily, palette } from '../tokens';
import { LogoSymbol } from './Logo';
import { Text } from './Text';

const SIZE = 84;
const NATIVE = Platform.OS !== 'web';
/** Tempo mínimo da animação antes de sair (ms). */
const MIN_SHOW = 1550;
const EXIT = 350;

/**
 * Abertura "Moto chegando": o símbolo entra pela esquerda com um rastro verde-limão,
 * freia no centro, o ponto aparece e o nome surge. Sai quando a animação terminou
 * e o app está pronto (`ready`), revelando a tela de baixo.
 */
export function IntroSplash({ ready, onShown }: { ready: boolean; onShown?: () => void }) {
  const [gone, setGone] = useState(false);
  const [minDone, setMinDone] = useState(false);
  const ride = useRef(new Animated.Value(0)).current;
  const trail = useRef(new Animated.Value(0)).current;
  const dot = useRef(new Animated.Value(0)).current;
  const word = useRef(new Animated.Value(0)).current;
  const exit = useRef(new Animated.Value(0)).current;
  const shown = useRef(onShown);
  shown.current = onShown;

  useEffect(() => {
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          [ride, trail, dot, word].forEach((v) => v.setValue(1));
          setMinDone(true);
          return;
        }
        Animated.parallel([
          Animated.timing(ride, {
            toValue: 1,
            duration: 700,
            easing: Easing.bezier(0.2, 0.9, 0.25, 1.12),
            useNativeDriver: NATIVE,
          }),
          Animated.timing(trail, {
            toValue: 1,
            duration: 750,
            easing: Easing.bezier(0.2, 0.8, 0.2, 1),
            useNativeDriver: false,
          }),
          Animated.sequence([
            Animated.delay(620),
            Animated.spring(dot, {
              toValue: 1,
              damping: 9,
              stiffness: 260,
              useNativeDriver: NATIVE,
            }),
          ]),
          Animated.sequence([
            Animated.delay(720),
            Animated.timing(word, {
              toValue: 1,
              duration: 400,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: NATIVE,
            }),
          ]),
        ]).start();
        setTimeout(() => !cancelled && setMinDone(true), MIN_SHOW);
      });
    return () => {
      cancelled = true;
    };
  }, [ride, trail, dot, word]);

  useEffect(() => {
    if (!ready || !minDone) return;
    Animated.timing(exit, {
      toValue: 1,
      duration: EXIT,
      easing: Easing.in(Easing.quad),
      useNativeDriver: NATIVE,
    }).start(() => setGone(true));
  }, [ready, minDone, exit]);

  if (gone) return null;

  const rideX = ride.interpolate({ inputRange: [0, 0.75, 1], outputRange: [-220, 6, 0] });
  const skew = ride.interpolate({
    inputRange: [0, 0.75, 1],
    outputRange: ['-12deg', '3deg', '0deg'],
  });
  // Rastro: cresce da esquerda até perto do centro e recolhe atrás do símbolo.
  const trailLeft = trail.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: ['-10%', '-10%', '52%'],
  });
  const trailWidth = trail.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: ['0%', '62%', '0%'],
  });
  const trailOpacity = trail.interpolate({
    inputRange: [0, 0.55, 1],
    outputRange: [0.95, 0.95, 0.4],
  });

  return (
    <Animated.View
      pointerEvents={ready && minDone ? 'none' : 'auto'}
      accessibilityLabel="Abrindo o MotoFreela"
      onLayout={() => shown.current?.()}
      style={[
        StyleSheet.absoluteFill,
        styles.root,
        {
          opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] }) }],
        },
      ]}
    >
      <Animated.View
        style={[styles.trail, { left: trailLeft, width: trailWidth, opacity: trailOpacity }]}
      />
      <Animated.View style={{ transform: [{ translateX: rideX }, { skewX: skew }] }}>
        <LogoSymbol size={SIZE} on="escuro" dot={false} />
        <Animated.View style={[styles.dot, { transform: [{ scale: dot }] }]} />
      </Animated.View>
      <Animated.View
        style={{
          opacity: word,
          transform: [
            { translateY: word.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          ],
        }}
      >
        <View style={styles.word}>
          <Text style={[styles.wordText, { fontFamily: fontFamily.displayExtrabold }]}>moto</Text>
          <Text style={[styles.wordText, { fontFamily: fontFamily.displayRegular }]}>freela</Text>
        </View>
      </Animated.View>
    </Animated.View>
  );
}

const DOT = (SIZE / 48) * 8;

const styles = StyleSheet.create({
  root: {
    zIndex: 1000,
    backgroundColor: palette.graphite,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  trail: {
    position: 'absolute',
    top: '50%',
    marginTop: -26,
    height: 7,
    borderRadius: 7,
    backgroundColor: palette.lime,
  },
  dot: {
    position: 'absolute',
    left: (SIZE / 48) * 8 - DOT / 2,
    top: (SIZE / 48) * 37 - DOT / 2,
    width: DOT,
    height: DOT,
    borderRadius: DOT,
    backgroundColor: palette.lime,
  },
  word: { flexDirection: 'row' },
  wordText: { fontSize: 30, letterSpacing: -1.2, color: palette.white },
});
