/**
 * The game's sounds in C# (Assets/Scripts/Audio) while the game around them is still the browser's. build/native.mjs gives this
 * file to everybody who asks for a file of client/src/audio, under the same names. With Unity's `hosts.audio` there, what is to
 * be heard goes into one list that C# gets once a picture (Audio/Calls.cs reads it); without it, everything is today's own code.
 * A question that can't wait for its answer sends what is on the list so far along with it, so the order always holds.
 * It goes when the rules and the menus are C#.
 */
import type { Level, SimEvent, VocalReaction, VoiceId } from '@ci/shared';
import { limpBodies, HIPS, NECK } from '@ci/director';
import { levelGeometry } from '@ci/shared';
import type { Frame, Shift, World } from '@ci/sim';
import * as acoustics from '../../client/src/audio/acoustics';
import * as falls from '../../client/src/audio/bodyFalls';
import * as boom from '../../client/src/audio/boomSound';
import * as cars from '../../client/src/audio/carAudio';
import * as radio from '../../client/src/audio/carRadio';
import * as tape from '../../client/src/audio/clipTape';
import * as clips from '../../client/src/audio/clips';
import * as ground from '../../client/src/audio/fallSurface';
import * as fire from '../../client/src/audio/fireSound';
import * as fists from '../../client/src/audio/fistSound';
import * as fleet from '../../client/src/audio/fleetSound';
import * as fpv from '../../client/src/audio/fpvSound';
import * as book from '../../client/src/audio/ledger';
import * as track from '../../client/src/audio/mouthTrack';
import * as music from '../../client/src/audio/pieceMusic';
import * as pieces from '../../client/src/audio/pieceSounds';
import * as raccoons from '../../client/src/audio/raccoonSounds';
import * as samples from '../../client/src/audio/samples';
import * as scenes from '../../client/src/audio/sceneSound';
import * as own from '../../client/src/audio/sfx';
import * as small from '../../client/src/audio/smallSounds';
import * as town from '../../client/src/audio/soundZones';
import * as speech from '../../client/src/audio/speech';
import * as swarm from '../../client/src/audio/swarmSound';
import * as tools from '../../client/src/audio/toolSounds';
import * as tone from '../../client/src/audio/voiceTone';
import type { LipTrack } from '../../client/src/audio/lipSync';
import type { Spoken } from '../../client/src/audio/speechQueue';
import { Context, foreign, soundNow } from './sound';

export * from '../../client/src/audio/acoustics';
export * from '../../client/src/audio/carAudio';
export * from '../../client/src/audio/captionTime';
export * from '../../client/src/audio/clips';
export * from '../../client/src/audio/fallSurface';
export * from '../../client/src/audio/fireSound';
export * from '../../client/src/audio/fistSound';
export * from '../../client/src/audio/ledger';
export * from '../../client/src/audio/lipSync';
export * from '../../client/src/audio/mouthTrack';
export * from '../../client/src/audio/pieceMusic';
export * from '../../client/src/audio/predict';
export * from '../../client/src/audio/samples';
export * from '../../client/src/audio/sfx';
export * from '../../client/src/audio/shiftRadio';
export * from '../../client/src/audio/smallSounds';
export * from '../../client/src/audio/speech';
export * from '../../client/src/audio/speechQueue';
export * from '../../client/src/audio/toolSounds';
export * from '../../client/src/audio/voicePick';
export * from '../../client/src/audio/voiceTone';

type Host = {
  /** Every sound, or only the town's own noises? */
  All(): boolean;
  /** The list of numbers, whenever there is a new one. */
  Room(list: Float64Array): void;
  /** A picture of only numbers. Not a number comes back when there is something to tell. */
  Quick: (filled: number, first: boolean, ms: number, game: number) => number;
  Told(): string;
  Do(first: boolean, ms: number, game: number, filled: number, calls: string, over: boolean): string;
  Say(id: number, pcm: Float32Array): void;
  World(hears: (...at: number[]) => string, space: (x: number, z: number) => number): void;
};
type Vec = { x: number; y: number; z: number };
const g = globalThis as unknown as {
  hosts?: { audio?: Host };
  console: Console;
  MediaStream: new (t: object[]) => MediaStream;
};
const host = () => g.hosts!.audio!;
let asked: Host | undefined;
let every = false;
/** Are all the sounds C#'s? C# is asked once: this is wanted twenty times a picture, and every question takes its time. */
export function native(): boolean {
  const h = g.hosts?.audio;
  if (h !== asked) every = !!(asked = h)?.All();
  return every;
}
const some = (): boolean => !!g.hosts?.audio;

