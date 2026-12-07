import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { currentState, useBoatInfo, useSession } from '../state/session';
import { Character } from './characters/Character';
import { direct } from './director';

/** Runs the director each frame (after the boat) and renders every character. */
export function Characters() {
  const level = useSession((s) => s.level)!;
  const phase = useSession((s) => s.phase);
  const hint = useSession((s) => s.hint);
  const crew = useSession((s) => s.crew);
  const history = useSession((s) => s.history);
  const info = useBoatInfo();

  const chill = useSession((s) => s.mode === 'chill' && !s.run);
  const worried = useMemo(() => {
    const set = new Set<string>();
    // only Chill previews trouble; Classic and Expert let you find out
    if (chill && phase === 'planning' && info?.preview?.kind === 'failed') {
      for (const f of info.preview.failures) for (const id of f.involved) if (!crew.includes(id) || f.code === 'overweight') set.add(id);
    }
    return set;
  }, [chill, phase, info?.preview, crew]);
  const worriedRef = useRef(worried);
  worriedRef.current = worried;

  useFrame(({ clock }) => direct(clock.elapsedTime, worriedRef.current));

  const state = history.length ? currentState({ history }) : null;
  return (
    <>
      {level.entities.map((e, i) => {
        const hinted = phase === 'planning' && !!hint && hint.passengers.includes(e.id) && !crew.includes(e.id) && state?.positions[e.id] === hint.from;
        return (
          <Character
            key={`${level.id}:${e.id}`}
            entity={e}
            index={i}
            hinted={hinted}
          />
        );
      })}
    </>
  );
}
