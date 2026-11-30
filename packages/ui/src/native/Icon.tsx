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
  /** Preenchimento (ex.: estrela da nota). */
  fill?: string;
}

/** Ícone Lucide com traço 1,6 (padrão do design). */
export function Icon({
  name,
  size = sizes.icon,
  color,
  strokeWidth = sizes.iconStroke,
  fill,
}: IconProps) {
  const { colors } = useTheme();
  const Cmp = icons[name] as ComponentType<LucideProps>;
  return (
    <Cmp size={size} color={color ?? colors.text} strokeWidth={strokeWidth} fill={fill ?? 'none'} />
  );
}