// ---- The list ----
let list: unknown[] = [];
/** A picture began that C# has not been told of. */
let fresh = true;
let clock: () => number | null = () => null;
let world: World | undefined;
/**
 * What comes with every picture goes as numbers, `[what, how many, ...]`: C# took longer to read a text of it than to do it. The
 * rest stays a text, and LISTED keeps its place between them. The other numbers are those in Audio/Calls.cs.
 */
const LISTED = 0;
const STEADY = { listener: 1, acoustics: 2, cars: 3, alarms: 4, hum: 5, walks: 6, town: 7, radio: 8 };
let numbers = new Float64Array(2048);
let filled = 0;
let quick: Host['Quick'] | undefined;
function number(what: number, ...n: number[]): void {
  const end = filled + 2 + n.length;
  if (end > numbers.length) {
    const more = new Float64Array(end * 2);
    more.set(numbers);
    numbers = more;
    quick = undefined;
  }
  numbers[filled] = what;
  numbers[filled + 1] = n.length;
  // As in a text of it: what is no number counts for nothing.
  for (let i = 0; i < n.length; i++) numbers[filled + 2 + i] = Number.isFinite(n[i]) ? n[i]! : 0;
  filled = end;
}
function put(...call: unknown[]): void {
  number(LISTED);
  list.push(call);
}
function hand(over: boolean): string | number {
  if (!quick) {
    host().Room(numbers);
    quick = host().Quick;
  }
  const calls = list.length ? JSON.stringify(list) : '';
  list = [];
  const [first, n] = [fresh, filled];
  fresh = false;
  filled = 0;
  if (calls || !over) return host().Do(first, performance.now(), clock() ?? NaN, n, calls, over);
  const at = quick(n, first, performance.now(), clock() ?? NaN);
  return Number.isNaN(at) ? host().Told() : at;
}
function ask<T>(...call: unknown[]): T {
  put(...call);
  return JSON.parse(hand(false) as string) as T;
}
/** A new picture. A key pressed since the last one still belongs to that one, on the sound's clock too. */
export function begins(): void {
  if (some() && filled) hand(false);
  fresh = true;
}
const SPACES = ['outdoors', 'small', 'hall'];
/** The sound comes on. */
export function starts(): void {
  if (!some()) return;
  host().World(
    (ex, ey, ez, x, y, z) => {
      const h = world
        ? acoustics.heardFrom(world, { x: ex!, y: ey!, z: ez! }, { x: x!, y: y!, z: z! })
        : { gain: 1, cutoff: 0, at: { x, y, z } };
      return [h.gain, h.cutoff, h.at.x, h.at.y, h.at.z].join();
    },
    (x, z) => (world ? SPACES.indexOf(acoustics.classifySpace(world.level, x, z)) : 0),
  );
}
/** After the game's part of a picture: all of it goes to C#, and what C# has to say comes back. */
export function sends(): void {
  if (!some()) return;
  walk();
  const said = hand(true);
  if (typeof said === 'number') {
    heardAt = said;
    if (talking.size) talking = new Map();
    return;
  }
  const back = JSON.parse(said) as { now: number; mouths: Mouth[]; news: [string, ...never[]][] };
  heardAt = back.now;
  talking = new Map(back.mouths.map((m) => [m[0], m]));
  for (const [what, ...n] of back.news)
    try {
      news[what]!(...n);
    } catch (e) {
      g.console.error(e);
    }
}

// ---- What comes back ----
type Wait<T> = { done: (v: T) => void; is: Promise<T> };
const waits = new Map<string, Wait<unknown>>();
let ids = 0;
function wait<T>(key: string): Wait<T> {
  let w = waits.get(key) as Wait<T> | undefined;
  if (!w) {
    let done!: (v: T) => void;
    const is = new Promise<T>((ok) => (done = ok));
    waits.set(key, (w = { done, is }) as Wait<unknown>);
  }
  return w;
}
const comes = (key: string, v: unknown) => {
  const w = wait(key);
  waits.delete(key);
  w.done(v);
  return w;
};
const spokenFor = (seconds: number | null): Spoken | null =>
  seconds === null ? null : { seconds, ended: null };
