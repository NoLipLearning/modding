import type { Clip } from './capture';

/**
 * The offline listener: speech to words on this computer (a small model in a worker), so mic mode
 * works in every browser and your voice never leaves your machine. It downloads once, the first time
 * mic mode is used (about 40 MB with its runtime), then loads from the browser's cache.
 *
 * If it can't load (no internet on first use, a blocked download, a very old browser), mic mode falls
 * back to the browser's own speech service where there is one (Chrome and Edge).
 */
export type ListenerState = 'idle' | 'loading' | 'ready' | 'failed';

export type Listener = {
  readonly state: ListenerState;
  /** 0..100 while downloading. */
  readonly progress: number;
  /** Starts the download (call when mic mode is switched on, so the first talk isn't slow). */
  warm(): void;
  /** Words heard in the clip; '' if nothing, null if the listener broke. */
  hear(clip: Clip): Promise<string | null>;
};

export function createOfflineListener(make?: () => Worker): Listener {
  let state: ListenerState = 'idle';
  let progress = 0;
  let worker: Worker | null = null;
  let next = 1;
  const waiting = new Map<number, (t: string | null) => void>();

  function start(): Worker | null {
    if (worker) return worker;
    if (!make && typeof Worker === 'undefined') {
      state = 'failed';
      return null;
    }
    try {
      worker = make ? make() : new Worker(new URL('./listenWorker.ts', import.meta.url), { type: 'module' });
    } catch {
      state = 'failed';
      return null;
    }
    state = 'loading';
    worker.onmessage = (e: MessageEvent<{ type: string; id?: number; text?: string; pct?: number }>) => {
      const m = e.data;
      if (m.type === 'progress') progress = Math.max(progress, Math.min(99, m.pct ?? 0));
      else if (m.type === 'ready') {
        state = 'ready';
        progress = 100;
      } else if (m.type === 'heard') {
        state = 'ready';
        waiting.get(m.id!)?.(m.text ?? '');
        waiting.delete(m.id!);
      } else if (m.type === 'failed') {
        state = 'failed';
        for (const r of waiting.values()) r(null);
        waiting.clear();
      }
    };
    worker.onerror = () => {
      state = 'failed';
      for (const r of waiting.values()) r(null);
      waiting.clear();
    };
    worker.postMessage({ type: 'load' });
    return worker;
  }

  return {
    get state() {
      return state;
    },
    get progress() {
      return progress;
    },
    warm() {
      if (state === 'idle') start();
    },
    hear(clip) {
      const w = start();
      if (!w || state === 'failed') return Promise.resolve(null);
      const id = next++;
      return new Promise((res) => {
        waiting.set(id, res);
        // A copy, so the replay keeps its own samples.
        w.postMessage({ type: 'hear', id, samples: clip.samples.slice() });
      });
    },
  };
}
