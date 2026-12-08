/**
 * The online layer. Everything here is optional: with no Supabase URL (or no
 * network) the game plays fully offline from local storage, and catches up
 * when it can. Players are signed in anonymously on first launch; linking an
 * email (magic link) or Google later keeps the same account and progress.
 */
import type { Move } from '@ferrytale/engine';
import type { SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { mergeProgress, progressData, useProgress } from '../state/progress';
import { useSettings } from '../state/settings';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const cloudEnabled = !!(URL && ANON) && !new URLSearchParams(location.search).has('offline');
let client: Promise<SupabaseClient | null> | null = null;
/** The Supabase client, loaded on first use so it stays off the game's critical path. */
export function sb(): Promise<SupabaseClient | null> {
  if (!cloudEnabled) return Promise.resolve(null);
  client ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(URL!, ANON!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ferrytale.auth' } }),
  );
  return client;
}

export interface Profile {
  display_name: string;
  friend_code: string;
  streak_current: number;
  streak_best: number;
  freezes_available: number;
  last_daily_day: string | null;
  is_anonymous: boolean;
}

interface CloudState {
  status: 'offline' | 'connecting' | 'online' | 'error';
  profile: Profile | null;
  email: string | null;
  lastSync: number;
  error: string | null;
}

export const useCloud = create<CloudState>(() => ({ status: cloudEnabled ? 'connecting' : 'offline', profile: null, email: null, lastSync: 0, error: null }));

const SETTINGS_KEYS = ['musicVolume', 'sfxVolume', 'haptics', 'quality', 'liteMode', 'reducedMotion', 'showWeights', 'showRuleReminders', 'leftHanded', 'defaultMode', 'language'] as const;
const settingsData = () => Object.fromEntries(SETTINGS_KEYS.map((k) => [k, useSettings.getState()[k]]));

async function uid(): Promise<string | null> {
  const supabase = await sb();
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.user.id ?? null;
}

export async function refreshProfile(): Promise<Profile | null> {
  const supabase = await sb();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('my_profile');
  if (error) return null;
  const profile = (data as Profile[])[0] ?? null;
  const { data: u } = await supabase.auth.getUser();
  useCloud.setState({ profile, email: u.user?.email ?? null });
  if (profile) useProgress.getState().setStreak({ current: profile.streak_current, best: profile.streak_best, freezes: profile.freezes_available, lastDay: profile.last_daily_day });
  return profile;
}

/** Pull the cloud save, merge with this device (never losing progress), push the result. */
export async function syncNow(): Promise<void> {
  const supabase = await sb();
  if (!supabase) return;
  const id = await uid();
  if (!id) return;
  const { data, error } = await supabase.from('save_data').select('data, settings').eq('user_id', id).maybeSingle();
  if (error) throw error;
  const cloud = (data?.data ?? {}) as Parameters<typeof mergeProgress>[1];
  const merged = mergeProgress(progressData(), cloud);
  useProgress.getState().hydrate(merged);
  // settings: the cloud copy wins on a fresh device, this device wins afterwards
  const fresh = !localStorage.getItem('ferrytale.synced');
  if (fresh && data?.settings && Object.keys(data.settings).length) useSettings.getState().set(data.settings);
  const { error: up } = await supabase.from('save_data').update({ data: progressData(), settings: settingsData() }).eq('user_id', id);
  if (up) throw up;
  localStorage.setItem('ferrytale.synced', '1');
  pushedRev = useProgress.getState().rev;
  useCloud.setState({ lastSync: Date.now(), status: 'online', error: null });
}

let pushedRev = -1;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
function schedulePush() {
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => {
    if (useProgress.getState().rev !== pushedRev || settingsDirty) {
      settingsDirty = false;
      syncNow().catch((e) => useCloud.setState({ status: 'error', error: String(e.message ?? e) }));
    }
  }, 4000);
}
let settingsDirty = false;