const again = new Map<number, (s: Spoken) => void>();
const ads = new Map<number, (text: string) => void>();
/** An ad C# is reading already: the caption that comes with it asks for it to be said, and gets this one's answer. */
let reading: { text: string; is: Promise<Spoken | null> } | null = null;
const tracks = new Map<number, LipTrack>();
const news: Record<string, (...n: never[]) => void> = {
  spoken: (id: number, seconds: number | null) => void comes(`say${id}`, spokenFor(seconds)),
  again: (id: number, seconds: number | null) => again.get(id)?.({ seconds, ended: null }),
  quiet: (id: number) => void walkers.delete(id),
  soon: (id: number, ok: boolean) => void comes(`soon${id}`, ok),
  settled: (id: number) => void comes(`settled${id}`, undefined),
  ad(of: number, text: string, id: number) {
    reading = { text, is: wait<Spoken | null>(`say${id}`).is };
    ads.get(of)?.(text);
    reading = null;
  },
  chat: (at: number) => void (nextChat = at),
  track: (id: number, t: Record<keyof LipTrack, unknown>) =>
    void tracks.set(
      id,
      Object.fromEntries(
        Object.entries(t).map(([k, v]) => [k, Array.isArray(v) ? Float32Array.from(v as number[]) : v]),
      ) as unknown as LipTrack,
    ),
  untrack: (id: number) => void tracks.delete(id),
};

// ---- The mouths ----
/** Whose, how open and in what shape, how far into the line, how rough, how fast it goes, and which track. */
type Mouth = [slot: string, value: number, at: number, rough: number, rate: number, track: number];
let talking = new Map<string, Mouth>();
let heardAt = 0;
class Mouths extends track.MouthTrack {
  override read(slot: string) {
    return native() ? (talking.get(slot)?.[1] ?? 0) : super.read(slot);
  }
  override speaking(slot: string): track.Speaking | undefined {
    if (!native()) return super.speaking(slot);
    const m = talking.get(slot);
    if (!m || m[2] === null) return;
    return { track: tracks.get(m[5]) ?? null, at: m[2] + (soundNow() - heardAt) * m[4], rough: m[3] };
  }
  override clear() {
    super.clear();
    if (!native()) return;
    talking.clear();
    put('mouths.clear');
  }
}
/** The sounds of today's code move the first one, so with those it is that one the faces look at. */
export const mouths: track.MouthTrack = new Proxy(new Mouths(), {
  get: (c, k) => {
    const of = native() ? c : track.mouths;
    const v = (of as unknown as Record<PropertyKey, unknown>)[k];
    return typeof v === 'function' ? v.bind(of) : v;
  },
});

// ---- How things look on the list ----
const spot = (p?: { x: number; y?: number; z: number } | null) => (p ? [p.x, p.y ?? 0, p.z] : null);
/** One argument of a call: a place becomes three numbers. */
const arg = (a: unknown): unknown =>
  a && typeof a === 'object' && !Array.isArray(a) && 'x' in a ? spot(a as Vec) : a;
/**
 * Where a speaker stands. Today's code keeps hold of the place itself, which moves along with whoever it belongs to, so a voice
 * goes with somebody who walks and talks: C# hears of every step until nothing is said from there any more.
 */
const idOf = new WeakMap<object, number>();
const walkers = new Map<number, { at: WeakRef<Vec>; x: number; y: number; z: number }>();
function who(p?: Vec | null): number[] | null {
  if (!p) return null;
  let id = idOf.get(p);
  if (!id) idOf.set(p, (id = ++ids));
  walkers.set(id, { at: new WeakRef(p), x: p.x, y: p.y, z: p.z });
  return [p.x, p.y ?? 0, p.z, id];
}
function walk(): void {
  for (const [id, was] of walkers) {
    const p = was.at.deref();
    if (!p) walkers.delete(id);
    else if (p.x !== was.x || p.y !== was.y || p.z !== was.z) {
      Object.assign(was, { x: p.x, y: p.y, z: p.z });
      number(STEADY.walks, id, p.x, p.y ?? 0, p.z);
    }
  }
}
const NUMBERS = ['t', 'oi', 'man', 'si', 'n', 'left', 'dur'];
const WORDS = ['type', 'id', 'cue', 'how', 'phase', 'kind', 'by', 'who', 'target', 'what', 'words', 'to'];
const IS = ['dead', 'burst', 'body', 'hit', 'hard', 'held'];
const PLACES = ['at', 'pos', 'p'];
/** What of an event can be heard. */
function heard(e: SimEvent): Record<string, unknown> {
  const from = e as unknown as Record<string, unknown>;
  const to: Record<string, unknown> = {};
  for (const k of NUMBERS) if (typeof from[k] === 'number') to[k] = from[k];
  for (const k of WORDS)
    if (typeof from[k] === 'string' || typeof from[k] === 'number') to[k] = String(from[k]);
  for (const k of IS) if (from[k]) to[k] = true;
  for (const k of PLACES) {
    const p = from[k] as Vec | undefined;
    if (p && typeof p === 'object') to[k] = { x: p.x, y: p.y ?? 0, z: p.z };
  }
  if (from.later) to.later = 'y';
  return to;
}
const carsOf = (all: World['cars'] | Frame['cars']) =>
  (all ?? []).map((c) => {
    const f = c as { drift?: number; hand?: boolean; input?: { handbrake?: boolean }; siren?: boolean };
    return {
      pos: { x: c.pos.x, y: c.pos.y, z: c.pos.z },
      yaw: c.yaw,
      speed: c.speed,
      drift: f.drift ?? 0,
      hand: !!(f.hand ?? f.input?.handbrake),
      siren: !!f.siren,
    };
  });
