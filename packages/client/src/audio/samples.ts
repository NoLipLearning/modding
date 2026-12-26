/**
 * Recorded sound effects. `sfx/index.json` maps each sound name to one or more files in
 * packages/client/public/sfx/ (several files = variations, picked at random). Every sound has a
 * synthesized fallback in sfx.ts, used until its recording has loaded or when there is none.
 *
 * Names: shot, shotTail, taser, thud, punch, swing, carCrash, fallBin, fallCar, fallFence, fallWater, cuff, click, reload, whiz, kick, locked,
 * doorOpen, doorClose, doorPeek, gateOpen, gateClose, radioOn, radioOff,
 * step_grass, step_road, step_concrete, step_gravel, step_wood, step_carpet, step_tile,
 * and the loops: ambience, engine, siren, static.
 */
type Index = { sounds: Record<string, string[]> };

let ctx: AudioContext | null = null;
let files: Record<string, string[]> = {};
const buffers = new Map<string, AudioBuffer[]>();
const waiting = new Map<string, ((b: AudioBuffer) => void)[]>();
/** The recordings played most recently (newest last), for tests. */
const played: string[] = [];

/** How many sounds are listed, how many have a recording loaded, and what played last. */
export function sampleStats(): { listed: number; ready: number; played: string[] } {
  return { listed: Object.keys(files).length, ready: buffers.size, played: [...played] };
}

const base = () => new URL('sfx/', document.baseURI).href;

/** Called once by initAudio: fetches the list, then loads every sound a few at a time. */
export function initSamples(c: AudioContext): void {
  if (ctx || typeof fetch === 'undefined') return;
  ctx = c;
  fetch(`${base()}index.json`)
    .then((r) => (r.ok ? (r.json() as Promise<Index>) : null))
    .then((data) => {
      files = data?.sounds ?? {};
      // The stings are tiny and play the moment a shift starts, so they load first.
      const jobs = Object.entries(files)
        .flatMap(([name, list]) => list.map((f) => [name, f] as const))
        .sort((a, b) => Number(b[0].startsWith('sting_')) - Number(a[0].startsWith('sting_')));
      let next = 0;
      const worker = async () => {
        while (next < jobs.length) {
          const [name, f] = jobs[next++]!;
          await load(name, f, c);
        }
      };
      for (let i = 0; i < 4; i++) void worker();
    })
    .catch(() => undefined);
}

/** Where recordings play from now on: the speakers, or a clip's tape (see `soundFor` in sfx.ts). */
export function useSampleContext(c: AudioContext | null): void {
  ctx = c;
}

async function load(name: string, file: string, decoder: AudioContext): Promise<void> {
  try {
    const res = await fetch(base() + file.split('/').map(encodeURIComponent).join('/'));
    if (!res.ok) return;
    const buf = await decoder.decodeAudioData(await res.arrayBuffer());
    const list = buffers.get(name) ?? [];
    list.push(buf);
    buffers.set(name, list);
    if (list.length === 1) for (const cb of waiting.get(name)?.splice(0) ?? []) cb(buf);
  } catch {
    /* a broken file keeps the synthesized sound */
  }
}

/** Whether a recording of this sound has loaded. */
export const hasSample = (name: string): boolean => !!buffers.get(name)?.length;

/** Runs `cb` with the sound's recording once it has loaded (never, if there is none). */
export function whenSample(name: string, cb: (b: AudioBuffer) => void): void {
  const b = buffers.get(name)?.[0];
  if (b) cb(b);
  else waiting.set(name, [...(waiting.get(name) ?? []), cb]);
}

const lastTake = new Map<string, number>();
/** Which of `n` takes comes next: any but the one just heard, so a sound never plays twice in a row (Dec 25). */
export function nextTake(name: string, n: number, random: () => number = Math.random): number {
  const last = lastTake.get(name) ?? -1;
  let take = Math.floor(random() * (last >= 0 && last < n && n > 1 ? n - 1 : n));
  if (n > 1 && last >= 0 && last < n && take >= last) take++;
  lastTake.set(name, take);
  return take;
}

/**
 * Plays one variation of a recorded sound into `dest` and returns true, or returns false when the
 * recording isn't there (the caller then synthesizes it).
 */
export function playSample(
  name: string,
  dest: AudioNode | null,
  vol = 1,
  delay = 0,
  rate = 1,
  /** Which take to use (any whole number; kept the same for one person so their voice never changes). */
  pick?: number,
): boolean {
  const list = buffers.get(name);
  if (!ctx || !dest || !list?.length) return false;
  const src = ctx.createBufferSource();
  src.buffer = list[pick === undefined ? nextTake(name, list.length) : pick % list.length]!;
  src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(g).connect(dest);
  src.start(ctx.currentTime + delay);
  played.push(name);
  if (played.length > 30) played.shift();
  return true;
}

/** Starts a recording looping forever into a new gain node (starting silent) and returns both. */
export function loopSample(
  b: AudioBuffer,
  dest: AudioNode,
): { src: AudioBufferSourceNode; gain: GainNode } | null {
  if (!ctx) return null;
  const src = ctx.createBufferSource();
  src.buffer = b;
  src.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0;
  src.connect(gain).connect(dest);
  src.start();
  return { src, gain };
}
