/**
 * Design tokens MotoFreela — extraídos das telas em `design/`.
 * Fonte única para os apps (React Native), o admin (Tailwind) e o preset do NativeWind.
 */

export const palette = {
  lime: '#CBFA38',
  limeSoft: '#EDF8D2',
  graphite: '#131713',
  /** Tinta do visual refinado (texto sobre limão e títulos). */
  ink: '#3B463C',
  /** Verde de traço, rota e estado ativo. */
  green: '#8DB600',
  white: '#FFFFFF',
  success: '#16A34A',
  successBg: '#DCFCE7',
  successFg: '#166534',
  warning: '#F59E0B',
  warningBg: '#FEF3C7',
  warningFg: '#92400E',
  error: '#DC2626',
  errorBg: '#FEE2E2',
  errorFg: '#991B1B',
  placeholder: '#9CA09C',
} as const;

export interface ColorScheme {
  /** Fundo da tela. */
  bg: string;
  /** Cartões e superfícies. */
  surface: string;
  /** Superfície "tinta" (cartão grafite do dashboard no claro). */
  ink: string;
  /** Preenchimento de inputs, segmentados, skeleton. */
  fill: string;
  /** Hairline / divisória / borda de cartão. */
  border: string;
  /** Borda de input. */
  inputBorder: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  /** Ação principal e item ativo. */
  primary: string;
  /** Texto sobre o verde-limão: sempre grafite. */
  onPrimary: string;
  primarySoft: string;
  /** Fundo da barra inferior flutuante. */
  tabBar: string;
  success: string;
  warning: string;
  error: string;
  placeholder: string;
  /** Texto sobre o verde suave (chips "Food", "Turno"). */
  onPrimarySoft?: string;
  /** Sombra dos cartões flutuantes (CSS; no nativo vira shadow*). */
  shadow?: string;
}

export const light: ColorScheme = {
  bg: '#F7F7F5',
  surface: '#FFFFFF',
  ink: '#131713',
  fill: '#ECEEEA',
  border: '#EEF0EC',
  inputBorder: '#E3E7E0',
  text: '#131713',
  textSecondary: '#747974',
  textTertiary: '#474B47',
  primary: palette.lime,
  onPrimary: palette.graphite,
  primarySoft: palette.limeSoft,
  tabBar: 'rgba(255,255,255,0.94)',
  success: palette.success,
  warning: palette.warning,
  error: palette.error,
  placeholder: palette.placeholder,
};

/** Modo escuro (por enquanto só no app do motoboy). */
export const dark: ColorScheme = {
  bg: '#0E110E',
  surface: '#1A1F1A',
  ink: '#262C26',
  fill: '#252B25',
  border: '#2A302A',
  inputBorder: '#2A302A',
  text: '#F2F4F0',
  textSecondary: '#9AA09A',
  textTertiary: '#BEC2BE',
  primary: palette.lime,
  onPrimary: palette.graphite,
  primarySoft: '#2A3318',
  tabBar: 'rgba(26,31,26,0.94)',
  success: '#22C55E',
  warning: palette.warning,
  error: '#EF4444',
  placeholder: '#6B716B',
};

/** Parceiro · estilo 42a (claro). */
export const partnerLight: ColorScheme = {
  ...light,
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  ink: '#3B463C',
  fill: '#F5F7F3',
  border: '#EBEEE8',
  inputBorder: '#EBEEE8',
  text: '#3B463C',
  textSecondary: '#687269',
  onPrimary: '#3B463C',
  primarySoft: '#F5F7F3',
  onPrimarySoft: '#3B463C',
  tabBar: '#FFFFFF',
  error: '#B91C1C',
  shadow: '0 1px 2px rgba(92,112,70,.05), 0 14px 32px -18px rgba(92,112,70,.22)',
};

/** Parceiro · escuro, com os mesmos papéis do claro (o limão continua igual). */
export const partnerDark: ColorScheme = {
  ...dark,
  bg: '#0E110E',
  surface: '#1A1F1B',
  fill: '#252B25',
  border: 'rgba(255,255,255,0.08)',
  inputBorder: 'rgba(255,255,255,0.12)',
  text: '#FFFFFF',
  textSecondary: '#A7ADA8',
  primarySoft: '#2A3514',
  onPrimarySoft: '#CBFA38',
  error: '#DC2626',
  shadow: '0 10px 30px rgba(0,0,0,.45)',
};

