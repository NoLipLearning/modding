import { VoiceCache, voiceKey, warmList } from './voiceCache';
import { lineKey, type Vec3, type VoiceId } from '@ci/shared';
import { record } from './ledger';
import { audioGraph, audioLog, getVolumes, whenAudioReady } from './sfx';

/**
 * Recorded voice lines (see tools/voices.ts). `voice/index.json` lists every clip on disk, your
 * own recordings already taking the place of the AI ones. Clips load in the background after the
 * first click; a line whose clip isn't ready yet is spoken by the browser's voice instead.
 */
type Index = { clips: Record<string, string> };
/**
 * `voice/trim.json` (written by `npm run line-lengths`): for each clip, where the voice starts in
 * the file, how long it lasts, and the gain that evens its loudness out with the speaker's other
 * lines. Playing only that window means the pauses the game times are the only gaps you hear.
 */
type Trims = { clips: Record<string, [start: number, seconds: number, gain: number]> };

let index: Record<string, string> | null = null;
let trims: Trims['clips'] = {};
const buffers = new VoiceCache();
const loading = new Set<string>();
const playing = new Set<AudioBufferSourceNode>();
let started = false;

const base = () => new URL('voice/', document.baseURI).href;

/** Starts loading the clip list and then a small warm set, a few at a time. Safe to call repeatedly. */
export function preloadClips(): void {
  if (started || typeof fetch === 'undefined') return;
  started = true;
  fetch(`${base()}trim.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Trims>) : null))
    .then((data) => {
      trims = data?.clips ?? {};
    })
    .catch(() => undefined);
  fetch(`${base()}index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : null))
    .then((data) => {
      index = data?.clips ?? {};
      const ids = warmList(loadOrder(Object.keys(index)));
      let next = 0;
      const worker = async () => {
        while (next < ids.length) await load(ids[next++]!);
      };
      for (let i = 0; i < 3; i++) void worker();
    })
    .catch(() => {
      index = {};
    });
}

/**
 * The order clips load in the background. There are thousands, and a friend on the hosted link
 * starts talking long before they have all arrived, so the officer's own lines come first and then
 * the speakers take turns (one driver line, one civilian line, ...) instead of every driver line
 * before anyone else's. A line asked for before its turn still jumps the queue (`clipSoon`).
 */
export function loadOrder(ids: string[]): string[] {
  const by = new Map<string, string[]>();
  for (const id of ids) {
    const who = id.split('/')[0] ?? '';
    let l = by.get(who);
    if (!l) by.set(who, (l = []));
    l.push(id);
  }
  const out = [...(by.get('officer') ?? [])];
  by.delete('officer');
  const lists = [...by.values()];
  for (let i = 0; out.length < ids.length; i++) for (const l of lists) if (i < l.length) out.push(l[i]!);
  return out;
}

/**
 * For a line whose clip is on disk but not loaded yet: starts loading it now and resolves true
 * once it can play (false if it can't). Null when there is no clip for the line at all.
 */
export function clipSoon(text: string, voice: VoiceId, actor?: string): Promise<boolean> | null {
  const id = voiceKey(index, `${voice}/${lineKey(text)}`, actor);
  if (!audioGraph() || !index?.[id]) return null;
  if (buffers.has(id)) return Promise.resolve(true);
  return load(id).then(() => buffers.has(id));
}

const waiting = new Map<string, Promise<void>>();

async function load(id: string): Promise<void> {
  const busy = waiting.get(id);
  if (busy) return busy;
  const p = limitedFetch(id);
  waiting.set(id, p);
  try {
    await p;
  } finally {
    waiting.delete(id);
  }
}

const slots: Array<() => void> = [];
let active = 0;
async function limitedFetch(id: string) {
  if (active >= 6) await new Promise<void>((resolve) => slots.push(resolve));
  else active++;
  try {
    await fetchClip(id);
  } finally {
    const next = slots.shift();
    if (next) next();
    else active--;
  }
}
async function fetchClip(id: string): Promise<void> {
  const g = audioGraph();
  const file = index?.[id];
  if (!g || !file || buffers.has(id) || loading.has(id)) return;
  loading.add(id);
  try {
    const res = await fetch(base() + file.split('/').map(encodeURIComponent).join('/'), {
      signal: AbortSignal.timeout(12000),
    });
    if (res.ok) buffers.set(id, await g.ctx.decodeAudioData(await res.arrayBuffer()));
  } catch {
    /* a broken clip falls back to the browser voice */
  } finally {
    loading.delete(id);
  }
}

/** How many clips are listed and how many are ready (for tests). */
export function clipStats(): { listed: number; ready: number; bytes: number; pending: number } {
  return {
    listed: index ? Object.keys(index).length : 0,
    ready: buffers.size,
    bytes: buffers.bytes,
    pending: waiting.size,
  };
}