/** The noises that go on hand over from one quarter of a second to the next: nothing happens in between. */
const quarters = () => {
  let beat = -1;
  return (t: number) => beat !== (beat = Math.floor(t * 4));
};
const TYPES = {
  fire: ['fire', 'soaked', 'cough', 'yell'],
  fleet: ['crateDown', 'cruiserFixed', 'ammoTaken'],
  small: ['coneHit', 'drop', 'stripTaken', 'stripStowed', 'trunkOpened', 'longGun', 'hordeProp', 'emsShock', 'mess', 'carSkid', 'land'],
  raccoon: ['critterHit', 'k9Hit', 'critterBite', 'critterWave', 'critterFood'],
}; // prettier-ignore

// ---- sfx.ts ----
/** Every sound by itself, by its name. Whether a voice was to be had is the one thing somebody wants to know. */
export const sfx: typeof own.sfx = new Proxy(own.sfx, {
  get(old, name, me) {
    if (!native() || typeof name !== 'string' || !(name in old)) return Reflect.get(old, name, me) as unknown;
    return name === 'voice'
      ? (...a: unknown[]) => ask<boolean>('sfx.voice', ...a.map(arg))
      : name === 'tripHum'
        ? (level: number) => number(STEADY.hum, level)
        : (...a: unknown[]) => put(`sfx.${name}`, ...a.map(arg));
  },
});
export const initAudio = (): void => (native() ? put('init') : own.initAudio());
export function setVolumes(v: Partial<own.Volumes>): void {
  if (native()) put('volumes', v.master, v.sfx, v.radio, v.voice, v.music);
  else own.setVolumes(v);
}
export const setScene = (s: own.Scene): void => (native() ? put('scene', s) : own.setScene(s));
export const sceneLevels: typeof own.sceneLevels = () => (native() ? ask('levels') : own.sceneLevels());
export const setSilenced = (on: boolean): void => (native() ? put('silence', on) : own.setSilenced(on));
export const holdAlarms = (held: boolean): void =>
  native() ? number(STEADY.alarms, +held) : own.holdAlarms(held);
export const sting = (name: own.Sting): void => (native() ? put('sting', name) : own.sting(name));
export function setListener(pos: Vec, fwd: Vec, up: Vec): void {
  if (native()) number(STEADY.listener, pos.x, pos.y, pos.z, fwd.x, fwd.y, fwd.z, up.x, up.y, up.z);
  else own.setListener(pos, fwd, up);
}
let ctx: Context | undefined;
const buses = new Map<string, Record<string, unknown>>();
/** Where a friend's voice goes in: parts C# made, by the numbers it gave them. */
function graph(name: string, parts: string[]) {
  let at = buses.get(name);
  if (!at) {
    const ids = ask<number[] | null>(name);
    if (!ids) return null;
    const c = (ctx ??= new Context());
    buses.set(name, (at = { ctx: c, ...Object.fromEntries(parts.map((p, i) => [p, foreign(c, ids[i]!)])) }));
  }
  return at as never;
}
export const audioGraph: typeof own.audioGraph = () =>
  native() ? graph('graph', ['sfx', 'radio', 'dry']) : own.audioGraph();
export const friendGraph: typeof own.friendGraph = () =>
  native() ? graph('friends', ['sfx', 'radio']) : own.friendGraph();
