/** Localised text for engine failures and invalid moves. */
import type { Failure, InvalidReason } from '@ferrytale/engine';
import { failureText, t } from '../i18n/i18n';
import type { Level } from '../state/session';

const who = (level: Level, ids: string[]) =>
  ids.map((id) => (level.entities.find((e) => e.id === id) as { emoji?: string } | undefined)?.emoji ?? id).join(' ');

export function failureMessage(level: Level, f: Failure): string {
  if (f.code === 'overweight') {
    const kg = f.message.match(/(\d+)\s*kg/)?.[1] ?? '?';
    return t('fail.overweight', { kg });
  }
  if (f.effect === 'timeout') return t('fail.timeout');
  const c = f.constraintIndex !== undefined ? level.constraints[f.constraintIndex] : undefined;
  const authored = (c as { message?: string } | undefined)?.message ?? (f.code === 'timeBudget' ? level.constraints.find((x) => x.type === 'timeBudget')?.message : undefined);
  if (authored) return failureText(level.id, f.constraintIndex ?? level.constraints.findIndex((x) => x.type === 'timeBudget'), authored);
  switch (f.code) {
    case 'timeBudget':
      return t('fail.timeBudget');
    case 'outnumber':
      return t('fail.outnumber', { who: who(level, f.involved) });
    case 'unattendedPair':
      return t('fail.unattendedPair', { who: who(level, f.involved) });
    case 'guardianRequired':
      return t('fail.guardianRequired', { who: who(level, f.involved) });
    case 'jealousCouples':
      return t('fail.jealousCouples', { who: who(level, f.involved) });
    default:
      return f.message;
  }
}

export const invalidText = (reason: InvalidReason): string => t(`invalid.${reason}` as 'invalid.gameOver');
