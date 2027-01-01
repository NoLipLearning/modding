/**
 * The sound card. Today's sound code (client/src/audio) asks a web browser for one, an `AudioContext`; this is a
 * stand-in that writes down what it was asked for, as numbers, and Unity plays it (Assets/Scripts/Sound).
 * Unity's side is `globalThis.hosts.sound`; without one there is no sound card and the game stays silent, as it does
 * in a browser before the first click. This file has to be imported after web.ts and before the game's own code.
 */
import { track } from './record';
import './page';
import type { Scene } from '../../client/src/audio/sfx';
import { begins, initAudio, native, sends, setScene, setVolumes, starts } from './nativeSound';
import type { Settings } from '../../client/src/settings';

type Host = {
  /** How many samples a second, and how long they take to the speakers. */
  Rate(): number;
  Late(): number;
  /** The mixer's own clock in seconds, as it stands at the start of this picture. */
  Now(): number;
  Orders(all: Float64Array): void;
  /** One channel of a sound made here. `whole`: how many channels it has. */
  Made(id: number, channel: number, whole: number, rate: number, pcm: Float32Array): void;
  /** A list (`voice/index.json`), or null. */
  Text(path: string): string | null;
  /** Reads a recording on another thread; it turns up in `Read`. */
  Load(id: number, path: string): void;
  /** Recordings that are in: id, samples, channels, over and over. 0 samples: there is no such recording. */
  Read(to: Float64Array): number;
  Pcm(id: number, channel: number, to: Float32Array): void;
  /** Sounds that have finished since the last picture. */
  Ended(to: Float64Array): number;
};
const g = globalThis as unknown as {
  hosts?: { sound?: Host };
  fetch: unknown;
  console: Console;
  MediaStream: new (t: object[]) => object;
};

/** Every order, by number. The same list is in Assets/Scripts/Sound/Mixer.cs. */
// prettier-ignore
const Do = {
  make: 1, join: 2, bend: 3, part: 4, leave: 5, sound: 6, start: 7, stop: 8, loop: 9, kind: 10, curve: 11, drop: 12,
  forget: 13, value: 19, set: 20, linear: 21, steep: 22, toward: 23, follow: 24, cancel: 25, place: 30, line: 31,
} as const;
const KINDS = [
  'speakers',
  'ears',
  'gain',
  'source',
  'tone',
  'filter',
  'panner',
  'shaper',
  'squeeze',
  'room',
  'line',
  'tape',
];
/** What was asked for and has not gone to Unity yet. */
type Box = { orders: number[] };
const main: Box = { orders: [] };
let now = 0;
let late = 0;
let rate = 48000;
const host = () => g.hosts!.sound!;

// Whatever the game has let go of can go on Unity's side too, once it is silent.
const gone = new FinalizationRegistry<{ id: number; box: Box }>(
  ({ id, box }) => void box.orders.push(id > 0 ? Do.drop : Do.forget, Math.abs(id)),
);

class Param {
  /** The last thing asked of it, to answer `value` with: from `v0` at `t0` to `v1`, over or by `span` seconds. */
  private how = 0;
  private t0 = 0;
  private v0: number;
  private v1: number;
  private span = 0;
  constructor(
    readonly node: Node,
    readonly which: number,
    first: number,
  ) {
    this.v0 = this.v1 = Math.fround(first);
  }
  private at(t: number): number {
    if (t < this.t0) return this.v0;
    if (this.how === Do.toward) return this.v1 + (this.v0 - this.v1) * Math.exp((this.t0 - t) / this.span);
    if (this.how === Do.linear && t < this.t0 + this.span)
      return this.v0 + ((this.v1 - this.v0) * (t - this.t0)) / this.span;
    if (this.how === Do.steep && t < this.t0 + this.span)
      return this.v0 * (this.v1 / this.v0) ** ((t - this.t0) / this.span);
    return this.v1;
  }
  private say(how: number, v: number, t: number, from: number, span: number) {
    this.v0 = this.at(from);
    [this.how, this.t0, this.v1, this.span] = [how, from, Math.fround(v), span];
    this.node.box.orders.push(how, this.node.id, this.which, v, t);
    return this;
  }
  get value() {
    return this.at(this.node.context.currentTime);
  }
  set value(v: number) {
    this.say(Do.set, v, this.node.context.currentTime, this.node.context.currentTime, 0);
    this.node.box.orders[this.node.box.orders.length - 5] = Do.value;
  }
  setValueAtTime(v: number, t: number) {
    return this.say(Do.set, v, t, Math.max(t, this.node.context.currentTime), 0);
  }
  linearRampToValueAtTime(v: number, t: number) {
    const from = Math.max(this.t0 + (this.how === Do.set ? 0 : this.span), 0);
    return this.say(Do.linear, v, t, from, t - from);
  }
  exponentialRampToValueAtTime(v: number, t: number) {
    const from = Math.max(this.t0 + (this.how === Do.set ? 0 : this.span), 0);
    return this.say(Do.steep, v, t, from, t - from);
  }
  setTargetAtTime(v: number, t: number, tau: number) {
    this.say(Do.toward, v, t, Math.max(t, this.node.context.currentTime), tau || 1e-9);
    this.node.box.orders.push(tau);
    return this;
  }
  setValueCurveAtTime(curve: ArrayLike<number>, t: number, seconds: number) {
    this.say(Do.follow, curve[curve.length - 1]!, t, Math.max(t, this.node.context.currentTime) + seconds, 0);
    this.node.box.orders.push(seconds, curve.length);
    for (let i = 0; i < curve.length; i++) this.node.box.orders.push(curve[i]!);
    return this;
  }
  cancelScheduledValues(t: number) {
    this.node.box.orders.push(Do.cancel, this.node.id, this.which, t);
    return this;
  }
}

