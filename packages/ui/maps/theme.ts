/** Cores do mapa 17a (claro) e 17c (escuro), do design "Mapas Aprovado". */
export type MapVariant = 'light' | 'dark';

export const MAP_THEME = {
  light: {
    terrain: '#ECEEE9',
    routeCasing: '#FFFFFF',
    routeLine: '#131713',
    routeDone: '#B4B8B3',
    searching: { color: '#131713', opacity: 0.6 },
    pill: { bg: '#131713', fg: '#FFFFFF' },
    control: { bg: '#FFFFFF', fg: '#131713' },
    halo: 'rgba(19,23,19,0.07)',
  },
  dark: {
    terrain: '#161A16',
    routeCasing: '#161A16',
    routeLine: '#CBFA38',
    routeDone: '#3E453E',
    searching: { color: '#A9ADA9', opacity: 1 },
    pill: { bg: '#CBFA38', fg: '#131713' },
    control: { bg: '#1C211C', fg: '#FFFFFF' },
    halo: 'rgba(203,250,56,0.07)',
  },
} as const;

/** Tamanho na tela e âncora (centro) de cada marcador. */
export const MARKER_SIZE = { busy: 40, free: 22, origin: 20, destination: 26 } as const;
export type MarkerKind = keyof typeof MARKER_SIZE;

/** Início do parceiro (41a escuro · 41b claro): mapa em tela cheia e cartões flutuantes. */
export const PARTNER_THEME = {
  dark: {
    map: {
      terrain: '#1A1E1B',
      street: '#272C28',
      avenue: '#3A403B',
      park: '#22351A',
      block: '#20251F',
      label: '#7E847F',
    },
    halo: [0.12, 0.06] as [number, number],
    card: '#151915',
    bar: '#0C0F0C',
    border: '#242924',
    text: '#F4F6F2',
    secondary: '#9AA09A',
    bg: '#0C0F0C',
    fill: '#1E231E',
    soft: '#1E2712',
    softText: '#CBFA38',
    alert: '#2B2410',
    alertText: '#F5B000',
    avatar: '#202521',
    bell: '#262B27',
    track: '#2A2F2B',
    shadow: '0 10px 30px rgba(0,0,0,.45)',
    barShadow: '0 -8px 24px rgba(0,0,0,.35)',
    offerStroke: null as string | null,
  },
  light: {
    map: {
      terrain: '#EFF2EB',
      street: '#FFFFFF',
      avenue: '#FFFFFF',
      park: '#DDEFC0',
      block: '#E2E7DD',
      label: '#687269',
    },
    halo: [0.3, 0.18] as [number, number],
    card: '#FFFFFF',
    bar: '#FFFFFF',
    border: '#EBEEE8',
    text: '#3B463C',
    secondary: '#687269',
    bg: '#FFFFFF',
    fill: '#F5F7F3',
    soft: '#F5F7F3',
    softText: '#3B463C',
    alert: '#FEF3C7',
    alertText: '#92400E',
    avatar: '#F5F7F3',
    bell: '#F5F7F3',
    track: '#EBEEE8',
    shadow: '0 1px 2px rgba(92,112,70,.05), 0 14px 32px -18px rgba(92,112,70,.22)',
    barShadow: '0 -14px 32px -22px rgba(92,112,70,.3)',
    offerStroke: '#D9DED3' as string | null,
  },
};
export type PartnerTheme = (typeof PARTNER_THEME)['dark'];
