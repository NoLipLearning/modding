/** Matches recordings to their words off the game's own thread, so a new line never costs a picture. */
import { lipTrack, shapeTrack, soundsOf, type LipTrack, type Phone, type SoundModel } from './lipSync';
import model from './lipModel.json';
import words from './lipWords.json';

export type LipJob = { id: number; text: string } & (
  | { pcm: Float32Array; hz: number }
  /** No recording: the sounds are spread over this many seconds instead. */
  | { seconds: number }
);
export type LipAnswer = { id: number; track: LipTrack };

const m = model as unknown as SoundModel;
const dict = words as Record<string, string>;

/** A line nobody has recorded yet: vowels longer than consonants, a breath at each comma. */
export function mimed(text: string, seconds: number, d: Record<string, string> = dict): LipTrack {
  const seq: [string, number][] = [];
  for (const part of text.split(/[,.;:?!]+/)) {
    for (const w of soundsOf(part, d))
      for (const p of w) seq.push([p.replace('!', ''), /^[AEIOU]/.test(p) ? 1.7 : 1]);
    seq.push(['SIL', 2]);
  }
  const all = seq.reduce((n, [, k]) => n + k, 0) || 1;
  const loud = new Float32Array(Math.max(1, Math.round(seconds * 100)));
  const phones: Phone[] = [];
  let at = 0;
  for (const [p, k] of seq) {
    const to = at + (k / all) * seconds;
    phones.push({ p, from: at, to });
    loud.fill(p === 'SIL' ? 0 : /^[AEIOU]/.test(p) ? 0.12 : 0.06, Math.floor(at * 100), Math.floor(to * 100));
    at = to;
  }
  return shapeTrack(phones, loud);
}

/** Only the bits of a worker used here: the worker's own types would replace the page's everywhere. */
type Me = { onmessage: ((e: MessageEvent<LipJob>) => void) | null; postMessage(a: LipAnswer): void };

if (
  typeof document === 'undefined' &&
  typeof (globalThis as { importScripts?: unknown }).importScripts !== 'undefined'
) {
  const me = globalThis as unknown as Me;
  me.onmessage = (e) => {
    const j = e.data;
    const track = 'pcm' in j ? lipTrack(j.pcm, j.hz, j.text, m, dict) : mimed(j.text, j.seconds);
    me.postMessage({ id: j.id, track });
  };
}
