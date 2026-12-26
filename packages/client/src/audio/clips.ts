import { VoiceCache, startupIds } from './workingSet';
import { mouths, OFFICER_MOUTH } from './mouthTrack';
import { warmLips } from './lips';
import {
  actorFor,
  actorTake,
  voiceCast,
  type VocalReaction,
  lineKey,
  takeKey,
  type Vec3,
  type VoiceId,
} from '@ci/shared';
import { record } from './ledger';
import { follow, occlusionAt } from './acoustics';
import { voicePick } from './voicePick';
import { castTone, loudness, micGain, TALK, toneFor } from './voiceTone';
import { audioGraph, audioLog, getVolumes, onTape, PLACED_MAKE_UP, sameSound, whenAudioReady } from './sfx';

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
/** `voice/castLevels.json` (same tool): the gain that brings a person's own recording up to talking level. */
let castLevels: Record<string, number> = {};
/** `voice/castTrim.json` (same tool): where the voice is, in the takes with dead air at an end. */
let castTrim: Record<string, [start: number, seconds: number]> = {};
const buffers = new VoiceCache<AudioBuffer>();
const playing = new Set<AudioBufferSourceNode>();
let started = false;

const base = () => new URL('voice/', document.baseURI).href;

function fileFor(id: string) {
  if (!id.startsWith('cast/')) return index?.[id];
  return voiceCast.seconds[id.slice(5)] ? id + '.m4a' : undefined;
}
/** How a line is said this time: which recording of it, and how loud (events.ts `Spoken`). */
export type Delivery = { take?: number; loud?: number };

function clipId(
  text: string,
  voice: VoiceId,
  slot?: string,
  reaction?: VocalReaction,
  how?: Delivery,
): string {
  const key = reaction ?? lineKey(text);
  const kind = reaction ? 'reaction' : voice;
  const first = actorTake(slot, kind, key);
  // A take nobody has recorded yet: the nearest calmer one plays (the sim times it the same way).
  for (let n = how?.take ?? 1; n > 1; n--) {
    const again = takeKey(key, n);
    const own = actorTake(slot, kind, again);
    if (own) return 'cast/' + own;
    if (!first && !reaction && index?.[voice + '/' + again]) return voice + '/' + again;
  }
  return first ? 'cast/' + first : voice + '/' + key;
}

/** How many different takes this person has of a wordless sound: "scream", "scream-t2" and so on. */
const reactionTakes = (slot: string, cue: VocalReaction): number => {
  let n = 1;
  while (actorTake(slot, 'reaction', takeKey(cue, n + 1))) n++;
  return n;
};
/** The next take of a person's sound: each one in turn, so the same scream never comes twice in a row. */
const reactionTurn = new Map<string, number>();
export function nextReaction(slot: string, cue: VocalReaction, takes = reactionTakes(slot, cue)): number {
  const turn = reactionTurn.get(`${slot}/${cue}`) ?? voicePick(slot);
  reactionTurn.set(`${slot}/${cue}`, turn + 1);
  return (turn % takes) + 1;
}

/** Starts loading the clip list and a bounded starter set. Safe to call repeatedly. */
export function preloadClips(): void {
  if (started || typeof fetch === 'undefined') return;
  started = true;
  warmLips();
  fetch(`${base()}trim.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Trims>) : null))
    .then((data) => {
      trims = data?.clips ?? {};
    })
    .catch(() => undefined);
  fetch(`${base()}castLevels.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Record<string, number>>) : null))
    .then((data) => {
      castLevels = data ?? {};
    })
    .catch(() => undefined);
  fetch(`${base()}castTrim.json`)
    .then((r) => (r.ok ? (r.json() as Promise<typeof castTrim>) : null))
    .then((data) => {
      castTrim = data ?? {};
    })
    .catch(() => undefined);
  void loadIndex(0);
}

/** How many times a failed clip list download is tried again, and the first wait (doubling). */
const INDEX_TRIES = 5;
const INDEX_RETRY_MS = 2000;

/**
 * Downloads the clip list. A failed download (a dropped connection, the free server waking up) is
 * tried again with growing waits instead of leaving every line on the stand-in voice until a
 * refresh (ChatGPT's bug list, Dec 19). Lines spoken meanwhile use the browser voice, as before.
 */
