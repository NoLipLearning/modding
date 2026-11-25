/** Synthesized sound through a clipping "bodycam mic" chain. Silent until `init()` runs from a click. */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let engine: GainNode | null = null;

export function initAudio(): void {
  if (ctx) {
    void ctx.resume();
    return;
  }
  try {
    ctx = new AudioContext();
  } catch {
    return;
  }
  const shaper = ctx.createWaveShaper();
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh((i / n) * 2 * 2.2 - 2.2);
  shaper.curve = curve;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 8;
  master = ctx.createGain();
  master.gain.value = 0.8;
  master.connect(shaper).connect(comp).connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const amb = ctx.createBufferSource();
  amb.buffer = noise;
  amb.loop = true;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 380;
  const ag = ctx.createGain();
  ag.gain.value = 0.05;
  amb.connect(lp).connect(ag).connect(master);
  amb.start();
  const eng = ctx.createOscillator();
  eng.type = 'sawtooth';
  eng.frequency.value = 46;
  const elp = ctx.createBiquadFilter();
  elp.type = 'lowpass';
  elp.frequency.value = 140;
  engine = ctx.createGain();
  engine.gain.value = 0;
  eng.connect(elp).connect(engine).connect(master);
  eng.start();
}

function noiseHit(
  dur: number,
  f0: number,
  f1: number,
  vol: number,
  type: BiquadFilterType = 'lowpass',
  q = 0.7,
  delay = 0,
): void {
  if (!ctx || !master || !noise) return;
  const t = ctx.currentTime + delay;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.playbackRate.value = 0.9 + Math.random() * 0.2;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  s.connect(f).connect(g).connect(master);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

function tone(
  freq: number,
  dur: number,
  vol: number,
  type: OscillatorType = 'sine',
  f1?: number,
  delay = 0,
): void {
  if (!ctx || !master) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  shot(dist = 0) {
    const v = Math.min(1.6, Math.max(0.15, 1.6 / (1 + dist * 0.08)));
    noiseHit(0.32, 7000, 700, v);
    tone(110, 0.18, v * 0.9, 'sine', 38);
    noiseHit(1.2, 900, 200, v * 0.12, 'lowpass', 0.7, 0.05);
  },
  taser() {
    for (let i = 0; i < 14; i++) noiseHit(0.05, 3500, 2500, 0.35, 'bandpass', 4, i * 0.055);
    tone(70, 0.8, 0.15, 'square');
  },
  squelch: () => noiseHit(0.14, 2200, 1800, 0.35, 'bandpass', 1.2),
  step: () => noiseHit(0.07, 420, 150, 0.12),
  thud() {
    tone(80, 0.12, 0.5, 'sine', 40);
    noiseHit(0.08, 900, 200, 0.3);
  },
  cuff() {
    tone(2300, 0.05, 0.25, 'triangle');
    tone(1900, 0.06, 0.25, 'triangle', undefined, 0.09);
    tone(2100, 0.05, 0.2, 'triangle', undefined, 0.3);
  },
  click: () => tone(1500, 0.03, 0.2, 'square'),
  reload() {
    tone(900, 0.04, 0.2, 'square');
    tone(600, 0.05, 0.25, 'square', undefined, 0.25);
  },
  whiz: () => noiseHit(0.18, 5000, 1500, 0.25, 'bandpass', 3),
  setEngine(v: number) {
    if (engine) engine.gain.value = v;
  },
};
