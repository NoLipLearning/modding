import type { Surface, Vec3 } from '@ci/shared';
import { ledgerListener, record } from './ledger';
import { listenerPos, ringStrength, listenerSpace, occlusionAt, type Space } from './acoustics';
import { SPACES, WET, makeImpulse } from './reverb';
import { hasSample, initSamples, loopSample, playSample, useSampleContext, whenSample } from './samples';
import { voiceRate } from './voicePick';
import { WOMAN_PITCH, WOMAN_SOUND, womanPick } from './voiceTone';

/**
 * Synthesized sound through a clipping "bodycam mic" chain. Silent until `initAudio()` runs from a click.
 *
 * Buses: sfx (world sounds, placed in 3D when given a position), radio (band-limited and
 * crunchy, like a shoulder mic) and ambience. All feed the mic chain. Volumes come from settings.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** The final mix (after compressor and trim) and the music: what a bug clip records. */
let outTrim: GainNode | null = null;
let tap: MediaStreamAudioDestinationNode | null = null;
let sfxBus: GainNode | null = null;
/** Voices that stay dry (the officer's own): same level as sfx, but no reverb. */
let dryBus: GainNode | null = null;
/** Everything but the ear ring passes through here, so a loud shot can duck the world. */
let duck: GainNode | null = null;
let reverbSend: GainNode | null = null;
const reverbWet = {} as Record<Space, GainNode>;
let ringTill = 0;
let radioBus: GainNode | null = null;
let ambBus: GainNode | null = null;
/** Friends' voices: a mic chain of their own (see `friendGraph`). */
let friends: { sfx: GainNode; radio: GainNode; duck: GainNode; master: GainNode } | null = null;
let noise: AudioBuffer | null = null;
let engine: GainNode | null = null;
let engineOsc: OscillatorNode | null = null;
/** Sliding tyres (made with the first slide): how loud, and the ringing filters that follow the speed. */
let squeal: { gain: GainNode; rings: BiquadFilterNode[] } | null = null;
let siren: GainNode | null = null;
let staticGain: GainNode | null = null;
/** How loud the radio static bed plays (the recording needs more than the synthesized hiss). */
let staticLevel = 0.025;
/** Whether dispatch's voice has the static on (see `radioBed`). */
let bedOn = false;
/** Recorded engine and siren loops, once loaded (they replace the synthesized ones). */
/** The notes tyres ring at: pitch (Hz), how clean, how loud. Below the pitch of a voice's hiss, and never a pure tone. */
const SQUEAL_AT = [
  [820, 22, 3.2],
  [1130, 26, 2.6],
  [1690, 18, 1.2],
  [420, 1.2, 0.5],
] as const;
let engineRec: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let sirenRec: { src: AudioBufferSourceNode; gain: GainNode; place: PannerNode } | null = null;
/** The night ambience loop (crickets), restarted from its top each time a call begins. */
let ambRec: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
let ambBuf: AudioBuffer | null = null;
/** Menu music skips the bodycam mic chain: it goes straight to the speakers, clean. */
let musicBus: GainNode | null = null;
let musicFade: GainNode | null = null;
let musicStarted = false;
let musicLoaded = false;
/** Length of one pass of menuMusic.m4a (32 bars at 84 BPM), so it loops on the beat. */
const MUSIC_LOOP_S = (32 * 4 * 60) / 84;
/** How loud the cricket loop plays inside the ambience bus. */
export const AMBIENCE_LEVEL = 0.16;
/**
 * The whole mic chain runs hot (soft clip, then a hard compressor), so its output is trimmed before
 * the speakers. Playtest: at the old level the game was far too loud next to everything else.
 */
export const OUTPUT_TRIM = 0.5;

/**
 * What the speakers should be playing: `world` (a call or its video: ambience on), `menu` (the
 * title screens: ambience, engine and siren off, menu music on) or `quiet` (the report after a call).
 */
export type Scene = 'world' | 'menu' | 'quiet';
let scene: Scene = 'menu';

/** What a body can land on that has a sound of its own. */
export type FallSurface = 'ground' | 'bin' | 'car' | 'fence' | 'water';
const FALLS = { bin: 'fallBin', car: 'fallCar', fence: 'fallFence', water: 'fallWater' } as const;
/** The siren's loudness at the car: measured to be as loud as the plain two-note one it replaced. */
const SIREN_LEVEL = 0.1;

export type Volumes = { master: number; sfx: number; radio: number; voice: number; music: number };
const volumes: Volumes = { master: 0.8, sfx: 1, radio: 1, voice: 1, music: 0.7 };

/** The last sounds played (newest last), for tests and debugging. */
export const audioLog: string[] = [];
const log = (name: string) => {
  if (name.startsWith('sting:')) record({ kind: 'sting', speaker: name.slice(6), bus: 'music' });
  else record({ kind: 'event', speaker: name });
  audioLog.push(name);
  if (audioLog.length > 60) audioLog.shift();
};

/** Mutes everything while a clip is rendered off-screen (the sounds of its events must not play). */
export function setSilenced(on: boolean): void {
  for (const m of [master, friends?.master]) if (m) m.gain.value = on ? 0 : volumes.master;
}

export function setVolumes(v: Partial<Volumes>): void {
  Object.assign(volumes, v);
  for (const m of [master, friends?.master]) if (m) m.gain.value = volumes.master;
  for (const b of [sfxBus, friends?.sfx]) if (b) b.gain.value = volumes.sfx;
  if (dryBus) dryBus.gain.value = volumes.sfx;
  for (const b of [radioBus, friends?.radio]) if (b) b.gain.value = volumes.radio;
  // Music skips the mic chain's compressor, so it sits a little lower to match.
  if (musicBus) musicBus.gain.value = volumes.master * volumes.music * 0.55;
}

/** The scene set last, and how loud the ambience and music beds are right now (for tests). */
export const sceneLevels = (): { scene: Scene; ambience: number; music: number; musicLoaded: boolean } => ({
  scene,
  ambience: ambBus?.gain.value ?? 0,
  music: musicFade?.gain.value ?? 0,
  musicLoaded: musicLoaded,
});

/**
 * Switches what plays. Leaving a call fades out the crickets, engine, siren and radio static,
 * so nothing from the scene carries on behind the menu; starting one brings the ambience back
 * from the top of its loop.
 */
export function setScene(next: Scene): void {
  const was = scene;
  scene = next;
  log(`scene:${next}`);
  if (!ctx) return;
  const t = ctx.currentTime;
  const world = next === 'world';
  if (world && was !== 'world') restartAmbience();
  ambBus?.gain.cancelScheduledValues(t);
  ambBus?.gain.setTargetAtTime(world ? 1 : 0, t, world ? 0.3 : 0.15);
  // Its beeps are booked a quarter of a minute ahead: cut the wire, or they carry on over the report.
  alarms?.disconnect();
  alarms = null;
  if (!world) {
    sfx.setSiren(0);
    sfx.setEngine(0);
    sfx.setSqueal(0);
    staticGain?.gain.cancelScheduledValues(t);
    staticGain?.gain.setValueAtTime(0, t);
  }
  if (next === 'menu') startMusic();
  musicFade?.gain.cancelScheduledValues(t);
  musicFade?.gain.setTargetAtTime(next === 'menu' ? 1 : 0, t, next === 'menu' ? 0.8 : 0.25);
}