/** Start the online layer: anonymous sign-in, first sync, background sync on change. */
export async function initCloud(): Promise<void> {
  const supabase = await sb();
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
    }
    await refreshProfile();
    await syncNow();
    flushEvents();
  } catch (e) {
    useCloud.setState({ status: 'error', error: e instanceof Error ? e.message : String(e) });
  }
  useProgress.subscribe(schedulePush);
  useSettings.subscribe(() => {
    settingsDirty = true;
    schedulePush();
  });
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_IN' || event === 'USER_UPDATED') refreshProfile().then(() => syncNow()).catch(() => {});
  });
  addEventListener('online', () => syncNow().catch(() => {}));
  addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushEvents();
  });
}

// ---------------------------------------------------------------- account

/** Link an email to the (anonymous) account with a magic link. Progress stays. */
export async function linkEmail(email: string): Promise<void> {
  const supabase = await sb();
  if (!supabase) throw new Error('Online features are off.');
  const { data } = await supabase.auth.getUser();
  const redirect = location.origin + location.pathname;
  if (data.user?.is_anonymous) {
    const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: redirect });
    if (error) throw error;
  } else {
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: false } });
    if (error) throw error;
  }
}

/** Sign in on another device with an email already linked to an account. */
export async function signInEmail(email: string): Promise<void> {
  const supabase = await sb();
  if (!supabase) throw new Error('Online features are off.');
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname, shouldCreateUser: false } });
  if (error) throw error;
}

