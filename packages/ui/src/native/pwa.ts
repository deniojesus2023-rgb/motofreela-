import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * App web instalável (PWA): service worker, convite de instalação e Web Push.
 * Tudo aqui só age no navegador; no app nativo as funções não fazem nada.
 */
const isWeb = Platform.OS === 'web' && typeof window !== 'undefined';

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};
let installPrompt: InstallPrompt | null = null;
let guideOpen = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

if (isWeb) {
  // O Chrome/Android avisa que dá para instalar; guardamos para o botão "Instalar app".
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installPrompt = e as InstallPrompt;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    installPrompt = null;
    guideOpen = false;
    try {
      localStorage.setItem('mf.install', 'instalado');
    } catch {
      // ignora
    }
    emit();
  });
}

export function registerServiceWorker() {
  if (!isWeb || !('serviceWorker' in navigator)) return;
  void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => undefined);
}

export function isStandalone(): boolean {
  if (!isWeb) return true;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export type WebDevice = 'ios' | 'android' | 'desktop';
export function webDevice(): WebDevice {
  if (!isWeb) return 'desktop';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1))
    return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

// ─── Guia de instalação ─────────────────────────────────────────────────────
const KEY = 'mf.install';
const SNOOZE_DAYS = 3;

/** Mostra o guia sozinho? (iPhone ou computador com instalação, fora do app instalado, sem "agora não" recente). */
export function shouldAutoShowInstallGuide(): boolean {
  if (!isWeb || isStandalone()) return false;
  // No Android fica só o aviso no topo da tela (InstallBanner), sem abrir a janela.
  if (webDevice() === 'android') return false;
  if (webDevice() === 'desktop' && !installPrompt) return false;
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'instalado') return false;
    if (v && Date.now() - Number(v) < SNOOZE_DAYS * 86_400_000) return false;
  } catch {
    // sem armazenamento: mostra
  }
  return true;
}

/** A pessoa disse "Já instalei" (ou o navegador avisou que instalou)? */
export function installMarkedDone(): boolean {
  if (!isWeb) return false;
  try {
    return localStorage.getItem(KEY) === 'instalado';
  } catch {
    return false;
  }
}

export const installGuide = {
  open() {
    guideOpen = true;
    emit();
  },
  /** "Agora não": volta em alguns dias. "Já instalei": não mostra mais. */
  close(reason: 'depois' | 'instalado' = 'depois') {
    guideOpen = false;
    try {
      localStorage.setItem(KEY, reason === 'instalado' ? 'instalado' : String(Date.now()));
    } catch {
      // ignora
    }
    emit();
  },
  async install(): Promise<boolean> {
    if (!installPrompt) return false;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    installPrompt = null;
    if (outcome === 'accepted') installGuide.close('instalado');
    emit();
    return outcome === 'accepted';
  },
};

const snapshot = () => `${guideOpen}|${Boolean(installPrompt)}`;
export function useInstallState() {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    snapshot,
    snapshot,
  );
  const [open, canPrompt] = s.split('|');
  return {
    open: open === 'true',
    canPrompt: canPrompt === 'true',
    device: webDevice(),
    standalone: isStandalone(),
    web: isWeb,
  };
}

// ─── Web Push ───────────────────────────────────────────────────────────────
export function webPushSupported(): boolean {
  return (
    isWeb && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  );
}

export function webPushPermission(): NotificationPermission | 'indisponivel' {
  if (!webPushSupported()) return 'indisponivel';
  return Notification.permission;
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

/**
 * Pede permissão (precisa ser chamado num toque) e inscreve o navegador no push.
 * Devolve a inscrição em JSON para salvar em push_tokens, ou null.
 */
export async function subscribeWebPush(vapidPublicKey: string): Promise<string | null> {
  if (!webPushSupported() || !vapidPublicKey) return null;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return null;
  const reg =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.register('/sw.js'));
  await navigator.serviceWorker.ready;
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    }));
  return JSON.stringify(sub.toJSON());
}

/** Inscrição já existente (para renovar o registro depois do login). */
export async function currentWebPushSubscription(): Promise<string | null> {
  if (!webPushSupported() || Notification.permission !== 'granted') return null;
  const reg = await navigator.serviceWorker.getRegistration('/');
  const sub = await reg?.pushManager.getSubscription();
  return sub ? JSON.stringify(sub.toJSON()) : null;
}
