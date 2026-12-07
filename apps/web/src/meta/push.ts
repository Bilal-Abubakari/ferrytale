/**
 * Daily Puzzle reminders over Web Push. Opt-in only, from the Daily screen or
 * Settings; the player picks the local hour. Works on Android, desktop, and
 * on iOS 16.4+ once the game is installed to the Home Screen.
 */
import { create } from 'zustand';
import { usePwa } from '../pwa';
import { cloudEnabled, sb } from './cloud';

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
const KEY = 'ferrytale.reminder';

export type PushSupport = 'ok' | 'unsupported' | 'needs-install' | 'blocked' | 'offline';

export function pushSupport(): PushSupport {
  if (!cloudEnabled || !VAPID) return 'offline';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return usePwa.getState().iosHint ? 'needs-install' : 'unsupported';
  }
  if (Notification.permission === 'denied') return 'blocked';
  return 'ok';
}

interface ReminderState {
  /** Local hour the reminder is set for, or null when off. */
  hour: number | null;
  busy: boolean;
  error: string | null;
}

export const useReminder = create<ReminderState>(() => ({
  hour: (() => {
    const v = localStorage.getItem(KEY);
    return v === null ? null : Number(v);
  })(),
  busy: false,
  error: null,
}));

const b64ToBytes = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

async function call(body: object) {
  const supabase = (await sb())!;
  const { error } = await supabase.functions.invoke('push-subscribe', { body: body as Record<string, unknown> });
  if (error) {
    let msg = error.message;
    try {
      msg = (await (error as { context?: Response }).context?.json())?.error ?? msg;
    } catch {
      /* keep */
    }
    throw new Error(msg);
  }
}

/** Ask permission (first time), subscribe this device and save the hour. */
export async function enableReminder(hour: number): Promise<void> {
  useReminder.setState({ busy: true, error: null });
  try {
    const support = pushSupport();
    if (support === 'needs-install') throw new Error('On iPhone and iPad, add Ferrytale to your Home Screen first, then turn reminders on there.');
    if (support === 'blocked') throw new Error('Notifications are blocked for this site. Allow them in your browser settings.');
    if (support !== 'ok') throw new Error('Reminders are not available on this device.');
    if ((await Notification.requestPermission()) !== 'granted') throw new Error('No problem! Reminders stay off.');
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID!) }));
    await call({ action: 'subscribe', subscription: sub.toJSON(), remindHour: hour, tzOffsetMin: -new Date().getTimezoneOffset() });
    localStorage.setItem(KEY, String(hour));
    useReminder.setState({ hour });
  } catch (e) {
    useReminder.setState({ error: e instanceof Error ? e.message : String(e) });
  } finally {
    useReminder.setState({ busy: false });
  }
}

export async function disableReminder(): Promise<void> {
  useReminder.setState({ busy: true, error: null });
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    const sub = await reg?.pushManager.getSubscription();
    if (sub) {
      await call({ action: 'unsubscribe', endpoint: sub.endpoint }).catch(() => {});
      await sub.unsubscribe();
    }
    localStorage.removeItem(KEY);
    useReminder.setState({ hour: null });
  } finally {
    useReminder.setState({ busy: false });
  }
}

export const hourLabel = (h: number) => new Date(2026, 0, 1, h).toLocaleTimeString(undefined, { hour: 'numeric' });
