/**
 * Preset Tailwind compartilhado (admin com Tailwind 3 e apps com NativeWind 4).
 * Cores semânticas usam variáveis CSS (`--mf-*`) para suportar modo escuro; os valores
 * padrão ficam em `theme.css` (web) e são injetados pelo ThemeProvider nos apps.
 * Mantido em JS puro para ser carregado direto pelos configs do Tailwind.
 */
const v = (name) => `rgb(var(--mf-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  theme: {
    extend: {
      colors: {
        lime: { DEFAULT: '#CBFA38', soft: '#EDF8D2' },
        graphite: '#131713',
        bg: v('bg'),
        surface: v('surface'),
        ink: v('ink'),
        fill: v('fill'),
        hairline: v('border'),
        'input-border': v('input-border'),
        fg: { DEFAULT: v('text'), secondary: v('text-secondary'), tertiary: v('text-tertiary') },
        primary: { DEFAULT: '#CBFA38', foreground: '#131713', soft: v('primary-soft') },
        success: { DEFAULT: '#16A34A', bg: '#DCFCE7', fg: '#166534' },
        warning: { DEFAULT: '#F59E0B', bg: '#FEF3C7', fg: '#92400E' },
        danger: { DEFAULT: '#DC2626', bg: '#FEE2E2', fg: '#991B1B' },
      },
      borderRadius: {
        sm: '13px',
        'sm-plus': '14px',
        md: '16px',
        'md-plus': '18px',
        lg: '20px',
        xl: '22px',
        '2xl': '24px',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        caption: ['12px', '16px'],
        label: ['13px', '18px'],
        sm: ['14px', '20px'],
        base: ['15px', '22px'],
        lg: ['16px', '24px'],
      },
      letterSpacing: { tight: '-0.03em', tighter: '-0.04em', label: '0.06em' },
      boxShadow: { tabbar: '0 6px 20px rgba(19,23,19,.07)' },
      height: { btn: '52px', 'btn-lg': '56px', tabbar: '58px' },
      minHeight: { touch: '44px' },
      minWidth: { touch: '44px' },
    },
  },
};
