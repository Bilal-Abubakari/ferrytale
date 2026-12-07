/**
 * Procedural audio: every sound is synthesised with WebAudio, so the slice
 * ships zero audio bytes and works offline. Buses: master → (music → duck) + sfx.
 * Recorded/licensed tracks can replace `startMusic` later without touching callers.
 */
import { useSettings } from '../state/settings';

export type Sfx =
  | 'tap'
  | 'board'
  | 'unboard'
  | 'oar'
  | 'splash'
  | 'lap'
  | 'sink'
  | 'frog'
  | 'chase'
  | 'munch'
  | 'peck'
  | 'bark'
  | 'swoop'
  | 'star'
  | 'win'
  | 'fail'
  | 'unlock'
  | 'hint'
  | 'heartbeat'
  | 'deny'
  | 'scold'
  | 'sulk'
  | 'lanternOut'
  | 'thunder'
  | 'timeout';

/** Per-world tune: tempo, chord loop (MIDI), melody voice, percussion flavour. */
interface MusicPreset {
  bpm: number;
  chords: number[][];
  melody: number[];
  lead: OscillatorType;
  pad: number;
  /** 'shaker' | 'drum' | 'tick' | 'rain' */
  perc: 'shaker' | 'drum' | 'tick' | 'rain' | 'tabla';
  swing?: number;
}

const PRESETS: Record<number, MusicPreset> = {
  // Meadow: bright I–vi–IV–V
  1: { bpm: 96, chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], melody: [0, 2, 1, 2, 0, 1, 2, 1], lead: 'triangle', pad: 1400, perc: 'shaker' },
  // Harbor: sea-shanty minor-ish swing
  2: { bpm: 104, chords: [[57, 60, 64], [55, 59, 62], [53, 57, 60], [52, 56, 59]], melody: [0, 1, 2, 1, 0, 2, 1, 0], lead: 'square', pad: 1100, perc: 'drum', swing: 0.18 },
  // Bayou: slow, spooky minor with whole-tone colour
  3: { bpm: 78, chords: [[57, 60, 64], [58, 62, 65], [53, 57, 60], [52, 56, 59]], melody: [0, 2, 1, 0, 2, 1, 2, 0], lead: 'sine', pad: 900, perc: 'tick', swing: 0.25 },
  // Castle: stately Dorian court dance
  4: { bpm: 100, chords: [[62, 65, 69], [60, 64, 67], [58, 62, 65], [60, 64, 67]], melody: [0, 1, 2, 2, 1, 0, 1, 2], lead: 'triangle', pad: 1600, perc: 'drum' },
  // Rapids: upbeat pentatonic jungle groove
  5: { bpm: 112, chords: [[60, 64, 67], [62, 65, 69], [57, 60, 64], [55, 59, 62]], melody: [0, 2, 2, 1, 0, 2, 1, 2], lead: 'triangle', pad: 1800, perc: 'tabla' },
  // Lantern night: lullaby
  6: { bpm: 72, chords: [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]], melody: [2, 1, 0, 1, 2, 1, 0, 0], lead: 'sine', pad: 1000, perc: 'tick' },
  // Storm: driving minor
  7: { bpm: 120, chords: [[57, 60, 64], [53, 57, 60], [55, 59, 62], [52, 56, 59]], melody: [0, 0, 2, 1, 0, 2, 1, 1], lead: 'sawtooth', pad: 900, perc: 'rain' },
};

