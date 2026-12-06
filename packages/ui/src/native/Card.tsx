import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { palette, radius } from '../tokens';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useCardShadow, useTheme } from './theme';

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
  const { colors, scheme, palette: pal } = useTheme();
  const shadow = useCardShadow();
  const partner = pal === 'parceiro';
  const bg = {
    surface: colors.surface,
    ink: scheme === 'dark' ? colors.ink : palette.graphite,
    lime: palette.lime,
    limeSoft: colors.primarySoft,
  }[tone];
  // Estilo 42a (Parceiro): raio 24, borda fina e sombra nos cartões de superfície.
  const s = [
    styles.card,
    {
      backgroundColor: bg,
      padding,
      borderColor: colors.border,
      borderWidth: bordered || (partner && tone === 'surface') ? 1 : 0,
    },
    partner ? styles.cardPartner : null,
    partner && tone === 'surface' ? shadow : null,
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
  compact,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Lista compacta (Perfil 20c): raio 20 e divisória de ponta a ponta. */
  compact?: boolean;
}) {
  const { colors, scheme, palette: pal } = useTheme();
  const shadow = useCardShadow();
  const partner = pal === 'parceiro' && !compact;
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View
      style={[
        styles.group,
        compact && styles.groupCompact,
        { backgroundColor: colors.surface },
        partner ? [styles.groupPartner, { borderColor: colors.border }, shadow] : null,
        style,
      ]}
    >
      {items.map((child, i) => (
        <Fragment key={child.key ?? i}>
          {i > 0 ? (
            <View
              style={[
                styles.divider,
                compact && styles.dividerCompact,
                {
                  backgroundColor: compact && scheme === 'light' ? '#F0F2EE' : colors.border,
                },
              ]}
            />
          ) : null}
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
  /** Item compacto (Perfil 20c): 52 px, ícone 17 em quadrado 34×34. */
  compact?: boolean;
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
  compact,
}: ListItemProps) {
  const { colors, scheme, palette: pal } = useTheme();
  const light = scheme === 'light';
  const partner = pal === 'parceiro' && !compact;
  const tileBg =
    destructive && compact
      ? light
        ? '#FEF2F2'
        : 'rgba(239,68,68,0.14)'
      : compact && light
        ? '#F3F4F1'
        : colors.fill;
  const content = (
    <>
      {icon ? (
        <View
          style={[
            styles.tile,
            compact && styles.tileCompact,
            partner && styles.tilePartner,
            { backgroundColor: tileBg },
          ]}
        >
          <Icon
            name={icon}
            size={compact ? 17 : 18}
            color={destructive ? (light && compact ? '#DC2626' : colors.error) : colors.text}
          />
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text
          variant="bodyMedium"
          tone={destructive ? undefined : 'primary'}
          color={destructive ? (light && compact ? '#DC2626' : colors.error) : undefined}
          numberOfLines={1}
          style={compact ? styles.titleCompact : partner ? styles.titlePartner : undefined}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            variant={compact || partner ? 'caption' : 'small'}
            tone="secondary"
            numberOfLines={2}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text
          variant={compact ? 'small' : 'bodyStrong'}
          style={compact ? styles.valueCompact : undefined}
        >
          {value}
        </Text>
      ) : null}
      {right}
      {chevron ? (
        <Icon
          name="ChevronRight"
          size={compact ? 16 : 18}
          color={compact ? (light ? '#B4B8B3' : colors.textSecondary) : colors.textSecondary}
        />
      ) : null}
    </>
  );
  const itemStyle = [styles.item, compact && styles.itemCompact];
  if (!onPress) return <View style={itemStyle}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [
        ...itemStyle,
        { backgroundColor: pressed ? colors.fill : 'transparent' },
      ]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.xl, gap: 10 },
  cardPartner: { borderRadius: 24 },
  groupPartner: { borderRadius: 24, borderWidth: 1 },
  tilePartner: { borderRadius: 13 },
  titlePartner: { fontSize: 14, fontWeight: '600' },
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
  groupCompact: { borderRadius: 20 },
  dividerCompact: { marginLeft: 0 },
  itemCompact: { minHeight: 52, paddingHorizontal: 14, paddingVertical: 9, gap: 12 },
  tileCompact: { width: 34, height: 34, borderRadius: 11 },
  titleCompact: { fontSize: 14 },
  valueCompact: { fontWeight: '500' },
});
