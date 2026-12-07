import { useEffect, useRef } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { fontFamily, palette as brand, radius } from '../tokens';
import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './theme';

export interface SkeletonProps {
  width?: DimensionValue;
  height?: number;
  rounded?: number;
  style?: StyleProp<ViewStyle>;
}

/** Bloco de carregamento com pulsação (mfShimmer: .55 → 1 → .55). */
export function Skeleton({ width = '100%', height = 16, rounded = 8, style }: SkeletonProps) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        { width, height, borderRadius: rounded, backgroundColor: colors.fill, opacity },
        style,
      ]}
    />
  );
}

/** Esqueleto de cartão de lista (atividade, ofertas). */
export function SkeletonCard() {
  const { colors } = useTheme();
  return (
    <View
      accessibilityLabel="Carregando"
      style={[styles.skCard, { backgroundColor: colors.surface }]}
    >
      <Skeleton width={42} height={42} rounded={13} />
      <View style={styles.skLines}>
        <Skeleton width="70%" height={14} />
        <Skeleton width="45%" height={12} />
      </View>
      <Skeleton width={56} height={14} />
    </View>
  );
}

export interface EmptyStateProps {
  icon: IconName;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({ icon, title, description, actionLabel, onAction }: EmptyStateProps) {
  const { colors, palette } = useTheme();
  if (palette === 'cliente') {
    // Visual do Cliente: alinhado à esquerda, ícone redondo e ação principal lima.
    return (
      <View style={styles.cEmpty}>
        <View style={[styles.cEmptyIcon, { backgroundColor: colors.fill }]}>
          <Icon name={icon} size={22} color={colors.text} />
        </View>
        <Text style={[styles.cTitle, { color: colors.text }]} accessibilityRole="header">
          {title}
        </Text>
        {description ? (
          <Text style={[styles.cDesc, { color: colors.textSecondary }]}>{description}</Text>
        ) : null}
        {actionLabel && onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={onAction}
            style={styles.cBtn}
          >
            <Text style={[styles.cBtnText, { color: colors.text }]}>{actionLabel}</Text>
            <Icon name="ArrowRight" size={20} color={colors.text} />
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.fill }]}>
        <Icon name={icon} size={26} color={colors.textTertiary} />
      </View>
      <Text variant="title3" align="center" accessibilityRole="header">
        {title}
      </Text>
      {description ? (
        <Text tone="secondary" align="center" style={styles.emptyDesc}>
          {description}
        </Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          variant="outline"
          size="sm"
          fullWidth={false}
          onPress={onAction}
          style={styles.emptyBtn}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  skCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
  },
  skLines: { flex: 1, gap: 8 },
  empty: { alignItems: 'center', gap: 10, paddingVertical: 40, paddingHorizontal: 24 },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyDesc: { maxWidth: 300 },
  emptyBtn: { marginTop: 8, paddingHorizontal: 20 },
  cEmpty: { gap: 10, paddingVertical: 40 },
  cEmptyIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  cTitle: { fontFamily: fontFamily.display, fontSize: 22, lineHeight: 28 },
  cDesc: { fontSize: 15, lineHeight: 21, maxWidth: 320 },
  cBtn: {
    marginTop: 12,
    height: 56,
    borderRadius: 18,
    backgroundColor: brand.lime,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  cBtnText: { fontFamily: fontFamily.bodySemibold, fontSize: 17 },
});
