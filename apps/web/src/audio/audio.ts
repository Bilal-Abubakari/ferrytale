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
  | 'deny';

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
    const eighth = 60 / 96 / 2;
    const chords = [
      [60, 64, 67],
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
    ];
    const melody = [0, 2, 1, 2, 0, 1, 2, 1];
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const t = this.nextBeat;
      const step = this.beat % 8;
      const bar = Math.floor(this.beat / 8) % 4;
      const chord = chords[bar]!;
      const bus = this.musicBus;
      if (step === 0) {
        for (const n of chord) this.tone(midi(n), t, { peak: 0.025, attack: 0.4, decay: 3.2, bus, filter: 1400 });
        this.tone(midi(chord[0]! - 24), t, { type: 'triangle', peak: 0.07, decay: 0.9, bus, filter: 600 });
      }
      if (step === 4) this.tone(midi(chord[0]! - 24), t, { type: 'triangle', peak: 0.05, decay: 0.6, bus, filter: 600 });
      const phrase = Math.floor(this.beat / 32) % 2;
      if (step % 2 === 0 || phrase === 1) {
        const n = chord[melody[(step + bar) % 8]!]! + 12 + (step === 6 && phrase === 1 ? 2 : 0);
        this.tone(midi(n), t, { type: 'triangle', peak: 0.035, decay: 0.35, bus, filter: 2600 });
      }
      // percussion layer
      this.hiss(t, { type: 'highpass', freq: 6000, peak: step % 2 ? 0.025 : 0.04, decay: 0.05, bus: this.percLayer });
      if (step === 0 || step === 4) this.tone(110, t, { peak: 0.12, decay: 0.16, to: 45, bus: this.percLayer });
      this.nextBeat += eighth;
      this.beat++;
    }
  }
}

export const audio = new AudioEngine();
