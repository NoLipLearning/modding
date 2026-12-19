/**
 * Bug clips: while a call is being played, the game keeps recording its own picture and sound so a
 * bug report (F8) can carry the last 10 to 20 seconds of what the player saw and heard.
 *
 * A browser's MediaRecorder can't cut the start off a recording without re-encoding it, so two
 * recorders take turns, each started CLIP_PERIOD_S / 2 after the other and restarted (its footage
 * thrown away) every CLIP_PERIOD_S. Whenever a report is made, the older one has been running
 * between half a period and a whole period: stopping it gives one ordinary, playable video file.
 */

/** Each recorder starts over this often (seconds), so a clip is 10 to 20 seconds long. */
export const CLIP_PERIOD_S = 20;
/** Video quality: about 2.5 MB for 10 seconds. */
const VIDEO_BPS = 2_000_000;
const AUDIO_BPS = 96_000;

/** File types to try, best first: H.264 is encoded by the graphics chip on most computers. */
export const CLIP_TYPES = [
  ['video/mp4;codecs=avc1,mp4a.40.2', 'mp4'],
  ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp8,opus', 'webm'],
  ['video/webm', 'webm'],
] as const;

export type BugClip = { blob: Blob; seconds: number; ext: string; type: string };

type Slot = {
  rec: MediaRecorder;
  chunks: Blob[];
  /** Milliseconds recorded so far, not counting pauses. */
  ran: number;
  stopped: Promise<void>;
};

export type BugClipRecorder = {
  /** Can this browser record at all? */
  readonly supported: boolean;
  /** True while at least one recorder is running or paused. */
  readonly recording: boolean;
  /** Called every frame while a call is on screen (`paused`: the pause screen is up). Starts, rotates and pauses the recorders. */
  tick(dtMs: number, playing: boolean, paused: boolean): void;
  /** Ends the older recording and hands it over (null if there is nothing to give). */
  take(): Promise<BugClip | null>;
  /** Stops everything and throws the footage away (the call ended, or clips were turned off). */
  stop(): void;
};

export function pickClipType(
  isSupported: (t: string) => boolean = (t) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t),
): (typeof CLIP_TYPES)[number] | null {
  return CLIP_TYPES.find(([t]) => isSupported(t)) ?? null;
}

export function createBugClipRecorder(
  canvas: HTMLCanvasElement,
  audio: () => MediaStream | null,
): BugClipRecorder {
  const type = typeof canvas.captureStream === 'function' ? pickClipType() : null;
  let video: MediaStreamTrack | null = null;
  const slots: Slot[] = [];
  let wasPaused = false;

  const begin = (): Slot | null => {
    if (!type) return null;
    try {
      video ??= canvas.captureStream(30).getVideoTracks()[0] ?? null;
      if (!video) return null;
      const stream = new MediaStream([video, ...(audio()?.getAudioTracks() ?? [])]);
      const rec = new MediaRecorder(stream, {
        mimeType: type[0],
        videoBitsPerSecond: VIDEO_BPS,
        audioBitsPerSecond: AUDIO_BPS,
      });
      const slot: Slot = { rec, chunks: [], ran: 0, stopped: Promise.resolve() };
      slot.stopped = new Promise<void>((r) => (rec.onstop = () => r()));
      rec.ondataavailable = (e) => {
        if (e.data.size) slot.chunks.push(e.data);
      };
      rec.start();
      return slot;
    } catch {
      return null;
    }
  };
  const end = (s: Slot) => {
    try {
      if (s.rec.state !== 'inactive') s.rec.stop();
    } catch {
      /* already stopped */
    }
  };
  const stopAll = () => {
    slots.splice(0).forEach(end);
    video?.stop();
    video = null;
    wasPaused = false;
  };

  return {
    supported: !!type,
    get recording() {
      return slots.length > 0;
    },
    tick(dtMs, playing, paused) {
      if (!type) return;
      if (!playing) {
        if (slots.length) stopAll();
        return;
      }
      if (paused !== wasPaused) {
        wasPaused = paused;
        for (const s of slots) {
          try {
            if (paused && s.rec.state === 'recording') s.rec.pause();
            else if (!paused && s.rec.state === 'paused') s.rec.resume();
          } catch {
            /* a recorder that already ended */
          }
        }
      }
      if (paused) return;
      for (const s of slots) s.ran += dtMs;
      const period = CLIP_PERIOD_S * 1000;
      // A recorder past a whole period starts over.
      for (let i = 0; i < slots.length; i++) {
        if (slots[i]!.ran >= period) {
          end(slots[i]!);
          const fresh = begin();
          if (fresh) slots[i] = fresh;
          else slots.splice(i--, 1);
        }
      }
      // Keep two going, half a period apart.
      const youngest = Math.min(...slots.map((s) => s.ran));
      if (slots.length === 0 || (slots.length === 1 && youngest >= period / 2)) {
        const s = begin();
        if (s) slots.push(s);
      }
    },
    async take() {
      if (!slots.length || !type) return null;
      const oldest = slots.reduce((a, b) => (b.ran > a.ran ? b : a));
      slots.splice(slots.indexOf(oldest), 1);
      end(oldest);
      await Promise.race([oldest.stopped, new Promise((r) => setTimeout(r, 3000))]);
      if (!oldest.chunks.length) return null;
      const mime = oldest.rec.mimeType || type[0];
      return {
        blob: new Blob(oldest.chunks, { type: mime.split(';')[0] }),
        seconds: Math.round(oldest.ran / 100) / 10,
        ext: type[1],
        type: mime,
      };
    },
    stop: stopAll,
  };
}

/** A file name a player can find in their Downloads: paid-leave-bug-2026-12-19-0042.mp4 */
export function clipFileName(ext: string, at = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `paid-leave-bug-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}.${ext}`;
}

/** Saves the clip to the player's computer (their Downloads folder). */
export function downloadClip(clip: BugClip, name: string): void {
  const url = URL.createObjectURL(clip.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
