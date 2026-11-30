import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { palette, radius } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface CardProps {
  children: ReactNode;
  padding?: number;
  /** `ink` = cartão grafite (ex.: dashboard do motoboy). `lime` = destaque (ex.: "Enviar objeto"). */
  tone?: 'surface' | 'ink' | 'lime' | 'limeSoft';
  bordered?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/** Cartão branco sem borda sobre o fundo `#F7F7F5`, raio 22. */
export function Card({
  children,
  padding = 16,
  tone = 'surface',
  bordered,
  onPress,
  accessibilityLabel,
  style,
}: CardProps) {
  const { colors, scheme } = useTheme();
  const bg = {
    surface: colors.surface,
    ink: scheme === 'dark' ? colors.ink : palette.graphite,
    lime: palette.lime,
    limeSoft: colors.primarySoft,
  }[tone];
  const s = [
    styles.card,
    { backgroundColor: bg, padding, borderColor: colors.border, borderWidth: bordered ? 1 : 0 },
    style,
  ];
  if (!onPress) return <View style={s}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [s, { opacity: pressed ? 0.9 : 1 }]}
    >
      {children}
    </Pressable>
  );
}

/** Lista agrupada em um cartão, com divisórias de 1px entre os itens. */
export function ListGroup({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={[styles.group, { backgroundColor: colors.surface }, style]}>
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 ? <View style={[styles.divider, { backgroundColor: colors.border }]} /> : null}
          {child}
        </Fragment>
      ))}
    </View>
  );
}

export interface ListItemProps {
  title: string;
  subtitle?: string;
  icon?: IconName;
  /** Texto à direita (ex.: valor). */
  value?: string;
  right?: ReactNode;
  chevron?: boolean;
  onPress?: () => void;
  destructive?: boolean;
}

export function ListItem({
  title,
  subtitle,
  icon,
  value,
  right,
  chevron,
  onPress,
  destructive,
}: ListItemProps) {
  const { colors } = useTheme();
  const content = (
    <>
      {icon ? (
        <View style={[styles.tile, { backgroundColor: colors.fill }]}>
          <Icon name={icon} size={18} color={destructive ? colors.error : colors.text} />
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text variant="bodyMedium" tone={destructive ? 'error' : 'primary'} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="secondary" numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? <Text variant="bodyStrong">{value}</Text> : null}
      {right}
      {chevron ? <Icon name="ChevronRight" size={18} color={colors.textSecondary} /> : null}
    </>
  );
  if (!onPress) return <View style={styles.item}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        styles.item,
        { backgroundColor: pressed ? colors.fill : 'transparent' },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, gap: 10 },
  group: { borderRadius: radius.lg, overflow: 'hidden' },
  divider: { height: 1, marginLeft: 16 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 56,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  tile: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
});
