import { t, useT } from '../i18n/i18n';
import { disableReminder, enableReminder, hourLabel, pushSupport, useReminder } from '../meta/push';

/** "Remind me every day at …" with an hour picker. */
export function ReminderControl({ compact = false }: { compact?: boolean }) {
  const { hour, busy, error } = useReminder();
  const support = pushSupport();
  useT();
  if (support === 'offline' || support === 'unsupported') return null;
  return (
    <div className={`rounded-2xl bg-water/10 p-3 text-left ${compact ? 'text-sm' : ''}`}>
      <div className="flex items-center gap-2">
        <span className="text-xl" aria-hidden>
          🔔
        </span>
        <label htmlFor="remind-hour" className="flex-1 font-semibold">
          {hour === null ? t('remind.label') : t('remind.on')}
        </label>
        <select
          id="remind-hour"
          className="min-h-11 rounded-full bg-paper px-3 font-semibold"
          value={hour ?? 18}
          disabled={busy}
          onChange={(e) => hour !== null && enableReminder(Number(e.target.value))}
        >
          {Array.from({ length: 24 }, (_, h) => (
            <option key={h} value={h}>
              {hourLabel(h)}
            </option>
          ))}
        </select>
        <button
          role="switch"
          aria-checked={hour !== null}
          aria-label={t('remind.label')}
          disabled={busy}
          onClick={() => {
            if (hour !== null) disableReminder();
            else enableReminder(Number((document.getElementById('remind-hour') as HTMLSelectElement | null)?.value ?? 18));
          }}
          className={`relative h-8 w-14 shrink-0 rounded-full transition-colors ${hour !== null ? 'bg-leaf' : 'bg-ink/20'}`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${hour !== null ? 'left-7' : 'left-1'}`} />
        </button>
      </div>
      {support === 'needs-install' && hour === null && <p className="mt-1 text-xs text-ink-soft">{t('remind.needsInstall')}</p>}
      {support === 'blocked' && <p className="mt-1 text-xs text-ink-soft">{t('remind.blocked')}</p>}
      {error && (
        <p className="mt-1 text-xs" role="status">
          {error}
        </p>
      )}
    </div>
  );
}
