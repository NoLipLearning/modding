import { describe, expect, it } from 'vitest';
import { personOf } from '../src/stage';
import type { World } from '../src/index';
import { play } from './actingPlay';

/** The face somebody wears now, and since when: the scene's own, or a suspect's reaction. */
const faces = (w: World, who: string) => {
  const p = personOf(w, who);
  const all = [p?.stage?.face, p && 'reaction' in p ? p.reaction : undefined];
  return all.filter((f) => f && (f.release ?? f.until) > w.t);
};

describe('the face reacts before the words (Eric, Dec 25)', () => {
  it.each(['spin-cycle', 'bar-fight', 'hedge-feud', 'motel-noise', 'traffic-stop'])('%s', (id) => {
    let lines = 0;
    let first = 0;
    let from = -1;
    play(id, 3, (w) => {
      const n = w.floor.now.talk;
      if (!n || n.from === from || w.t - n.from > 0.05) return;
      from = n.from;
      const [kind, civ, si] = n.who.split(':');
      const who =
        kind === 'driver' ? (Number(si) ? `extra${si}` : 'driver') : kind === 'civilian' ? civ! : '';
      if (!who || !personOf(w, who)) return;
      lines++;
      const early = faces(w, who).map((f) => n.from - f!.from);
      // Ahead of the first word, and because of this line: not a face left over from long ago.
      const lead = early.find((s) => s > 0.05 && s < 0.6);
      if (lead !== undefined) first++;
    });
    expect(lines).toBeGreaterThan(3);
    // The others already wear the face the line asks for. It was 1 line in 43.
    expect(first / lines).toBeGreaterThan(0.4);
  });
});