/** Cliente · visual refinado (branco, verde e cinza claro; só claro). */
export const clienteLight: ColorScheme = {
  ...light,
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  ink: '#3B463C',
  fill: '#F5F7F3',
  border: '#EBEEE8',
  inputBorder: '#EBEEE8',
  text: '#3B463C',
  textSecondary: '#687269',
  textTertiary: '#3B463C',
  onPrimary: '#3B463C',
  primarySoft: '#F1FCCB',
  onPrimarySoft: '#3B463C',
  tabBar: '#FFFFFF',
  shadow: '0 1px 2px rgba(92,112,70,.05), 0 14px 32px -18px rgba(92,112,70,.22)',
};

/** Chips de status: o texto continua grafite/escuro nos dois modos. */
export const statusTone = {
  success: { bg: palette.successBg, fg: palette.successFg },
  warning: { bg: palette.warningBg, fg: palette.warningFg },
  error: { bg: palette.errorBg, fg: palette.errorFg },
  lime: { bg: palette.lime, fg: palette.graphite },
  limeSoft: { bg: palette.limeSoft, fg: palette.graphite },
  neutral: { bg: '#ECEEEA', fg: palette.graphite },
  dark: { bg: palette.graphite, fg: palette.lime },
} as const;
export type StatusTone = keyof typeof statusTone;

export const radius = {
  /** Botões pequenos / icon buttons. */
  sm: 13,
  smPlus: 14,
  /** Inputs e botões. */
  md: 16,
  mdPlus: 18,
  /** Cartões. */
  lg: 20,
  xl: 22,
  xxl: 24,
  pill: 999,
} as const;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
} as const;

export const fontFamily = {
  /** Títulos e números. */
  display: 'PlusJakartaSans_700Bold',
  displaySemibold: 'PlusJakartaSans_600SemiBold',
  displayExtrabold: 'PlusJakartaSans_800ExtraBold',
  displayRegular: 'PlusJakartaSans_400Regular',
  body: 'Inter_400Regular',
  bodyMedium: 'Inter_500Medium',
  bodySemibold: 'Inter_600SemiBold',
  bodyBold: 'Inter_700Bold',
} as const;

/** Nomes CSS (web/admin). */
export const fontFamilyCss = {
  display: "'Plus Jakarta Sans', system-ui, sans-serif",
  body: "'Inter', system-ui, sans-serif",
  mono: "'JetBrains Mono', ui-monospace, monospace",
} as const;

/** Escala tipográfica. Nada abaixo de 12px. */
export const fontSize = {
  caption: 12,
  label: 13,
  small: 14,
  body: 15,
  bodyLg: 16,
  title3: 18,
  title2: 22,
  title1: 28,
  display: 32,
  hero: 40,
} as const;

export const letterSpacing = {
  /** Títulos em Plus Jakarta: −0,03em a −0,04em. */
  tight: -0.03,
  tighter: -0.04,
  /** Rótulos de seção em caixa alta. */
  label: 0.06,
} as const;

export const sizes = {
  buttonSm: 44,
  button: 52,
  buttonLg: 56,
  input: 56,
  iconButton: 44,
  /** Alvo de toque mínimo. */
  touch: 44,
  tabBar: 58,
  tabItem: 46,
  icon: 20,
  /** Traço dos ícones Lucide. */
  iconStroke: 1.6,
} as const;

/** Única sombra do sistema: a da barra inferior. */
export const tabBarShadow = {
  css: '0 6px 20px rgba(19,23,19,.07)',
  native: {
    shadowColor: '#131713',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 6,
  },
} as const;

export const tabBarLayout = { sideInset: 20, bottomInset: 24, blur: 20 } as const;

export const motion = {
  /** cubic-bezier(.2,.7,.2,1) */
  easing: [0.2, 0.7, 0.2, 1] as const,
  fast: 150,
  base: 250,
} as const;
