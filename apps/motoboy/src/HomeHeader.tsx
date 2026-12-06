import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { palette } from '@motofreela/ui';
import { Icon, Text, useTheme } from '@motofreela/ui/native';
import { PARTNER_THEME } from '@motofreela/ui/maps';

/** "4h 32min" / "32min" */
export function onlineTime(min: number) {
  const m = Math.max(0, Math.floor(min));
  const h = Math.floor(m / 60);
  const r = String(m % 60).padStart(h ? 2 : 1, '0');
  return h ? `${h}h ${r}min` : `${r}min`;
}

/** Fonte do valor: 21 px até "R$ 148,50"; valores maiores encolhem até 17 px. */
export function earningsFontSize(text: string) {
  return Math.max(17, Math.min(21, 21 - (text.length - 9) * 1.6));
}

/** Cabeçalho do Início do parceiro (41a/41b). */
export function HomeHeader({
  initials,
  earnings,
  deliveries,
  onlineMin,
  unread,
  onBell,
}: {
  initials: string;
  earnings: string;
  deliveries: number;
  onlineMin: number;
  unread: boolean;
  onBell: () => void;
}) {
  const { scheme } = useTheme();
  const t = PARTNER_THEME[scheme === 'dark' ? 'dark' : 'light'];
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: t.card, borderColor: t.border },
        Platform.OS === 'web' ? ({ boxShadow: t.shadow } as object) : null,
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: t.avatar }]}>
        <Text style={[styles.initials, { color: t.text }]}>{initials}</Text>
      </View>
      <View style={[styles.divider, { backgroundColor: t.border, marginHorizontal: 10 }]} />
      <View style={styles.earnings}>
        <Text style={[styles.small, { color: t.secondary }]} numberOfLines={1}>
          Ganhos de hoje
        </Text>
        <Text
          testID="inicio-ganhos"
          numberOfLines={1}
          style={[styles.value, { color: t.text, fontSize: earningsFontSize(earnings) }]}
        >
          {earnings}
        </Text>
      </View>
      <View style={[styles.divider, { backgroundColor: t.border, marginHorizontal: 8 }]} />
      <View style={styles.stats}>
        <View style={styles.stat}>
          <Icon name="Bike" size={15} strokeWidth={1.7} color={t.text} />
          <Text style={[styles.small, { color: t.text }]} numberOfLines={1}>
            {deliveries} {deliveries === 1 ? 'entrega' : 'entregas'}
          </Text>
        </View>
        <View style={styles.stat}>
          <Icon name="Clock" size={15} strokeWidth={1.7} color={t.text} />
          <Text
            testID="inicio-tempo-online"
            style={[styles.small, { color: t.text }]}
            numberOfLines={1}
          >
            {onlineTime(onlineMin)}
          </Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={unread ? 'Notificações, há novas' : 'Notificações'}
        onPress={onBell}
        hitSlop={4}
        style={[styles.bell, { backgroundColor: t.bell, borderColor: t.border }]}
      >
        <Icon name="Bell" size={19} strokeWidth={1.7} color={t.text} />
        {unread ? <View style={styles.dot} /> : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 76,
    borderRadius: 26,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 10,
    paddingRight: 8,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 2,
    borderColor: palette.lime,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: 'PlusJakartaSans_700Bold', fontSize: 15 },
  divider: { width: 1, height: 40 },
  earnings: { flex: 1, minWidth: 0, gap: 3 },
  small: { fontSize: 11, fontFamily: 'Inter_500Medium' },
  value: { fontFamily: 'PlusJakartaSans_800ExtraBold', letterSpacing: -0.6, lineHeight: 24 },
  stats: { gap: 8, marginRight: 8 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  bell: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
});
