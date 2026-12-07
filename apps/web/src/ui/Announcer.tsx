import { useEffect, useRef, useState } from 'react';
import { currentState, useSession } from '../state/session';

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
        if (s.phase === 'planning' && added) msg = `${name(added)} boarded. Boat: ${s.crew.length} of ${seats} seats.`;
        else if (s.phase === 'planning' && removed && p.phase === 'planning') msg = `${name(removed)} stepped off. Boat: ${s.crew.length} of ${seats} seats.`;
        else if (s.phase !== p.phase) {
          const st = currentState(s);
          if (s.phase === 'crossing') msg = `Rowing to the ${s.crossing?.to === 'right' ? 'far' : 'near'} bank.`;
          else if (s.phase === 'planning' && p.phase === 'arriving') msg = `Arrived. Move ${st.moves}.`;
          else if (s.phase === 'failed') msg = `Oh no. ${s.failures?.[0]?.message ?? ''} Retry or undo.`;
          else if (s.phase === 'won') msg = `Everyone made it across in ${st.moves} moves!`;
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
