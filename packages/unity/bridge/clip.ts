/**
 * In place of the browser game's video/clipEncoder.ts: a clip to share, made picture by picture. The game draws a moment, Unity
 * renders it, and only then the game goes on to the next one, so a slow computer takes longer and the film stays smooth. Unity's side
 * is Assets/Scripts/Tape/Clips.cs. Its sound comes from a second sound card whose clock is the film's (`OfflineAudioContext`).
 */
import type { ClipEncoder } from '../../client/src/video/clipEncoder';
import { Book, Canvas } from './page';
import { FilmBlob, ready } from './record';
import { drawn } from './renderer';
import { reel } from './nativeSound';
import { Context } from './sound';
import { clear, measured } from './hud';
import { screen } from './web';

type Host = {
  readonly Can: boolean;
  Reel(wide: number, high: number, fps: number, bits: number, tall: number): number;
  Loud(id: number): void;
  Sound(id: number, orders: Float64Array, until: number): void;
  Room(id: number): boolean;
  Picture(id: number, at: number, scene: boolean, orders: Float64Array, words: string, more: Float64Array, moreWords: string): void; // prettier-ignore
  End(id: number, keep: boolean): void;
  Forget(path: string): void;
};
const g = globalThis as unknown as Record<string, unknown>;
const host = () => (g.hosts as { tapes?: Host } | undefined)?.tapes;

export const clipUnsupported = (): string | null =>
  host()?.Can ? null : 'This computer cannot make videos: it has no H.264 encoder.';

/** The picture that is waiting to be rendered, or for room in the encoder. */
let want: { id: number; at: number; tall: Canvas | null; sent: boolean; ok: () => void } | null = null;
let current = 0;
reel.now = () => current;
/** Clips that are being made. */
const open = new Set<number>();
export const busy = (): boolean => open.size > 0;
let before = 0;

function begin(canvas: Canvas, fps: number, bits: number) {
  const tall = (canvas as unknown) === screen ? null : canvas;
  if (tall) {
    // Its own list of words, or every picture would carry those of all the signs in town.
    tall.book = new Book();
    measured(tall.getContext('2d') as unknown as CanvasRenderingContext2D);
  }
  before = drawn;
  return { id: (current = host()!.Reel(canvas.width, canvas.height, fps, bits, tall?.id ?? 0)), tall };
}
const film = (id: number, kind: string) =>
  new Promise<FilmBlob>((done, fail) => {
    open.add(id);
    ready.set(id, (path, size, why) => {
      open.delete(id);
      if (size > 0) done(new FilmBlob(path, size, () => host()?.Forget(path), kind));
      else fail(new Error(why || 'The video could not be written.'));
    });
  });

export async function createClipEncoder(canvas: HTMLCanvasElement, fps: number): Promise<ClipEncoder | null> {
  if (!host()?.Can) return null;
  const { id, tall } = begin(canvas as unknown as Canvas, fps, 6_000_000);
  const made = film(id, 'video/mp4');
  let wrong: Error | null = null;
  made.catch((e: Error) => (wrong = e));
  return {
    kind: 'webcodecs',
    takesSound: true,
    frame: (i) =>
      new Promise((ok, fail) => {
        want = { id, at: i / fps, tall, sent: false, ok: () => (wrong ? fail(wrong) : ok()) };
      }),
    async finish() {
      host()!.End(id, true);
      return { blob: (await made) as unknown as Blob, ext: 'mp4' };
    },
    cancel() {
      want = null;
      host()!.End(id, false);
    },
  };
}

/** One picture, for `canvas.toBlob`. */
(Canvas.prototype as unknown as { toBlob: (to: (b: FilmBlob | null) => void) => void }).toBlob = function (
  this: Canvas,
  to,
) {
  // Tall or wide, it is a canvas of its own with the game's picture on it. `begin` would empty its list of words.
  const book = this.book;
  if (!host()?.Can) return to(null);
  before = -1;
  const id = host()!.Reel(this.width, this.height, 0, 0, this.id);
  this.book = book;
  film(id, 'image/png').then(to, () => to(null));
  want = { id, at: 0, tall: this, sent: false, ok: () => host()!.End(id, true) };
};

/** Before the game's own part of a picture: it may draw the next one. */
export function next(): void {
  if (!want?.sent || !host()!.Room(want.id)) return;
  const { ok } = want;
  want = null;
  ok();
}
const none = new Float64Array(0);
/** After it. True: a picture was handed over, and Unity has to render it now. */
export function take(): boolean {
  if (!want || want.sent) return false;
  want.sent = true;
  const { id, at, tall } = want;
  const scene = drawn !== before;
  before = drawn;
  host()!.Picture(
    id,
    at,
    scene,
    Float64Array.from(screen.orders),
    screen.book.list.join('\u0001'),
    tall ? Float64Array.from(tall.orders) : none,
    tall ? tall.book.list.join('\u0001') : '',
  );
  // A card is painted on whatever was there: for the next one that is an empty page.
  clear();
  // Setting its size empties a canvas.
  if (tall) tall.width = Number(tall.width);
  return true;
}

/** The sound card of a clip: its clock stands still until it is told to go on, and nobody hears it. */
class Offline extends Context {
  private readonly id = current;
  private readonly end: number;
  private t = 0;
  private parked: { at: number; done: () => void }[] = [];
  private finished: ((b: object) => void) | null = null;
  constructor(_channels: number, length: number, hz: number) {
    super({ orders: [] });
    this.end = length / hz;
    host()!.Loud(this.id);
  }
  override get currentTime() {
    return this.t;
  }
  private to(t: number) {
    host()!.Sound(this.id, Float64Array.from(this.box.orders), t);
    this.box.orders = [];
    this.t = t;
  }
  override suspend = (at = 0): Promise<void> => {
    // The clock moves 128 samples at a time.
    const step = 128 / this.sampleRate;
    const t = Math.ceil(at / step - 1e-6) * step;
    return new Promise((done) => {
      if (t <= this.t) done();
      else this.parked.push({ at: t, done });
    });
  };
  override resume = async (): Promise<void> => {
    this.parked.sort((a, b) => a.at - b.at);
    const p = this.parked.shift();
    this.to(p?.at ?? this.end);
    if (p) p.done();
    else this.finished?.({ duration: this.end });
  };
  startRendering = () => new Promise<object>((done) => (this.finished = done));
}
// The game asks whether a browser's can be stopped halfway by looking for this.
Object.defineProperty(Offline.prototype, 'suspend', { value: null, writable: true });
g.OfflineAudioContext = Offline;

/** The game lets the page breathe between two pictures of a clip; here every picture waits for one of the game's anyway. */
g.MessageChannel ??= class {
  readonly port1: { onmessage: ((e: object) => void) | null } = { onmessage: null };
  readonly port2 = { postMessage: (data: unknown) => void Promise.resolve().then(() => this.port1.onmessage?.({ data })) };
};
