import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { runtime } from '../scene/runtime';
import { currentState, useBoatInfo, useSession } from '../state/session';
import { useSettings } from '../state/settings';

const v = new THREE.Vector3();

/**
 * Speech-bubble layer: ❗ when a move would go wrong (Chill), 👇 for hints,
 * weight tags, and the boat's live seat/weight/rower gauge. Plain DOM over the
 * canvas, positioned each frame from 3D anchors.
 */
export function WorldLabels() {
  const level = useSession((s) => s.level);
  const phase = useSession((s) => s.phase);
  const crew = useSession((s) => s.crew);
  const hint = useSession((s) => s.hint);
  const history = useSession((s) => s.history);
  const showWeights = useSettings((s) => s.showWeights);
  const info = useBoatInfo();
  const refs = useRef(new Map<string, HTMLDivElement>());

  const worried = useMemo(() => {
    const set = new Set<string>();
    if (phase === 'planning' && info?.preview?.kind === 'failed') {
      for (const f of info.preview.failures) for (const id of f.involved) if (!crew.includes(id) || f.code === 'overweight') set.add(id);
    }
    return set;
  }, [phase, info?.preview, crew]);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const cam = runtime.camera;
      if (!cam) return;
      const { width, height } = runtime.viewport;
      refs.current.forEach((el, key) => {
        const p = key === '__boat' ? v.copy(runtime.boatPos).setY(runtime.boatPos.y + 1.45) : runtime.heads.get(key);
        if (!p) return;
        v.copy(p).project(cam);
        const x = (v.x * 0.5 + 0.5) * width;
        const y = (-v.y * 0.5 + 0.5) * height;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
        el.style.opacity = v.z < 1 ? '1' : '0';
      });
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!level || history.length === 0) return null;
  const state = currentState({ history });
  const weightsMatter = showWeights || level.boats.some((b) => b.maxWeightKg !== undefined);
  const setRef = (key: string) => (el: HTMLDivElement | null) => {
    if (el) refs.current.set(key, el);
    else refs.current.delete(key);
  };
  const load = info?.load;
  const noRower = !!load && load.count > 0 && !load.hasRower;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {level.entities.map((e) => {
        const isWorried = worried.has(e.id);
        const isHinted = phase === 'planning' && !!hint && hint.passengers.includes(e.id) && !crew.includes(e.id) && state.positions[e.id] === hint.from;
        const weight = weightsMatter && (phase === 'planning' || phase === 'crossing');
        return (
          <div key={e.id} ref={setRef(e.id)} className="absolute top-0 left-0 flex flex-col items-center gap-1 will-change-transform">
            {isWorried && <div className="emote animate-pop">❗</div>}
            {isHinted && !isWorried && <div className="emote animate-bounce-soft">👇</div>}
            {weight && <div className="rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold shadow-sm">{e.weightKg} kg</div>}
          </div>
        );
      })}
      <div ref={setRef('__boat')} className="absolute top-0 left-0 will-change-transform">
        {phase === 'planning' && load && (
          <div className="flex items-center gap-1.5 whitespace-nowrap">
            <span className="gauge" aria-label={`${load.count} of ${load.seats} seats`}>
              {Array.from({ length: load.seats }, (_, i) => (
                <span key={i} className={`seat-pip ${i < load.count ? 'on' : ''}`} />
              ))}
            </span>
            {load.maxWeightKg !== null && (
              <span className={`gauge ${load.overweight ? 'bad' : ''}`}>
                ⚖️ {load.weightKg}/{load.maxWeightKg} kg
              </span>
            )}
            {noRower && <span className="gauge bad">🚣 needs a rower</span>}
          </div>
        )}
      </div>
    </div>
  );
}