/** What a building's alarm goes through (see `sfx.alarm`): made with the first one. */
let alarms: GainNode | null = null;
/** The game is paused, or going again: an alarm set off on the call waits with it. */
export function holdAlarms(held: boolean): void {
  if (alarms && ctx) alarms.gain.setTargetAtTime(held ? 0 : 1, ctx.currentTime, 0.03);
}

function restartAmbience(): void {
  if (!ctx || !ambBus || !ambBuf) return;
  ambRec?.src.stop();
  ambRec?.gain.disconnect();
  ambRec = loopSample(ambBuf, ambBus);
  // Crickets sit well under everything else (playtest: they drowned the scene).
  if (ambRec) ambRec.gain.gain.value = AMBIENCE_LEVEL;
}

/** The short musical stings (plan S6, made by tools/make-stings.py). */
export type Sting = 'shiftStart' | 'callAccepted' | 'clean' | 'disaster' | 'rankUp';
/** Plays a sting on the music volume, clean (not through the bodycam mic), at most one at a time. */
let lastSting = -99;
export function sting(name: Sting): void {
  if (!ctx || !musicBus) return;
  const now = ctx.currentTime;
  if (now - lastSting < 0.8) return;
  lastSting = now;
  const id = `sting_${name}`;
  if (playSample(id, musicBus, 0.9)) return log(`sting:${name}`);
  // Not loaded yet (the first sting of a session): play it if it arrives while still fitting.
  whenSample(id, () => {
    if (ctx && ctx.currentTime - now < 1.5 && playSample(id, musicBus, 0.9)) log(`sting:${name}`);
  });
}

/** Starts the menu loop once its file has loaded (it then keeps running, faded in and out). */
function startMusic(): void {
  if (musicStarted || !ctx || !musicFade) return;
  musicStarted = true;
  whenSample('menuMusic', (b) => {
    const l = loopSample(b, musicFade!);
    if (!l) return;
    l.src.loopStart = 0;
    l.src.loopEnd = Math.min(b.duration, MUSIC_LOOP_S);
    l.gain.gain.value = 1;
    musicLoaded = true;
    log('music:menu');
  });
}

/** The live audio graph once `initAudio` has run (voice chat plugs into it), else null. */
export function audioGraph(): { ctx: AudioContext; sfx: GainNode; radio: GainNode; dry: GainNode } | null {
  return ctx && sfxBus && radioBus && dryBus ? { ctx, sfx: sfxBus, radio: radioBus, dry: dryBus } : null;
}

/**
 * Where friends' voices go (net/voice.ts): the same buses and the same mic chain as the game's own sound, only without the
 * room's echo, and past everything that records. A bug video is sent away, and a friend never pressed Send.
 */
export function friendGraph(): { ctx: AudioContext; sfx: GainNode; radio: GainNode } | null {
  if (!ctx) return null;
  if (!friends) {
    const [sfx, radio, duck, master] = [
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
      ctx.createGain(),
    ];
    micChain(ctx, master).connect(ctx.destination);
    duck.connect(master);
    sfx.connect(duck);
    shoulderRadio(ctx, radio).connect(duck);
    friends = { sfx, radio, duck, master };
    setVolumes({});
  }
  return { ctx, sfx: friends.sfx, radio: friends.radio };
}

export function getVolumes(): Readonly<Volumes> {
  return volumes;
}

/** Fades the reverb to the listener's space. Cheap enough to call every frame: it only acts on a change. */
let wetSpace: Space | null = null;
export function setReverbSpace(sp: Space): void {
  if (!ctx || sp === wetSpace || !reverbWet.outdoors) return;
  wetSpace = sp;
  for (const s of SPACES) reverbWet[s].gain.setTargetAtTime(s === sp ? WET[s] : 0, ctx.currentTime, 0.35);
}

function makeCurve(drive: number): Float32Array<ArrayBuffer> {
  const n = 2048;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = Math.tanh((i / n) * 2 * drive - drive);
  return curve;
}

/**
 * Everything the player hears (game mix and music) as a MediaStream, for the bug clip recorder.
 * Null until the audio graph exists or where the browser can't make one.
 */
export function gameAudioStream(): MediaStream | null {
  if (tap) return tap.stream;
  if (!ctx || !outTrim || !musicBus || typeof ctx.createMediaStreamDestination !== 'function') return null;
  try {
    tap = ctx.createMediaStreamDestination();
  } catch {
    return null;
  }
  outTrim.connect(tap);
  musicBus.connect(tap);
  return tap.stream;
}

/** Microphones the game listens to (mic mode, co-op voice), mixed into the bug clip while in use. */
const clipMics: { stream: MediaStream; live: () => boolean; gain: GainNode | null }[] = [];

/**
 * Puts a microphone in the bug clip: heard there only while `live()` (the talk key is held, or the
 * co-op mic is not muted), never through the speakers.
 */
export function addMicToClip(stream: MediaStream, live: () => boolean): void {
  if (!clipMics.some((m) => m.stream === stream)) clipMics.push({ stream, live, gain: null });
}

/** Per frame while recording: opens each microphone into the clip and follows whether it is live. */
export function updateClipMics(): void {
  if (!ctx || !tap) return;
  for (let i = clipMics.length - 1; i >= 0; i--) {
    const m = clipMics[i]!;
    if (!m.stream.getAudioTracks().some((t) => t.readyState === 'live')) {
      m.gain?.disconnect();
      clipMics.splice(i, 1);
      continue;
    }
    if (!m.gain) {
      try {
        const g = ctx.createGain();
        g.gain.value = 0;
        ctx.createMediaStreamSource(m.stream).connect(g).connect(tap);
        m.gain = g;
      } catch {
        clipMics.splice(i, 1);
        continue;
      }
    }
    m.gain.gain.setTargetAtTime(m.live() ? 1 : 0, ctx.currentTime, 0.03);
  }
}

const readyHooks: (() => void)[] = [];
/** Runs `cb` once the audio graph exists (right away if it already does). */
export function whenAudioReady(cb: () => void): void {
  if (ctx) cb();
  else readyHooks.push(cb);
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
  buildGraph(ctx);
}

/** The bodycam mic: soft clipping, a hard compressor, and the trim that comes out. */
function micChain(ctx: AudioContext, from: AudioNode): GainNode {
  const shaper = ctx.createWaveShaper();
  shaper.curve = makeCurve(2.2);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18;
  comp.ratio.value = 8;
  const trim = ctx.createGain();
  trim.gain.value = OUTPUT_TRIM;
  from.connect(shaper).connect(comp).connect(trim);
  return trim;
}

/** Shoulder radio: telephone band, hard clipping. */
function shoulderRadio(ctx: AudioContext, from: AudioNode): AudioNode {
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 420;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 2800;
  const crunch = ctx.createWaveShaper();
  crunch.curve = makeCurve(5);
  return from.connect(hp).connect(lp).connect(crunch);
}

