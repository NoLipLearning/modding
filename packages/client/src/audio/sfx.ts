import type { Surface, Vec3 } from '@ci/shared';

/**
 * Synthesized sound through a clipping "bodycam mic" chain. Silent until `initAudio()` runs from a click.
 *
 * Buses: sfx (world sounds, placed in 3D when given a position), radio (band-limited and
 * crunchy, like a shoulder mic) and ambience. All feed the mic chain. Volumes come from settings.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfxBus: GainNode | null = null;
let radioBus: GainNode | null = null;
let ambBus: GainNode | null = null;
let noise: AudioBuffer | null = null;
let engine: GainNode | null = null;
let engineOsc: OscillatorNode | null = null;
let siren: GainNode | null = null;
let staticGain: GainNode | null = null;

export type Volumes = { master: number; sfx: number; radio: number; voice: number };
const volumes: Volumes = { master: 0.8, sfx: 1, radio: 1, voice: 1 };

/** The last sounds played (newest last), for tests and debugging. */
export const audioLog: string[] = [];
const log = (name: string) => {
  audioLog.push(name);
  if (audioLog.length > 60) audioLog.shift();
};

export function setVolumes(v: Partial<Volumes>): void {
  Object.assign(volumes, v);
  if (master) master.gain.value = volumes.master;
  if (sfxBus) sfxBus.gain.value = volumes.sfx;
  if (radioBus) radioBus.gain.value = volumes.radio;
}

/** The live audio graph once `initAudio` has run (voice chat plugs into it), else null. */
export function audioGraph(): { ctx: AudioContext; sfx: GainNode; radio: GainNode } | null {
  return ctx && sfxBus && radioBus ? { ctx, sfx: sfxBus, radio: radioBus } : null;
}

export function getVolumes(): Readonly<Volumes> {
  return volumes;
}

function makeCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh((i / n) * 2 * drive - drive);
  return curve;
}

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
  shaper.curve = makeCurve(2.2);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 8;
  master = ctx.createGain();
  master.connect(shaper).connect(comp).connect(ctx.destination);

  sfxBus = ctx.createGain();
  sfxBus.connect(master);
  ambBus = ctx.createGain();
  ambBus.connect(master);
  // Shoulder radio: telephone band, hard clipping.
  radioBus = ctx.createGain();
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 420;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2800;
  const crunch = ctx.createWaveShaper();
  crunch.curve = makeCurve(5);
  radioBus.connect(hp).connect(lp).connect(crunch).connect(master);
  setVolumes({});

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loopNoise = (dest: AudioNode, freq: number, gain: number): GainNode => {
    const src = ctx!.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ctx!.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx!.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(dest);
    src.start();
    return g;
  };
  loopNoise(ambBus, 380, 0.05);
  staticGain = loopNoise(radioBus, 6000, 0);

  const eng = ctx.createOscillator();
  eng.type = 'sawtooth';
  eng.frequency.value = 46;
  const elp = ctx.createBiquadFilter();
  elp.type = 'lowpass';
  elp.frequency.value = 140;
  engine = ctx.createGain();
  engine.gain.value = 0;
  eng.connect(elp).connect(engine).connect(ambBus);
  eng.start();
  engineOsc = eng;

  // Patrol car siren: a wail swept by a slow LFO, quiet until switched on.
  const sir = ctx.createOscillator();
  sir.type = 'triangle';
  sir.frequency.value = 950;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 0.22;
  const depth = ctx.createGain();
  depth.gain.value = 420;
  lfo.connect(depth).connect(sir.frequency);
  siren = ctx.createGain();
  siren.gain.value = 0;
  sir.connect(siren).connect(sfxBus);
  sir.start();
  lfo.start();
}

