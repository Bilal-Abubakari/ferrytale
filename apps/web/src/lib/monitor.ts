/**
 * Crash and speed reporting, with no SDK and no personal data.
 *
 * - Uncaught errors, unhandled rejections and React render errors are sent to
 *   a Sentry-compatible endpoint when VITE_SENTRY_DSN is set (Sentry,
 *   GlitchTip, …; one small fetch per error), and always as an anonymous
 *   `client_error` event in our own analytics.
 * - Core Web Vitals (LCP, CLS, INP, TTFB) are sent once per page load as a
 *   `web_vitals` event.
 * URLs are stripped of query strings and fragments; no user id, email or
 * device fingerprint is attached. At most 10 distinct errors per session.
 */
const DSN = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const RELEASE = (import.meta.env.VITE_RELEASE as string | undefined) ?? 'dev';
const MAX_REPORTS = 10;

const seen = new Set<string>();
let analytics: ((name: 'client_error' | 'web_vitals', props: Record<string, unknown>) => void) | null = null;
const queued: [name: 'client_error' | 'web_vitals', props: Record<string, unknown>][] = [];

const clean = (s: string) => s.replace(/[?#][^\s)'"]*/g, '');

interface Parsed {
  type: string;
  message: string;
  stack: string;
}

function parse(err: unknown): Parsed {
  if (err instanceof Error) return { type: err.name || 'Error', message: clean(err.message).slice(0, 300), stack: clean(err.stack ?? '').slice(0, 1500) };
  return { type: 'NonError', message: clean(String(err)).slice(0, 300), stack: '' };
}

/** Chromium ("at fn (url:1:2)") and WebKit/Gecko ("fn@url:1:2") frames, oldest first as Sentry expects. */
function frames(stack: string) {
  const out: { function?: string; filename: string; lineno: number; colno: number; in_app: boolean }[] = [];
  for (const line of stack.split('\n')) {
    const m = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/.exec(line) ?? /^(.*?)@(.+?):(\d+):(\d+)$/.exec(line);
    if (m) out.push({ function: m[1] || undefined, filename: m[2]!, lineno: Number(m[3]), colno: Number(m[4]), in_app: m[2]!.includes(location.host) });
  }
  return out.reverse();
}

function sendToSentry(p: Parsed, extra: Record<string, unknown>): void {
  if (!DSN) return;
  try {
    const u = new URL(DSN);
    const key = u.username;
    const project = u.pathname.replace(/^\//, '');
    const url = `${u.protocol}//${u.host}/api/${project}/envelope/?sentry_key=${key}&sentry_version=7&sentry_client=ferrytale%2F1`;
    const id = crypto.randomUUID().replace(/-/g, '');
    const event = {
      event_id: id,
      timestamp: Date.now() / 1000,
      platform: 'javascript',
      level: 'error',
      release: RELEASE,
      environment: import.meta.env.MODE,
      request: { url: clean(location.href), headers: { 'User-Agent': navigator.userAgent } },
      exception: { values: [{ type: p.type, value: p.message, stacktrace: p.stack ? { frames: frames(p.stack) } : undefined }] },
      tags: { lang: document.documentElement.lang, standalone: String(matchMedia('(display-mode: standalone)').matches) },
      extra,
    };
    const body = `${JSON.stringify({ event_id: id, sent_at: new Date().toISOString() })}\n${JSON.stringify({ type: 'event' })}\n${JSON.stringify(event)}`;
    void fetch(url, { method: 'POST', body, keepalive: true, credentials: 'omit', mode: 'no-cors' }).catch(() => {});
  } catch {
    // a bad DSN must never break the game
  }
}

function emit(name: 'client_error' | 'web_vitals', props: Record<string, unknown>) {
  if (analytics) analytics(name, props);
  else if (queued.length < 20) queued.push([name, props]);
}

export function report(err: unknown, extra: Record<string, unknown> = {}): void {
  const p = parse(err);
  const key = `${p.type}:${p.message}`;
  if (seen.has(key) || seen.size >= MAX_REPORTS) return;
  seen.add(key);
  sendToSentry(p, extra);
  emit('client_error', { type: p.type, message: p.message, frame: p.stack.split('\n').find((l) => /:\d+:\d+/.test(l))?.trim().slice(0, 200), release: RELEASE, ...extra });
}

/** Connects reports to the analytics queue once the online layer has loaded. */
export function connectAnalytics(fn: (name: 'client_error' | 'web_vitals', props: Record<string, unknown>) => void): void {
  analytics = fn;
  for (const [n, p] of queued.splice(0)) fn(n, p);
}

function observe(type: string, cb: (entries: PerformanceEntryList) => void, opts: Record<string, unknown> = {}) {
  try {
    new PerformanceObserver((l) => cb(l.getEntries())).observe({ type, buffered: true, ...opts } as PerformanceObserverInit);
  } catch {
    // unsupported entry type (e.g. INP on WebKit)
  }
}

function watchVitals(): void {
  const v: Record<string, number> = {};
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (nav) v.ttfb = Math.round(nav.responseStart);
  observe('largest-contentful-paint', (es) => (v.lcp = Math.round(es.at(-1)!.startTime)));
  let cls = 0;
  observe('layout-shift', (es) => {
    for (const e of es as (PerformanceEntry & { value: number; hadRecentInput: boolean })[]) if (!e.hadRecentInput) cls += e.value;
    v.cls = Math.round(cls * 1000) / 1000;
  });
  observe(
    'event',
    (es) => {
      for (const e of es) v.inp = Math.max(v.inp ?? 0, Math.round(e.duration));
    },
    { durationThreshold: 40 },
  );
  let sent = false;
  const flush = () => {
    if (sent || !Object.keys(v).length) return;
    sent = true;
    emit('web_vitals', { ...v, release: RELEASE, standalone: matchMedia('(display-mode: standalone)').matches });
  };
  addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  addEventListener('pagehide', flush);
}

export function initMonitoring(): void {
  window.__ferrytaleReport = (error, info) => report(error, { where: 'react', component: String((info as { componentStack?: string } | undefined)?.componentStack ?? '').trim().split('\n')[0]?.slice(0, 120) });
  addEventListener('error', (e) => {
    // resource load errors have no `error`; only report script errors
    if (e.error || e.message) report(e.error ?? e.message, { where: 'window' });
  });
  addEventListener('unhandledrejection', (e) => report(e.reason, { where: 'promise' }));
  watchVitals();
}
