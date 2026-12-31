/**
 * Filming the game as it is played. The browser game does that with a browser's `MediaRecorder`: for the video with a bug report,
 * the button that records the incident video, and scenes that are acted out. This is that recorder; Unity makes the film
 * (`globalThis.hosts.tapes`, Assets/Scripts/Tape), always an MP4. A film stays a file on the disk: here it is only its name.
 */
type Host = {
  readonly Can: boolean;
  Start(fps: number, pictureBits: number, soundBits: number, sound: boolean): number;
  Pause(id: number): void;
  Resume(id: number): void;
  Stop(id: number): void;
  Take(): string | null;
  Forget(path: string): void;
};
const g = globalThis as unknown as Record<string, unknown>;
const host = () => (g.hosts as { tapes?: Host } | undefined)?.tapes;

const old = new FinalizationRegistry<() => void>((forget) => forget());
/** A film: a file on the disk, for as long as somebody here still knows of it. */
export class FilmBlob {
  constructor(
    readonly path: string,
    readonly size: number,
    forget: () => void,
    readonly type = 'video/mp4',
  ) {
    old.register(this, forget);
  }
}

type Track = { kind: string; readyState: string; stop(): void; requestFrame(): void };
export const track = (kind: string): Track => ({
  kind,
  readyState: 'live',
  stop() {
    this.readyState = 'ended';
  },
  requestFrame() {},
});
class Stream {
  constructor(private readonly tracks: { kind: string }[] = []) {}
  getTracks = () => this.tracks;
  getVideoTracks = () => this.tracks.filter((t) => t.kind === 'video');
  getAudioTracks = () => this.tracks.filter((t) => t.kind === 'audio');
}
/** What a canvas gives to a recorder. There is one picture that can be filmed: the game's own. */
export const filmed = (): Stream => new Stream([track('video')]);

/** Who waits for which film: where it is, how big, and what went wrong. */
export const ready = new Map<number, (path: string, size: number, why: string, seconds: number) => void>();
/** The film that lies there. Its file goes when nobody here knows of it any more. */
export const film = (path: string, size: number): FilmBlob =>
  new FilmBlob(path, size, () => host()?.Forget(path));
class Recorder {
  static isTypeSupported = (type: string): boolean => type.startsWith('video/mp4') && !!host()?.Can;
  state = 'inactive';
  readonly mimeType = 'video/mp4';
  ondataavailable: ((e: { data: FilmBlob }) => void) | null = null;
  onstop: (() => void) | null = null;
  private id = 0;
  constructor(
    private readonly from: Stream,
    private readonly how: { videoBitsPerSecond?: number; audioBitsPerSecond?: number } = {},
  ) {
    if (!host()?.Can) throw new Error('nothing films here');
  }
  start(): void {
    const { videoBitsPerSecond = 4_000_000, audioBitsPerSecond = 128_000 } = this.how;
    this.id = host()!.Start(
      30,
      videoBitsPerSecond,
      audioBitsPerSecond,
      this.from.getAudioTracks().length > 0,
    );
    ready.set(this.id, (path, size, why) => this.done(path, size, why));
    this.state = 'recording';
  }
  pause(): void {
    host()!.Pause(this.id);
    this.state = 'paused';
  }
  resume(): void {
    host()!.Resume(this.id);
    this.state = 'recording';
  }
  stop(): void {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    host()!.Stop(this.id);
  }
  done(path: string, size: number, why: string): void {
    if (why) console.warn(`film: ${why}`);
    if (size > 0) this.ondataavailable?.({ data: film(path, size) });
    this.onstop?.();
  }
}
Object.assign(g, { MediaRecorder: Recorder, MediaStream: Stream });

/** At the start of a picture: films that are ready. */
export function films(): void {
  const h = host();
  if (!h || !ready.size) return;
  for (let s = h.Take(); s; s = h.Take()) {
    const { id, path, size, why, seconds } = JSON.parse(s) as {
      id: number;
      path: string;
      size: number;
      why: string;
      seconds?: number;
    };
    ready.get(id)?.(path, size, why, seconds ?? 0);
    ready.delete(id);
  }
}