let taped: MediaStream | null = null;
export function gameAudioStream(): MediaStream | null {
  if (!native()) return own.gameAudioStream();
  if (!taped && ask<boolean>('record')) taped = new Context({ orders: [] }).createMediaStreamDestination().stream as MediaStream;
  return taped;
} // prettier-ignore
const mics: { id: number; stream: MediaStream; live: () => boolean }[] = [];
export function addMicToClip(stream: MediaStream, live: () => boolean): void {
  if (!native()) own.addMicToClip(stream, live);
  else if (!mics.some((m) => m.stream === stream)) mics.push({ id: ++ids, stream, live });
}
export function updateClipMics(): void {
  if (!native()) return own.updateClipMics();
  if (!taped) return;
  const all = mics.map((m) => {
    const plugged = m.stream.getAudioTracks().some((t) => t.readyState === 'live');
    return [m.id, plugged, m.live(), (m.stream as { line?: number }).line ?? 0];
  });
  for (let i = all.length - 1; i >= 0; i--) if (!all[i]![1]) mics.splice(i, 1);
  put('mics', all);
}

// ---- Where the ears are ----
export const tickAcoustics: typeof acoustics.tickAcoustics = (w, pos) => {
  if (native()) {
    world = w;
    walk();
    number(STEADY.acoustics, pos.x, (pos as Vec).y ?? 0, pos.z);
  }
  return acoustics.tickAcoustics(w, pos);
};

// ---- ledger.ts, samples.ts, clips.ts ----
export function ledgerClock(fn: () => number | null): void {
  clock = fn;
  book.ledgerClock(fn);
}
export const ledger: typeof book.ledger = () => (native() ? ask('ledger') : book.ledger());
export const clearLedger = (): void => (native() ? put('clearLedger') : book.clearLedger());
export const markCall = (): void => (native() ? put('markCall') : book.markCall());
export const summary: typeof book.summary = (since) =>
  native() ? ask('summary', since) : book.summary(since);
export const voicesLine = (): string => (native() ? ask('voicesLine') : book.voicesLine());
export const sampleStats: typeof samples.sampleStats = () =>
  native() ? ask('samples') : samples.sampleStats();
export const clipStats: typeof clips.clipStats = () => (native() ? ask('clips') : clips.clipStats());

export const clipSoon: typeof clips.clipSoon = (text, voice, slot, how) => {
  if (!native()) return clips.clipSoon(text, voice, slot, how);
  const id = ++ids;
  put('soon', id, text, voice, slot, how && { take: how.take, loud: how.loud });
  return wait<boolean>(`soon${id}`).is;
};
export const playClip: typeof clips.playClip = (text, voice, volume, ...more) => {
  if (!native()) return clips.playClip(text, voice, volume, ...more);
  const id = ++ids;
  const [muffle, rate, at, skip, slot, reaction, how, within] = more;
  const seconds = ask<number | null>(
    'play', id, text, voice, volume, muffle, rate, who(at), skip, slot, reaction,
    how && { take: how.take, loud: how.loud }, Number.isFinite(within) ? within : null,
  ); // prettier-ignore
  return seconds === null
    ? null
    : { seconds, stop: () => put('play.stop', id), level: (k) => put('play.level', id, k) };
};
export const playPcm: typeof clips.playPcm = (pcm, rate, volume, text) => {
  if (!native()) return clips.playPcm(pcm, rate, volume, text);
  if (!pcm.length) return null;
  const [id, said] = [++ids, ++ids];
  host().Say(said, pcm);
  const seconds = ask<number | null>('pcm', id, said, rate, volume, text);
  return seconds === null ? null : { seconds, stop: () => put('play.stop', id) };
};
export const actorReaction: typeof clips.actorReaction = (slot, cue: VocalReaction, at, volume, muffle) =>
  native()
    ? ask('reaction', slot, cue, spot(at), volume, muffle)
    : clips.actorReaction(slot, cue, at, volume, muffle);
export function resetReactions(): void {
  if (!native()) return clips.resetReactions();
  talking.clear();
  put('resetReactions');
}
export const tellSexes: typeof tone.tellSexes = (incident, looks) => {
  tone.tellSexes(incident, looks);
  if (!native()) return;
  put(
    'sexes', incident.id, looks.driver.sex, looks.extras.map((l) => l.sex ?? null),
    (incident.civilians ?? []).map((c, i) => [c.id, looks.civilians[i]?.sex ?? null]),
  ); // prettier-ignore
};

