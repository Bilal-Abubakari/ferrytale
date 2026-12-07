/**
 * PWA glue: service worker registration and updates, the install prompt
 * (Android/desktop `beforeinstallprompt`, iOS "Add to Home Screen" hint),
 * and messages from notification clicks.
 */
import { create } from 'zustand';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface PwaState {
  /** A new version is installed and waiting. */
  updateReady: boolean;
  /** Chrome/Edge/Android can show the native install dialog. */
  canInstall: boolean;
  /** iOS Safari: installing is manual (Share → Add to Home Screen). */
  iosHint: boolean;
  installed: boolean;
  registration: ServiceWorkerRegistration | null;
  /** Set when a notification click asks the app to open a screen. */
  openRequest: string | null;
}

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export const usePwa = create<PwaState>(() => ({
  updateReady: false,
  canInstall: false,
  iosHint: false,
  installed: typeof window !== 'undefined' && standalone(),
  registration: null,
  openRequest: null,
}));

let deferred: BeforeInstallPromptEvent | null = null;

export function initPwa(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as BeforeInstallPromptEvent;
    usePwa.setState({ canInstall: true });
  });
  addEventListener('appinstalled', () => {
    deferred = null;
    usePwa.setState({ canInstall: false, installed: true, iosHint: false });
  });
  if (isIos() && !standalone()) usePwa.setState({ iosHint: true });

  const q = new URLSearchParams(location.search);
  if (q.get('open')) usePwa.setState({ openRequest: q.get('open') });

  if (!('serviceWorker' in navigator) || !import.meta.env.PROD || q.has('nosw')) return;
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'open') usePwa.setState({ openRequest: new URL(e.data.url).searchParams.get('open') ?? 'title' });
  });
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadController) return;
    reloading = true;
    location.reload();
  });
  const hadController = !!navigator.serviceWorker.controller;
  addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      usePwa.setState({ registration: reg });
      const watch = (w: ServiceWorker | null) => {
        w?.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) usePwa.setState({ updateReady: true });
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) usePwa.setState({ updateReady: true });
      watch(reg.installing);
      reg.addEventListener('updatefound', () => watch(reg.installing));
      // look for a new version now and then (and whenever the app comes back to the front)
      setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update().catch(() => {}));
    } catch {
      /* no offline support in this browser session; the game still plays */
    }
  });
}

/** Swap to the waiting version (the page reloads when it takes control). */
export function applyUpdate(): void {
  const w = usePwa.getState().registration?.waiting;
  if (w) w.postMessage('skipWaiting');
  else location.reload();
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  await deferred.prompt();
  const { outcome } = await deferred.userChoice;
  deferred = null;
  usePwa.setState({ canInstall: false });
  return outcome === 'accepted';
}