export function loadIndex(attempt: number, get: typeof fetch = fetch): Promise<void> {
  const retry = () => {
    if (attempt + 1 >= INDEX_TRIES) {
      index ??= {};
      return;
    }
    setTimeout(() => void loadIndex(attempt + 1, get), INDEX_RETRY_MS * 2 ** attempt);
  };
  return get(`${base()}index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : null))
    .then((data) => {
      if (!data?.clips) return retry();
      index = data.clips;
      const ids = loadOrder(startupIds(index));
      let next = 0;
      const worker = async () => {
        while (next < ids.length) await load(ids[next++]!);
      };
      for (let i = 0; i < 3; i++) void worker();
    })
    .catch(retry);
}

/** For tests: whether the clip list has arrived, and a way to forget it. */
export function clipIndexSize(): number | null {
  return index ? Object.keys(index).length : null;
}
export function resetClipIndex(): void {
  index = null;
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
export function clipSoon(
  text: string,
  voice: VoiceId,
  slot?: string,
  how?: Delivery,
): Promise<boolean> | null {
  const id = clipId(text, voice, slot, undefined, how);
  if (!audioGraph() || !fileFor(id)) return null;
  if (buffers.has(id)) return Promise.resolve(true);
  return load(id).then(() => buffers.has(id));
}

const waiting = new Map<string, Promise<void>>();

/** Resolves once every recording asked for has arrived or failed; at once when there is none. Never takes over `most` ms. */
export async function clipsSettled(most = 4000): Promise<void> {
  if (!waiting.size) return;
  const late = new Promise<void>((r) => setTimeout(r, most));
  await Promise.race([Promise.allSettled([...waiting.values()]), late]);
  // Whoever asked gets to play it before the next frame is drawn.
  await new Promise((r) => setTimeout(r));
}

const retryAfter = new Map<string, number>();
async function load(id: string): Promise<void> {
  if ((retryAfter.get(id) ?? 0) > performance.now()) return;
  const busy = waiting.get(id);
  if (busy) return busy;
  const p = fetchClip(id);
  waiting.set(id, p);
  try {
    await p;
  } finally {
    waiting.delete(id);
  }
}

async function fetchClip(id: string): Promise<void> {
  const g = audioGraph();
  const file = fileFor(id);
  if (!g || !file || buffers.has(id)) return;
  try {
    const res = await fetch(base() + file.split('/').map(encodeURIComponent).join('/'));
    if (res.ok) buffers.set(id, await g.ctx.decodeAudioData(await res.arrayBuffer()));
  } catch {
    /* Callers keep the caption when a clip cannot be decoded. */
  }
  if (!buffers.has(id)) retryAfter.set(id, performance.now() + 30000);
  else retryAfter.delete(id);
}

/** How many clips are listed and how many are ready (for tests). */
export function clipStats(): { listed: number; ready: number; decodedBytes: number } {
  return {
    listed: (index ? Object.keys(index).length : 0) + Object.keys(voiceCast.seconds).length,
    ready: buffers.size,
    decodedBytes: buffers.used,
  };
}

/** True when a recorded clip for this line is loaded and would play. */
export function hasClip(text: string, voice: VoiceId, slot?: string): boolean {
  return !!audioGraph() && buffers.has(clipId(text, voice, slot));
}

const radioGains = new Map<GainNode, number>();
let radioDuck = 1;

/** How far the officer's own voice drops while someone at the scene is also heard. */
export const OFFICER_UNDER = 0.8;
/**
 * The shoulder radio is louder by itself. The dispatcher's recordings are measured lower for it (LEVEL_DB in
 * tools/line-lengths.ts), but a person's own takes are all measured for the open air, so the sergeant's come
 * down by the same 12.3 dB here.
 */
export const CAST_ON_RADIO = 0.24;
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
function placed(ctx: AudioContext, at: Vec3 | undefined, dest: AudioNode, makeUp = 1): AudioNode {
  if (!at || typeof ctx.createPanner !== 'function') return dest;
  const p = ctx.createPanner();
  p.panningModel = 'HRTF';
  p.distanceModel = 'linear';
  p.rolloffFactor = 0;
  p.positionX.value = at.x;
  p.positionY.value = at.y || 1.5;
  p.positionZ.value = at.z;
  const g = ctx.createGain();
  g.gain.value = makeUp;
  p.connect(g).connect(dest);
  return p;
}

let ear = 0;
let earAt = 0;
/**
 * What is coming out of the speakers right now: the sound card's clock moves in jumps and runs ahead of
 * the ear, so it is evened out and the way to the speakers taken off.
 */
function heard(ctx: AudioContext): number {
  // A clip's tape stands still at the moment being drawn.
  if (typeof OfflineAudioContext !== 'undefined' && (ctx as BaseAudioContext) instanceof OfflineAudioContext)
    return ctx.currentTime;
  const now = performance.now() / 1000;
  const s = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  const guess = ear + now - earAt;
  ear = Math.abs(guess - s) < 0.08 ? guess + (s - guess) * 0.08 : s;
  earAt = now;
  return ear;
}

/** The rate a clip of `length` seconds is played at to be over `within` seconds: never slower than asked for. */
export function rateToFit(rate: number, length: number, within: number): number {
  return Math.max(rate, length / within);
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
  slot?: string,
  reaction?: VocalReaction,
  how?: Delivery,
  /** The most time the clip has: one that would run longer is said a little quicker, never cut short. */
  within = Infinity,
): { seconds: number; stop: () => void; level: (k: number) => void } | null {
  const g = audioGraph();
  if (!g) return null;
  const id = clipId(text, voice, slot, reaction, how);
  // Said again it is the next, angrier recording: fetched now, or it would start as a murmur.
  const next = clipId(text, voice, slot, reaction, { take: (how?.take ?? 1) + 1 });
  if (next !== id && !buffers.has(next)) void load(next);
  const buf = buffers.get(id);
  if (!buf) {
    if (fileFor(id)) void load(id);
    return null;
  }
  // New dialogue always wins over a reaction that is still playing or downloading.
  const actorSlot = slot && actorFor(slot) && !reaction ? slot : undefined;
  if (actorSlot) {
    reactions.get(actorSlot)?.stop?.();
    reactions.delete(actorSlot);
  }
  const src = g.ctx.createBufferSource();
  if (actorSlot) speaking.set(actorSlot, src);
  src.buffer = buf;
  const gain = g.ctx.createGain();
  // Only the part of the file with the voice in it, at the loudness that matches the speaker's other lines.
  const radio = voice === 'dispatch';
  const [from, length, level] = trims[id] ?? [
    ...(castTrim[id.slice(5)] ?? [0, buf.duration]),
    (castLevels[id.slice(5)] ?? 1) * (radio && id.startsWith('cast/') ? CAST_ON_RADIO : 1),
  ];
  const person = !radio && voice !== 'officer' && voice !== 'narrator';
  // A yelp or a scream with no words stands out like the recorded ones in sfx/; a gasp is no louder than talk.
  const loud = how?.loud ?? (reaction ? (reaction === 'gasp' ? TALK : 1) : loudness(text, voice));
  // The ceiling is for the volume asked for: a soft take still gets all the gain it was measured to need.
  const base = Math.max(
    0,
    Math.min(1.5 * loud * Math.max(1, level), volume * level * loud * getVolumes().voice),
  );
  gain.gain.value = radio
    ? base * radioDuck
    : voice === 'officer' && sceneVoices > 0
      ? base * OFFICER_UNDER
      : base;
  // A man's take said by a woman (or the other way round) is played higher (or lower): see voiceTone.ts.
  if (id.startsWith('cast/')) rate *= castTone(slot);
  else if (!reaction) rate *= toneFor(slot, voice);
  rate = rateToFit(rate, Math.min(length, buf.duration), within);
  src.playbackRate.value = rate;
  // The officer's own voice stays dry (no room reverb); everyone else sits in the room's space.
  const bus = radio ? g.radio : voice === 'officer' && muffle === undefined ? g.dry : g.sfx;
  const spot = !radio && at ? occlusionAt('clip', at.x, at.y || 1.5, at.z) : null;
  const dest = radio ? bus : placed(g.ctx, spot?.at ?? at, bus, PLACED_MAKE_UP);
  let unfollow: (() => void) | undefined;
  if (muffle || spot) {
    const lp = g.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = muffle || OPEN_HZ;
    src.connect(lp).connect(gain);
    if (spot && muffle !== undefined) {
      const left = g.ctx.createGain();
      gain.connect(left).connect(dest);
      unfollow = follow(() => {
        const h = occlusionAt('clip', at!.x, at!.y || 1.5, at!.z);
        const t = g.ctx.currentTime;
        lp.frequency.setTargetAtTime(h.cutoff || OPEN_HZ, t, 0.12);
        left.gain.setTargetAtTime(h.gain / spot.gain, t, 0.12);
        if (dest instanceof PannerNode) {
          dest.positionX.setTargetAtTime(h.at.x, t, 0.12);
          dest.positionZ.setTargetAtTime(h.at.z, t, 0.12);
        }
      });
    } else gain.connect(dest);
  } else src.connect(gain).connect(dest);
  if (radio) radioGains.set(gain, base);
  if (voice === 'officer') officerGains.set(gain, base);
  if (person) {
    sceneVoices++;
    balanceOfficer(g.ctx.currentTime);
  }
  const late = Math.max(0, Math.min(skip * rate, length - 0.05));
  const mouth = slot ?? (voice === 'officer' ? OFFICER_MOUTH : undefined);
  const closeMouth =
    mouth && base > 0
      ? mouths.start(
          mouth,
          () => heard(g.ctx),
          buf.getChannelData(0),
          buf.sampleRate,
          from + late,
          length - late,
          rate,
          text,
          // A scream has no words to go by.
          reaction ? undefined : id,
          late,
          g.ctx.currentTime,
        )
      : undefined;
  src.onended = () => {
    unfollow?.();
    closeMouth?.();
    if (actorSlot && speaking.get(actorSlot) === src) speaking.delete(actorSlot);
    playing.delete(src);
    radioGains.delete(gain);
    officerGains.delete(gain);
    if (person) {
      sceneVoices = Math.max(0, sceneVoices - 1);
      balanceOfficer(g.ctx.currentTime);
    }
  };
  playing.add(src);
  src.start(0, Math.min(from + late, buf.duration), Math.max(0.05, length - late));
  record({
    kind: reaction ? 'sample' : 'clip',
    slot,
    actor: actorFor(slot),
    speaker: reaction ?? voice,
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
    /** Turns the line down (or back up to 1) while it plays: somebody talks over the footage. */
    level: (k) => {
      if (radio) radioGains.set(gain, base * k);
      if (voice === 'officer') officerGains.set(gain, base * k);
      const now = radio ? radioDuck : voice === 'officer' && sceneVoices > 0 ? OFFICER_UNDER : 1;
      gain.gain.setTargetAtTime(base * k * now, g.ctx.currentTime, 0.08);
    },
    // End at the handoff. A fade would play part of the old word under the next speaker.
    stop: () => {
      closeMouth?.();
      try {
        gain.gain.cancelScheduledValues?.(g.ctx.currentTime);
        gain.gain.setValueAtTime(0, g.ctx.currentTime);
        src.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

/** The low-pass wide open: nothing in the way. */
const OPEN_HZ = 20_000;
const speaking = new Map<string, AudioBufferSourceNode>();
let sceneEpoch = 0;
const reactions = new Map<string, { stop?: () => void }>();
export function resetReactions() {
  sceneEpoch++;
  speaking.clear();
  for (const r of reactions.values()) r.stop?.();
  reactions.clear();
  mouths.clear();
}
/** Return true for a bound actor, even if the take is absent. A generic sound could switch identity. */
export function actorReaction(
  slot: string,
  cue: VocalReaction,
  at?: Vec3,
  volume = 0.9,
  /** Through a wall or a shut door: what is left of the top (Hz). */
  muffle?: number,
): boolean {
  if (!actorFor(slot)) return false;
  if (speaking.has(slot)) return true;
  const how = { take: nextReaction(slot, cue) };
  const id = clipId('', 'driver', slot, cue, how);
  // No scream of their own yet: Eric's recorded ones play, pitched for the person (Eric, Dec 21).
  if (!fileFor(id)) return false;
  const epoch = sceneEpoch;
  const began = performance.now();
  reactions.get(slot)?.stop?.();
  const entry: { stop?: () => void } = {};
  reactions.set(slot, entry);
  // A clip waits for it (`clipsSettled`), however long that takes.
  const patient = onTape();
  const start = sameSound(() => {
    if (epoch !== sceneEpoch || reactions.get(slot) !== entry) return;
    if (!patient && performance.now() - began > 250) return;
    const take = playClip(cue, 'driver', volume, muffle, 1, at, 0, slot, cue, how);
    entry.stop = take?.stop;
    if (take)
      setTimeout(
        () => {
          if (reactions.get(slot) === entry) reactions.delete(slot);
        },
        take.seconds * 1000 + 50,
      );
  });
  if (buffers.has(id)) start();
  else void load(id).then(start);
  return true;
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
  // It stays under a real voice, and a shout is still a shout.
  gain.gain.value = Math.max(0, Math.min(1, volume * getVolumes().voice)) * 0.9 * loudness(text, voice);
  src
    .connect(band)
    .connect(gain)
    .connect(placed(ctx, at, voice === 'officer' && !at ? g.dry : g.sfx, PLACED_MAKE_UP));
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
        gain.gain.setValueAtTime(0, ctx.currentTime);
        src.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}

export function stopClips(): void {
  resetReactions();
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
 * mic's thin, slightly squashed sound (no studio voice), dry like the officer's other lines, and as
 * loud as the game's officer would say `text`.
 */
export function playPcm(
  samples: Float32Array,
  rate: number,
  volume: number,
  text: string,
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
  gain.gain.value = volume * getVolumes().voice * micGain(samples, rate) * loudness(text, 'officer');
  src.connect(hp).connect(lp).connect(gain).connect(g.dry);
  playing.add(src);
  src.onended = () => playing.delete(src);
  src.start();
  return {
    seconds: buf.duration,
    stop: () => {
      try {
        gain.gain.setValueAtTime(0, g.ctx.currentTime);
        src.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}