/** Moves the ears to the camera. `fwd` and `up` are unit vectors. */
export function setListener(pos: Vec3, fwd: Vec3, up: Vec3): void {
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    const t = ctx.currentTime;
    l.positionX.setTargetAtTime(pos.x, t, 0.02);
    l.positionY.setTargetAtTime(pos.y, t, 0.02);
    l.positionZ.setTargetAtTime(pos.z, t, 0.02);
    l.forwardX.setTargetAtTime(fwd.x, t, 0.02);
    l.forwardY.setTargetAtTime(fwd.y, t, 0.02);
    l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
    l.upX.setTargetAtTime(up.x, t, 0.02);
    l.upY.setTargetAtTime(up.y, t, 0.02);
    l.upZ.setTargetAtTime(up.z, t, 0.02);
  } else {
    l.setPosition(pos.x, pos.y, pos.z);
    l.setOrientation(fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
  }
}

/** Where a sound goes: placed in the world when `at` is given, else straight into the bus. */
function out(at: Vec3 | undefined, bus: AudioNode | null = sfxBus): AudioNode | null {
  if (!ctx || !bus) return null;
  if (!at) return bus;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = 2;
  p.rolloffFactor = 1;
  p.positionX.value = at.x;
  p.positionY.value = at.y;
  p.positionZ.value = at.z;
  p.connect(bus);
  return p;
}

function noiseHit(
  dest: AudioNode | null,
  dur: number,
  f0: number,
  f1: number,
  vol: number,
  type: BiquadFilterType = 'lowpass',
  q = 0.7,
  delay = 0,
): void {
  if (!ctx || !dest || !noise) return;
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
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random());
  s.stop(t + dur + 0.05);
}

