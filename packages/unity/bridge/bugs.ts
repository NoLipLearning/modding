/**
 * In place of the browser game's bugClip.ts, report.ts and beta.ts: the last seconds of play for a bug report, the film of a whole
 * call, reports and scores, crashes, and the anonymous numbers. All of it is C# (Assets/Scripts/Tape/Moments.cs, Net/Desk.cs,
 * Net/Reports.cs); this only gives it the names app.ts knows. `--old-reports` takes the browser's own code, to compare.
 */
import type { BetaEvent } from '../../client/src/beta';
import * as beta from '../../client/src/beta';
import * as clips from '../../client/src/bugClip';
import type { BugClip, BugClipRecorder, CallRecorder } from '../../client/src/bugClip';
import * as reports from '../../client/src/report';
import type { ReportContext, ReportResult } from '../../client/src/report';
import { film, ready } from './record';
import { host as menu } from './ui/around';

type Desk = {
  Tell(url: string, kind: string, text: string, stack: string, context: string): number;
  Told(id: number): string | null;
  FileName(ext: string): string;
  Count(url: string, what: string, allowed: boolean): void;
  Flush(url: string, allowed: boolean): void;
  readonly Waiting: number;
};
type Tapes = {
  readonly Can: boolean;
  Moments(on: boolean, paused: boolean, sound: boolean): void;
  readonly Rolling: number;
  Last(): number;
  Whole(on: boolean, paused: boolean, sound: boolean): void;
  WholeCall(): string;
};
type Crashes = { readonly On: boolean; Now(json: string): void };
const hosts = () =>
  (globalThis as unknown as { hosts?: { desk?: Desk; tapes?: Tapes; reports?: Crashes } }).hosts;
const desk = () => hosts()?.desk;

export type { BetaEvent, BugClip, BugClipRecorder, CallRecorder, ReportContext, ReportResult };
export const { NOTICE_KEY, SEND_EVERY, quitWhere } = beta;
export const { BUILD_ID, reportUrl } = reports;

// ---- Films ----

/** How long a file may take to be finished: the same as in a browser. */
const FINISH_MS = 20_000;
const filmed = (id: number) =>
  new Promise<BugClip | null>((done) => {
    ready.set(id, (path, size, why, seconds) => {
      if (why) console.warn(`film: ${why}`);
      const blob = size > 0 ? (film(path, size) as unknown as Blob) : null;
      done(blob && { blob, seconds, ext: 'mp4', type: 'video/mp4' });
    });
    setTimeout(() => done(null), FINISH_MS);
  });
/** Calls `to` only when something is different: every call into C# costs time, and this is asked for every picture. */
const changes = (to: (on: boolean, paused: boolean, sound: boolean) => void) => {
  let was = -1;
  return {
    say(on: boolean, paused: boolean, sound: boolean) {
      const now = on ? 1 + (paused ? 2 : 0) + (sound ? 4 : 0) : 0;
      if (now === was || (was === -1 && !on)) return;
      was = now;
      to(on, paused, sound);
    },
    again: () => void (was = -1),
  };
};

export function createBugClipRecorder(
  canvas: HTMLCanvasElement,
  audio: () => MediaStream | null,
): BugClipRecorder {
  const tapes = desk() && hosts()?.tapes;
  if (!tapes) return clips.createBugClipRecorder(canvas, audio);
  const supported = tapes.Can;
  let recording = false;
  const { say } = changes((...how) => tapes.Moments(...how));
  const stop = () => {
    recording = false;
    say(false, false, false);
  };
  return {
    supported,
    get recording() {
      return recording;
    },
    tick(_ms, playing, paused) {
      if (!supported) return;
      if (!playing) return stop();
      if (!paused) recording = true;
      say(true, paused, !!audio());
    },
    async take() {
      const id = tapes.Last();
      recording = tapes.Rolling > 0;
      return id ? filmed(id) : null;
    },
    stop,
  };
}

export function createCallRecorder(canvas: HTMLCanvasElement, audio: () => MediaStream | null): CallRecorder {
  const tapes = desk() && hosts()?.tapes;
  if (!tapes) return clips.createCallRecorder(canvas, audio);
  const supported = tapes.Can;
  const { say, again } = changes((...how) => tapes.Whole(...how));
  return {
    supported,
    tick: (_ms, paused) => void (supported && say(true, paused, !!audio())),
    async take() {
      const ids = tapes.WholeCall();
      again();
      const all = await Promise.all(ids.split(',').filter(Boolean).map((id) => filmed(Number(id)))); // prettier-ignore
      return all.filter((c): c is BugClip => !!c);
    },
    stop: () => say(false, false, false),
  };
}

export const clipFileName = (ext: string): string => desk()?.FileName(ext) ?? clips.clipFileName(ext);

/** Puts the film with what the player downloads. */
export function downloadClip(clip: BugClip, name: string): void {
  const { path } = clip.blob as unknown as { path?: string };
  if (desk() && path) menu()?.Keep?.(name, path);
  else clips.downloadClip(clip, name);
}

/** What everybody did in a call. Unity squeezes it when it sends it (sentry.ts), so here it is still text. */
export async function zipJson(v: unknown): Promise<Uint8Array | null> {
  return desk() ? (JSON.stringify(v) as unknown as Uint8Array) : clips.zipJson(v);
}

// ---- Reports and crashes ----

export async function sendReport(report: Parameters<typeof reports.sendReport>[0]): Promise<ReportResult> {
  const d = desk();
  if (!d) return reports.sendReport(report);
  const { kind, text, stack, context } = report;
  const id = d.Tell(reportUrl(), kind, text, stack ?? '', context ? JSON.stringify(context) : '');
  return new Promise((done) => {
    const look = setInterval(() => {
      const said = d.Told(id);
      if (!said) return;
      clearInterval(look);
      done(JSON.parse(said) as ReportResult);
    }, 100);
  });
}

/** Unity hears of crashes by itself, if this build has somewhere to send them. It only has to know what is being played. */
export const isHostedGame = (): boolean => !!desk() && !!hosts()?.reports?.On;
export function installCrashReporter(context: () => ReportContext): () => void {
  const tell = () => {
    try {
      hosts()?.reports?.Now(JSON.stringify(context()));
    } catch {
      // The context itself may be what's broken.
    }
  };
  const every = setInterval(tell, 2000);
  return () => clearInterval(every);
}

// ---- Numbers ----

export function createBeta(opts: Parameters<typeof beta.createBeta>[0]): ReturnType<typeof beta.createBeta> {
  const d = desk();
  if (!d) return beta.createBeta(opts);
  const url = opts.url ?? reportUrl().replace(/\/report$/, '/stats');
  const track = (e: BetaEvent) => d.Count(url, JSON.stringify(e), opts.enabled());
  const flush = () => d.Flush(url, opts.enabled());
  return {
    track,
    flush,
    close(where) {
      track({ type: 'quit', where });
      flush();
    },
    get pending() {
      return d.Waiting;
    },
  };
}
