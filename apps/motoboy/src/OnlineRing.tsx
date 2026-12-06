import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { palette } from '@motofreela/ui';
import { BottomSheet, Chip, Icon, Text, useTheme } from '@motofreela/ui/native';
import { PARTNER_THEME } from '@motofreela/ui/maps';
import { useAuth } from '@motofreela/auth';
import { brl } from './work';
import { supabase } from './supabase';

const HOLD_MS = 1000;
const SIZE = 112;
const STROKE = 7;
const BTN = 82;
const META_KEY = 'mf.parceiro.meta';
const METAS = [100, 150, 200, 250, 300, 400, 500];

/**
 * Meta de ganhos do dia, salva na conta (couriers.daily_goal): trocar de aparelho mantém a meta.
 * O aparelho guarda uma cópia só para mostrar na hora, antes da resposta do banco.
 */
function useMeta() {
  const { profile } = useAuth();
  const uid = profile?.id;
  const [meta, setMeta] = useState(200);
  useEffect(() => {
    AsyncStorage.getItem(META_KEY)
      .then((v) => {
        const n = Number(v);
        if (n > 0) setMeta(n);
      })
      .catch(() => undefined);
    if (!uid) return;
    void supabase
      .from('couriers')
      .select('daily_goal')
      .eq('profile_id', uid)
      .maybeSingle()
      .then(({ data }) => {
        const n = Number(data?.daily_goal);
        if (n > 0) {
          setMeta(n);
          AsyncStorage.setItem(META_KEY, String(n)).catch(() => undefined);
        }
      });
  }, [uid]);
  const save = (n: number) => {
    const prev = meta;
    setMeta(n);
    AsyncStorage.setItem(META_KEY, String(n)).catch(() => undefined);
    if (!uid) return;
    void supabase
      .from('couriers')
      .update({ daily_goal: n })
      .eq('profile_id', uid)
      .then(({ error }) => {
        if (error) {
          setMeta(prev);
          AsyncStorage.setItem(META_KEY, String(prev)).catch(() => undefined);
        }
      });
  };
  return [meta, save] as const;
}

const vibrate = () => {
  if (Platform.OS === 'web') {
    (navigator as Navigator & { vibrate?: (p: number) => boolean }).vibrate?.(30);
  } else {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
  }
};

/**
 * Botão redondo de online/offline com anel da meta do dia.
 * Segurar 1 s alterna o estado (o anel de segurar enche por cima); toque rápido só avisa.
 */
export function OnlineRing({
  online,
  busy,
  earnings,
  onToggle,
}: {
  online: boolean;
  busy: boolean;
  earnings: number;
  onToggle: () => void;
}) {
  const { scheme } = useTheme();
  const dark = scheme === 'dark';
  const t = PARTNER_THEME[dark ? 'dark' : 'light'];
  const [meta, setMeta] = useMeta();
  const [hold, setHold] = useState(0);
  const [hint, setHint] = useState(false);
  const [picker, setPicker] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const started = useRef(0);
  const toggleRef = useRef(onToggle);
  toggleRef.current = onToggle;

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };
  useEffect(() => stop, []);

  const pressIn = () => {
    if (busy) return;
    setHint(false);
    started.current = Date.now();
    stop();
    timer.current = setInterval(() => {
      const k = Math.min(1, (Date.now() - started.current) / HOLD_MS);
      setHold(k);
      if (k >= 1) {
        stop();
        vibrate();
        toggleRef.current();
        setTimeout(() => setHold(0), 250);
      }
    }, 16);
  };
  const pressOut = () => {
    if (!timer.current) return;
    stop();
    if (Date.now() - started.current < 250) setHint(true);
    setHold(0);
  };

  const r = (SIZE - STROKE) / 2;
  const c = 2 * Math.PI * r;
  const progress = online ? Math.max(0, Math.min(1, earnings / meta)) : 0;
  const done = earnings >= meta;
  const holdColor = dark ? '#FFFFFF' : palette.graphite;
  const title = busy ? 'Atualizando…' : online ? 'Você está online' : 'Você está offline';
  const sub = hint
    ? online
      ? 'Segure o botão para pausar'
      : 'Segure o botão para ficar online'
    : online
      ? done
        ? `Meta de ${brl(meta)} batida!`
        : `${brl(earnings)} de ${brl(meta)} · segure para pausar`
      : 'Segure para ficar online';

  return (
    <View style={styles.wrap} pointerEvents="box-none">
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`${title}. Segure por 1 segundo para ${online ? 'pausar' : 'ficar online'}`}
        accessibilityState={{ checked: online, busy }}
        accessibilityActions={[{ name: 'activate', label: online ? 'Pausar' : 'Ficar online' }]}
        onAccessibilityAction={() => !busy && onToggle()}
        onPressIn={pressIn}
        onPressOut={pressOut}
        testID="online-anel"
        style={[
          styles.disc,
          { backgroundColor: t.card, borderColor: t.border },
          Platform.OS === 'web' ? ({ boxShadow: t.shadow, userSelect: 'none' } as object) : null,
        ]}
      >
        <Svg width={SIZE} height={SIZE} style={StyleSheet.absoluteFill}>
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={t.track}
            strokeWidth={STROKE}
            fill="none"
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={palette.lime}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            opacity={progress > 0 ? 1 : 0}
            strokeDasharray={`${c * progress} ${c}`}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
          <Circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={r}
            stroke={holdColor}
            strokeWidth={STROKE}
            fill="none"
            strokeLinecap="round"
            opacity={hold > 0 ? 1 : 0}
            strokeDasharray={`${c * hold} ${c}`}
            transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
          />
        </Svg>
        <View
          testID="online-anel-botao"
          style={[
            styles.btn,
            {
              backgroundColor: online ? palette.lime : dark ? '#2A2F2B' : '#E4E7E2',
              transform: [{ scale: hold > 0 ? 0.93 : 1 }],
            },
            Platform.OS === 'web' && online
              ? ({ boxShadow: '0 0 22px rgba(203,250,56,.55)' } as object)
              : null,
          ]}
        >
          <Icon
            name="Power"
            size={30}
            strokeWidth={2.2}
            color={online ? palette.graphite : t.secondary}
          />
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${sub}. Toque para mudar a meta do dia`}
        onPress={() => setPicker(true)}
        style={[
          styles.pill,
          { backgroundColor: t.card, borderColor: t.border },
          Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
        ]}
      >
        <View style={[styles.dot, { backgroundColor: online ? palette.lime : t.secondary }]} />
        <View style={styles.texts}>
          <Text style={[styles.title, { color: t.text }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.sub, { color: t.secondary }]} numberOfLines={1}>
            {sub}
          </Text>
        </View>
        <Icon name="Target" size={16} color={t.secondary} />
      </Pressable>

      <BottomSheet visible={picker} onClose={() => setPicker(false)} title="Meta de ganhos do dia">
        <Text tone="secondary" variant="small">
          O anel do botão enche conforme você ganha no dia.
        </Text>
        <View style={styles.metas}>
          {METAS.map((m) => (
            <Chip
              key={m}
              label={brl(m)}
              selected={m === meta}
              onPress={() => {
                setMeta(m);
                setPicker(false);
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 10 },
  disc: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    width: BTN,
    height: BTN,
    borderRadius: BTN / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    paddingLeft: 14,
    paddingRight: 14,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  texts: { flexShrink: 1 },
  title: { fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 12, marginTop: 1 },
  metas: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
});