// ---- speech.ts ----
export const say: typeof speech.say = (text, voice, urgent, volume, from, slot, more) => {
  if (!native()) return speech.say(text, voice, urgent, volume, from, slot, more);
  if (reading?.text === text) return reading.is;
  const id = ++ids;
  if (more) again.set(id, more);
  put('say', id, text, voice, urgent, volume, who(from), slot, !!more);
  return wait<Spoken | null>(`say${id}`).is;
};
export const sayOnCue: typeof speech.sayOnCue = (text, voice, seconds, ...more) => {
  if (!native()) return speech.sayOnCue(text, voice, seconds, ...more);
  const [volume, from, rate, slot, captionOnly, awaitingReply, mic, how] = more;
  const said = mic ? ++ids : null;
  if (mic) host().Say(said!, mic.samples);
  put(
    'sayOnCue', text, voice, seconds, volume, who(from), rate, slot, captionOnly, awaitingReply, said, mic?.rate,
    how && { take: how.take, loud: how.loud },
  ); // prettier-ignore
  return { seconds, ended: null };
};
export const sayMic: typeof speech.sayMic = (text, mic) =>
  native()
    ? sayOnCue(text, 'officer' as VoiceId, mic.samples.length / mic.rate, 1, undefined, 1, undefined, false, false, mic)
    : speech.sayMic(text, mic); // prettier-ignore
export const sayAside: typeof speech.sayAside = (text, voice, volume, from, slot) =>
  native()
    ? ask('sayAside', text, voice, volume, who(from), slot)
    : speech.sayAside(text, voice, volume, from, slot);
export const cutSpeech: typeof speech.cutSpeech = (c) =>
  native() ? put('cutSpeech', c) : speech.cutSpeech(c);
export const skipRadio = (): void => (native() ? put('skipRadio') : speech.skipRadio());
export const stopSpeech = (): void => (native() ? put('stopSpeech') : speech.stopSpeech());
export const talkOver = (): void => (native() ? put('talkOver') : speech.talkOver());
export const sceneIsTalking = (): boolean => (native() ? ask('sceneIsTalking') : speech.sceneIsTalking());

// ---- What happens ----
export const sceneSound: typeof scenes.sceneSound = (e, at) =>
  native() ? put('scene.event', heard(e), spot(at)) : scenes.sceneSound(e, at);
export const smallSound: typeof small.smallSound = (e, at) => {
  if (!native()) small.smallSound(e, at);
  else if (TYPES.small.includes(e.type)) put('small', heard(e), spot(at));
};
export const lastBreath: typeof small.lastBreath = (at, pick) =>
  native() ? put('lastBreath', spot(at), pick) : small.lastBreath(at, pick);
export const boomSound: typeof boom.boomSound = (e) => {
  if (!native()) boom.boomSound(e);
  else if (e.type === 'emsBoom') put('boomSound', heard(e));
};
export const fistSound: typeof fists.fistSound = (e, by, who) =>
  native() ? put('fist', heard(e), spot(by), spot(who)) : fists.fistSound(e, by, who);
export const raccoonEvent: typeof raccoons.raccoonEvent = (e) => {
  if (!native()) raccoons.raccoonEvent(e);
  else if (TYPES.raccoon.includes(e.type)) put('raccoon', heard(e));
};
let nextChat = 0;
export const raccoonChatter: typeof raccoons.raccoonChatter = (c, t, ear) => {
  if (!native()) return raccoons.raccoonChatter(c, t, ear);
  if (!c?.up.length || (t < nextChat && nextChat - t < 5)) return;
  put('raccoonChatter', Array.from(c.up), t, spot(ear));
};
export const carSounds: typeof cars.carSounds = (w, held) => {
  if (!native()) return cars.carSounds(w, held);
  const at = w.officer.pos as Vec;
  const all = held ? [] : carsOf(w.cars);
  number(
    STEADY.cars, at.x, at.y ?? 0, at.z, +!!held, all.length,
    ...all.flatMap((c) => [c.pos.x, c.pos.y, c.pos.z, c.yaw, c.speed, c.drift, +c.hand, +c.siren]),
  ); // prettier-ignore
};

