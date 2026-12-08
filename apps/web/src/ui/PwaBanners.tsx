import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { audio } from '../audio/audio';
import { applyUpdate, promptInstall, usePwa } from '../pwa';
import { t, useT } from '../i18n/i18n';

/** "A new version is ready" toast. Never interrupts a level: the player chooses when. */
export function UpdateToast() {
  const ready = usePwa((s) => s.updateReady);
  const [later, setLater] = useState(false);
  useT();
  return (
    <AnimatePresence>
      {ready && !later && (
        <motion.div
          className="safe-bottom pointer-events-auto fixed inset-x-0 bottom-24 z-40 flex justify-center px-4"
          initial={{ y: 40, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 40, opacity: 0 }}
          role="status"
        >
          <div className="flex items-center gap-2 rounded-full bg-paper py-1.5 pr-1.5 pl-4 shadow-xl">
            <span className="font-semibold">⛵ {t('pwa.ready')}</span>
            <button className="btn btn-sun min-h-10 px-4 text-base" onClick={applyUpdate}>
              {t('pwa.update')}
            </button>
            <button className="min-h-10 px-2 text-ink-soft" aria-label={t('pwa.later')} onClick={() => setLater(true)}>
              ✕
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Install button for the title screen (native prompt, or iOS instructions). */
export function InstallButton() {
  const canInstall = usePwa((s) => s.canInstall);
  const ios = usePwa((s) => s.iosHint);
  const installed = usePwa((s) => s.installed);
  const [help, setHelp] = useState(false);
  useT();
  if (installed || (!canInstall && !ios)) return null;
  return (
    <>
      <button
        className="chip"
        onClick={async () => {
          audio.play('tap');
          if (canInstall) await promptInstall();
          else setHelp(true);
        }}
      >
        📲 {t('pwa.install')}
      </button>
      <AnimatePresence>
        {help && (
          <motion.div
            className="pointer-events-auto fixed inset-0 z-40 grid place-items-end bg-ink/35 p-4"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setHelp(false)}
            role="dialog"
            aria-label={t('pwa.iosLabel')}
          >
            <div className="safe-bottom panel w-full max-w-sm justify-self-center text-left">
              <h3 className="text-xl font-bold">{t('pwa.iosTitle')}</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>
                  {t('pwa.ios1')} <span aria-hidden>⬆️</span>
                </li>
                <li>{t('pwa.ios2')}</li>
                <li>{t('pwa.ios3')}</li>
              </ol>
              <button className="btn btn-sun mt-3 w-full" onClick={() => setHelp(false)} autoFocus>
                {t('pwa.gotIt')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
