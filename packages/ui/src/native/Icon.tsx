import type { ComponentType } from 'react';
import { icons, type LucideProps } from 'lucide-react-native';
import { sizes } from '../tokens';
import { useTheme } from './theme';

export type IconName = keyof typeof icons;

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

/** Ícone Lucide com traço 1,6 (padrão do design). */
export function Icon({
  name,
  size = sizes.icon,
  color,
  strokeWidth = sizes.iconStroke,
}: IconProps) {
  const { colors } = useTheme();
  const Cmp = icons[name] as ComponentType<LucideProps>;
  return <Cmp size={size} color={color ?? colors.text} strokeWidth={strokeWidth} />;
}
