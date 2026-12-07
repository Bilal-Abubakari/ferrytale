import { levels } from '@ferrytale/levels';
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { audio } from '../audio/audio';
import { useProgress, type Mode } from '../state/progress';
import { useSession } from '../state/session';
import { useSettings } from '../state/settings';
import { Announcer } from './Announcer';
import { HUD } from './HUD';
import { LevelSelect } from './LevelSelect';
import { startTimeAttack } from './TimeAttack';
import { TitleScreen } from './TitleScreen';
import { WorldLabels } from './WorldLabels';

const GameScene = lazy(() => import('../scene/GameScene'));

export type Screen = 'title' | 'levels' | 'play';

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const reduced = useSettings((s) => s.reducedMotion);
  const level = useSession((s) => s.level);

  // A level is always loaded so the menu has a living backdrop.
  useEffect(() => {
    // dev deep link: /?dev=1&play=w3-01[&mode=classic]
    const q = new URLSearchParams(location.search);
    const direct = q.has('dev') ? q.get('play') : null;
    if (direct && levels.some((l) => l.id === direct)) {
      useSession.getState().start(direct, { mode: (q.get('mode') as 'chill' | 'classic' | 'expert' | null) ?? undefined });
      setScreen('play');
      return;
    }
    if (!useSession.getState().level) {
      const done = useProgress.getState().levels;
      const next = levels.find((l) => !done[l.id]) ?? levels[0]!;
      useSession.getState().start(next.id, { mode: useSettings.getState().defaultMode });
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }, [reduced]);

  const play = (id: string, mode?: Mode) => {
    audio.unlock();
    audio.startMusic();
    useSession.getState().start(id, { mode: mode ?? useSession.getState().mode });
    setScreen('play');
  };
  const run = () => {
    audio.unlock();
    audio.startMusic();
    if (startTimeAttack()) setScreen('play');
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div className="absolute inset-0">
        <Suspense fallback={<div className="h-full w-full bg-gradient-to-b from-sky to-cream" />}>
          {level && <GameScene mode={screen === 'play' ? 'play' : 'menu'} />}
        </Suspense>
      </div>
      {screen === 'play' && <WorldLabels />}
      <AnimatePresence mode="wait">
        {screen === 'title' && (
          <TitleScreen
            key="title"
            onPlay={() => {
              audio.unlock();
              audio.startMusic();
              audio.play('tap');
              setScreen('levels');
            }}
          />
        )}
        {screen === 'levels' && <LevelSelect key="levels" onPick={play} onRun={run} onBack={() => setScreen('title')} />}
        {screen === 'play' && <HUD
            key="hud"
            onExit={() => {
              // leaving a run or a timed level: keep the level as a calm backdrop
              const s = useSession.getState();
              if (s.level && (s.run || s.limitSec !== null)) s.start(s.level.id, { mode: 'chill', run: null });
              setScreen('levels');
            }}
            onPlay={play}
          />}
      </AnimatePresence>
      <Announcer />
    </div>
  );
}