/** The buses, the mic chain and the loops. `taped`: for a clip's own sound (see `soundFor`), not the speakers. */
function buildGraph(ctx: AudioContext, taped = false): void {
  // A tape takes the loops that are here; one that lands later belongs to the speakers.
  const whenLoop: typeof whenSample = (name, cb) => {
    if (!taped || hasSample(name)) whenSample(name, cb);
  };
  master = ctx.createGain();
  outTrim = micChain(ctx, master);
  outTrim.connect(ctx.destination);
  duck = ctx.createGain();
  duck.connect(master);

  sfxBus = ctx.createGain();
  sfxBus.connect(duck);
  dryBus = ctx.createGain();
  dryBus.connect(duck);
  ambBus = ctx.createGain();
  if (taped) ambBus.gain.value = 0;
  ambBus.connect(duck);
  musicBus = ctx.createGain();
  musicBus.connect(ctx.destination);
  musicFade = ctx.createGain();
  musicFade.gain.value = 0;
  musicFade.connect(musicBus);
  // Reverb send: the sfx bus feeds one convolver per kind of space; only the listener's space is
  // turned up, and the levels glide when they walk through a door.
  reverbSend = ctx.createGain();
  reverbSend.gain.value = 0.35;
  sfxBus.connect(reverbSend);
  for (const sp of SPACES) {
    const conv = ctx.createConvolver();
    conv.buffer = makeImpulse(ctx, sp);
    const wet = ctx.createGain();
    wet.gain.value = sp === 'outdoors' ? WET[sp] : 0;
    reverbSend.connect(conv).connect(wet).connect(duck);
    reverbWet[sp] = wet;
  }
  radioBus = ctx.createGain();
  shoulderRadio(ctx, radioBus).connect(duck);
  setVolumes({});
  if (!taped) {
    initSamples(ctx);
    readyHooks.splice(0).forEach((cb) => cb());
  }

  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const loopNoise = (dest: AudioNode, freq: number, gain: number): GainNode => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(dest);
    src.start();
    return g;
  };
  const hiss = loopNoise(ambBus, 380, 0.05);
  staticGain = loopNoise(radioBus, 6000, 0);
  // Recorded loops take over from the synthesized ones as they load.
  whenLoop('ambience', (b) => {
    ambBuf = b;
    restartAmbience();
    hiss.gain.value = 0;
  });
  whenLoop('static', (b) => {
    const l = loopSample(b, radioBus!);
    if (!l) return;
    staticGain = l.gain;
    staticLevel = 0.2;
  });
  whenLoop('engine', (b) => (engineRec = loopSample(b, ambBus!)));
  whenLoop('siren', (b) => {
    // Its loudness by distance is worked out by the caller: the panner only says which side it is on.
    const place = ctx.createPanner();
    place.panningModel = 'equalpower';
    place.rolloffFactor = 0;
    place.connect(sfxBus!);
    const l = loopSample(b, place);
    if (l) sirenRec = { ...l, place };
    siren?.gain.setValueAtTime(0, ctx.currentTime);
  });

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
  // Whatever was asked for before the sound could start (the menu, usually) takes effect now.
  setScene(scene);
}

