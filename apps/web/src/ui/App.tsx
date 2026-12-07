import { levels } from '@ferrytale/levels';
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { audio } from '../audio/audio';
import { useProgress } from '../state/progress';
import { useSession } from '../state/session';
import { useSettings } from '../state/settings';
import { Announcer } from './Announcer';
import { HUD } from './HUD';
import { LevelSelect } from './LevelSelect';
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
    if (!useSession.getState().level) {
      const done = useProgress.getState().levels;
      const next = levels.find((l) => !done[l.id]) ?? levels[0]!;
      useSession.getState().start(next.id);
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', reduced);
  }, [reduced]);

  const play = (id: string) => {
    audio.unlock();
    audio.startMusic();
    useSession.getState().start(id);
    setScreen('play');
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
        {screen === 'levels' && <LevelSelect key="levels" onPick={play} onBack={() => setScreen('title')} />}
        {screen === 'play' && <HUD key="hud" onExit={() => setScreen('levels')} onPlay={play} />}
      </AnimatePresence>
      <Announcer />
    </div>
  );
}
