import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, sceneAhead, sceneChoices, stateHash, step, type World } from '../src/index';
import { contentFolder } from './content';
import { fpvCall, landed } from './fpvCall';

/**
 * The game has a line's recording ready only if it was told about the line beforehand. On the $80 stop
 * every line started loading as it was said, so the officer's began with a murmur (Dec 23).
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const calls = Object.values(REAL.incidents).filter((i) => i.scenes?.length);

function play(id: string, seed: number, look: (w: World) => void, seconds = 120): World {
  const inc = calls.find((i) => i.id === id)!;
  const w = createWorld(REAL.levels[inc.level]!, inc, { seed, driverMode: 'asHappened' });
  if (w.fpv) landed(w);
  // A second to walk up, as every player needs at least.
  for (let i = 0; i < 30; i++) {
    look(w);
    step(w, emptyInput(w));
  }
  look(w);
  w.officer.pos = { x: w.driver.pos.x - 1.3, y: 0, z: w.driver.pos.z + 0.3 };
  for (let i = 0; i < seconds * 30 && !w.mission.ended; i++) {
    const open = sceneChoices(w);
    step(w, { ...emptyInput(w), ...(open.length ? { ask: open[i % open.length]!.id } : {}) });
    look(w);
  }
  return w;
}

describe('the lines a scene is about to say', () => {
  it.each(calls.map((c) => c.id))(
    '%s: every scripted line is known half a second before it is said',
    (id) => {
      let checked = 0;
      for (const seed of [1, 2, 3, 4]) {
        const known = new Map<string, number>();
        const scripted = JSON.stringify(calls.find((c) => c.id === id)!.scenes);
        let seen = 0;
        const late: string[] = [];
        play(id, seed, (w) => {
          for (const e of w.events.slice(seen)) {
            if (e.type !== 'speak' || !scripted.includes(JSON.stringify(e.text).slice(1, -1))) continue;
            const since = known.get(e.text);
            checked++;
            if (since === undefined || e.t - since < 0.5) late.push(e.text);
          }
          seen = w.events.length;
          for (const e of sceneAhead(w)) if (!known.has(e.text)) known.set(e.text, w.t);
        });
        expect(late).toEqual([]);
      }
      expect(checked).toBeGreaterThan(8);
    },
  );

  it('in the air, every line of the flight is known from the start', () => {
    const w = fpvCall(3);
    const known = new Set(sceneAhead(w).map((e) => e.text));
    while (w.fpv!.phase === 'tour') step(w, emptyInput(w));
    const said = w.events.flatMap((e) => (e.type === 'speak' ? [e.text] : []));
    expect(said.length).toBeGreaterThan(8);
    for (const text of said) expect(known, text).toContain(text);
  });

  it('looking ahead changes nothing in the game', () => {
    const id = 'real-eighty-dollar-ticket';
    expect(stateHash(play(id, 3, (w) => void sceneAhead(w), 40))).toBe(stateHash(play(id, 3, () => {}, 40)));
  });
});
