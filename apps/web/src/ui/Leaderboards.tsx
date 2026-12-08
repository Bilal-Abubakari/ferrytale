import { levels } from '@ferrytale/levels';
import { useEffect, useState } from 'react';
import { cloudEnabled, globalBoard, levelBoard, useCloud, type GlobalRow, type LevelRow } from '../meta/cloud';
import { utcDay } from '@ferrytale/engine';
import { useProgress } from '../state/progress';
import { BoardTable, DailyBoard } from './Daily';
import { fmtTime, OfflineNote, Sheet, Tabs } from './Sheet';
import { levelText, useT } from '../i18n/i18n';

type Board = 'global' | 'daily' | 'level';

export function Leaderboards({ onBack, initialLevel }: { onBack(): void; initialLevel?: string }) {
  const [board, setBoard] = useState<Board>(initialLevel ? 'level' : 'global');
  const [who, setWho] = useState<'all' | 'friends'>('all');
  const [sort, setSort] = useState<'moves' | 'time'>('moves');
  const solved = useProgress((s) => s.levels);
  const solvedLevels = levels.filter((l) => solved[l.id]);
  const [levelId, setLevelId] = useState(initialLevel ?? solvedLevels[solvedLevels.length - 1]?.id ?? levels[0]!.id);
  const [rows, setRows] = useState<(GlobalRow | LevelRow)[] | null>(null);
  const [err, setErr] = useState('');
  const status = useCloud((s) => s.status);
  const t = useT();

  useEffect(() => {
    if (!cloudEnabled || board === 'daily') return;
    setRows(null);
    setErr('');
    const q = board === 'global' ? globalBoard(who === 'friends') : levelBoard(levelId, sort, who === 'friends');
    q.then(setRows).catch((e) => setErr(String(e.message ?? e)));
  }, [board, who, sort, levelId, status]);

  return (
    <Sheet title={`🏆 ${t('board.title')}`} label={t('board.title')} onBack={onBack}>
      <Tabs tabs={[['global', t('board.global')], ['daily', t('board.daily')], ['level', t('board.level')]]} value={board} onChange={setBoard} />
      {!cloudEnabled ? (
        <OfflineNote />
      ) : board === 'daily' ? (
        <DailyBoard day={utcDay()} />
      ) : (
        <>
          <Tabs tabs={[['all', t('board.everyone')], ['friends', t('board.friends')]]} value={who} onChange={setWho} />
          {board === 'level' && (
            <div className="mb-3 flex gap-2">
              <label className="sr-only" htmlFor="lb-level">
                {t('board.levelSelect')}
              </label>
              <select id="lb-level" className="min-h-11 flex-1 rounded-full bg-ink/8 px-3 font-semibold" value={levelId} onChange={(e) => setLevelId(e.target.value)}>
                {levels.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.world}-{l.index} {levelText(l, 'title')}
                    {solved[l.id] ? '' : ` ${t('board.notSolved')}`}
                  </option>
                ))}
              </select>
              <Tabs tabs={[['moves', t('board.fewest')], ['time', t('board.fastest')]]} value={sort} onChange={setSort} />
            </div>
          )}
          <BoardTable
            empty={err || (rows === null ? t('common.loading') : who === 'friends' ? t('board.addFriends') : t('board.empty'))}
            headers={board === 'global' ? [t('board.levels'), t('board.score')] : [t('board.moves'), t('board.time')]}
            rows={(rows ?? []).map((r) =>
              'total' in r
                ? { rank: r.rank, name: r.display_name, me: r.is_me, cells: [String(r.levels), r.total.toLocaleString()] }
                : { rank: r.rank, name: r.display_name, me: r.is_me, cells: [String(r.moves), fmtTime(r.time_ms)] },
            )}
          />
          <p className="mt-3 text-center text-xs text-ink-soft">{t('board.fair')}</p>
        </>
      )}
    </Sheet>
  );
}