// The first two of every context have the numbers 0 and 1 (Mixer.cs counts on it).
let ids = 2;
class Node {
  readonly id: number;
  readonly box: Box;
  constructor(
    readonly context: Context,
    kind: string,
  ) {
    this.id = kind === 'speakers' ? 0 : kind === 'ears' ? 1 : ids++;
    this.box = context.box;
    this.box.orders.push(Do.make, this.id, KINDS.indexOf(kind));
    gone.register(this, { id: this.id, box: this.box });
  }
  connect(to: Node | Param) {
    if (to instanceof Param) this.box.orders.push(Do.bend, this.id, to.node.id, to.which);
    else this.box.orders.push(Do.join, this.id, to.id);
    return to;
  }
  disconnect(to?: Node) {
    if (to) this.box.orders.push(Do.leave, this.id, to.id);
    else this.box.orders.push(Do.part, this.id);
  }
}
/** A part that C# made (bridge/nativeSound.ts), to join something to. */
export const foreign = (context: Context, id: number): Node =>
  Object.assign(Object.create(Node.prototype) as Node, { id, context, box: context.box });
export const soundNow = (): number => now;
class Gain extends Node {
  gain = new Param(this, 0, 1);
}
class Ears extends Node {
  positionX = new Param(this, 0, 0);
  positionY = new Param(this, 1, 0);
  positionZ = new Param(this, 2, 0);
  forwardX = new Param(this, 3, 0);
  forwardY = new Param(this, 4, 0);
  forwardZ = new Param(this, 5, -1);
  upX = new Param(this, 6, 0);
  upY = new Param(this, 7, 1);
  upZ = new Param(this, 8, 0);
}