/** Moves the ears to the camera. `fwd` and `up` are unit vectors. */
export function setListener(pos: Vec3, fwd: Vec3, up: Vec3): void {
  ledgerListener(pos, fwd);
  if (!ctx) return;
  setReverbSpace(listenerSpace());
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

/**
 * What placing a voice in the world costs it. It was 2.2 (7 dB), from noise measured at one ear; taped as a player
 * hears it (both ears, 48 kHz, whole calls, Dec 24) that put people 2 to 3 dB over the officer's and dispatch's plain
 * talk. Everybody talks equally loud.
 */
export const PLACED_MAKE_UP = 1.6;
/** The same for shots, screams and the taser: they are not talk, and stay as loud as they were. */
const PLACED_NOISE = 2.2;
/**
 * Sounds people make without raising their voice, where the recording is louder than talk: how far each comes
 * down to be level with it (measured, Dec 23: a man out of breath was as loud as somebody shouting).
 */
const CALM: Record<string, number> = {
  winded_gasp: 0.52,
  fear_gasp: 0.72,
  w_gasp: 0.8,
  cuffed_sigh: 0.71,
  dying_groan: 0.67,
};
/** Where a sound goes: placed in the world when `at` is given, else straight into the bus. */
let hum: GainNode | null = null;
/** Four soft voices a hair out of tune with each other, through a filter that opens and closes slowly. */
function startHum(c: AudioContext, to: AudioNode | null): GainNode {
  const gain = c.createGain();
  gain.gain.value = 0;
  const low = c.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 620;
  low.connect(gain);
  if (to) gain.connect(to);
  const sway = (rate: number, depth: number, on: AudioParam) => {
    const lfo = c.createOscillator();
    const g = c.createGain();
    lfo.frequency.value = rate;
    g.gain.value = depth;
    lfo.connect(g).connect(on);
    lfo.start();
  };
  sway(0.13, 320, low.frequency);
  [98, 98.7, 146.4, 233.6].forEach((f, i) => {
    const o = c.createOscillator();
    o.type = i < 2 ? 'triangle' : 'sine';
    o.frequency.value = f;
    sway(0.21 + i * 0.09, 14 + i * 9, o.detune);
    o.connect(low);
    o.start();
  });
  return gain;
}
function out(at: Vec3 | undefined, bus: AudioNode | null = sfxBus): AudioNode | null {
  if (!ctx || !bus) return null;
  if (!at) return bus;
  const p = ctx.createPanner();
  // A wall or closed door in the way: quieter and dull.
  const occ = occlusionAt(`${Math.round(at.x)},${Math.round(at.z)}`, at.x, at.y, at.z);
  let first: AudioNode = p;
  if (occ.cutoff) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = occ.cutoff;
    const g = ctx.createGain();
    g.gain.value = occ.gain;
    lp.connect(g).connect(p);
    first = lp;
  }
  p.panningModel = 'HRTF';
  p.distanceModel = 'inverse';
  p.refDistance = 2;
  p.rolloffFactor = 1;
  p.positionX.value = occ.at.x;
  p.positionY.value = occ.at.y;
  p.positionZ.value = occ.at.z;
  p.connect(bus);
  return first;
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

/** Glass coming down after a crack: `n` pieces, each a little softer, `gap` seconds apart. */
function glassFalls(d: AudioNode | null, n: number, vol: number, from: number, gap: number): void {
  for (let i = 0; i < n; i++)
    noiseHit(
      d,
      0.09,
      6200 - i * 250,
      3600,
      vol - i * 0.03,
      'highpass',
      2,
      from + i * gap + Math.random() * 0.05,
    );
}
/** Steel on a hard floor. */
function rattle(at?: Vec3): void {
  const d = out(at);
  for (let i = 0; i < 5; i++) noiseHit(d, 0.05, 4200, 2200, 0.3 - i * 0.04, 'bandpass', 5, i * 0.06);
}

/** How loud a fire's roar is at its edge: well over the crickets, well under somebody talking. */
const FIRE_ROAR = 0.5;
/** How long one swell of a steady noise lasts: twice the time between them. */
export const SWELL_S = 0.5;
/** Up and down like half a sine wave, so two of them half a swell apart always add up to the same loudness. */
export const SWELL = Float32Array.from({ length: 33 }, (_, i) => Math.sin((Math.PI * i) / 32));

/** One swell of noise. Started every `SWELL_S / 2` seconds they run together into one steady sound. */
function noiseSwell(
  dest: AudioNode | null,
  freq: number,
  type: BiquadFilterType,
  q: number,
  vol: number,
): void {
  if (!ctx || !dest || !noise) return;
  const t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = noise;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = 0;
  g.gain.setValueCurveAtTime(
    SWELL.map((x) => x * vol),
    t,
    SWELL_S,
  );
  s.connect(f).connect(g).connect(dest);
  s.start(t, Math.random() * 1.9);
  s.stop(t + SWELL_S);
}

/** The synth pieces, for sound modules that live in their own files (see toolSounds.ts). */
export const synth = { noiseHit, noiseSwell, tone, log, out, bus: (): AudioNode | null => sfxBus };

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

/** A high whine that fades over a few seconds while the rest of the sound dips; longer and louder indoors. */
function earRing(strength: number): void {
  if (!ctx || !master || !duck || strength < 0.15) return;
  const t = ctx.currentTime;
  if (t < ringTill - 1) return; // one ring at a time
  const indoors = listenerSpace() !== 'outdoors';
  const dur = (indoors ? 3.6 : 1.8) * strength + 0.6;
  const vol = (indoors ? 0.05 : 0.025) * strength;
  ringTill = t + dur;
  log('ring');
  tone(master, 3900, dur, vol, 'sine', 3700, 0.04);
  tone(master, 5200, dur * 0.7, vol * 0.35, 'sine', undefined, 0.04);
  for (const d of [duck, friends?.duck]) {
    d?.gain.cancelScheduledValues(t);
    d?.gain.setTargetAtTime(1 - 0.5 * strength, t, 0.03);
    d?.gain.setTargetAtTime(1, t + dur * 0.55, dur * 0.25);
  }
}

/** Car horns sounding now (ends, in audio-clock seconds) and when the last one started: so a jam is a honk or two. */
const hornEnds: number[] = [];
let hornLast = -1;
/** A horn is heard out to this far (m); past it, nothing. */
export const HORN_RANGE = 70;

export const sfx = {
  /**
   * A car horn placed at the car (plan 16 N7): two saw tones a third apart, a short flat blast. `rage` is
   * the long blare of a driver having a moment (a wobble in the pitch, held longer). Quieter with distance
   * (and nothing past `HORN_RANGE`), and never more than three at once or two within a fifth of a second.
   */
  trafficHorn(at: Vec3, rage = false) {
    if (!ctx || !sfxBus) return;
    const l = listenerPos();
    const d = Math.hypot(at.x - l.x, at.y - l.y, at.z - l.z);
    if (d > HORN_RANGE) return;
    const now = ctx.currentTime;
    while (hornEnds.length && hornEnds[0]! <= now) hornEnds.shift();
    if (hornEnds.length >= 3 || (!rage && now - hornLast < 0.2)) return;
    log(rage ? 'carRage' : 'carHorn');
    const dur = rage ? 0.75 : 0.28 + Math.random() * 0.14;
    hornLast = now;
    hornEnds.push(now + dur + 0.08);
    hornEnds.sort((a, b) => a - b);
    const dest = out(at);
    if (!dest) return;
    // Quieter with distance on top of the panner's own roll-off, so a far horn is a murmur, not a siren.
    const near = Math.max(0, 1 - d / HORN_RANGE);
    const pitch = 0.94 + Math.random() * 0.12;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.16 * near * near + 0.01, now + 0.02);
    g.gain.setValueAtTime(0.16 * near * near + 0.01, now + dur);
    g.gain.linearRampToValueAtTime(0.0005, now + dur + 0.07);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1900;
    g.connect(lp).connect(dest);
    for (const f of [420, 525]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f * pitch;
      if (rage) {
        // Leaning on it: the pitch wavers a little.
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        lfo.frequency.value = 7;
        depth.gain.value = 9;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(now);
        lfo.stop(now + dur + 0.1);
      }
      o.connect(g);
      o.start(now);
      o.stop(now + dur + 0.1);
    }
  },
  /** Hit confirm: a sharp crack and a low thump on top of the shot, so a landed hit feels different from a miss. */
  hitConfirm() {
    log('hitConfirm');
    if (!sfxBus) return;
    noiseHit(sfxBus, 0.07, 6500, 1500, 0.35);
    tone(sfxBus, 110, 0.2, 0.55, 'sine', 45);
  },
  /** The end-of-shift card landing: a low thud, then a paper-stamp crack. UI sound, not placed in the world. */
  cardSlam() {
    log('cardSlam');
    if (!sfxBus) return;
    tone(sfxBus, 120, 0.28, 0.7, 'sine', 40);
    noiseHit(sfxBus, 0.15, 900, 200, 0.4, 'lowpass', 0.7, 0.02);
  },
  cardStamp() {
    log('cardStamp');
    if (!sfxBus) return;
    noiseHit(sfxBus, 0.08, 6000, 300, 0.8, 'highpass', 0.7);
    tone(sfxBus, 90, 0.3, 0.4, 'square', 45);
  },
  /** Officer's own shot when `at` is missing; otherwise a shot placed in the world. */
  shot(at?: Vec3) {
    log('shot');
    const l = listenerPos();
    earRing(ringStrength(at ? Math.hypot(at.x - l.x, at.y - l.y, at.z - l.z) : 0));
    const d = out(at);
    // Twice the recording: it dips the world as it goes off, itself included, and came out softer than talk.
    if (playSample('shot', d, at ? 2 * PLACED_NOISE : 2))
      return void playSample('shotTail', sfxBus, 0.5, 0.04);
    noiseHit(d, 0.32, 7000, 700, 1.6);
    tone(d, 110, 0.18, 1.4, 'sine', 38);
    noiseHit(sfxBus, 1.2, 900, 200, 0.12, 'lowpass', 0.7, 0.05); // the street's echo, not placed
  },
  /** The shotgun's extra weight on top of `shot`: a low thump and a longer roll. */
  boom(at?: Vec3) {
    log('boom');
    const d = out(at);
    tone(d, 62, 0.34, 1.6, 'sine', 30);
    noiseHit(d, 0.5, 2400, 300, 1.2, 'lowpass', 0.8);
    noiseHit(sfxBus, 1.6, 600, 140, 0.14, 'lowpass', 0.7, 0.07);
  },
  /** Plan 16 N3: a danger tell. Leather creak and a short rising scrape: someone is about to do something. */
  tell(at?: Vec3) {
    log('tell');
    const d = out(at);
    if (playSample('tell', d, 0.8)) return;
    noiseHit(d, 0.22, 700, 2200, 0.35, 'bandpass', 2.5);
    tone(d, 140, 0.3, 0.22, 'triangle', 220);
  },
  /** The bodycam's two-tone power-off beep (high, then low), with the button's click. */
  camOff() {
    log('camOff');
    noiseHit(sfxBus, 0.015, 3000, 2000, 0.2, 'highpass', 1);
    tone(sfxBus, 880, 0.11, 0.22, 'square', undefined, 0.02);
    tone(sfxBus, 660, 0.16, 0.22, 'square', undefined, 0.15);
  },
  /** A phone ringing in somebody's pocket: two short trills, muffled by the cloth. */
  phone(at?: Vec3) {
    log('phone');
    const d = out(at);
    for (const start of [0, 0.42])
      for (let i = 0; i < 6; i++)
        tone(d, i % 2 ? 1180 : 940, 0.05, 0.16, 'triangle', undefined, start + i * 0.055);
  },
  /** A car answering its key fob: two short chirps and the locks. */
  fob(at?: Vec3) {
    log('fob');
    const d = out(at);
    for (const start of [0, 0.4]) {
      tone(d, 2050, 0.07, 0.3, 'square', 2350, start);
      noiseHit(d, 0.05, 900, 300, 0.35, 'lowpass', 0.8, start + 0.02);
    }
  },
  /** An electric hedge trimmer indoors, given one squeeze by somebody who shouldn't: winds up, chatters, stops. */
  trimmer(at?: Vec3) {
    log('trimmer');
    const d = out(at);
    tone(d, 70, 0.18, 0.3, 'sawtooth', 118);
    tone(d, 118, 0.75, 0.3, 'sawtooth', 124, 0.18);
    tone(d, 122, 0.3, 0.22, 'sawtooth', 45, 0.93);
    for (let i = 0; i < 16; i++) noiseHit(d, 0.025, 3200, 2400, 0.22, 'bandpass', 2, 0.14 + i * 0.052);
  },
  /** A loaf from Tuesday on a counter: it doesn't sound like bread. */
  breadKnock(at?: Vec3) {
    log('breadKnock');
    const d = out(at);
    for (const start of [0, 0.24]) {
      tone(d, 310, 0.07, 0.5, 'triangle', 190, start);
      noiseHit(d, 0.03, 2600, 900, 0.4, 'bandpass', 1.4, start);
    }
  },
  /** A diaper on the move: thin plastic, three uneven rustles. */
  crinkle(at?: Vec3) {
    log('crinkle');
    const d = out(at);
    for (const [start, len, vol] of [
      [0, 0.09, 0.3],
      [0.13, 0.05, 0.2],
      [0.24, 0.12, 0.34],
      [0.42, 0.06, 0.18],
    ] as const) {
      noiseHit(d, len, 5200, 3000, vol, 'bandpass', 0.9, start);
      noiseHit(d, len * 0.4, 7600, 5200, vol * 0.6, 'highpass', 0.7, start + len * 0.5);
    }
  },
  /** The same diaper, full: a wet press, a bubble or three, and it lets go again. */
  squish(at?: Vec3) {
    log('squish');
    const d = out(at);
    noiseHit(d, 0.2, 520, 190, 0.6, 'lowpass', 3);
    for (const [start, hz, vol] of [
      [0.06, 150, 0.3],
      [0.15, 215, 0.24],
      [0.22, 170, 0.26],
    ] as const)
      tone(d, hz, 0.06, vol, 'sine', hz * 1.9, start);
    noiseHit(d, 0.13, 260, 900, 0.42, 'bandpass', 4, 0.3);
    tone(d, 105, 0.12, 0.2, 'triangle', 70, 0.3);
  },
  /** Petrol catching: a soft heavy whoomp, then air rushing in. */
  fireUp(at?: Vec3) {
    log('fireUp');
    const d = out(at);
    tone(d, 95, 0.55, 0.8, 'sine', 32);
    noiseHit(d, 0.7, 900, 160, 0.75, 'lowpass', 0.7);
    noiseHit(d, 1.1, 420, 240, 0.35, 'bandpass', 0.6, 0.15);
  },
  /**
   * A quarter of a second of something burning, called once every quarter second while it does: a low roar
   * and its hiss, each a swell that hands over to the next one, and a snap or two on top.
   */
  fireBurn(at?: Vec3) {
    const d = out(at);
    const flare = 0.85 + Math.random() * 0.3;
    noiseSwell(d, 260, 'lowpass', 0.6, FIRE_ROAR * flare);
    noiseSwell(d, 900, 'bandpass', 0.5, FIRE_ROAR * 0.55 * flare);
    for (let i = 0; i < 3; i++)
      if (Math.random() < 0.6) noiseHit(d, 0.03, 3800, 1800, 0.5, 'bandpass', 2.5, Math.random() * 0.25);
  },
  /** Patted out: a hiss. */
  fireOut(at?: Vec3) {
    log('fireOut');
    noiseHit(out(at), 0.9, 4200, 1800, 0.16, 'highpass', 0.6);
  },
  /** The bell over a shop door. */
  shopBell(at?: Vec3) {
    log('shopBell');
    const d = out(at);
    for (const [start, vol] of [
      [0, 0.24],
      [0.16, 0.15],
      [0.3, 0.09],
    ] as const) {
      tone(d, 2093, 0.7, vol, 'sine', undefined, start);
      tone(d, 5274, 0.35, vol * 0.4, 'sine', undefined, start);
    }
  },
  taser(at?: Vec3) {
    log('taser');
    const d = out(at);
    if (playSample('taser', d, 0.8)) return;
    for (let i = 0; i < 14; i++) noiseHit(d, 0.05, 3500, 2500, 0.35, 'bandpass', 4, i * 0.055);
    tone(d, 70, 0.8, 0.15, 'square');
  },
  /**
   * A man riding the lightning: one long yell that climbs, with the taser's own rattle shaking it
   * ("a-a-a-a-a-agh"), and the crackle of the cycle under it. Synthesized, so it needs no clip.
   */
  /**
   * A person's voice from the recording session (sfx/<name>_<n>): plays one random recording from the first of
   * `names` that has any. Returns false (and stays silent) when none of them has a recording yet.
   */
  /**
   * A recorded vocal sound. `pick` (see `voicePick`) keeps one person on the same recording and take
   * every time, so a suspect never yelps in somebody else's voice (ChatGPT's bug list, Dec 19).
   */
  voice(names: string[], at?: Vec3, vol = 0.9, delay = 0, pick?: number): boolean {
    // A woman makes her own sounds where there are any; otherwise the man's, pitched well up.
    const woman = womanPick(pick);
    const hers = woman
      ? [...new Set(names.map((n) => WOMAN_SOUND[n]).filter((n): n is string => !!n && hasSample(n)))]
      : [];
    const have = hers.length ? hers : names.filter(hasSample);
    if (!have.length) return false;
    const name = have[pick === undefined ? Math.floor(Math.random() * have.length) : pick % have.length]!;
    log(name);
    return playSample(
      name,
      out(at),
      vol * (CALM[name] ?? 1) * (at ? PLACED_NOISE : 1),
      delay,
      voiceRate(pick) * (woman && !hers.length ? WOMAN_PITCH : 1),
      pick === undefined ? undefined : Math.floor(pick / 7),
    );
  },
  tasedScream(at?: Vec3, seconds = 2.4, pick?: number) {
    log('tasedScream');
    const d = out(at);
    // The recorded session first: a short yelp for a flash of the taser, the long screams for a full cycle.
    const woman = womanPick(pick);
    const hers = woman && hasSample('w_taser_scream');
    const heard = hers
      ? ['w_taser_scream']
      : (seconds > 2
          ? ['taser_scream_long', 'taser_mama', 'taser_scream_short']
          : ['taser_scream_short']
        ).filter(hasSample);
    const which =
      pick === undefined ? Math.floor(Math.random() * heard.length) : pick % Math.max(1, heard.length);
    if (
      heard.length &&
      playSample(
        heard[which]!,
        d,
        at ? PLACED_NOISE : 1,
        0,
        voiceRate(pick) * (woman && !hers ? WOMAN_PITCH : 1),
        pick === undefined ? undefined : Math.floor(pick / 7),
      )
    ) {
      // (A chopped-up second voice used to run over his own words from here: it sounded like a robot. Eric, Dec 26.)
      return;
    }
    if (!ctx || !d) return;
    const t = ctx.currentTime;
    const voice = ctx.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(210, t);
    voice.frequency.exponentialRampToValueAtTime(430, t + 0.25);
    voice.frequency.exponentialRampToValueAtTime(520, t + seconds * 0.6);
    voice.frequency.exponentialRampToValueAtTime(260, t + seconds);
    // The shake: his whole chest is being drummed about fourteen times a second.
    const shake = ctx.createOscillator();
    shake.type = 'square';
    shake.frequency.value = 14;
    const shakeDepth = ctx.createGain();
    shakeDepth.gain.value = 0.45;
    const trem = ctx.createGain();
    trem.gain.value = 0.55;
    shake.connect(shakeDepth).connect(trem.gain);
    const wobble = ctx.createGain();
    wobble.gain.value = 28;
    shake.connect(wobble).connect(voice.frequency);
    // An open "aah": two mouth resonances.
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0005, t);
    env.gain.exponentialRampToValueAtTime(0.5, t + 0.06);
    env.gain.setValueAtTime(0.5, t + seconds * 0.8);
    env.gain.exponentialRampToValueAtTime(0.0005, t + seconds);
    for (const [f, q, g] of [
      [820, 5, 1],
      [1250, 7, 0.6],
      [2700, 6, 0.25],
    ] as const) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const fg = ctx.createGain();
      fg.gain.value = g;
      voice.connect(trem).connect(bp).connect(fg).connect(env);
    }
    env.connect(d);
    voice.start(t);
    shake.start(t);
    voice.stop(t + seconds + 0.05);
    shake.stop(t + seconds + 0.05);
    for (let i = 0; i < Math.floor(seconds / 0.07); i++)
      noiseHit(d, 0.04, 4200, 2600, 0.12, 'bandpass', 5, i * 0.07);
  },
  /** Pepper spray: a long hiss from the can. */
  spray(at?: Vec3) {
    log('spray');
    const d = out(at);
    noiseHit(d, 0.7, 5200, 3800, 0.3, 'highpass', 0.8);
    noiseHit(d, 0.5, 2600, 2200, 0.18, 'bandpass', 2, 0.05);
  },
  /** One puff of a fire extinguisher; five of them a second run together into a roar. */
  extinguisher(at?: Vec3) {
    log('extinguisher');
    const d = out(at);
    noiseHit(d, 0.34, 1800, 1100, 0.26, 'lowpass', 0.7);
    noiseHit(d, 0.3, 5200, 4200, 0.12, 'highpass', 0.8);
  },
  /** A fistful of powder in the face: a soft slap of air, and the grit after it. */
  powder(at?: Vec3) {
    log('powder');
    const d = out(at);
    noiseHit(d, 0.22, 700, 260, 0.5, 'lowpass', 0.8);
    noiseHit(d, 0.6, 3200, 1500, 0.16, 'bandpass', 0.9, 0.04);
  },
  /** What the powder sounds like from the inside: a low chord that never quite settles (0 to stop). */
  tripHum(level: number) {
    if (!ctx) return;
    if (level <= 0 && !hum) return;
    hum ??= startHum(ctx, sfxBus);
    hum.gain.setTargetAtTime(Math.min(1, level) * 0.055, ctx.currentTime, 0.2);
  },
  /** Radio key-up: squelch, a bed of static for `dur` seconds, then the closing chirp. */
  radio(dur = 0) {
    log('radio');
    if (!playSample('radioOn', radioBus, 0.8)) noiseHit(radioBus, 0.14, 2200, 1800, 0.35, 'bandpass', 1.2);
    if (!ctx || !staticGain) return;
    const t = ctx.currentTime;
    staticGain.gain.cancelScheduledValues(t);
    staticGain.gain.setValueAtTime(staticLevel, t + 0.1);
    staticGain.gain.setValueAtTime(0, t + 0.1 + dur);
    if (!playSample('radioOff', radioBus, 0.8, 0.12 + dur))
      noiseHit(radioBus, 0.1, 2600, 2000, 0.3, 'bandpass', 1.5, 0.12 + dur);
  },
  /**
   * The hiss under dispatch's voice: on as the line starts, off as it ends (with the closing chirp, unless
   * the line was cut off by somebody talking).
   */
  radioBed(on: boolean, chirp = false) {
    if (on) {
      log('radio');
      if (!playSample('radioOn', radioBus, 0.8)) noiseHit(radioBus, 0.14, 2200, 1800, 0.35, 'bandpass', 1.2);
    }
    if (!ctx || !staticGain) return;
    const t = ctx.currentTime;
    if (!on && !bedOn) return;
    bedOn = on;
    staticGain.gain.cancelScheduledValues(t);
    staticGain.gain.setValueAtTime(on ? staticLevel : 0, t);
    if (chirp && !playSample('radioOff', radioBus, 0.8))
      noiseHit(radioBus, 0.1, 2600, 2000, 0.3, 'bandpass', 1.5);
  },
  /** A radio key-up or key-down: the short burst of static on a shoulder mic. */
  squelch(open: boolean) {
    log(open ? 'squelch:open' : 'squelch:close');
    if (playSample(open ? 'radioOn' : 'radioOff', radioBus, 0.7)) return;
    noiseHit(radioBus, open ? 0.06 : 0.11, 2400, 1600, open ? 0.22 : 0.3, 'bandpass', 1.1);
  },
  step(surface: Surface = 'grass') {
    log(`step:${surface}`);
    if (playSample(`step_${surface}`, sfxBus, 0.55)) return;
    const [dur, f0, f1, vol, type, q, bursts] = STEPS[surface];
    noiseHit(sfxBus, dur, f0, f1, vol, type, q);
    for (let i = 1; i <= bursts; i++)
      noiseHit(sfxBus, 0.03, f0 * 1.2, f1, vol * 0.6, type, q, i * 0.025 + Math.random() * 0.01);
  },
  thud(at?: Vec3) {
    log('thud');
    const d = out(at);
    if (playSample('thud', d, 0.9)) return;
    tone(d, 80, 0.12, 0.5, 'sine', 40);
    noiseHit(d, 0.08, 900, 200, 0.3);
  },
  /** A body landing: what it lands on is what is heard (see `fallSurface.ts`). */
  fall(on: FallSurface, at?: Vec3) {
    if (on === 'ground') return sfx.thud(at);
    log(`fall:${on}`);
    const d = out(at);
    if (playSample(FALLS[on], d, 0.7)) return;
    tone(d, 80, 0.12, 0.5, 'sine', 40);
    if (on === 'water') noiseHit(d, 0.6, 1800, 500, 0.4, 'bandpass', 0.8);
    else for (let i = 0; i < 4; i++) noiseHit(d, 0.08, 2600, 900, 0.28 - i * 0.05, 'bandpass', 4, i * 0.09);
  },
  /** A fist that lands. */
  punch(at?: Vec3) {
    log('punch');
    const d = out(at);
    if (playSample('punch', d, 0.75)) return;
    tone(d, 90, 0.12, 0.6, 'sine', 45);
    noiseHit(d, 0.07, 1400, 300, 0.4);
  },
  /** An arm going through the air, `delay` seconds from now: all there is to hear of a punch that misses. */
  swing(at?: Vec3, delay = 0) {
    log('swing');
    const d = out(at);
    if (!playSample('swing', d, 0.45, delay)) noiseHit(d, 0.24, 500, 1500, 0.2, 'bandpass', 1.2, delay);
  },
  /** A car into something hard: a scrape is a knock, full speed is the whole front of the car. */
  carCrash(at?: Vec3, speed = 12) {
    log('carCrash');
    const d = out(at);
    const hard = Math.min(1, Math.max(0.35, speed / 18));
    if (playSample('carCrash', d, 0.95 * hard)) return;
    tone(d, 70, 0.3, hard, 'sine', 34);
    noiseHit(d, 0.45, 1800, 200, 0.9 * hard, 'lowpass', 0.8);
  },
  cuff(at?: Vec3) {
    log('cuff');
    const d = out(at);
    if (playSample('cuff', d, 0.8)) return;
    tone(d, 2300, 0.05, 0.25, 'triangle');
    tone(d, 1900, 0.06, 0.25, 'triangle', undefined, 0.09);
    tone(d, 2100, 0.05, 0.2, 'triangle', undefined, 0.3);
  },
  /** A door or gate swinging: hinge creak then a latch (closing) or a knock against the stop. */
  door(at: Vec3 | undefined, kind: 'door' | 'gate', open: boolean, peek = false) {
    log(`${kind}:${peek ? 'peek' : open ? 'open' : 'close'}`);
    const d = out(at);
    const rec = peek ? 'doorPeek' : `${kind}${open ? 'Open' : 'Close'}`;
    if (playSample(rec, d, 0.8)) return;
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
  /** One that won't stay open: it slams, a boot knocks a wedge in under it, or it creaks against the wedge. */
  stickyDoor(at: Vec3 | undefined, how: 'slam' | 'wedge' | 'creak') {
    log(`door:${how}`);
    const d = out(at);
    if (how === 'creak') {
      if (playSample('doorPeek', d, 0.6)) return;
      tone(d, 300, 0.5, 0.05, 'sawtooth', 235);
    } else if (how === 'wedge') {
      tone(d, 150, 0.08, 0.5, 'sine', 80);
      noiseHit(d, 0.1, 1900, 700, 0.35, 'bandpass', 2, 0.05);
    } else {
      tone(d, 82, 0.2, 1, 'sine', 38);
      noiseHit(d, 0.14, 2200, 320, 0.8, 'lowpass', 0.8);
      noiseHit(d, 0.25, 900, 500, 0.15, 'bandpass', 4, 0.12);
    }
  },
  /** A door kicked in: boot thud, splintering frame, the door slamming the wall. */
  kick(at?: Vec3) {
    log('door:kick');
    const d = out(at);
    if (playSample('kick', d, 1)) return;
    tone(d, 70, 0.16, 1.1, 'sine', 35);
    noiseHit(d, 0.22, 2600, 500, 0.9, 'bandpass', 1.2);
    noiseHit(d, 0.12, 1800, 300, 0.7, 'lowpass', 0.8, 0.18);
    tone(d, 95, 0.12, 0.8, 'sine', 45, 0.2);
  },
  /** Trying a locked door: the handle rattles. */
  locked(at?: Vec3) {
    log('door:locked');
    const d = out(at);
    if (playSample('locked', d, 0.8)) return;
    for (let i = 0; i < 3; i++) noiseHit(d, 0.04, 2400, 1600, 0.25, 'bandpass', 4, i * 0.07);
  },
  /** A tyre going over a spike strip: the bang, then the air leaving. */
  tyre(at?: Vec3) {
    log('tyre');
    const d = out(at);
    tone(d, 110, 0.09, 0.9, 'sine', 50);
    noiseHit(d, 0.06, 3200, 900, 0.8, 'bandpass', 1.5);
    noiseHit(d, 1.1, 5200, 2600, 0.22, 'highpass', 0.7, 0.05);
  },
  /** Tyres letting go on a wet road: a long squeal that wanders down as it slows. */
  skid(at?: Vec3) {
    log('skid');
    const d = out(at);
    tone(d, 1050, 1.5, 0.1, 'sawtooth', 620);
    tone(d, 1390, 1.1, 0.06, 'sawtooth', 760, 0.12);
    noiseHit(d, 1.6, 2600, 1100, 0.3, 'bandpass', 1.4);
  },
  /** A car going into a building: the thump, the wall giving way, then glass coming down for a while. */
  crash(at?: Vec3) {
    log('crash');
    const d = out(at);
    playSample('carCrash', d, 0.8);
    tone(d, 70, 0.35, 1, 'sine', 32);
    noiseHit(d, 0.5, 900, 120, 1, 'lowpass', 0.8);
    noiseHit(d, 0.9, 2600, 500, 0.5, 'bandpass', 0.9, 0.04);
    glassFalls(d, 9, 0.34, 0.15, 0.11);
    // The hubcap ringing off down the road.
    tone(d, 1320, 1.4, 0.07, 'triangle', 1180, 0.5);
  },
  /** A bottle broken over somebody: one crack, and the pieces coming down. */
  glass(at?: Vec3) {
    log('glass');
    const d = out(at);
    noiseHit(d, 0.07, 5200, 2400, 0.7, 'bandpass', 1.2);
    glassFalls(d, 6, 0.4, 0.04, 0.05);
  },
  /** A car window going: the crack, then its bits falling on the road and the seat. */
  carGlass(at?: Vec3) {
    log('carGlass');
    const d = out(at);
    noiseHit(d, 0.05, 5200, 2400, 0.7, 'highpass', 0.8);
    for (let i = 0; i < 6; i++)
      noiseHit(d, 0.05, 6400 - i * 300, 4200, 0.26 - i * 0.03, 'highpass', 2.2, 0.05 + i * 0.055);
  },
  /** The building's alarm afterwards: two notes, over and over, for a quarter of a minute. */
  alarm(at?: Vec3) {
    log('alarm');
    if (!ctx || !sfxBus) return;
    // On a tap of its own, so leaving the call or pausing it can shut it up.
    alarms ??= ctx.createGain();
    alarms.connect(sfxBus);
    const d = out(at, alarms);
    for (let i = 0; i < 30; i++) tone(d, i % 2 ? 760 : 960, 0.42, 0.11, 'square', undefined, 0.9 + i * 0.5);
  },
  /** A crate of ammo set down hard: the thump, and everything in it jumping. */
  crate(at?: Vec3) {
    log('crate');
    const d = out(at);
    tone(d, 105, 0.14, 0.8, 'sine', 48);
    noiseHit(d, 0.08, 1500, 400, 0.5, 'lowpass', 0.9);
    for (let i = 0; i < 4; i++) noiseHit(d, 0.04, 4600, 2600, 0.16, 'bandpass', 5, 0.03 + i * 0.045);
  },
  /** Filling your belt: magazines going into pouches, one after another. */
  stockUp() {
    log('stockUp');
    for (let i = 0; i < 4; i++) {
      noiseHit(sfxBus, 0.05, 2600, 900, 0.24, 'bandpass', 2.5, i * 0.13);
      tone(sfxBus, 720 + (i % 2) * 130, 0.035, 0.12, 'square', undefined, 0.03 + i * 0.13);
    }
  },
  /** The cruiser put right: a last ratchet, a slap on the hood. */
  fixed(at?: Vec3) {
    log('fixed');
    const d = out(at);
    for (let i = 0; i < 7; i++) noiseHit(d, 0.025, 4200, 2600, 0.3, 'bandpass', 6, i * 0.05);
    tone(d, 160, 0.12, 0.6, 'sine', 80, 0.48);
    noiseHit(d, 0.06, 1300, 500, 0.5, 'bandpass', 1.2, 0.48);
  },
  /** A spike strip thrown out across the road: steel clattering on tarmac. */
  strip(at?: Vec3) {
    log('strip');
    rattle(at);
  },
  /** Something of steel let go of, or picked up in a heap: the same clatter. */
  clatter(at?: Vec3) {
    log('clatter');
    rattle(at);
  },
  /** A train horn, very close: a loud two-note chord with no train behind it. */
  horn(at?: Vec3) {
    log('horn');
    const d = out(at);
    for (const f of [311, 370, 466]) tone(d, f, 1.6, 0.18, 'sawtooth', f * 0.98);
  },
  /** A two-note car horn, half a second. */
  carHorn() {
    log('carHorn');
    if (!sfxBus) return;
    tone(sfxBus, 392, 0.55, 0.14, 'sawtooth');
    tone(sfxBus, 494, 0.55, 0.14, 'sawtooth');
  },
  /** A very quiet tick under the mouse as it crosses a menu button. */
  hoverTick: () => (log('hoverTick'), tone(sfxBus, 900, 0.04, 0.05, 'sine')),
  click: () => (log('click'), playSample('click', sfxBus, 0.7) || tone(sfxBus, 1500, 0.03, 0.2, 'square')),
  reload() {
    log('reload');
    if (playSample('reload', sfxBus, 0.8)) return;
    tone(sfxBus, 900, 0.04, 0.2, 'square');
    tone(sfxBus, 600, 0.05, 0.25, 'square', undefined, 0.25);
  },
  whiz: () => (
    log('whiz'),
    playSample('whiz', sfxBus, 0.7) || noiseHit(sfxBus, 0.18, 5000, 1500, 0.25, 'bandpass', 3)
  ),
  setEngine(v: number, rev = 0) {
    if (engineRec && ctx) {
      engineRec.gain.gain.setTargetAtTime(v * 4, ctx.currentTime, 0.1);
      engineRec.src.playbackRate.setTargetAtTime(0.75 + rev * 0.9, ctx.currentTime, 0.1);
      if (engine) engine.gain.value = 0;
      return;
    }
    if (engine) engine.gain.value = v;
    // Idle at 46 Hz, up to about 120 Hz at full speed.
    if (engineOsc && ctx) engineOsc.frequency.setTargetAtTime(46 + rev * 75, ctx.currentTime, 0.1);
  },
  /** Tyres sliding over the road: rubber stuttering, so noise rung at a few pitches. `v` 0 is off, `rev` the speed. */
  setSqueal(v: number, rev = 0) {
    if (v > 0 && !squeal?.gain.gain.value) log('squeal');
    if (!ctx || !sfxBus || !noise || (!squeal && !v)) return;
    if (!squeal) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const rings = SQUEAL_AT.map(([hz, q, loud]) => {
        const f = ctx!.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = hz;
        f.Q.value = q;
        const g = ctx!.createGain();
        g.gain.value = loud;
        src.connect(f).connect(g).connect(gain);
        return f;
      });
      gain.connect(sfxBus);
      src.start();
      squeal = { gain, rings };
    }
    const t = ctx.currentTime;
    squeal.gain.gain.setTargetAtTime(v, t, v ? 0.05 : 0.09);
    squeal.rings.forEach((f, i) =>
      f.frequency.setTargetAtTime(
        SQUEAL_AT[i]![0] * (0.82 + rev * 0.3 + Math.sin(t * (9 + i * 4)) * 0.03),
        t,
        0.05,
      ),
    );
  },
  /**
   * Siren loudness, 0 (off) to 1; `at`: where that car is, so it goes by from one side to the other; `rate`: its
   * pitch, higher coming at you and lower going away.
   */
  setSiren(v: number, at?: Vec3, rate = 1) {
    if (sirenRec && ctx) {
      const t = ctx.currentTime;
      sirenRec.gain.gain.setTargetAtTime(v * SIREN_LEVEL, t, 0.05);
      sirenRec.src.playbackRate.setTargetAtTime(rate, t, 0.08);
      if (!at) return;
      const p = sirenRec.place;
      p.positionX.setTargetAtTime(at.x, t, 0.04);
      p.positionY.setTargetAtTime(at.y, t, 0.04);
      p.positionZ.setTargetAtTime(at.z, t, 0.04);
    } else if (siren && ctx) siren.gain.setTargetAtTime(v * 0.09, ctx.currentTime, 0.05);
  },
};

