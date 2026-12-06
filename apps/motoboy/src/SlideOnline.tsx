import { useRef, useState } from 'react';
import { Animated, PanResponder, Platform, StyleSheet, View } from 'react-native';
import { palette } from '@motofreela/ui';
import { Icon, Text, useTheme } from '@motofreela/ui/native';
import { PARTNER_THEME } from '@motofreela/ui/maps';

const TRACK = 112;
const KNOB = 56;
const END = TRACK - KNOB;

/**
 * Deslizar online/pausar (41a/41b): arrastar o botão até o fim do trilho alterna o estado.
 * Online: botão limão, "deslize para pausar". Offline: botão grafite, "deslize para ficar online".
 */
export function SlideOnline({
  online,
  busy,
  onToggle,
}: {
  online: boolean;
  busy: boolean;
  onToggle: () => void;
}) {
  const { scheme } = useTheme();
  const t = PARTNER_THEME[scheme === 'dark' ? 'dark' : 'light'];
  const x = useRef(new Animated.Value(0)).current;
  const [dragging, setDragging] = useState(false);
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !busyRef.current,
      onMoveShouldSetPanResponder: (_, g) => !busyRef.current && Math.abs(g.dx) > 4,
      onPanResponderGrant: () => setDragging(true),
      onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(END, g.dx))),
      onPanResponderRelease: (_, g) => {
        setDragging(false);
        const done = g.dx >= END - 6;
        Animated.timing(x, {
          toValue: done ? END : 0,
          duration: 140,
          useNativeDriver: false,
        }).start(() => {
          if (done) toggleRef.current();
          Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: false }).start();
        });
      },
      onPanResponderTerminate: () => {
        setDragging(false);
        Animated.timing(x, { toValue: 0, duration: 200, useNativeDriver: false }).start();
      },
    }),
  ).current;

  const title = busy ? 'Atualizando…' : online ? 'Você está online' : 'Você está offline';
  const hint = online ? 'deslize para pausar' : 'deslize para ficar online';
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ checked: online, busy }}
      accessibilityActions={[{ name: 'activate', label: online ? 'Pausar' : 'Ficar online' }]}
      onAccessibilityAction={() => !busy && onToggle()}
      testID="deslizar-online"
      style={[
        styles.card,
        { backgroundColor: t.card, borderColor: t.border },
        Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
      ]}
    >
      <View style={[styles.track, { backgroundColor: t.track }]}>
        <Animated.View
          {...pan.panHandlers}
          testID="deslizar-botao"
          style={[
            styles.knob,
            {
              backgroundColor: online ? palette.lime : palette.graphite,
              transform: [{ translateX: x }],
            },
            Platform.OS === 'web'
              ? ({
                  cursor: dragging ? 'grabbing' : 'grab',
                  touchAction: 'none',
                  boxShadow: online ? '0 0 18px rgba(203,250,56,.5)' : 'none',
                } as object)
              : null,
          ]}
        >
          <Icon
            name="Power"
            size={24}
            strokeWidth={2.1}
            color={online ? palette.graphite : palette.lime}
          />
        </Animated.View>
        <View style={styles.arrows} pointerEvents="none">
          <Icon name="ChevronsRight" size={20} strokeWidth={1.8} color={t.secondary} />
        </View>
      </View>
      <View style={[styles.divider, { backgroundColor: t.border }]} />
      <View style={styles.texts}>
        <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>
          {title}
        </Text>
        <Text style={[styles.hint, { color: t.secondary }]} numberOfLines={1}>
          {hint}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 76,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
  },
  track: {
    width: TRACK,
    height: 56,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  arrows: {
    position: 'absolute',
    left: KNOB,
    right: 0,
    alignItems: 'center',
    opacity: 0.7,
  },
  divider: { width: 1, height: 34, marginHorizontal: 16 },
  texts: { flex: 1, gap: 2 },
  title: { fontFamily: 'PlusJakartaSans_800ExtraBold', fontSize: 18, letterSpacing: -0.36 },
  hint: { fontSize: 13 },
});