/** Sounds that were started: they are kept, with whatever waits for their end, until Unity says they are over. */
const going = new Map<number, Started>();
class Started extends Node {
  onended: ((e: object) => void) | null = null;
  private on = false;
  protected begin(when: number, from: number, seconds: number) {
    if (this.on) throw new Error('This sound was started before.');
    this.on = true;
    going.set(this.id, this);
    this.box.orders.push(Do.start, this.id, when, from, seconds);
  }
  start(when = 0) {
    this.begin(when, 0, -1);
  }
  stop(when = 0) {
    if (!this.on) throw new Error('This sound was never started.');
    this.box.orders.push(Do.stop, this.id, when);
  }
}
class Source extends Started {
  playbackRate = new Param(this, 0, 1);
  detune = new Param(this, 1, 0);
  private b: Sound | null = null;
  private l = false;
  private a = 0;
  private z = 0;
  private again() {
    this.box.orders.push(Do.loop, this.id, Number(this.l), this.a, this.z);
  }
  get buffer() {
    return this.b;
  }
  set buffer(b: Sound | null) {
    this.b = b;
    if (b) this.box.orders.push(Do.sound, this.id, b.hand());
  }
  get loop() {
    return this.l;
  }
  set loop(v: boolean) {
    this.l = v;
    this.again();
  }
  get loopStart() {
    return this.a;
  }
  set loopStart(v: number) {
    this.a = v;
    this.again();
  }
  get loopEnd() {
    return this.z;
  }
  set loopEnd(v: number) {
    this.z = v;
    this.again();
  }
  override start(when = 0, from = 0, seconds = -1) {
    this.begin(when, from, seconds);
  }
}
/** Something with a sort, chosen by name. */
const sorts = <T extends Node>(to: T, names: readonly string[], first: string): T & { type: string } => {
  let is = first;
  return Object.defineProperty(to, 'type', {
    get: () => is,
    set(v: string) {
      if (names.includes((is = v))) to.box.orders.push(Do.kind, to.id, names.indexOf(v));
      else throw new Error(`Unity's sound card has no ${v}.`);
    },
  }) as T & { type: string };
};
class Tone extends Started {
  frequency = new Param(this, 0, 440);
  detune = new Param(this, 1, 0);
}
class Filter extends Node {
  frequency = new Param(this, 0, 350);
  detune = new Param(this, 1, 0);
  Q = new Param(this, 2, 1);
  gain = new Param(this, 3, 0);
}
class Panner extends Node {
  positionX = new Param(this, 0, 0);
  positionY = new Param(this, 1, 0);
  positionZ = new Param(this, 2, 0);
  private put(what: number, v: number) {
    this.box.orders.push(Do.place, this.id, what, v);
  }
  set panningModel(v: string) {
    this.put(0, Number(v === 'HRTF'));
  }
  set distanceModel(v: string) {
    this.put(1, ['inverse', 'linear', 'exponential'].indexOf(v));
  }
  set refDistance(v: number) {
    this.put(2, v);
  }
  set rolloffFactor(v: number) {
    this.put(3, v);
  }
  set maxDistance(v: number) {
    this.put(4, v);
  }
}
class Shaper extends Node {
  private c: Float32Array | null = null;
  get curve() {
    return this.c;
  }
  set curve(c: Float32Array | null) {
    this.c = c;
    this.box.orders.push(Do.curve, this.id, c?.length ?? 0, ...(c ?? []));
  }
}
class Squeeze extends Node {
  threshold = new Param(this, 0, -24);
  knee = new Param(this, 1, 30);
  ratio = new Param(this, 2, 12);
  attack = new Param(this, 3, Math.fround(0.003));
  release = new Param(this, 4, 0.25);
}
class Room extends Node {
  private b: Sound | null = null;
  get buffer() {
    return this.b;
  }
  set buffer(b: Sound | null) {
    this.b = b;
    if (b) this.box.orders.push(Do.sound, this.id, b.hand());
  }
}

let sounds = 0;
/** An `AudioBuffer`: made here (then its samples are here until it is used), or a recording Unity has read. */
class Sound {
  readonly id = ++sounds;
  readonly duration: number;
  private pcm: Float32Array[] = [];
  private handed = false;
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
    private recorded = 0,
  ) {
    this.duration = length / sampleRate;
    if (recorded) this.id = recorded;
    gone.register(this, { id: -this.id, box: main });
  }
  getChannelData(c: number): Float32Array {
    if (!this.pcm[c]) {
      this.pcm[c] = new Float32Array(this.length);
      if (this.recorded) {
        // Only looked at (for the lips), and big: not kept here a second time.
        const all = this.pcm[c]!;
        this.pcm = [];
        host().Pcm(this.id, c, all);
        return all;
      }
    }
    return this.pcm[c]!;
  }
  copyToChannel(from: Float32Array, c: number, at = 0) {
    this.getChannelData(c).set(from, at);
  }
  hand(): number {
    if (!this.recorded && !this.handed) {
      this.handed = true;
      for (let c = 0; c < this.numberOfChannels; c++)
        host().Made(this.id, c, this.numberOfChannels, this.sampleRate, this.getChannelData(c));
    }
    return this.id;
  }
}

