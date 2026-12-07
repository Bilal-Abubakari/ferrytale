/**
 * Feature flags and tuning from the remote_config table, with built-in
 * defaults so the game behaves the same offline. The last fetched values are
 * cached for the next launch.
 */
import { create } from 'zustand';
import { sb } from './cloud';

export const CONFIG_DEFAULTS = {
  /** Free hints refilled at 00:00 UTC. */
  hints_per_day: 3,
  daily_enabled: true,
  leaderboards_enabled: true,
  /** Short message shown on the title screen, or null. */
  event_banner: null as string | null,
};
export type RemoteConfig = typeof CONFIG_DEFAULTS;

const KEY = 'ferrytale.remoteConfig';
const cached = (): Partial<RemoteConfig> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
};

export const useRemoteConfig = create<RemoteConfig>(() => ({ ...CONFIG_DEFAULTS, ...cached() }));

export async function loadRemoteConfig(): Promise<void> {
  const supabase = await sb();
  if (!supabase) return;
  const { data, error } = await supabase.from('remote_config').select('key, value');
  if (error || !data) return;
  const next: Record<string, unknown> = {};
  for (const row of data as { key: string; value: unknown }[]) {
    if (row.key in CONFIG_DEFAULTS) {
      const def = CONFIG_DEFAULTS[row.key as keyof RemoteConfig];
      if (def === null || typeof row.value === typeof def || row.value === null) next[row.key] = row.value;
    }
  }
  localStorage.setItem(KEY, JSON.stringify(next));
  useRemoteConfig.setState(next as Partial<RemoteConfig>);
}
