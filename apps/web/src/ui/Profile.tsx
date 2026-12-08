/** Profile: achievements, the star-earned wardrobe, account & friends, privacy. */
import { useEffect, useState } from 'react';
import { audio } from '../audio/audio';
import { ACHIEVEMENTS, achievementDesc, achievementTitle } from '../meta/achievements';
import { addFriend, cloudEnabled, deleteMyData, googleEnabled, linkEmail, linkGoogle, myFriends, rename, signInEmail, useCloud } from '../meta/cloud';
import { cosmeticName, SLOTS } from '../meta/cosmetics';
import { totalStars, useProgress, type Equipped } from '../state/progress';
import { t, useT } from '../i18n/i18n';
import { OfflineNote, Sheet, Tabs } from './Sheet';

export type ProfileTab = 'achievements' | 'wardrobe' | 'account' | 'privacy';

export function Profile({ onBack, tab: initial = 'achievements' }: { onBack(): void; tab?: ProfileTab }) {
  const [tab, setTab] = useState<ProfileTab>(initial);
  const name = useCloud((s) => s.profile?.display_name);
  useT();
  return (
    <Sheet title={`🧭 ${name ?? t('profile.title')}`} label={t('profile.title')} onBack={onBack}>
      <Tabs
        tabs={[
          ['achievements', `🏅 ${t('profile.awards')}`],
          ['wardrobe', `🎨 ${t('profile.wardrobe')}`],
          ['account', `👤 ${t('profile.account')}`],
          ['privacy', `🔒 ${t('profile.privacy')}`],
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
      <p className="mb-3 text-center font-semibold">{t('ach.unlocked', { n, total: ACHIEVEMENTS.length })}</p>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {ACHIEVEMENTS.map((a) => {
          const on = !!got[a.id];
          const title = achievementTitle(a.id);
          const desc = achievementDesc(a.id);
          return (
            <li key={a.id} className={`rounded-2xl p-3 text-center ${on ? 'bg-sun/25' : 'bg-ink/5 text-ink-soft'}`} aria-label={`${title}, ${on ? t('ach.on') : t('ach.off')}. ${desc}`}>
              <div className={`text-3xl ${on ? '' : 'opacity-60 grayscale'}`}>{on ? a.icon : '🔒'}</div>
              <div className="mt-1 text-[14px] leading-tight font-bold">{title}</div>
              <div className="mt-0.5 text-[12px] leading-tight text-ink-soft">{desc}</div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

const SLOT_ICON: Record<keyof Equipped, string> = { boat: '🛶', flag: '🚩', hat: '🎩' };

function Wardrobe() {
  const stars = useProgress((s) => totalStars(s.levels));
  const equipped = useProgress((s) => s.equipped);
  const equip = useProgress((s) => s.equip);
  return (
    <>
      <p className="mb-3 text-center font-semibold">{t('wardrobe.stars', { n: stars })}</p>
      {(Object.keys(SLOTS) as (keyof Equipped)[]).map((slot) => (
        <section key={slot} className="mb-4">
          <h3 className="mb-2 font-bold">
            {SLOT_ICON[slot]} {t(`wardrobe.${slot}`)}
          </h3>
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
                  <div className="text-[13px] leading-tight font-semibold">{cosmeticName(slot, item)}</div>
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
      setMsg((await fn()) ?? t('common.done'));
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
  if (!profile) return <p className="text-center text-ink-soft">{status === 'error' ? t('acct.noServer') : t('acct.connecting')}</p>;
  const field = 'min-h-12 w-full rounded-full bg-ink/8 px-4 font-semibold';
  return (
    <div className="flex flex-col gap-5 text-left">
      <section>
        <h3 className="font-bold">{t('acct.name')}</h3>
        <p className="text-sm text-ink-soft">{t('acct.nameHelp')}</p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            nameOp.run(async () => t('acct.renamed', { name: await rename(newName) }));
          }}
        >
          <input className={field} aria-label={t('acct.newName')} placeholder={profile.display_name} maxLength={20} value={newName} onChange={(e) => setNewName(e.target.value)} />
          <button className="btn btn-sun" disabled={nameOp.busy || newName.trim().length < 3}>
            {t('acct.save')}
          </button>
        </form>
        {nameOp.msg && (
          <p className="mt-1 text-sm" role="status">
            {nameOp.msg}
          </p>
        )}
      </section>

      <section>
        <h3 className="font-bold">{t('acct.friends')}</h3>
        <p className="text-sm text-ink-soft">
          {t('acct.yourCode')} <strong className="font-mono text-lg tracking-widest text-ink">{profile.friend_code}</strong>{' '}
          <button className="chip ml-1" onClick={() => navigator.clipboard?.writeText(profile.friend_code)}>
            {t('common.copy')}
          </button>
        </p>
        <form
          className="mt-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            friendOp.run(async () => {
              const n = await addFriend(code);
              setCode('');
              return t('acct.added', { name: n });
            });
          }}
        >
          <input className={`${field} font-mono tracking-widest uppercase`} aria-label={t('acct.friendCode')} placeholder="ABC123" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          <button className="btn btn-leaf" disabled={friendOp.busy || code.trim().length !== 6}>
            {t('acct.add')}
          </button>
        </form>
        {friendOp.msg && (
          <p className="mt-1 text-sm" role="status">
            {friendOp.msg}
          </p>
        )}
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
        <h3 className="font-bold">{t('acct.safe')}</h3>
        {profile.is_anonymous ? (
          <>
            <p className="text-sm text-ink-soft">{t('acct.guest')}</p>
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                mailOp.run(async () => {
                  await linkEmail(mail);
                  return t('acct.checkInbox');
                });
              }}
            >
              <input className={field} type="email" autoComplete="email" aria-label={t('acct.email')} placeholder="you@example.com" value={mail} onChange={(e) => setMail(e.target.value)} />
              <button className="btn btn-water" disabled={mailOp.busy || !mail.includes('@')}>
                {t('acct.link')}
              </button>
            </form>
            <button className="btn btn-cream mt-2 w-full" disabled={!googleEnabled} title={googleEnabled ? undefined : t('acct.comingSoon')} onClick={() => mailOp.run(async () => void (await linkGoogle()))}>
              {t('acct.google')}
              {googleEnabled ? '' : ` ${t('acct.soon')}`}
            </button>
            <button className="mt-2 w-full text-sm text-water-deep underline" onClick={() => mail.includes('@') && mailOp.run(async () => (await signInEmail(mail), t('acct.checkSignIn')))}>
              {t('acct.otherDevice')}
            </button>
          </>
        ) : (
          <p className="text-sm">{t('acct.linked', { email: email ?? t('acct.yourAccount') })}</p>
        )}
        {mailOp.msg && (
          <p className="mt-1 text-sm" role="status">
            {mailOp.msg}
          </p>
        )}
        <p className="mt-2 text-xs text-ink-soft">{lastSync ? t('acct.synced', { time: new Date(lastSync).toLocaleTimeString() }) : t('acct.notSynced')}</p>
      </section>
    </div>
  );
}

export function Privacy() {
  const [confirm, setConfirm] = useState(false);
  const op = useAsync();
  return (
    <div className="text-left text-[15px] leading-relaxed">
      <h3 className="text-lg font-bold">{t('privacy.title')}</h3>
      <ul className="mt-2 list-disc space-y-1.5 pl-5">
        {(['privacy.p1', 'privacy.p2', 'privacy.p3', 'privacy.p4', 'privacy.p5', 'privacy.p6', 'privacy.p7', 'privacy.p8'] as const).map((k) => (
          <li key={k}>{t(k)}</li>
        ))}
      </ul>
      <a className="mt-2 inline-block text-water-deep underline" href="/privacy" target="_blank" rel="noopener">
        {t('privacy.full')}
      </a>
      <h3 className="mt-5 text-lg font-bold">{t('privacy.delete')}</h3>
      <p className="text-ink-soft">{t('privacy.deleteHelp')}</p>
      {!confirm ? (
        <button className="btn btn-coral mt-3 w-full" onClick={() => setConfirm(true)}>
          🗑 {t('privacy.delete')}
        </button>
      ) : (
        <div className="mt-3 rounded-2xl bg-coral/10 p-3">
          <p className="font-semibold">{t('privacy.sure')}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button className="btn btn-cream" onClick={() => setConfirm(false)} autoFocus>
              {t('privacy.keep')}
            </button>
            <button className="btn btn-coral" disabled={op.busy} onClick={() => op.run(deleteMyData)}>
              {op.busy ? t('privacy.deleting') : t('privacy.forever')}
            </button>
          </div>
        </div>
      )}
      {op.msg && (
        <p className="mt-2 text-sm" role="status">
          {op.msg}
        </p>
      )}
      {!cloudEnabled && <p className="mt-2 text-xs text-ink-soft">{t('privacy.offlineOnly')}</p>}
    </div>
  );
}