const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private duck!: GainNode;
  private sfxBus!: GainNode;
  private percLayer!: GainNode;
  private noise!: AudioBuffer;
  private timer: number | null = null;
  private nextBeat = 0;
  private beat = 0;
  private musicOn = false;
  private preset: MusicPreset = PRESETS[1]!;
  private world = 1;

  /** Switch the soundtrack to a world's preset (crossfades on the next bar). */
  setWorld(world: number): void {
    if (world === this.world) return;
    this.world = world;
    this.preset = PRESETS[world] ?? PRESETS[1]!;
    if (this.ctx && this.musicOn) {
      const t = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(t);
      const v = useSettings.getState().musicVolume * 0.9;
      this.musicBus.gain.setTargetAtTime(0, t, 0.15);
      this.musicBus.gain.setTargetAtTime(v, t + 0.6, 0.3);
      this.beat = 0;
    }
  }

  /** Must be called from a user gesture (browsers block autoplay). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.musicBus = ctx.createGain();
    this.duck = ctx.createGain();
    this.musicBus.connect(this.duck).connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.percLayer = ctx.createGain();
    this.percLayer.gain.value = 0;
    this.percLayer.connect(this.musicBus);
    const len = ctx.sampleRate * 1.5;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    useSettings.subscribe(() => this.applyVolumes());
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend();
      else void this.ctx.resume();
    });
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const s = useSettings.getState();
    const t = this.ctx.currentTime;
    this.musicBus.gain.setTargetAtTime(s.musicVolume * 0.9, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(s.sfxVolume, t, 0.05);
  }

  // ---------- primitives ----------

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private tone(
    freq: number,
    t: number,
    opts: { type?: OscillatorType; peak?: number; attack?: number; decay?: number; to?: number; bus?: AudioNode; filter?: number },
  ): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = opts.type ?? 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.attack ?? 0.005) + (opts.decay ?? 0.2));
    const g = ctx.createGain();
    this.env(g, t, opts.peak ?? 0.2, opts.attack ?? 0.005, opts.decay ?? 0.2);
    let node: AudioNode = o;
    if (opts.filter) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filter;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(opts.bus ?? this.sfxBus);
    o.start(t);
    o.stop(t + (opts.attack ?? 0.005) + (opts.decay ?? 0.2) + 0.05);
  }

  private hiss(
    t: number,
    opts: { type?: BiquadFilterType; freq: number; to?: number; q?: number; peak?: number; attack?: number; decay?: number; bus?: AudioNode },
  ): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = opts.type ?? 'bandpass';
    f.frequency.setValueAtTime(opts.freq, t);
    if (opts.to) f.frequency.exponentialRampToValueAtTime(opts.to, t + (opts.attack ?? 0.01) + (opts.decay ?? 0.2));
    f.Q.value = opts.q ?? 1;
    const g = ctx.createGain();
    this.env(g, t, opts.peak ?? 0.2, opts.attack ?? 0.01, opts.decay ?? 0.2);
    src.connect(f).connect(g).connect(opts.bus ?? this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + (opts.attack ?? 0.01) + (opts.decay ?? 0.2) + 0.05);
  }

  private bell(freq: number, t: number, peak = 0.16): void {
    this.tone(freq, t, { peak, decay: 0.9 });
    this.tone(freq * 2.76, t, { peak: peak * 0.35, decay: 0.45 });
    this.tone(freq * 5.4, t, { peak: peak * 0.12, decay: 0.2 });
  }

  /** Briefly lowers the music under an important sound. */
  duckMusic(amount = 0.35, seconds = 1.2): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(amount, t, 0.04);
    this.duck.gain.setTargetAtTime(1, t + seconds, 0.3);
  }

  // ---------- SFX ----------

  play(name: Sfx, index = 0): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    const r = 1 + (Math.random() - 0.5) * 0.08; // tiny pitch variety so repeats don't grate
    switch (name) {
      case 'tap':
        this.tone(1000 * r, t, { peak: 0.08, decay: 0.05 });
        break;
      case 'board':
        this.tone(420 * r, t, { peak: 0.22, decay: 0.12, to: 950 });
        this.hiss(t, { freq: 3000, peak: 0.03, decay: 0.05 });
        break;
      case 'unboard':
        this.tone(820 * r, t, { peak: 0.18, decay: 0.12, to: 360 });
        break;
      case 'deny':
        this.tone(220, t, { type: 'triangle', peak: 0.12, decay: 0.08 });
        this.tone(180, t + 0.09, { type: 'triangle', peak: 0.12, decay: 0.12 });
        break;
      case 'oar':
        this.hiss(t, { freq: 400 * r, to: 1400, q: 0.8, peak: 0.12, attack: 0.12, decay: 0.25 });
        this.hiss(t + 0.1, { type: 'lowpass', freq: 700, peak: 0.05, attack: 0.05, decay: 0.3 });
        break;
      case 'lap':
        this.hiss(t, { type: 'lowpass', freq: 500 * r, peak: 0.07, attack: 0.15, decay: 0.5 });
        break;
      case 'splash':
        this.hiss(t, { type: 'lowpass', freq: 2400, to: 400, peak: 0.25, attack: 0.01, decay: 0.45 });
        for (let i = 0; i < 4; i++) this.tone(1200 + Math.random() * 1500, t + 0.05 + i * 0.05, { peak: 0.04, decay: 0.05 });
        break;
      case 'sink':
        for (let i = 0; i < 7; i++) this.tone(520 - i * 50, t + i * 0.13, { peak: 0.12, decay: 0.1, to: 760 - i * 60 });
        this.hiss(t, { type: 'lowpass', freq: 600, to: 150, peak: 0.12, attack: 0.1, decay: 1 });
        break;
      case 'frog': {
        [1568, 2093, 2637, 3136].forEach((f, i) => this.tone(f, t + i * 0.05, { type: 'triangle', peak: 0.06, decay: 0.25 }));
        this.hiss(t, { freq: 5000, peak: 0.06, attack: 0.02, decay: 0.3 });
        // ribbit
        for (let i = 0; i < 2; i++) this.tone(190, t + 0.35 + i * 0.16, { type: 'square', peak: 0.07, decay: 0.08, filter: 900, to: 150 });
        break;
      }
      case 'chase':
        for (let i = 0; i < 10; i++) this.hiss(t + i * 0.06, { type: 'highpass', freq: 2500, peak: 0.06, decay: 0.03 });
        this.tone(300, t + 0.1, { type: 'triangle', peak: 0.1, decay: 0.3, to: 600 });
        this.tone(600, t + 0.45, { type: 'triangle', peak: 0.08, decay: 0.3, to: 280 });
        break;
      case 'munch':
        for (let i = 0; i < 3; i++) this.hiss(t + i * 0.16, { freq: 1600 * r, q: 2, peak: 0.22, decay: 0.07 });
        this.tone(160, t + 0.55, { type: 'triangle', peak: 0.08, decay: 0.15 }); // smug "hm"
        break;
      case 'peck':
        for (let i = 0; i < 4; i++) this.tone(1300 * r, t + i * 0.1, { peak: 0.1, decay: 0.03 });
        break;
      case 'bark':
        for (let i = 0; i < 2; i++) this.tone(330, t + i * 0.2, { type: 'sawtooth', peak: 0.08, decay: 0.09, to: 200, filter: 1200 });
        break;
      case 'swoop':
        this.hiss(t, { freq: 300, to: 3000, peak: 0.1, attack: 0.2, decay: 0.2 });
        break;
      case 'star':
        this.bell([1046.5, 1318.5, 1568][Math.min(index, 2)]!, t, 0.18);
        break;
      case 'win':
        this.duckMusic(0.3, 1.6);
        [60, 64, 67, 72].forEach((n, i) => this.tone(midi(n + 12), t + i * 0.11, { type: 'triangle', peak: 0.12, decay: 0.35 }));
        this.bell(midi(84), t + 0.48, 0.12);
        break;
      case 'fail':
        this.duckMusic(0.4, 1.2);
        this.tone(midi(67), t, { type: 'triangle', peak: 0.1, decay: 0.3, filter: 1800 });
        this.tone(midi(63), t + 0.3, { type: 'triangle', peak: 0.1, decay: 0.5, to: midi(61), filter: 1800 });
        break;
      case 'unlock':
        [72, 76, 79, 84, 88].forEach((n, i) => this.tone(midi(n), t + i * 0.06, { type: 'triangle', peak: 0.07, decay: 0.3 }));
        break;
      case 'hint':
        this.bell(midi(84), t, 0.09);
        this.bell(midi(88), t + 0.12, 0.07);
        break;
      case 'scold':
        // "tsk tsk" + stern low hum
        for (let i = 0; i < 2; i++) this.hiss(t + i * 0.18, { type: 'highpass', freq: 4000, peak: 0.12, decay: 0.04 });
        this.tone(220, t + 0.4, { type: 'triangle', peak: 0.1, decay: 0.4, to: 180, filter: 1200 });
        break;
      case 'sulk':
        this.tone(midi(64), t, { type: 'triangle', peak: 0.08, decay: 0.25, filter: 1500 });
        this.tone(midi(60), t + 0.25, { type: 'triangle', peak: 0.08, decay: 0.6, to: midi(55), filter: 1500 });
        break;
      case 'lanternOut':
        this.hiss(t, { type: 'lowpass', freq: 1200, to: 200, peak: 0.12, attack: 0.02, decay: 0.6 });
        this.tone(midi(76), t + 0.1, { peak: 0.05, decay: 0.8, to: midi(64) });
        break;
      case 'timeout':
        this.duckMusic(0.3, 1.4);
        [72, 71, 70, 69].forEach((n, i) => this.tone(midi(n), t + i * 0.12, { type: 'square', peak: 0.05, decay: 0.12, filter: 1600 }));
        break;
      case 'thunder':
        this.hiss(t, { type: 'lowpass', freq: 400, to: 80, peak: 0.22, attack: 0.05, decay: 2.2 });
        this.hiss(t + 0.15, { type: 'lowpass', freq: 220, to: 60, peak: 0.16, attack: 0.2, decay: 1.6 });
        break;
      case 'heartbeat':
        this.tone(70, t, { peak: 0.25, decay: 0.12, to: 45 });
        this.tone(70, t + 0.22, { peak: 0.18, decay: 0.12, to: 45 });
        break;
    }
  }

  // ---------- music ----------

  /** A gentle, endless meadow tune (I–vi–IV–V) with a percussion layer for rowing. */
  startMusic(): void {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.nextBeat = this.ctx.currentTime + 0.1;
    this.beat = 0;
    this.timer = window.setInterval(() => this.schedule(), 60);
  }

  stopMusic(): void {
    this.musicOn = false;
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  /** Adaptive layering: percussion while the boat moves or the timer runs low. */
  setPercussion(on: boolean): void {
    if (!this.ctx) return;
    this.percLayer.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, on ? 0.15 : 0.6);
  }

  private schedule(): void {
    const ctx = this.ctx!;
    const p = this.preset;
    const eighth = 60 / p.bpm / 2;
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const step = this.beat % 8;
      const t = this.nextBeat + (step % 2 ? eighth * (p.swing ?? 0) : 0);
      const bar = Math.floor(this.beat / 8) % p.chords.length;
      const chord = p.chords[bar]!;
      const bus = this.musicBus;
      if (step === 0) {
        for (const n of chord) this.tone(midi(n), t, { peak: 0.025, attack: 0.4, decay: 3.2, bus, filter: p.pad });
        this.tone(midi(chord[0]! - 24), t, { type: 'triangle', peak: 0.07, decay: 0.9, bus, filter: 600 });
      }
      if (step === 4) this.tone(midi(chord[0]! - 24), t, { type: 'triangle', peak: 0.05, decay: 0.6, bus, filter: 600 });
      const phrase = Math.floor(this.beat / 32) % 2;
      if (step % 2 === 0 || phrase === 1) {
        const n = chord[p.melody[(step + bar) % 8]!]! + 12 + (step === 6 && phrase === 1 ? 2 : 0);
        this.tone(midi(n), t, { type: p.lead, peak: p.lead === 'sawtooth' || p.lead === 'square' ? 0.018 : 0.035, decay: 0.35, bus, filter: 2600 });
      }
      // percussion layer (faded in while rowing / when the clock runs low)
      const pl = this.percLayer;
      switch (p.perc) {
        case 'shaker':
          this.hiss(t, { type: 'highpass', freq: 6000, peak: step % 2 ? 0.025 : 0.04, decay: 0.05, bus: pl });
          if (step === 0 || step === 4) this.tone(110, t, { peak: 0.12, decay: 0.16, to: 45, bus: pl });
          break;
        case 'drum':
          if (step % 4 === 0) this.tone(90, t, { peak: 0.14, decay: 0.2, to: 40, bus: pl });
          if (step % 4 === 2) this.hiss(t, { freq: 1800, q: 0.8, peak: 0.07, decay: 0.09, bus: pl });
          break;
        case 'tick':
          if (step % 2 === 0) this.tone(2400, t, { peak: 0.02, decay: 0.03, bus: pl });
          if (step === 0) this.tone(80, t, { peak: 0.08, decay: 0.3, to: 40, bus: pl });
          break;
        case 'tabla':
          this.tone(step % 3 ? 320 : 180, t, { peak: 0.07, decay: 0.1, to: step % 3 ? 260 : 120, bus: pl });
          if (step % 2) this.hiss(t, { type: 'highpass', freq: 5000, peak: 0.02, decay: 0.04, bus: pl });
          break;
        case 'rain':
          this.hiss(t, { type: 'highpass', freq: 3500, peak: 0.03, decay: 0.08, bus: pl });
          if (step % 2 === 0) this.tone(70, t, { peak: 0.13, decay: 0.14, to: 38, bus: pl });
          break;
      }
      this.nextBeat += eighth;
      this.beat++;
    }
  }
}

export const audio = new AudioEngine();