/** True when a recorded clip for this line is loaded and would play. */
export function hasClip(text: string, voice: VoiceId, actor?: string): boolean {
  return !!audioGraph() && buffers.has(voiceKey(index, `${voice}/${lineKey(text)}`, actor));
}

const radioGains = new Map<GainNode, number>();
let radioDuck = 1;

/** How far the officer's own voice drops while someone at the scene is also heard. */
export const OFFICER_UNDER = 0.8;
const officerGains = new Map<GainNode, number>();
/** Clips of people at the scene (not the officer, not the radio) playing right now. */
let sceneVoices = 0;
/** The officer's line sits slightly under the person's when both are heard, never the other way round. */
function balanceOfficer(at: number): void {
  for (const [g, base] of officerGains)
    g.gain.setTargetAtTime(base * (sceneVoices > 0 ? OFFICER_UNDER : 1), at, 0.03);
}

/** How many recorded lines are playing right now (the car radio dips under any of them). */
export const clipsPlaying = (): number => playing.size;

/** Turns the dispatch clips down (1 = normal) while someone at the scene speaks; they keep playing. */
export function duckRadio(factor: number): void {
  radioDuck = factor;
  for (const [g, base] of radioGains) g.gain.value = base * radioDuck;
}

/**
 * Puts a voice where its speaker stands, so you can tell who is talking and from which side. Only
 * the direction: how loud it is at that distance is already worked out by the caller.
 */
function placed(ctx: AudioContext, at: Vec3 | undefined, dest: AudioNode): AudioNode {
  if (!at || typeof ctx.createPanner !== 'function') return dest;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'linear';
  p.rolloffFactor = 0;
  p.positionX.value = at.x;
  p.positionY.value = at.y || 1.5;
  p.positionZ.value = at.z;
  p.connect(dest);
  return p;
}

/**
 * Plays the recorded clip of a line if there is one ready: its length in seconds and a way to cut
 * it off, or null when there is no clip so the caller falls back to the browser voice. Dispatch
 * goes through the shoulder-radio sound; everyone else through the bodycam mic.
 */
export function playClip(
  text: string,
  voice: VoiceId,
  volume: number,
  /**
   * For a voice placed in the world: the low-pass cutoff in Hz when heard through a wall (0 = clear).
   * Left out, the officer's own voice stays dry.
   */
  muffle?: number,
  /** How fast it is said (1 = as recorded): panic is a little quicker and higher, drink slower. */
  rate = 1,
  /** Where the speaker stands, for a voice placed in the world (left, right, behind you). */
  at?: Vec3,
  /** Seconds of the line already gone (a clip that arrived late joins the line where it has got to). */
  skip = 0,
  actor?: string,
): { seconds: number; stop: () => void } | null {
  const g = audioGraph();
  if (!g) return null;
  const id = voiceKey(index, `${voice}/${lineKey(text)}`, actor);
  const buf = buffers.get(id);
  if (!buf) {
    if (index?.[id]) void load(id);
    return null;
  }
  const src = g.ctx.createBufferSource();
  src.buffer = buf;
  const gain = g.ctx.createGain();
  // Only the part of the file with the voice in it, at the loudness that matches the speaker's other lines.
  const [from, length, level] = trims[id] ?? [0, buf.duration, 1];
  const base = Math.max(0, Math.min(1.5, volume * level * getVolumes().voice));
  const radio = voice === 'dispatch';
  const person = !radio && voice !== 'officer' && voice !== 'narrator';
  gain.gain.value = radio
    ? base * radioDuck
    : voice === 'officer' && sceneVoices > 0
      ? base * OFFICER_UNDER
      : base;
  src.playbackRate.value = rate;
  // The officer's own voice stays dry (no room reverb); everyone else sits in the room's space.
  const bus = radio ? g.radio : voice === 'officer' && muffle === undefined ? g.dry : g.sfx;
  const dest = radio ? bus : placed(g.ctx, at, bus);
  if (muffle) {
    const lp = g.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = muffle;
    src.connect(lp).connect(gain).connect(dest);
  } else src.connect(gain).connect(dest);
  if (radio) radioGains.set(gain, base);
  if (voice === 'officer') officerGains.set(gain, base);
  if (person) {
    sceneVoices++;
    balanceOfficer(g.ctx.currentTime);
  }
  src.onended = () => {
    playing.delete(src);
    radioGains.delete(gain);
    officerGains.delete(gain);
    if (person) {
      sceneVoices = Math.max(0, sceneVoices - 1);
      balanceOfficer(g.ctx.currentTime);
    }
  };
  playing.add(src);
  const late = Math.max(0, Math.min(skip * rate, length - 0.05));
  src.start(0, Math.min(from + late, buf.duration), Math.max(0.05, length - late));
  record({
    kind: 'clip',
    speaker: voice,
    text,
    key: lineKey(text),
    bus: radio ? 'radio' : bus === g.dry ? 'dry' : 'sfx',
    gain: gain.gain.value,
    at,
    muffled: !!muffle,
    seconds: (Math.min(length, buf.duration) - late) / rate,
  });
  audioLog.push(`clip:${id}`);
  if (audioLog.length > 60) audioLog.shift();
  return {
    seconds: (Math.min(length, buf.duration) - late) / rate,
    // A quick fade, so a voice that is cut off stops like a person does, not like a switch.
    stop: () => {
      try {
        gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.025);
        src.stop(g.ctx.currentTime + 0.12);
      } catch {
        /* already stopped */
      }
    },
  };
}