/** Everything above that belongs to one set of speakers. */
const wiring = () => ({
  ctx,
  master,
  outTrim,
  tap,
  sfxBus,
  dryBus,
  duck,
  reverbSend,
  ringTill,
  radioBus,
  ambBus,
  friends,
  noise,
  engine,
  engineOsc,
  squeal,
  siren,
  staticGain,
  staticLevel,
  bedOn,
  engineRec,
  sirenRec,
  ambRec,
  ambBuf,
  musicBus,
  musicFade,
  musicStarted,
  musicLoaded,
  scene,
  alarms,
  lastSting,
  wetSpace,
  hum,
  wet: { ...reverbWet },
  vol: { ...volumes },
});
function rewire(w: ReturnType<typeof wiring>): void {
  ({
    ctx,
    master,
    outTrim,
    tap,
    sfxBus,
    dryBus,
    duck,
    reverbSend,
    ringTill,
    radioBus,
    ambBus,
    friends,
    noise,
    engine,
    engineOsc,
    squeal,
    siren,
    staticGain,
    staticLevel,
    bedOn,
    engineRec,
    sirenRec,
    ambRec,
    ambBuf,
    musicBus,
    musicFade,
    musicStarted,
    musicLoaded,
    scene,
    alarms,
    lastSting,
    wetSpace,
    hum,
  } = w);
  for (const s of SPACES) delete (reverbWet as Partial<typeof reverbWet>)[s];
  Object.assign(reverbWet, w.wet);
  Object.assign(volumes, w.vol);
  useSampleContext(ctx);
}
const UNWIRED = wiring();

