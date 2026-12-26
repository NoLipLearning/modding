import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, sceneChoices, step, type World } from '../src/index';
import { contentFolder } from '../test/content';

/** Eric's report 489, "talking through tree": on the way back into the clinic he walked through a pine. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-third-time-today')!;
const LEVEL = REAL.levels[CALL.level]!;
/** The single trees people pass. One in five is a pine (`autumn` in client hillPlace.ts), with branches from the ankles up. */
const pines = LEVEL.props
  .filter((p) => p.params?.model === 'fallTree' && Number(p.params.seed) % 5 === 2)
  .map((p) => ({ ...p.pos, reach: Number(p.params!.h) * 0.19 * 1.1 }));

const WANTS = [
  "I'll follow you over",
  'Tell them just like that',
  'Leave the top strap off',
  'Walk in with me',
];
const HARSH = ['Pat his pockets', 'You have to wear them', 'You have to go back in'];

describe('the walk back into the clinic', () => {
  it.each([
    ['kindly', WANTS],
    ['by the book', HARSH],
  ])('nobody goes through the branches of a tree (%s)', (_how, wants) => {
    const w: World = createWorld(LEVEL, CALL, { seed: 1280321612, driverMode: 'asHappened' });
    let there = false;
    let near = Infinity;
    let who = '';
    for (let i = 0; i < 700 * 30 && !w.mission.ended && !w.mission.flags.includes('atHouse'); i++) {
      const pick = sceneChoices(w).find((c) => wants.includes(c.choice.label));
      const [o, d] = [w.officer.pos, w.driver.pos];
      const far = Math.hypot(d.x - o.x, d.z - o.z) > 2.6;
      step(w, {
        ...emptyInput(w),
        yaw: Math.atan2(o.x - d.x, o.z - d.z),
        ...(far ? { move: { x: 0, z: 1 } } : {}),
        ...(pick ? { ask: pick.id } : {}),
      });
      there ||= w.mission.flags.includes('atClinic') || Math.abs(d.x - 107) < 0.5;
      const people = [
        { id: 'him', pos: w.driver.pos },
        ...w.civilians.map((c) => ({ id: c.id, pos: c.pos })),
      ];
      for (const p of people)
        for (const t of pines) {
          const clear = Math.hypot(p.pos.x - t.x, p.pos.z - t.z) - t.reach;
          if (clear < near) [near, who] = [clear, `${p.id} at ${w.t.toFixed(0)} s, by the tree at ${t.x}`];
        }
    }
    expect(there).toBe(true);
    expect(near, who).toBeGreaterThan(0);
  });
});
