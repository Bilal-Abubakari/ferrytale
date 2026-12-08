/**
 * Tiny i18n: English is the typed source dictionary (en.ts); other locales are
 * loaded on demand and fall back to English key by key. Messages support
 * {vars} and ICU-style plurals: "{n, plural, one {# star} other {# stars}}".
 * Level text (titles, intros, failure messages) is translated per level id.
 */
import { create } from 'zustand';
import { en, type MessageKey } from './en';

export type Locale = 'en' | 'fr' | 'es';
export const LOCALES: [Locale, string][] = [
  ['en', 'English'],
  ['fr', 'Français'],
  ['es', 'Español'],
];

export interface LevelText {
  title?: string;
  intro?: string;
  /** Failure messages by constraint index. */
  messages?: Record<string, string>;
  /** Tutorial coach lines, in order. */
  coach?: string[];
  /** Island/place names by location id. */
  places?: Record<string, string>;
}
export interface LocalePack {
  messages: Partial<Record<MessageKey, string>> & Record<string, string>;
  levels: Record<string, LevelText>;
  worlds: Record<string, { name: string; biome: string; mechanic: string }>;
  /** Generated-puzzle text (titles and rule messages), keyed by the English text. */
  generated: Record<string, string>;
}

const loaders: Record<Exclude<Locale, 'en'>, () => Promise<LocalePack>> = {
  fr: () => import('./fr').then((m) => m.pack),
  es: () => import('./es').then((m) => m.pack),
};

interface I18nState {
  locale: Locale;
  pack: LocalePack | null;
}

export const useI18n = create<I18nState>(() => ({ locale: 'en', pack: null }));

export function detectLocale(): Locale {
  for (const l of navigator.languages ?? [navigator.language]) {
    const base = l.slice(0, 2).toLowerCase();
    if (base === 'fr' || base === 'es' || base === 'en') return base;
  }
  return 'en';
}

export async function setLocale(locale: Locale): Promise<void> {
  const pack = locale === 'en' ? null : await loaders[locale]();
  document.documentElement.lang = locale;
  useI18n.setState({ locale, pack });
}

const pluralRe = /\{(\w+), plural, ((?:\w+ \{[^{}]*\}\s*)+)\}/g;

export function format(template: string, vars: Record<string, string | number> = {}, locale: Locale = useI18n.getState().locale): string {
  const rules = new Intl.PluralRules(locale);
  const out = template.replace(pluralRe, (_, name: string, body: string) => {
    const n = Number(vars[name] ?? 0);
    const forms: Record<string, string> = {};
    for (const m of body.matchAll(/(\w+) \{([^{}]*)\}/g)) forms[m[1]!] = m[2]!;
    const form = forms[`=${n}`] ?? forms[rules.select(n)] ?? forms.other ?? '';
    return form.replace(/#/g, n.toLocaleString(locale));
  });
  return out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Translate a UI message. Works outside React (reads the current locale). */
export function t(key: MessageKey, vars?: Record<string, string | number>): string {
  const pack = useI18n.getState().pack;
  return format(pack?.messages[key] ?? en[key], vars);
}

/** React hook: re-renders on language change and returns t. */
export function useT(): typeof t {
  useI18n((s) => s.locale);
  return t;
}

/** Translated level field, falling back to the level's own English text. */
export function levelText(level: { id: string; title: string; intro?: unknown }, field: 'title' | 'intro'): string {
  const pack = useI18n.getState().pack;
  const daily = field === 'title' && /^Daily #(\d+)$/.exec(level.title);
  if (daily) return t('daily.number', { n: daily[1]! });
  const tr = pack?.levels[level.id]?.[field];
  if (tr) return tr;
  if (field === 'title' && pack?.generated[level.title]) return pack.generated[level.title]!;
  const v = level[field];
  return typeof v === 'string' ? v : '';
}

/** Translated failure message for a constraint (or generated rule), falling back to English. */
export function failureText(levelId: string, constraintIndex: number | undefined, english: string): string {
  const pack = useI18n.getState().pack;
  if (!pack) return english;
  if (constraintIndex !== undefined) {
    const m = pack.levels[levelId]?.messages?.[String(constraintIndex)];
    if (m) return m;
  }
  return pack.generated[english] ?? english;
}

export const coachText = (levelId: string, i: number, english: string): string => useI18n.getState().pack?.levels[levelId]?.coach?.[i] ?? english;

export const placeText = (levelId: string, loc: string, english: string): string => useI18n.getState().pack?.levels[levelId]?.places?.[loc] ?? english;

export const worldText = (w: { world: number; name: string; biome: string; mechanic: string }, field: 'name' | 'biome' | 'mechanic'): string =>
  useI18n.getState().pack?.worlds[String(w.world)]?.[field] ?? w[field];

/** Translate a dynamic key (achievements, cosmetics), falling back to the given English. */
export function tr(key: string, english: string, vars?: Record<string, string | number>): string {
  const pack = useI18n.getState().pack;
  return format((pack?.messages as Record<string, string> | undefined)?.[key] ?? english, vars);
}