/** Runs `fn` with every sound it makes going onto a clip's tape instead of to the speakers. */
export type OnTape = <T>(fn: () => T) => T;
let taping: OnTape | null = null;
/** Whether what is played now goes onto a clip's tape. */
export const onTape = (): boolean => !!taping;
/** `fn`, for later: what it plays then goes where sounds go now, to the speakers or onto the tape. */
export function sameSound(fn: () => void): () => void {
  const t = taping;
  return t ? () => t(fn) : fn;
}

/**
 * A second, complete set of buses on `c`, for the sound of a clip: the same mix as in the game, at the
 * volumes the game comes with (somebody who plays with the sound off still shares a clip that has it).
 * It is only switched in while the returned function runs, so the speakers never notice.
 */
export function soundFor(c: OfflineAudioContext): OnTape {
  let wires: ReturnType<typeof wiring> = { ...UNWIRED, scene: 'quiet' };
  const run: OnTape = (fn) => {
    if (taping === run) return fn();
    const live = wiring();
    const was = taping;
    rewire(wires);
    taping = run;
    try {
      return fn();
    } finally {
      wires = wiring();
      rewire(live);
      taping = was;
    }
  };
  run(() => {
    ctx = c as unknown as AudioContext;
    useSampleContext(ctx);
    buildGraph(ctx, true);
  });
  return run;
}
