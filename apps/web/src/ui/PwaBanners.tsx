import { AnimatePresence, motion } from 'framer-motion';
import { useState } from 'react';
import { audio } from '../audio/audio';
import { applyUpdate, promptInstall, usePwa } from '../pwa';

/** "A new version is ready" toast. Never interrupts a level: the player chooses when. */
export function UpdateToast() {
  const ready = usePwa((s) => s.updateReady);
  const [later, setLater] = useState(false);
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
            <span className="font-semibold">⛵ A new version is ready</span>
            <button className="btn btn-sun min-h-10 px-4 text-base" onClick={applyUpdate}>
              Update
            </button>
            <button className="min-h-10 px-2 text-ink-soft" aria-label="Later" onClick={() => setLater(true)}>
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
        📲 Install the game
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
            aria-label="Install on iPhone or iPad"
          >
            <div className="safe-bottom panel w-full max-w-sm justify-self-center text-left">
              <h3 className="text-xl font-bold">Add Ferrytale to your Home Screen</h3>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>
                  Tap the <strong>Share</strong> button <span aria-hidden>⬆️</span> in Safari.
                </li>
                <li>
                  Choose <strong>Add to Home Screen</strong>.
                </li>
                <li>Open Ferrytale from your Home Screen. It plays offline, too!</li>
              </ol>
              <button className="btn btn-sun mt-3 w-full" onClick={() => setHelp(false)} autoFocus>
                Got it
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
