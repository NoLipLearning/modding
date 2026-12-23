import type { LipTrack } from './lipSync';
import type { LipAnswer, LipJob } from './lipWorker';

/**
 * Asks the lip worker for a line's mouth. The answer comes back in a few hundredths of a second; until
 * then (or with no worker at all) the mouth goes by how loud the voice is. Lines said before are kept.
 */
const KEEP = 160;
const known = new Map<string, LipTrack>();
const waiting = new Map<number, (t: LipTrack) => void>();
let worker: Worker | null | undefined;
let next = 1;

function hire(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === 'undefined') return (worker = null);
  try {
    worker = new Worker(new URL('./lipWorker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<LipAnswer>) => {
      waiting.get(e.data.id)?.(e.data.track);
      waiting.delete(e.data.id);
    };
    worker.onerror = () => {
      worker = null;
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker ?? null;
}
/** Starts the worker (and its word list) ahead of the first line. */
export const warmLips = (): void => void hire();

export function lipsFor(
  key: string,
  text: string,
  sound: { pcm: Float32Array; hz: number } | { seconds: number },
  done: (t: LipTrack) => void,
): void {
  const had = known.get(key);
  if (had) {
    // Used again: last to be forgotten.
    known.delete(key);
    known.set(key, had);
    done(had);
    return;
  }
  const w = hire();
  if (!w) return;
  const id = next++;
  waiting.set(id, (t) => {
    known.set(key, t);
    if (known.size > KEEP) known.delete(known.keys().next().value!);
    done(t);
  });
  // A copy: the sound card may take the recording's own memory the moment it starts to play.
  const job: LipJob =
    'pcm' in sound
      ? { id, text, pcm: sound.pcm.slice(), hz: sound.hz }
      : { id, text, seconds: sound.seconds };
  w.postMessage(job, 'pcm' in job ? [job.pcm.buffer] : []);
}
