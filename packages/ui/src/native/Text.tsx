import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { fontFamily, fontSize, letterSpacing } from '../tokens';
import { useTheme } from './theme';

export type TextVariant =
  | 'hero'
  | 'display'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'body'
  | 'bodyMedium'
  | 'bodyStrong'
  | 'small'
  | 'caption'
  | 'label'
  | 'number';

export type TextTone =
  'primary' | 'secondary' | 'tertiary' | 'onPrimary' | 'inverse' | 'success' | 'error' | 'warning';

const em = (size: number, value: number) => size * value;

const variants: Record<TextVariant, TextStyle> = {
  hero: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.hero,
    lineHeight: 42,
    letterSpacing: em(fontSize.hero, letterSpacing.tighter),
  },
  display: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.display,
    lineHeight: 34,
    letterSpacing: em(fontSize.display, letterSpacing.tighter),
  },
  title1: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.title1,
    lineHeight: 32,
    letterSpacing: em(fontSize.title1, letterSpacing.tighter),
  },
  title2: {
    fontFamily: fontFamily.displaySemibold,
    fontSize: fontSize.title2,
    lineHeight: 28,
    letterSpacing: em(fontSize.title2, letterSpacing.tight),
  },
  title3: {
    fontFamily: fontFamily.displaySemibold,
    fontSize: fontSize.title3,
    lineHeight: 24,
    letterSpacing: em(fontSize.title3, letterSpacing.tight),
  },
  body: { fontFamily: fontFamily.body, fontSize: fontSize.body, lineHeight: 22 },
  bodyMedium: { fontFamily: fontFamily.bodyMedium, fontSize: fontSize.body, lineHeight: 22 },
  bodyStrong: { fontFamily: fontFamily.bodySemibold, fontSize: fontSize.body, lineHeight: 22 },
  small: { fontFamily: fontFamily.body, fontSize: fontSize.small, lineHeight: 20 },
  caption: { fontFamily: fontFamily.body, fontSize: fontSize.caption, lineHeight: 16 },
  /** Rótulo de seção: Inter 13 / 600 / CAIXA ALTA / 0,06em / secundário. */
  label: {
    fontFamily: fontFamily.bodySemibold,
    fontSize: fontSize.label,
    lineHeight: 18,
    letterSpacing: em(fontSize.label, letterSpacing.label),
    textTransform: 'uppercase',
  },
  number: {
    fontFamily: fontFamily.display,
    fontSize: fontSize.title2,
    lineHeight: 28,
    letterSpacing: em(fontSize.title2, letterSpacing.tight),
  },
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: TextTone;
  color?: string;
  align?: TextStyle['textAlign'];
}

export function Text({ variant = 'body', tone, color, align, style, ...rest }: TextProps) {
  const { colors } = useTheme();
  const toneColor: Record<TextTone, string> = {
    primary: colors.text,
    secondary: colors.textSecondary,
    tertiary: colors.textTertiary,
    onPrimary: colors.onPrimary,
    inverse: colors.surface,
    success: colors.success,
    error: colors.error,
    warning: colors.warning,
  };
  const resolved = color ?? toneColor[tone ?? (variant === 'label' ? 'secondary' : 'primary')];
  return (
    <RNText
      maxFontSizeMultiplier={1.6}
      {...rest}
      style={[variants[variant], { color: resolved }, align ? { textAlign: align } : null, style]}
    />
  );
}

/** Rótulo de seção (atalho). */
export const SectionLabel = (props: Omit<TextProps, 'variant'>) => (
  <Text accessibilityRole="header" {...props} variant="label" />
);
