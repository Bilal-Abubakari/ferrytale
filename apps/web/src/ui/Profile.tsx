/** Profile: achievements, the star-earned wardrobe, account & friends, privacy. */
import { useEffect, useState } from 'react';
import { audio } from '../audio/audio';
import { ACHIEVEMENTS } from '../meta/achievements';
import { addFriend, cloudEnabled, deleteMyData, googleEnabled, linkEmail, linkGoogle, myFriends, rename, signInEmail, useCloud } from '../meta/cloud';
import { SLOTS } from '../meta/cosmetics';
import { totalStars, useProgress, type Equipped } from '../state/progress';
import { OfflineNote, Sheet, Tabs } from './Sheet';

export type ProfileTab = 'achievements' | 'wardrobe' | 'account' | 'privacy';

export function Profile({ onBack, tab: initial = 'achievements' }: { onBack(): void; tab?: ProfileTab }) {
  const [tab, setTab] = useState<ProfileTab>(initial);
  const name = useCloud((s) => s.profile?.display_name);
  return (
    <Sheet title={name ? `🧭 ${name}` : '🧭 Profile'} label="Profile" onBack={onBack}>
      <Tabs
        tabs={[
          ['achievements', '🏅 Awards'],
          ['wardrobe', '🎨 Wardrobe'],
          ['account', '👤 Account'],
          ['privacy', '🔒 Privacy'],
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'achievements' && <Achievements />}
      {tab === 'wardrobe' && <Wardrobe />}
      {tab === 'account' && <Account />}
      {tab === 'privacy' && <Privacy />}
    </Sheet>
  );
}

function Achievements() {
  const got = useProgress((s) => s.achievements);
  const n = ACHIEVEMENTS.filter((a) => got[a.id]).length;
  return (
    <>
      <p className="mb-3 text-center font-semibold">
        {n} of {ACHIEVEMENTS.length} unlocked
      </p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const on = !!got[a.id];
          return (
            <li key={a.id} className={`rounded-2xl p-3 text-center ${on ? 'bg-sun/25' : 'bg-ink/5 text-ink-soft'}`} aria-label={`${a.title}${on ? ', unlocked' : ', locked'}. ${a.desc}`}>
              <div className={`text-3xl ${on ? '' : 'opacity-60 grayscale'}`}>{on ? a.icon : '🔒'}</div>
              <div className="mt-1 text-[14px] leading-tight font-bold">{a.title}</div>
              <div className="mt-0.5 text-[12px] leading-tight text-ink-soft">{a.desc}</div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const SLOT_LABEL: Record<keyof Equipped, string> = { boat: '🛶 Boat paint', flag: '🚩 Flag', hat: '🎩 Captain’s hat' };

function Wardrobe() {
  const stars = useProgress((s) => totalStars(s.levels));
  const equipped = useProgress((s) => s.equipped);
  const equip = useProgress((s) => s.equip);
  return (
    <>
      <p className="mb-3 text-center font-semibold">
        ⭐ {stars} stars earned. Unlocks are earned by playing, never bought.
      </p>
      {(Object.keys(SLOTS) as (keyof Equipped)[]).map((slot) => (
        <section key={slot} className="mb-4">
          <h3 className="mb-2 font-bold">{SLOT_LABEL[slot]}</h3>
          <div className="grid grid-cols-3 gap-2">
            {SLOTS[slot].map((item) => {
              const locked = stars < item.stars;
              const on = equipped[slot] === item.id;
              return (
                <button
                  key={item.id}
                  disabled={locked}
                  aria-pressed={on}
                  className={`min-h-20 rounded-2xl p-2 text-center transition-colors ${on ? 'bg-sun ring-4 ring-sun/40' : 'bg-ink/5'} ${locked ? 'opacity-50' : ''}`}
                  onClick={() => {
                    audio.play('board');
                    equip(slot, item.id);
                  }}
                >
                  <div className="text-2xl">{locked ? '🔒' : item.icon}</div>
                  <div className="text-[13px] leading-tight font-semibold">{item.name}</div>
                  {locked && <div className="text-[12px] text-ink-soft">⭐ {item.stars}</div>}
                  {'hull' in item && item.hull && <div className="mx-auto mt-1 h-2 w-10 rounded-full" style={{ background: item.hull }} />}
                  {'colors' in item && item.id !== 'none' && <div className="mx-auto mt-1 h-2 w-10 rounded-full" style={{ background: `linear-gradient(90deg, ${item.colors[0]} 50%, ${item.colors[1]} 50%)` }} />}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

function useAsync() {
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg('');
    try {
      setMsg((await fn()) ?? 'Done!');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return { msg, busy, run };
}

function Account() {
  const { profile, email, status, lastSync } = useCloud();
  const [newName, setNewName] = useState('');
  const [code, setCode] = useState('');
  const [mail, setMail] = useState('');
  const [friends, setFriends] = useState<{ display_name: string; friend_code: string; streak_current: number }[]>([]);
  const nameOp = useAsync();
  const friendOp = useAsync();
  const mailOp = useAsync();
  useEffect(() => {
    myFriends().then(setFriends);
  }, [friendOp.msg]);
  if (!cloudEnabled) return <OfflineNote />;
  if (!profile) return <p className="text-center text-ink-soft">{status === 'error' ? 'Could not reach the server. Your progress is safe on this device.' : 'Connecting…'}</p>;
  const field = 'min-h-12 w-full rounded-full bg-ink/8 px-4 font-semibold';
  return (
    <div className="flex flex-col gap-5 text-left">
      <section>
        <h3 className="font-bold">Leaderboard name</h3>
        <p className="text-sm text-ink-soft">Other players only ever see this name.</p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            nameOp.run(async () => `You are now ${await rename(newName)}.`);
          }}
        >
          <input className={field} aria-label="New name" placeholder={profile.display_name} maxLength={20} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="btn btn-sun" disabled={nameOp.busy || newName.trim().length < 3}>
            Save
          </button>
        </form>
        {nameOp.msg && <p className="mt-1 text-sm" role="status">{nameOp.msg}</p>}
      </section>

      <section>
        <h3 className="font-bold">Friends</h3>
        <p className="text-sm text-ink-soft">
          Your code: <strong className="font-mono text-lg tracking-widest text-ink">{profile.friend_code}</strong>{' '}
          <button className="chip ml-1" onClick={() => navigator.clipboard?.writeText(profile.friend_code)}>
            Copy
          </button>
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            friendOp.run(async () => {
              const n = await addFriend(code);
              setCode('');
              return `${n} is now on your crew!`;
            });
          }}
        >
          <input className={`${field} font-mono tracking-widest uppercase`} aria-label="Friend code" placeholder="ABC123" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn btn-leaf" disabled={friendOp.busy || code.trim().length !== 6}>
            Add
          </button>
        </form>
        {friendOp.msg && <p className="mt-1 text-sm" role="status">{friendOp.msg}</p>}
        {friends.length > 0 && (
          <ul className="mt-2 divide-y divide-ink/10">
            {friends.map((f) => (
              <li key={f.friend_code} className="flex justify-between py-1.5">
                <span>{f.display_name}</span>
                <span className="text-ink-soft">🔥 {f.streak_current}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3 className="font-bold">Keep your progress safe</h3>
        {profile.is_anonymous ? (
          <>
            <p className="text-sm text-ink-soft">You’re playing as a guest. Link an email to keep your progress if you lose this device, or to play on another one.</p>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                mailOp.run(async () => {
                  await linkEmail(mail);
                  return 'Check your inbox for a magic link.';
                });
              }}
            >
              <input className={field} type="email" autoComplete="email" aria-label="Email" placeholder="you@example.com" value={mail} onChange={(e) => setMail(e.target.value)} />
              <button className="btn btn-water" disabled={mailOp.busy || !mail.includes('@')}>
                Link
              </button>
            </form>
            <button
              className="btn btn-cream mt-2 w-full"
              disabled={!googleEnabled}
              title={googleEnabled ? undefined : 'Coming soon'}
              onClick={() => mailOp.run(async () => void (await linkGoogle()))}
            >
              Continue with Google{googleEnabled ? '' : ' (coming soon)'}
            </button>
            <button className="mt-2 w-full text-sm text-water-deep underline" onClick={() => mail.includes('@') && mailOp.run(async () => (await signInEmail(mail), 'Check your inbox to sign in.'))}>
              Already linked an email on another device? Enter it above, then tap here.
            </button>
          </>
        ) : (
          <p className="text-sm">
            ✅ Linked to <strong>{email ?? 'your account'}</strong>. Progress syncs across devices.
          </p>
        )}
        {mailOp.msg && <p className="mt-1 text-sm" role="status">{mailOp.msg}</p>}
        <p className="mt-2 text-xs text-ink-soft">{lastSync ? `Last synced ${new Date(lastSync).toLocaleTimeString()}` : 'Not synced yet'}</p>
      </section>
    </div>
  );
}

export function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const op = useAsync();
  return (
    <div className="text-left text-[15px] leading-relaxed">
      <h3 className="text-lg font-bold">Privacy, in plain words</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5">
        <li>No ads, no trackers, no selling data. Ever.</li>
        <li>You start as a guest with a random captain name. We don’t ask for your name, age or location.</li>
        <li>If you link an email, we use it only to sign you in. Other players never see it.</li>
        <li>We store your progress, settings, scores, daily results, streak, friend list and leaderboard name so they sync across devices.</li>
        <li>
          We count simple gameplay events (level started, won, failed, hint used, where you stopped) to make the puzzles better. They are tied to your guest id, never to an
          email, and deleted with your account.
        </li>
        <li>Scores are checked on our server by replaying your moves, so the leaderboards stay fair.</li>
        <li>Offline? Everything stays on your device until you’re back online.</li>
      </ul>
      <h3 className="mt-5 text-lg font-bold">Delete my data</h3>
      <p className="text-ink-soft">This permanently deletes your account, progress, scores, streaks, friends and events, on this device and on our server. It can’t be undone.</p>
      {!confirm ? (
        <button className="btn btn-coral mt-3 w-full" onClick={() => setConfirm(true)}>
          🗑 Delete my data
        </button>
      ) : (
        <div className="mt-3 rounded-2xl bg-coral/10 p-3">
          <p className="font-semibold">Are you sure? Everything will be gone.</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn btn-cream" onClick={() => setConfirm(false)} autoFocus>
              Keep it
            </button>
            <button className="btn btn-coral" disabled={op.busy} onClick={() => op.run(deleteMyData)}>
              {op.busy ? 'Deleting…' : 'Delete forever'}
            </button>
          </div>
        </div>
      )}
      {op.msg && <p className="mt-2 text-sm" role="status">{op.msg}</p>}
      {!cloudEnabled && <p className="mt-2 text-xs text-ink-soft">Online features are off, so only this device holds data.</p>}
    </div>
  );
}
