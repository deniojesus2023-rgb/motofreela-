import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { preloadSounds, setSoundsEnabled, soundsEnabled } from '@motofreela/ui/native';

const KEY = 'mf.sons';

/** Carrega a preferência de sons salva no aparelho e pré-carrega os áudios. */
export function useSoundSetup() {
  useEffect(() => {
    preloadSounds();
    void AsyncStorage.getItem(KEY)
      .then((v) => setSoundsEnabled(v !== 'off'))
      .catch(() => undefined);
  }, []);
}

/** Liga/desliga os sons (Perfil). */
export function useSoundPreference() {
  const [on, setOn] = useState(soundsEnabled());
  const set = (v: boolean) => {
    setOn(v);
    setSoundsEnabled(v);
    void AsyncStorage.setItem(KEY, v ? 'on' : 'off').catch(() => undefined);
  };
  return { on, set };
}
