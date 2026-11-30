/* eslint-disable @typescript-eslint/no-require-imports -- assets de áudio do Expo são carregados com require */
import { Platform, Vibration } from 'react-native';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

/**
 * Sons do MotoFreela (gerados por packages/ui/scripts/gen-sounds.py).
 * - forte: oferta (nova entrega/turno, em repetição), alerta (cancelamento)
 * - médio: encontrado, sucesso, confirmar, dinheiro, atencao, aviso, erro
 * - sutil: mensagem, suave, enviado, clique, tique
 */
const SOURCES = {
  oferta: require('../../assets/sounds/oferta.wav') as number,
  alerta: require('../../assets/sounds/alerta.wav') as number,
  encontrado: require('../../assets/sounds/encontrado.wav') as number,
  sucesso: require('../../assets/sounds/sucesso.wav') as number,
  confirmar: require('../../assets/sounds/confirmar.wav') as number,
  dinheiro: require('../../assets/sounds/dinheiro.wav') as number,
  atencao: require('../../assets/sounds/atencao.wav') as number,
  aviso: require('../../assets/sounds/aviso.wav') as number,
  erro: require('../../assets/sounds/erro.wav') as number,
  mensagem: require('../../assets/sounds/mensagem.wav') as number,
  suave: require('../../assets/sounds/suave.wav') as number,
  enviado: require('../../assets/sounds/enviado.wav') as number,
  clique: require('../../assets/sounds/clique.wav') as number,
  tique: require('../../assets/sounds/tique.wav') as number,
} as const;

export type SoundName = keyof typeof SOURCES;

/** Vibração que acompanha cada som (quando houver). */
const HAPTIC: Partial<Record<SoundName, 'forte' | 'sucesso' | 'erro' | 'leve'>> = {
  oferta: 'forte',
  alerta: 'forte',
  encontrado: 'sucesso',
  sucesso: 'sucesso',
  dinheiro: 'sucesso',
  confirmar: 'leve',
  erro: 'erro',
  atencao: 'leve',
};

let enabled = true;
let audioReady = false;
const players = new Map<SoundName, AudioPlayer>();
let loopTimer: ReturnType<typeof setInterval> | null = null;

function player(name: SoundName): AudioPlayer | null {
  try {
    let p = players.get(name);
    if (!p) {
      p = createAudioPlayer(SOURCES[name]);
      players.set(name, p);
    }
    return p;
  } catch {
    return null;
  }
}

async function ensureAudioMode() {
  if (audioReady || Platform.OS === 'web') return;
  audioReady = true;
  // Toca mesmo com o iPhone no silencioso: a nova entrega não pode passar despercebida.
  await setAudioModeAsync({
    playsInSilentMode: true,
    interruptionMode: 'duckOthers',
    shouldPlayInBackground: false,
  }).catch(() => undefined);
}

function vibrate(kind: (typeof HAPTIC)[SoundName]) {
  if (!kind || Platform.OS === 'web') return;
  if (kind === 'forte') {
    Vibration.vibrate(Platform.OS === 'android' ? [0, 300, 120, 300] : 400);
    return;
  }
  const h =
    kind === 'sucesso'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      : kind === 'erro'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  void h.catch(() => undefined);
}

/** Toca um som (e a vibração dele). Não faz nada com os sons desligados. */
export function playSound(name: SoundName) {
  if (!enabled) return;
  void ensureAudioMode();
  const p = player(name);
  if (p) {
    try {
      void p.seekTo(0);
      p.play();
    } catch {
      // Navegador ainda sem permissão de áudio (antes do primeiro toque).
    }
  }
  vibrate(HAPTIC[name]);
}

/**
 * Toca em repetição até `stopLoop` (nova entrega/turno: "repetir até responder").
 * Repete a cada `everyMs`, com vibração em cada repetição.
 */
export function startLoop(name: SoundName = 'oferta', everyMs = 1600) {
  stopLoop();
  playSound(name);
  loopTimer = setInterval(() => playSound(name), everyMs);
}

export function stopLoop() {
  if (loopTimer) clearInterval(loopTimer);
  loopTimer = null;
  for (const p of players.values()) {
    try {
      p.pause();
    } catch {
      // ignora
    }
  }
  if (Platform.OS !== 'web') Vibration.cancel();
}

export function setSoundsEnabled(v: boolean) {
  enabled = v;
  if (!v) stopLoop();
}
export const soundsEnabled = () => enabled;

/** Carrega os sons antes de precisar (evita atraso no primeiro toque). */
export function preloadSounds(names: SoundName[] = Object.keys(SOURCES) as SoundName[]) {
  names.forEach((n) => player(n));
}

// Navegadores só liberam áudio depois de um gesto: no primeiro toque, "acorda" os players.
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const unlock = () => {
    for (const p of players.values()) {
      try {
        p.volume = 0;
        p.play();
        p.pause();
        void p.seekTo(0);
        p.volume = 1;
      } catch {
        // ignora
      }
    }
    document.removeEventListener('pointerdown', unlock);
    document.removeEventListener('keydown', unlock);
  };
  document.addEventListener('pointerdown', unlock);
  document.addEventListener('keydown', unlock);
}