// ---- What goes on ----
export function createFireSound(): ReturnType<typeof fire.createFireSound> {
  if (!native()) return fire.createFireSound();
  const [id, turn] = [++ids, quarters()];
  return {
    event: (e, ear, call) => {
      if (TYPES.fire.includes(e.type)) put('fire.event', id, heard(e), spot(ear), call);
    },
    update(f) {
      if (!turn(f.t)) return;
      const [fires, mess, jets] = [f.fires ?? [], f.mess ?? [], f.fireCrew?.jets ?? []];
      const tyres = f.fireWays?.tyres ?? [];
      put('fire', id, {
        t: f.t,
        fires: fires.map((x) => ({ x: x.x, y: x.y, z: x.z, own: !!x.own, out: x.out })),
        tyres: tyres.map((x) => ({ x: x.x, z: x.z, speed: x.speed })),
        foamy: !!f.fireWays?.foamy,
        mess: mess.map((x) => ({ kind: x.kind, age: x.age, x: x.x, z: x.z })),
        jets: jets.map((x) => ({ x: x.x, z: x.z, man: x.man })),
      });
    },
  };
}
export function createFleetSound(): ReturnType<typeof fleet.createFleetSound> {
  if (!native()) return fleet.createFleetSound();
  const [id, turn] = [++ids, quarters()];
  return {
    event: (e, mine) => {
      if (TYPES.fleet.includes(e.type)) put('fleet.event', id, heard(e), mine);
    },
    update(f) {
      if (!turn(f.t) || !f.fleet?.drones.length) return;
      put('fleet', id, { t: f.t, fleet: f.fleet.drones.map((n) => ({ pos: n.pos, fixing: n.fixing })) });
    },
  };
}
export function createFpvSound(): ReturnType<typeof fpv.createFpvSound> {
  if (!native()) return fpv.createFpvSound();
  const [id, turn] = [++ids, quarters()];
  type Flight = Pick<NonNullable<Frame['fpv']>, 'pos' | 'throttle' | 'snow' | 'speed' | 'dead' | 'off'>;
  const flight = (n: Flight) => ({
    pos: n.pos,
    throttle: n.throttle,
    snow: n.snow,
    speed: n.speed,
    dead: !!n.dead,
    off: !!n.off,
  });
  return {
    event: (e, me) => {
      if (e.type.startsWith('fpv')) put('fpv.event', id, heard(e), me);
    },
    update(f, flown) {
      if (!turn(f.t) || !f.fpv) return;
      const n = f.fpv;
      const wing = n.wing?.map((x) => ({ ...flight(x as Flight), phase: x.phase, battery: x.battery }));
      put('fpv', id, { t: f.t, fpv: { ...flight(n), phase: n.phase, battery: n.battery, wing } }, flown);
    },
  };
}
export function createSwarmSound(): ReturnType<typeof swarm.createSwarmSound> {
  if (!native()) return swarm.createSwarmSound();
  const id = ++ids;
  return {
    event: (e) => {
      if (e.type.startsWith('swarm')) put('swarm.event', id, heard(e));
    },
    update(f, ear) {
      const k = f.swarm;
      if (!k) return;
      const { phase, at, hp, n } = k;
      const all = { phase, at, hp, n, list: Array.from(k.list), gens: !!k.gens, deluge: !!k.deluge };
      put('swarm', id, { t: f.t, swarm: all }, spot(ear));
    },
  };
}
type Props = Parameters<ReturnType<typeof pieces.createPieceSounds>['update']>[0];
const stands = new WeakMap<object, number>();
function propsOf(all: Props): number | null {
  if (!all) return null;
  let id = stands.get(all);
  if (!id) {
    stands.set(all, (id = ++ids));
    put('props', id, all.map((p) => ({ id: p.id, model: p.params?.model, pos: p.pos }))); // prettier-ignore
  }
  return id;
}
export function createPieceSounds(): ReturnType<typeof pieces.createPieceSounds> {
  if (!native()) return pieces.createPieceSounds();
  const id = ++ids;
  let had = false;
  return {
    update(props, state, t) {
      const now = state && Object.entries(state);
      if (now ? !now.length : !had) return;
      had = !!now;
      const all = now && Object.fromEntries(now.map(([k, s]) => [k, { set: s.set, t: s.t }]));
      put('pieces', id, propsOf(props), all, t);
    },
  };
}
export function createPieceMusic(): ReturnType<typeof music.createPieceMusic> {
  if (!native()) return music.createPieceMusic();
  const id = ++ids;
  let on = false;
  const stop = () => {
    if (on) put('music.stop', id);
    on = false;
  };
  return {
    update(piece, state, ear, held) {
      const set = piece && state?.[piece.id]?.set;
      if (!piece || set === 'off' || set === 'gone') return stop();
      on = true;
      put('music', id, piece.id, spot(piece.pos), set, spot(ear), !!held);
    },
    stop,
  };
}
const levels = new WeakMap<Level, number>();
function groundOf(level: Level | undefined): number | null {
  if (!level) return null;
  let id = levels.get(level);
  if (!id) {
    levels.set(level, (id = ++ids));
    const blocks = levelGeometry(level).colliders.filter((c) => c.tag);
    put(
      'ground', id, blocks.map((c) => ({ tag: c.tag, center: c.center, half: c.half })),
      (level.edges ?? []).filter((e) => e.area).map((e) => ({ kind: e.kind, area: e.area })),
    ); // prettier-ignore
  }
  return id;
}
/** Which level somebody falls in: `createBodyFalls` asks what it is given for it. */
export const fallSound: typeof ground.fallSound = (level) =>
  Object.assign(ground.fallSound(level), { level });