const reading = new Map<number, { done: (s: Sound) => void; fail: (e: Error) => void }>();
export class Context {
  readonly state = 'running';
  readonly destination: Node;
  readonly listener: Ears;
  constructor(readonly box: Box = main) {
    this.destination = new Node(this, 'speakers');
    this.listener = new Ears(this, 'ears');
  }
  readonly baseLatency = 0;
  get currentTime() {
    return now;
  }
  get sampleRate() {
    return rate;
  }
  get outputLatency() {
    return late;
  }
  resume = async (): Promise<void> => {};
  suspend = async (_at?: number): Promise<void> => {};
  close = async () => {};
  createGain = () => new Gain(this, 'gain');
  createBufferSource = () => new Source(this, 'source');
  createOscillator = () => sorts(new Tone(this, 'tone'), ['sine', 'square', 'sawtooth', 'triangle'], 'sine');
  createBiquadFilter = () =>
    sorts(new Filter(this, 'filter'), ['lowpass', 'highpass', 'bandpass'], 'lowpass');
  createPanner = () => new Panner(this, 'panner');
  createWaveShaper = () => new Shaper(this, 'shaper');
  createDynamicsCompressor = () => new Squeeze(this, 'squeeze');
  createConvolver = () => new Room(this, 'room');
  /** What the films hear. Everything that goes in is on every film. */
  createMediaStreamDestination = () =>
    Object.assign(new Node(this, 'tape'), { stream: new g.MediaStream([track('audio')]) });
  /** A friend's voice (bridge/voice.ts), by the number Unity knows it by; a microphone has none and stays silent. */
  createMediaStreamSource(from: { line?: number }) {
    const n = new Node(this, 'line');
    if (from.line) n.box.orders.push(Do.line, n.id, from.line);
    return n;
  }
  createBuffer = (channels: number, length: number, hz: number) =>
    new Sound(channels, Math.floor(length), hz);
  /** `what` is no file here but the name of one (see `fetch` below): Unity reads it by itself. */
  decodeAudioData(what: { path: string }): Promise<Sound> {
    const id = ++sounds;
    host().Load(id, what.path);
    return new Promise((done, fail) => reading.set(id, { done, fail }));
  }
}

const fetchBefore = g.fetch as (what: unknown) => Promise<unknown>;
g.fetch = async (what: unknown) => {
  if (typeof what !== 'string' || !/^(sfx|voice)\//.test(what) || !g.hosts?.sound) return fetchBefore(what);
  const path = decodeURIComponent(what);
  if (!path.endsWith('.json')) return { ok: true, status: 200, arrayBuffer: async () => ({ path }) };
  const text = host().Text(path);
  return { ok: text !== null, status: text === null ? 404 : 200, json: async () => JSON.parse(text!) };
};
Object.assign(g, { AudioContext: Context, AudioNode: Node, AudioParam: Param, PannerNode: Panner });

const some = new Float64Array(384);
let on = false;
/** Before the game's own part of a picture: what time it is, which recordings are in, and which sounds are over. */
export function hear(): void {
  if (!on) return;
  begins();
  now = host().Now();
  // Nobody is asked for what nobody waits for: each question is a slow walk to C# and back.
  for (let n = reading.size ? some.length : 0; n === some.length;) {
    n = host().Read(some);
    for (let i = 0; i < n; i += 3) {
      const [id, length, channels] = [some[i]!, some[i + 1]!, some[i + 2]!];
      const who = reading.get(id)!;
      reading.delete(id);
      if (length) who.done(new Sound(channels, length, rate, id));
      else who.fail(new Error('no such recording'));
    }
  }
  for (let n = going.size ? some.length : 0; n === some.length;) {
    n = host().Ended(some);
    for (let i = 0; i < n; i++) {
      const s = going.get(some[i]!);
      going.delete(some[i]!);
      try {
        s?.onended?.({ target: s });
      } catch (e) {
        g.console.error(e);
      }
    }
  }
}
/** After it: what was asked for goes to Unity. */
export function send(): void {
  if (!on) return;
  // Friends' voices go into what C# made, and the town's noises alone into what is made here: whoever makes it goes first.
  if (native()) sends();
  if (main.orders.length) host().Orders(Float64Array.from(main.orders));
  main.orders = [];
  if (!native()) sends();
}
/** The sound comes on, once. */
export function begin(settings: Settings): void {
  if (!on && g.hosts?.sound) {
    on = true;
    rate = host().Rate();
    late = host().Late();
    now = host().Now();
    starts();
    initAudio();
    // The recordings that are always there are asked for right away, not with the first picture.
    if (native()) sends();
  }
  volumes(settings);
}
export function volumes(s: Settings): void {
  setVolumes({
    master: s.volume,
    voice: s.voiceVolume,
    sfx: s.sfxVolume,
    radio: s.radioVolume,
    music: s.musicVolume,
  });
}
export const scene = (s: Scene): void => setScene(s);
/** For checks: how much is still held on to. */
export const held = () => ({ going: going.size, reading: reading.size, sounds, nodes: ids });
