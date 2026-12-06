import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider, type ThemePreference } from '@motofreela/ui/native';

const KEY = 'mf.parceiro.aparencia';
const VALID: ThemePreference[] = ['claro', 'escuro', 'sistema'];

interface Ctx {
  preference: ThemePreference;
  setPreference: (p: ThemePreference) => void;
}

const PreferenceContext = createContext<Ctx>({
  preference: 'sistema',
  setPreference: () => undefined,
});

/** Perfil → Aparência: Claro / Escuro / Sistema, salvo no aparelho. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>('sistema');

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v && (VALID as string[]).includes(v)) setPref(v as ThemePreference);
      })
      .catch(() => undefined);
  }, []);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    AsyncStorage.setItem(KEY, p).catch(() => undefined);
  }, []);

  return (
    <PreferenceContext.Provider value={{ preference, setPreference }}>
      <ThemeProvider preference={preference} palette="parceiro">
        {children}
      </ThemeProvider>
    </PreferenceContext.Provider>
  );
}

export const useAppearance = () => useContext(PreferenceContext);
