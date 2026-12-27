/**
 * The microphone. The browser game asks a web browser for one, in three files; build/said.mjs gives those files what is
 * exported here under the names a browser has for it, and nobody else sees it: the sound card has an `AudioContext` of its own.
 * Unity's side is `globalThis.hosts.mic` (Assets/Scripts/Mic).
 */
type Host = {
  readonly State: string;
  readonly Rate: number;
  Open(): void;
  Close(): void;
  Read(to: Float32Array): number;
  Load(): void;
  Hear(id: number, pcm: Float32Array): void;
  Said(): string | null;
};
const host = () => (globalThis as unknown as { hosts?: { mic?: Host } }).hosts?.mic;

class Track {
  readonly kind = 'audio';
  enabled = true;
  readyState = 'live';
  constructor(private readonly end: () => void) {}
  stop(): void {
    if (this.readyState === 'ended') return;
    this.readyState = 'ended';
    this.end();
  }
}
class Stream {
  readonly heard = new Set<(pcm: Float32Array) => void>();
  private readonly track = new Track(() => {
    open.delete(this);
    // The light beside the camera goes off when nobody listens any more.
    if (!open.size && !asking.length) host()?.Close();
  });
  getTracks = () => [this.track];
  getAudioTracks = () => [this.track];
}
const open = new Set<Stream>();
const asking: { yes: (s: Stream) => void; no: (e: Error) => void }[] = [];
const refused = (name: string) => Object.assign(new Error(name), { name });

export const navigator = {
  mediaDevices: {
    getUserMedia: () =>
      new Promise<Stream>((yes, no) => {
        const h = host();
        if (!h) return no(refused('NotFoundError'));
        asking.push({ yes, no });
        if (!open.size) h.Open();
      }),
  },
};

type Chunk = { inputBuffer: { getChannelData(c: number): Float32Array } };
/** One thing in the line from the microphone to nowhere. Only what listens in between does something. */
class Part {
  gain = { value: 1 };
  hear: ((pcm: Float32Array) => void) | null = null;
  connect(to: Part): Part {
    return to;
  }
}
class Source extends Part {
  constructor(
    private readonly from: Stream,
    private readonly all: ((pcm: Float32Array) => void)[],
  ) {
    super();
  }
  override connect(to: Part): Part {
    if (to.hear) {
      this.from.heard.add(to.hear);
      this.all.push(to.hear);
    }
    return to;
  }
}
class Tap extends Part {
  onaudioprocess: ((e: Chunk) => void) | null = null;
  private kept: Float32Array;
  private n = 0;
  constructor(size: number) {
    super();
    this.kept = new Float32Array(size);
    this.hear = (pcm) => {
      for (const v of pcm) {
        this.kept[this.n++] = v;
        if (this.n < size) continue;
        const full = this.kept;
        [this.kept, this.n] = [new Float32Array(size), 0];
        this.onaudioprocess?.({ inputBuffer: { getChannelData: () => full } });
      }
    };
  }
}
/** The last moment, as a browser's analyser tells it. */
class Meter extends Part {
  fftSize = 2048;
  private last = new Float32Array(0);
  override hear = (pcm: Float32Array): void => {
    const all = new Float32Array(Math.max(this.fftSize, pcm.length));
    const old = this.last.subarray(Math.max(0, this.last.length - (all.length - pcm.length)));
    all.set(old, all.length - pcm.length - old.length);
    all.set(pcm, all.length - pcm.length);
    this.last = all.slice(-this.fftSize);
  };
  getByteTimeDomainData(to: Uint8Array): void {
    const from = this.last.length - to.length;
    for (let i = 0; i < to.length; i++)
      to[i] = Math.max(0, Math.min(255, Math.floor(128 * (1 + (this.last[from + i] ?? 0)))));
  }
}
export class AudioContext {
  readonly sampleRate = host()?.Rate ?? 48000;
  readonly destination = new Part();
  private stream: Stream | null = null;
  private readonly all: ((pcm: Float32Array) => void)[] = [];
  createMediaStreamSource(s: Stream): Source {
    this.stream = s;
    return new Source(s, this.all);
  }
  createScriptProcessor = (size: number) => new Tap(size);
  createAnalyser = () => new Meter();
  createGain = () => new Part();
  resume = async () => {};
  async close(): Promise<void> {
    for (const f of this.all) this.stream?.heard.delete(f);
  }
}

/** The listener (mic/listenWorker.ts), which is Moonshine.cs here: the same model with the same answers. */
const listeners = new Set<Worker>();
export class Worker {
  onmessage: ((e: { data: object }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor() {
    if (!host()) throw new Error('nobody listens here');
    listeners.add(this);
  }
  postMessage(m: { type: string; id: number; samples: Float32Array }): void {
    if (m.type === 'load') host()!.Load();
    else host()!.Hear(m.id, m.samples);
  }
  terminate(): void {
    listeners.delete(this);
  }
}

const some = new Float32Array(8192);
/** At the start of a picture: what the microphone and the listener have to tell. */
export function hearken(): void {
  const h = host();
  if (!h) return;
  if (asking.length && h.State !== 'asking') {
    const is = h.State;
    for (const a of asking.splice(0)) {
      if (is === 'on') {
        const s = new Stream();
        open.add(s);
        a.yes(s);
      } else a.no(refused(is === 'none' ? 'NotFoundError' : 'NotAllowedError'));
    }
  }
  if (open.size)
    for (let n = some.length; n === some.length;) {
      n = h.Read(some);
      if (n > 0) for (const s of open) for (const f of [...s.heard]) f(some.slice(0, n));
    }
  for (let s = h.Said(); s; s = h.Said()) {
    const [, id, text] = /^h(\d+) ([^]*)$/.exec(s) ?? [];
    const data = s === 'r' ? { type: 'ready' } : id ? { type: 'heard', id: Number(id), text } : { type: 'failed', why: s.slice(1) }; // prettier-ignore
    if (s[0] === 'f') (globalThis as unknown as { console: Console }).console.warn(`listener: ${s.slice(1)}`);
    for (const w of listeners) w.onmessage?.({ data });
  }
}
