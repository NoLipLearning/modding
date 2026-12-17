/**
 * The offline listener's worker: turns a held-key clip (16 kHz mono) into words on this computer, so
 * nothing you say leaves it. Runs Moonshine Tiny (MIT licence, English, about 28 MB at 8-bit) with
 * transformers.js. Both load from public CDNs on first use only, then the browser caches them.
 * It lives in a worker so the game keeps its frame rate while it thinks.
 */

/** Pinned so a library update can't change how the game hears people. */
export const LIB_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
export const MODEL = 'onnx-community/moonshine-tiny-ONNX';

type Asr = (audio: Float32Array) => Promise<{ text: string } | { text: string }[]>;
type In = { type: 'load' } | { type: 'hear'; id: number; samples: Float32Array };

const post = (m: unknown) => (self as unknown as { postMessage(m: unknown): void }).postMessage(m);
let asr: Promise<Asr> | null = null;

function load(): Promise<Asr> {
  asr ??= (async () => {
    const lib = (await import(/* @vite-ignore */ LIB_URL)) as {
      pipeline: (task: string, model: string, opts: object) => Promise<Asr>;
    };
    const files = new Map<string, number>();
    return lib.pipeline('automatic-speech-recognition', MODEL, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p: { status?: string; file?: string; progress?: number }) => {
        if (p.status !== 'progress' || !p.file) return;
        files.set(p.file, p.progress ?? 0);
        let sum = 0;
        for (const v of files.values()) sum += v;
        post({ type: 'progress', pct: Math.round(sum / Math.max(3, files.size)) });
      },
    });
  })();
  return asr;
}

(self as unknown as { onmessage: (e: MessageEvent<In>) => void }).onmessage = async (e) => {
  const m = e.data;
  try {
    const run = await load();
    if (m.type === 'load') return post({ type: 'ready' });
    const out = await run(m.samples);
    const text = (Array.isArray(out) ? out[0]?.text : out.text) ?? '';
    post({ type: 'heard', id: m.id, text: text.trim() });
  } catch (err) {
    asr = null;
    post({ type: 'failed', id: m.type === 'hear' ? m.id : -1, why: String(err).slice(0, 200) });
  }
};
