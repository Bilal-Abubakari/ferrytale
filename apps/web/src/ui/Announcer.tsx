import { useEffect, useRef, useState } from 'react';
import { currentState, placeName, useSession } from '../state/session';
import { t } from '../i18n/i18n';
import { failureMessage } from './failures';

/** Screen-reader narration of state changes ("Goat boarded. Boat: 1 of 2 seats."). */
export function Announcer() {
  const [text, setText] = useState('');
  const prev = useRef({ crew: [] as string[], phase: '', moves: 0 });
  useEffect(
    () =>
      useSession.subscribe((s) => {
        const p = prev.current;
        const level = s.level;
        if (!level || s.history.length === 0) return;
        const name = (id: string) => level.entities.find((e) => e.id === id)?.name ?? level.entities.find((e) => e.id === id)?.kind ?? id;
        const seats = level.boats[0]!.seats;
        let msg = '';
        const added = s.crew.find((c) => !p.crew.includes(c));
        const removed = p.crew.find((c) => !s.crew.includes(c));
        if (s.phase === 'planning' && added) msg = t('sr.boarded', { who: name(added), n: s.crew.length, seats });
        else if (s.phase === 'planning' && removed && p.phase === 'planning') msg = t('sr.off', { who: name(removed), n: s.crew.length, seats });
        else if (s.phase !== p.phase) {
          const st = currentState(s);
          if (s.phase === 'crossing') msg = t('sr.rowing', { place: placeName(level, s.crossing?.to ?? 'right') });
          else if (s.phase === 'planning' && p.phase === 'arriving') msg = t('sr.arrived', { n: st.moves });
          else if (s.phase === 'failed') msg = t('sr.failed', { why: s.failures?.[0] ? failureMessage(level, s.failures[0]) : '' });
          else if (s.phase === 'won') msg = t('sr.won', { n: st.moves });
        }
        p.crew = s.crew;
        p.phase = s.phase;
        if (msg) setText(msg);
      }),
    [],
  );
  return (
    <div className="sr-only" aria-live="polite" role="status">
      {text}
    </div>
  );
}
