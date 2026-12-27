/** Works out how a mouth moves for one line. Runs in an engine of its own, beside the game (Rules.cs). */
import { lipTrack, type SoundModel } from '../../client/src/audio/lipSync';
import { mimed } from '../../client/src/audio/lipWorker';
import model from '../../client/src/audio/lipModel.json';
import words from '../../client/src/audio/lipWords.json';
(globalThis as unknown as Record<string, unknown>).lips = {
  room: (n: number) => new Float32Array(n),
  track(job: string, pcm: Float32Array | null, hz: number): string {
    const j = JSON.parse(job) as { text: string; seconds?: number };
    const t = pcm
      ? lipTrack(pcm, hz, j.text, model as unknown as SoundModel, words as Record<string, string>)
      : mimed(j.text, j.seconds ?? 1);
    return JSON.stringify(t, (_k, v) => (ArrayBuffer.isView(v) ? Array.from(v as Float32Array) : v));
  },
};
