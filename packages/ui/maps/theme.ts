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