/**
 * A line with no recording yet: a low murmur for as long as the line lasts, so the caption has a
 * voice under it without the browser's robot reading it out (and holding up the lines after it).
 */
export function playMumble(
  voice: VoiceId,
  seconds: number,
  volume: number,
  at?: Vec3,
  /** The line the murmur stands in for, for the sound ledger. */
  text = '',
  muffled = false,
): { stop: () => void } | null {
  const g = audioGraph();
  if (!g || seconds <= 0) return null;
  const ctx = g.ctx;
  const len = Math.max(1, Math.floor(ctx.sampleRate * Math.min(seconds, 12)));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  // Syllables: bursts of soft noise about five a second, a little uneven. Not random per play, so
  // the same line murmurs the same way.
  let seed = (len * 2654435761) >>> 0;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  let phase = 0;
  let speed = 5;
  for (let i = 0; i < len; i++) {
    phase += speed / ctx.sampleRate;
    if (phase >= 1) {
      phase -= 1;
      speed = 3.6 + rnd() * 3;
    }
    const env = Math.sin(Math.PI * phase) ** 2 * (phase < 0.85 ? 1 : 0.2);
    d[i] = (rnd() * 2 - 1) * env;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const band = ctx.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = voice === 'civilian' ? 420 : voice === 'officer' ? 260 : 310;
  band.Q.value = 2.2;
  const gain = ctx.createGain();
  gain.gain.value = Math.max(0, Math.min(1, volume * getVolumes().voice)) * 0.5;
  src
    .connect(band)
    .connect(gain)
    .connect(placed(ctx, at, voice === 'officer' && !at ? g.dry : g.sfx));
  playing.add(src);
  src.onended = () => playing.delete(src);
  src.start();
  record({
    kind: 'mumble',
    speaker: voice,
    text,
    key: text ? lineKey(text) : undefined,
    bus: voice === 'officer' && !at ? 'dry' : 'sfx',
    gain: gain.gain.value,
    at,
    muffled,
    seconds: Math.min(seconds, 12),
  });
  audioLog.push(`mumble:${voice}`);
  if (audioLog.length > 60) audioLog.shift();
  return {
    stop: () => {
      try {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.025);
        src.stop(ctx.currentTime + 0.12);
      } catch {
        /* already stopped */
      }
    },
  };
}

export function stopClips(): void {
  for (const s of playing) {
    try {
      s.stop();
    } catch {
      /* already stopped */
    }
  }
  playing.clear();
  officerGains.clear();
  sceneVoices = 0;
}

whenAudioReady(preloadClips);

/**
 * Plays the player's own recorded voice (mic mode) as the officer's line: through the bodycam
 * mic's thin, slightly squashed sound (no studio voice), dry like the officer's other lines.
 */
export function playPcm(
  samples: Float32Array,
  rate: number,
  volume: number,
): { seconds: number; stop: () => void } | null {
  const g = audioGraph();
  if (!g || !samples.length) return null;
  const buf = g.ctx.createBuffer(1, samples.length, rate);
  buf.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
  const src = g.ctx.createBufferSource();
  src.buffer = buf;
  const hp = g.ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 280;
  const lp = g.ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 3600;
  const gain = g.ctx.createGain();
  gain.gain.value = Math.min(1.5, volume * getVolumes().voice * 1.6);
  src.connect(hp).connect(lp).connect(gain).connect(g.dry);
  playing.add(src);
  src.onended = () => playing.delete(src);
  src.start();
  return {
    seconds: buf.duration,
    stop: () => {
      try {
        gain.gain.setTargetAtTime(0, g.ctx.currentTime, 0.025);
        src.stop(g.ctx.currentTime + 0.12);
      } catch {
        /* already stopped */
      }
    },
  };
}
export function hasVariant(text: string, voice: VoiceId, actor: string) {
  return !!index?.['cast/' + actor + '/' + voice + '/' + lineKey(text)];
}
