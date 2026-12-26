import { clipsSettled } from './clips';
import { audioGraph, setScene, soundFor, type OnTape } from './sfx';

/**
 * The soundtrack of a clip. A clip is drawn frame by frame, slower or faster than it plays, so its sound can't
 * be recorded off the speakers. This is a sound card whose clock stands still at the frame being drawn: the game
 * makes its usual sounds, they are mixed the usual way, and nobody hears any of it.
 */
export type ClipTape = {
  /** Runs the clock on to `at` seconds of the clip. */
  to(at: number): Promise<void>;
  /** Everything `fn` plays starts at that moment. */
  run: OnTape;
  /** Waits for recordings the last frame asked for. */
  settled(): Promise<void>;
  /** The footage starts (crickets and all) or is over; what still rings may ring out under the card. */
  footage(on: boolean): void;
  /** The finished sound of the whole clip. */
  finish(): Promise<AudioBuffer>;
  cancel(): void;
};

const RATE = 48_000;

/** A tape for a clip of `seconds`, or null where the browser can't do it (Firefox) or the game has no sound yet. */
export function createClipTape(seconds: number): ClipTape | null {
  if (typeof OfflineAudioContext === 'undefined' || !('suspend' in OfflineAudioContext.prototype))
    return null;
  if (!audioGraph()) return null;
  try {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const run = soundFor(ctx);
    let parked: Promise<unknown> = ctx.suspend(0);
    let at = 0;
    let going = false;
    const done = ctx.startRendering();
    done.catch(() => undefined);
    const release = async () => {
      await parked;
      if (going) return;
      going = true;
      await ctx.resume();
    };
    return {
      async to(t) {
        await parked;
        // The clock moves in blocks of 128 samples: less than one of those is no step at all.
        if (t - at < 256 / RATE || t >= seconds) return;
        at = t;
        parked = ctx.suspend(t);
        await ctx.resume();
        await parked;
      },
      run,
      settled: clipsSettled,
      footage: (on) => run(() => setScene(on ? 'world' : 'quiet')),
      async finish() {
        await release();
        return done;
      },
      cancel: () => void release().catch(() => undefined),
    };
  } catch {
    return null;
  }
}
