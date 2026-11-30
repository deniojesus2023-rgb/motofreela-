import { useEffect, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  View,
  type DimensionValue,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { radius } from '../tokens';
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
  const { colors } = useTheme();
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
});