function tone(
  dest: AudioNode | null,
  freq: number,
  dur: number,
  vol: number,
  type: OscillatorType = 'sine',
  f1?: number,
  delay = 0,
): void {
  if (!ctx || !dest) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  o.connect(g).connect(dest);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Footstep recipes per ground material: [dur, f0, f1, vol, filter, q, extra crunch bursts]. */
const STEPS: Record<Surface, [number, number, number, number, BiquadFilterType, number, number]> = {
  grass: [0.09, 700, 160, 0.09, 'lowpass', 0.7, 0],
  road: [0.06, 2200, 500, 0.12, 'lowpass', 0.9, 0],
  concrete: [0.05, 2600, 600, 0.13, 'lowpass', 1, 0],
  gravel: [0.05, 3200, 1400, 0.1, 'bandpass', 1.4, 3],
  wood: [0.08, 500, 180, 0.16, 'bandpass', 3, 0],
  carpet: [0.1, 380, 120, 0.06, 'lowpass', 0.6, 0],
  tile: [0.04, 3400, 900, 0.13, 'bandpass', 2.2, 0],
};

export const sfx = {
  /** Officer's own shot when `at` is missing; otherwise a shot placed in the world. */
  shot(at?: Vec3) {
    log('shot');
    const d = out(at);
    noiseHit(d, 0.32, 7000, 700, 1.6);
    tone(d, 110, 0.18, 1.4, 'sine', 38);
    noiseHit(sfxBus, 1.2, 900, 200, 0.12, 'lowpass', 0.7, 0.05); // the street's echo, not placed
  },
  taser(at?: Vec3) {
    log('taser');
    const d = out(at);
    for (let i = 0; i < 14; i++) noiseHit(d, 0.05, 3500, 2500, 0.35, 'bandpass', 4, i * 0.055);
    tone(d, 70, 0.8, 0.15, 'square');
  },
  /** Radio key-up: squelch, a bed of static for `dur` seconds, then the closing chirp. */
  radio(dur = 0) {
    log('radio');
    noiseHit(radioBus, 0.14, 2200, 1800, 0.35, 'bandpass', 1.2);
    if (!ctx || !staticGain) return;
    const t = ctx.currentTime;
    staticGain.gain.cancelScheduledValues(t);
    staticGain.gain.setValueAtTime(0.025, t + 0.1);
    staticGain.gain.setValueAtTime(0, t + 0.1 + dur);
    noiseHit(radioBus, 0.1, 2600, 2000, 0.3, 'bandpass', 1.5, 0.12 + dur);
  },
  /** A radio key-up or key-down: the short burst of static on a shoulder mic. */
  squelch(open: boolean) {
    log(open ? 'squelch:open' : 'squelch:close');
    noiseHit(radioBus, open ? 0.06 : 0.11, 2400, 1600, open ? 0.22 : 0.3, 'bandpass', 1.1);
  },
  step(surface: Surface = 'grass') {
    log(`step:${surface}`);
    const [dur, f0, f1, vol, type, q, bursts] = STEPS[surface];
    noiseHit(sfxBus, dur, f0, f1, vol, type, q);
    for (let i = 1; i <= bursts; i++)
      noiseHit(sfxBus, 0.03, f0 * 1.2, f1, vol * 0.6, type, q, i * 0.025 + Math.random() * 0.01);
  },
  thud(at?: Vec3) {
    log('thud');
    const d = out(at);
    tone(d, 80, 0.12, 0.5, 'sine', 40);
    noiseHit(d, 0.08, 900, 200, 0.3);
  },
  cuff(at?: Vec3) {
    log('cuff');
    const d = out(at);
    tone(d, 2300, 0.05, 0.25, 'triangle');
    tone(d, 1900, 0.06, 0.25, 'triangle', undefined, 0.09);
    tone(d, 2100, 0.05, 0.2, 'triangle', undefined, 0.3);
  },
  /** A door or gate swinging: hinge creak then a latch (closing) or a knock against the stop. */
  door(at: Vec3 | undefined, kind: 'door' | 'gate', open: boolean, peek = false) {
    log(`${kind}:${peek ? 'peek' : open ? 'open' : 'close'}`);
    const d = out(at);
    if (peek) {
      // Just the latch and a short creak.
      tone(d, 1400, 0.03, 0.12, 'square');
      tone(d, 320, 0.18, 0.04, 'sawtooth', 260, 0.05);
      return;
    }
    if (kind === 'gate') {
      tone(d, 620, 0.35, 0.08, 'sawtooth', 480);
      tone(d, 180, 0.2, 0.25, 'triangle', 120, open ? 0.45 : 0.3);
      noiseHit(d, 0.12, 3000, 900, 0.2, 'bandpass', 3, open ? 0.45 : 0.3);
    } else {
      tone(d, 300, 0.4, 0.06, 'sawtooth', 220);
      tone(d, 90, 0.1, 0.4, 'sine', 50, open ? 0.5 : 0.35);
    }
  },
  /** A door kicked in: boot thud, splintering frame, the door slamming the wall. */
  kick(at?: Vec3) {
    log('door:kick');
    const d = out(at);
    tone(d, 70, 0.16, 1.1, 'sine', 35);
    noiseHit(d, 0.22, 2600, 500, 0.9, 'bandpass', 1.2);
    noiseHit(d, 0.12, 1800, 300, 0.7, 'lowpass', 0.8, 0.18);
    tone(d, 95, 0.12, 0.8, 'sine', 45, 0.2);
  },
  /** Trying a locked door: the handle rattles. */
  locked(at?: Vec3) {
    log('door:locked');
    const d = out(at);
    for (let i = 0; i < 3; i++) noiseHit(d, 0.04, 2400, 1600, 0.25, 'bandpass', 4, i * 0.07);
  },
  click: () => (log('click'), tone(sfxBus, 1500, 0.03, 0.2, 'square')),
  reload() {
    log('reload');
    tone(sfxBus, 900, 0.04, 0.2, 'square');
    tone(sfxBus, 600, 0.05, 0.25, 'square', undefined, 0.25);
  },
  whiz: () => (log('whiz'), noiseHit(sfxBus, 0.18, 5000, 1500, 0.25, 'bandpass', 3)),
  setEngine(v: number, rev = 0) {
    if (engine) engine.gain.value = v;
    // Idle at 46 Hz, up to about 120 Hz at full speed.
    if (engineOsc && ctx) engineOsc.frequency.setTargetAtTime(46 + rev * 75, ctx.currentTime, 0.1);
  },
  /** Siren loudness, 0 (off) to 1. */
  setSiren(v: number) {
    if (siren && ctx) siren.gain.setTargetAtTime(v * 0.09, ctx.currentTime, 0.05);
  },
};
