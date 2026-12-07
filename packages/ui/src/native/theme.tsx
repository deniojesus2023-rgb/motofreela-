import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { Platform, useColorScheme } from 'react-native';
import { clienteLight, dark, light, partnerDark, partnerLight, type ColorScheme } from '../tokens';

export type ThemePreference = 'claro' | 'escuro' | 'sistema';
export type ResolvedScheme = 'light' | 'dark';
/** "parceiro": paleta 42a do app Parceiro. "padrao": a de sempre (cliente, Perfil do parceiro). */
export type ThemePalette = 'padrao' | 'parceiro' | 'cliente';

interface ThemeValue {
  colors: ColorScheme;
  scheme: ResolvedScheme;
  preference: ThemePreference;
  palette: ThemePalette;
}

const ThemeContext = createContext<ThemeValue>({
  colors: light,
  scheme: 'light',
  preference: 'claro',
  palette: 'padrao',
});

const SCHEMES = {
  padrao: { light, dark },
  parceiro: { light: partnerLight, dark: partnerDark },
  cliente: { light: clienteLight, dark: clienteLight },
} as const;

export function ThemeProvider({
  preference = 'claro',
  palette = 'padrao',
  children,
}: {
  preference?: ThemePreference;
  palette?: ThemePalette;
  children: ReactNode;
}) {
  const system = useColorScheme();
  const value = useMemo<ThemeValue>(() => {
    const scheme: ResolvedScheme =
      preference === 'sistema'
        ? system === 'dark'
          ? 'dark'
          : 'light'
        : preference === 'escuro'
          ? 'dark'
          : 'light';
    return { colors: SCHEMES[palette][scheme], scheme, preference, palette };
  }, [preference, system, palette]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): ThemeValue => useContext(ThemeContext);

/** Troca só a paleta de um trecho da tela, mantendo claro/escuro (ex.: Perfil do parceiro). */
export function PaletteScope({
  palette,
  children,
}: {
  palette: ThemePalette;
  children: ReactNode;
}) {
  const { preference } = useTheme();
  return (
    <ThemeProvider preference={preference} palette={palette}>
      {children}
    </ThemeProvider>
  );
}

/** Sombra dos cartões flutuantes da paleta atual (web: box-shadow; nativo: shadow*). */
export function useCardShadow(): object | null {
  const { colors, scheme } = useTheme();
  if (!colors.shadow) return null;
  if (Platform.OS === 'web') return { boxShadow: colors.shadow };
  return {
    shadowColor: '#000',
    shadowOpacity: scheme === 'dark' ? 0.4 : 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  };
}
