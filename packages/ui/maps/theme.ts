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
      label: '#7E847F',
    },
    halo: [0.12, 0.06] as [number, number],
    card: 'rgba(22,26,23,0.92)',
    bar: 'rgba(22,26,23,0.95)',
    /** Vidro fosco da barra: fundo translúcido + desfoque (o mapa aparece por trás). */
    glass: 'rgba(22,26,23,0.46)',
    glassBorder: 'rgba(255,255,255,0.14)',
    glassShadow: '0 -6px 24px rgba(0,0,0,.32), inset 0 1px 0 rgba(255,255,255,.06)',
    border: 'rgba(255,255,255,0.12)',
    text: '#FFFFFF',
    secondary: '#B9BEBA',
    avatar: '#202521',
    bell: '#262B27',
    track: '#2A2F2B',
    shadow: '0 10px 30px rgba(0,0,0,.45)',
    barShadow: '0 -8px 24px rgba(0,0,0,.35)',
    offerStroke: null as string | null,
  },
  light: {
    map: {
      terrain: '#EEEFEC',
      street: '#FFFFFF',
      avenue: '#FFFFFF',
      park: '#CFF29A',
      label: '#6E736F',
    },
    halo: [0.3, 0.18] as [number, number],
    card: 'rgba(255,255,255,0.94)',
    bar: 'rgba(255,255,255,0.96)',
    glass: 'rgba(255,255,255,0.5)',
    glassBorder: 'rgba(19,23,19,0.10)',
    glassShadow: '0 -6px 24px rgba(19,23,19,.10), inset 0 1px 0 rgba(255,255,255,.7)',
    border: 'rgba(19,23,19,0.06)',
    text: '#131713',
    secondary: '#4A4F4B',
    avatar: '#F7F8F5',
    bell: '#F4F5F2',
    track: '#ECEEEA',
    shadow: '0 10px 30px rgba(19,23,19,.12)',
    barShadow: '0 -8px 24px rgba(19,23,19,.06)',
    offerStroke: '#D5D9D2' as string | null,
  },
};
export type PartnerTheme = (typeof PARTNER_THEME)['dark'];
