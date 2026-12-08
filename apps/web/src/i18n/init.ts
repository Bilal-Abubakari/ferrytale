/** Picks the UI language at startup and follows later changes (settings or cloud sync). */
import { useSettings } from '../state/settings';
import { detectLocale, LOCALES, setLocale, useI18n, type Locale } from './i18n';

const isLocale = (v: unknown): v is Locale => LOCALES.some(([id]) => id === v);

export async function initLocale(override?: string | null): Promise<void> {
  if (isLocale(override)) useSettings.getState().set({ language: override });
  const chosen = useSettings.getState().language;
  await setLocale(isLocale(chosen) ? chosen : detectLocale()).catch(() => setLocale('en'));
  useSettings.subscribe((s) => {
    const want = isLocale(s.language) ? s.language : detectLocale();
    if (want !== useI18n.getState().locale) void setLocale(want);
  });
}
