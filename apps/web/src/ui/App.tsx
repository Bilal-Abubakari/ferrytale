import { levels } from '@ferrytale/levels';
import { AnimatePresence } from 'framer-motion';
import { lazy, Suspense, useEffect, useState } from 'react';
import { audio } from '../audio/audio';
import { checkAchievements } from '../meta/achievements';
import { useProgress, type Mode } from '../state/progress';
import { useSession } from '../state/session';
import { useSettings } from '../state/settings';
import { Announcer } from './Announcer';
import { UpdateToast } from './PwaBanners';
import { usePwa } from '../pwa';
import { HUD } from './HUD';
import { LevelSelect } from './LevelSelect';
import { startTimeAttack } from './TimeAttack';
import { TitleScreen } from './TitleScreen';
import { WorldLabels } from './WorldLabels';
import { DailyScreen, startDaily } from './Daily';
import { Leaderboards } from './Leaderboards';
import { Profile, type ProfileTab } from './Profile';

const GameScene = lazy(() => import('../scene/GameScene'));

export type Screen = 'title' | 'levels' | 'play' | 'daily' | 'boards' | 'profile';

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [profileTab, setProfileTab] = useState<ProfileTab>('achievements');
  const go = (s: Screen) => {
    audio.unlock();
    audio.play('tap');
    setScreen(s);
  };
  const reduced = useSettings((s) => s.reducedMotion);
  const level = useSession((s) => s.level);

  // A level is always loaded so the menu has a living backdrop.
  useEffect(() => {
    // dev deep link: /?dev=1&play=w3-01[&mode=classic]
    const q = new URLSearchParams(location.search);
    const direct = q.has('dev') ? q.get('play') : null;
    if (q.has('dev') && q.get('play') === 'daily') {
      startDaily();
      setScreen('play');
      return;
    }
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

  // shortcuts and notification clicks: /?open=daily|boards|profile
  const openRequest = usePwa((s) => s.openRequest);
  useEffect(() => {
    if (!openRequest) return;
    usePwa.setState({ openRequest: null });
    const map: Record<string, Screen> = { daily: 'daily', boards: 'boards', profile: 'profile', levels: 'levels' };
    const target = map[openRequest];
    if (!target) return;
    const s = useSession.getState();
    if (s.daily || s.run) s.exit();
    setScreen(target);
  }, [openRequest]);

  // progress from before achievements existed (or synced from another device) unlocks silently
  useEffect(() => {
    checkAchievements();
    return useProgress.subscribe((p, prev) => {
      if (p.rev !== prev.rev && Object.keys(p.levels).length !== Object.keys(prev.levels).length) checkAchievements();
    });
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
            onDaily={() => go('daily')}
            onBoards={() => go('boards')}
            onProfile={() => {
              setProfileTab('achievements');
              go('profile');
            }}
            onPrivacy={() => {
              setProfileTab('privacy');
              go('profile');
            }}
          />
        )}
        {screen === 'daily' && (
          <DailyScreen
            key="daily"
            onBack={() => setScreen('title')}
            onPlay={() => {
              audio.unlock();
              audio.startMusic();
              startDaily();
              setScreen('play');
            }}
          />
        )}
        {screen === 'boards' && <Leaderboards key="boards" onBack={() => setScreen('title')} />}
        {screen === 'profile' && <Profile key="profile" tab={profileTab} onBack={() => setScreen('title')} />}
        {screen === 'levels' && <LevelSelect key="levels" onPick={play} onRun={run} onBack={() => setScreen('title')} />}
        {screen === 'play' && <HUD
            key="hud"
            onExit={() => {
              // leaving a run or a timed level: keep the level as a calm backdrop
              const s = useSession.getState();
              const wasDaily = !!s.daily;
              if (s.level && (s.run || s.limitSec !== null || s.daily)) s.start(s.level, { mode: 'chill', run: null, daily: null });
              setScreen(wasDaily ? 'daily' : 'levels');
            }}
            onPlay={play}
          />}
      </AnimatePresence>
      <UpdateToast />
      <Announcer />
    </div>
  );
}