export function createBodyFalls(
  thud: Parameters<typeof falls.createBodyFalls>[0],
): ReturnType<typeof falls.createBodyFalls> {
  if (!native()) return falls.createBodyFalls(thud);
  const { level } = thud as unknown as { level: () => Level | undefined };
  const id = ++ids;
  let last = NaN;
  let had = false;
  return {
    update(f) {
      const dt = f.t - last;
      if (dt >= 0 && dt < 1 / 31) return;
      last = f.t;
      const down = [...limpBodies(f)].map(([who, b]) => [
        who,
        b[NECK + 1],
        b[HIPS],
        b[HIPS + 1],
        b[HIPS + 2],
      ]);
      // Nobody down, and nobody a moment ago.
      if (!down.length && !had) return;
      had = !!down.length;
      put('falls', id, f.t, down, groundOf(level()), had ? carsOf(f.cars) : []);
    },
  };
}
export function createCarRadio(readAd: (text: string) => void): ReturnType<typeof radio.createCarRadio> {
  if (!native()) return radio.createCarRadio(readAd);
  const id = ++ids;
  ads.set(id, readAd);
  let on: boolean | null = null;
  return {
    update(shift: Shift | null, is, held = false) {
      const goes = !!shift && is;
      if (!goes && on === false) return;
      on = goes;
      number(STEADY.radio, id, shift?.seed ?? 0, shift?.t ?? 0, +goes, +held);
    },
    stop() {
      if (on !== false) put('radio.stop', id);
      on = false;
    },
    now: () => ask('radio.now', id),
  };
}

// ---- The town's own noises, which can also be C#'s by themselves ----
export const startSoundZones: typeof town.startSoundZones = (level, isDay) => {
  if (!some()) return town.startSoundZones(level, isDay);
  const id = ++ids;
  put('town', id, level.sounds ?? []);
  return {
    update(dt) {
      if (native()) return number(STEADY.town, id, dt, +isDay());
      const at = own.audioGraph();
      if (!at || !level.sounds?.length) return;
      const l = at.ctx.listener;
      const ears = [l.positionX.value, 0, l.positionZ.value];
      const bus = (at.sfx as unknown as { id: number }).id;
      put('town.alone', id, dt, isDay(), bus, ears, own.sceneLevels().scene === 'world');
    },
    dispose: () => put('town.stop', id),
  };
};

// ---- toolSounds.ts ----
export const toolSounds: typeof tools.toolSounds = new Proxy(tools.toolSounds, {
  get: (old, name, me) =>
    native() && typeof name === 'string' && name in old
      ? (...a: unknown[]) => put(`tool.${name}`, ...a.map(arg))
      : (Reflect.get(old, name, me) as unknown),
});
/** Nobody asks what was heard, so the list it returns stays empty. */
export function createToolCues(sounds?: typeof tools.toolSounds): tools.ToolCues {
  if (!native()) return tools.createToolCues(sounds);
  const id = ++ids;
  let before = '';
  return {
    update(s, quiet = false) {
      const { weapon, reload, empty, guard, arc, left, landed, lying, surface } = s;
      const now = {
        weapon,
        reload,
        empty: !!empty,
        guard: !!guard,
        arc: !!arc,
        left,
        landed,
        lying,
        surface,
      };
      const is = JSON.stringify([now, quiet]);
      if (is !== before) put('cues', id, now, quiet);
      before = is;
      return [];
    },
    reset() {
      before = '';
      put('cues.reset', id);
    },
  };
}

// ---- clipTape.ts ----
/** Which film is being made: bridge/clip.ts knows. */
export const reel = { now: (): number => 0 };
export function createClipTape(seconds: number): tape.ClipTape | null {
  if (!native()) return tape.createClipTape(seconds);
  const id = reel.now();
  if (!ask<boolean>('tape', id, seconds)) return null;
  const run = <T>(fn: () => T): T => {
    put('tape.on', id);
    try {
      return fn();
    } finally {
      put('tape.on');
    }
  };
  return {
    run,
    async to(t) {
      ask('tape.to', id, t, seconds);
    },
    async settled() {
      const n = ++ids;
      if (!ask<boolean>('settled', n)) await wait(`settled${n}`).is;
    },
    footage: (on) => put('tape.footage', id, on),
    async finish() {
      ask('tape.end', id);
      return { duration: seconds } as AudioBuffer;
    },
    cancel: () => put('tape.end', id),
  };
}
