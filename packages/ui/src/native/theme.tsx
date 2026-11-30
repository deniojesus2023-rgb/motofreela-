import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { dark, light, type ColorScheme } from '../tokens';

export type ThemePreference = 'claro' | 'escuro' | 'sistema';
export type ResolvedScheme = 'light' | 'dark';

interface ThemeValue {
  colors: ColorScheme;
  scheme: ResolvedScheme;
  preference: ThemePreference;
}

const ThemeContext = createContext<ThemeValue>({
  colors: light,
  scheme: 'light',
  preference: 'claro',
});

export function ThemeProvider({
  preference = 'claro',
  children,
}: {
  preference?: ThemePreference;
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
    return { colors: scheme === 'dark' ? dark : light, scheme, preference };
  }, [preference, system]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = (): ThemeValue => useContext(ThemeContext);