export const googleEnabled = import.meta.env.VITE_GOOGLE_SIGN_IN === 'true';
export async function linkGoogle(): Promise<void> {
  const supabase = await sb();
  if (!supabase) throw new Error('Online features are off.');
  const { error } = await supabase.auth.linkIdentity({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const supabase = await sb();
  if (!supabase) return;
  await supabase.auth.signOut();
  localStorage.removeItem('ferrytale.synced');
  await supabase.auth.signInAnonymously();
  await refreshProfile();
}

export async function rename(name: string): Promise<string> {
  const supabase = await sb();
  if (!supabase) throw new Error('Online features are off.');
  const { data, error } = await supabase.rpc('set_display_name', { new_name: name });
  if (error) throw new Error(error.message);
  await refreshProfile();
  return data as string;
}

export async function addFriend(code: string): Promise<string> {
  const supabase = await sb();
  if (!supabase) throw new Error('Online features are off.');
  const { data, error } = await supabase.rpc('add_friend', { code });
  if (error) throw new Error(error.message);
  useProgress.getState().bump((s) => ({ friendsAdded: s.friendsAdded + 1 }));
  return data as string;
}

export async function myFriends(): Promise<{ display_name: string; friend_code: string; streak_current: number }[]> {
  const supabase = await sb();
  if (!supabase) return [];
  const { data } = await supabase.rpc('my_friends');
  return (data ?? []) as { display_name: string; friend_code: string; streak_current: number }[];
}

/** "Delete my data": the account, scores, daily results, friends and events, then local data. */
export async function deleteMyData(): Promise<void> {
  const supabase = await sb();
  if (supabase && (await uid())) {
    const { error } = await supabase.rpc('delete_my_data');
    if (error) throw new Error(error.message);
    await supabase.auth.signOut({ scope: 'local' });
  }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    await (await reg?.pushManager.getSubscription())?.unsubscribe();
  } catch {
    /* no push on this device */
  }
  for (const k of Object.keys(localStorage)) if (k.startsWith('ferrytale')) localStorage.removeItem(k);
  for (const k of Object.keys(sessionStorage)) if (k.startsWith('ferrytale')) sessionStorage.removeItem(k);
  location.reload();
}

// ---------------------------------------------------------------- scores

async function invoke<T>(fn: string, body: object): Promise<T> {
  const supabase = await sb();
  if (!supabase) throw new Error('offline');
  const { data, error } = await supabase.functions.invoke(fn, { body: body as Record<string, unknown> });
  if (error) {
    let msg = error.message;
    try {
      msg = (await (error as { context?: Response }).context?.json())?.error ?? msg;
    } catch {
      /* keep message */
    }
    throw new Error(msg);
  }
  return data as T;
}

export interface ScoreSubmission {
  levelId: string;
  mode: 'chill' | 'classic' | 'expert';
  moves: Move[];
  timeMs: number;
  hints: number;
  undos: number;
}

const QUEUE_KEY = 'ferrytale.pendingScores';
const queue = (): ScoreSubmission[] => JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');

/** Submit a win; queued and retried later when offline. */
export async function submitScore(s: ScoreSubmission): Promise<{ stars: number; score: number } | null> {
  const supabase = await sb();
  if (!supabase) return null;
  try {
    return await invoke<{ stars: number; score: number }>('submit-score', s);
  } catch (e) {
    if (!navigator.onLine || String(e).includes('Failed to fetch')) {
      localStorage.setItem(QUEUE_KEY, JSON.stringify([...queue(), s].slice(-30)));
    }
    return null;
  }
}

export async function flushScores(): Promise<void> {
  const supabase = await sb();
  const q = queue();
  if (!q.length || !supabase) return;
  localStorage.removeItem(QUEUE_KEY);
  for (const s of q) await submitScore(s);
}

export interface DailySubmission {
  day: string;
  moves: Move[];
  timeMs: number;
  hints: number;
  failures: number;
  grid: string;
}
export interface DailyResponse {
  counted: boolean;
  par: number;
  moves: number;
  streak: number;
  streakBest: number;
  usedFreeze: boolean;
  freezes: number;
}
export async function submitDaily(s: DailySubmission): Promise<DailyResponse | null> {
  const supabase = await sb();
  if (!supabase) return null;
  const res = await invoke<DailyResponse>('submit-daily', s);
  useProgress.getState().setStreak({ current: res.streak, best: res.streakBest, freezes: res.freezes, lastDay: s.day });
  refreshProfile().catch(() => {});
  return res;
}

// ---------------------------------------------------------------- leaderboards

export interface LevelRow {
  rank: number;
  display_name: string;
  moves: number;
  time_ms: number;
  is_me: boolean;
}
export interface GlobalRow {
  rank: number;
  display_name: string;
  total: number;
  levels: number;
  is_me: boolean;
}
export interface DailyRow {
  rank: number;
  display_name: string;
  moves: number;
  par: number;
  time_ms: number;
  failures: number;
  hints: number;
  is_me: boolean;
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T[]> {
  const supabase = await sb();
  if (!supabase) return [];
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}
export const levelBoard = (level: string, sort: 'moves' | 'time', friends: boolean) => rpc<LevelRow>('level_leaderboard', { p_level: level, p_sort: sort, p_friends: friends });
export const globalBoard = (friends: boolean) => rpc<GlobalRow>('global_leaderboard', { p_friends: friends });
export const dailyBoard = (day: string, friends: boolean) => rpc<DailyRow>('daily_leaderboard', { p_day: day, p_friends: friends });

// ---------------------------------------------------------------- analytics

export type EventName = 'level_start' | 'level_win' | 'level_fail' | 'hint_used' | 'quit_point' | 'daily_win' | 'run_end' | 'client_error' | 'web_vitals';
const EVENTS_KEY = 'ferrytale.events';
let events: { name: EventName; level_id?: string; props?: Record<string, unknown> }[] = JSON.parse(localStorage.getItem(EVENTS_KEY) ?? '[]');

/** Record a gameplay event (no personal data). Batched; sent in the background. */
export function track(name: EventName, levelId?: string, props: Record<string, unknown> = {}): void {
  if (!cloudEnabled) return;
  events.push({ name, level_id: levelId, props });
  if (events.length > 200) events = events.slice(-200);
  localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  if (events.length >= 20) flushEvents();
}

export async function flushEvents(): Promise<void> {
  const supabase = await sb();
  if (!supabase || !events.length || !navigator.onLine) return;
  const batch = events.splice(0, 50);
  localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
  supabase.rpc('log_events', { batch }).then(({ error }) => {
    if (error) {
      events = [...batch, ...events].slice(-200);
      localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
    }
  });
}
