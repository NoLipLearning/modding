import { expect, test } from 'vitest';
import type { SceneScript } from '@ci/shared';
import { canCuff } from '../src/index';
import { setState } from '../src/driver/actions';
import { CATALOG } from '../test/content';
import { driverReady, run, runUntil } from '../test/helpers';

/**
 * Eric (Dec 24): "make sure all calls have a resolution". In 34 places the player said "Turn around. Hands
 * behind you", the talk ended, and the man just stood there with nothing to be done about it: he could not
 * be cuffed on his feet, and he went back to small talk. An arrest in a talk now always ends with somebody
 * who can be cuffed (or who runs, fights, or lies down).
 */
/** Where a pose keeps the height of the hips (POSE_KEYS in skeleton.ts). */
const HIPS_Y = 0;
const ARREST = /arrest him|under arrest|cuff you|cuff him|hands behind|turn around|coming with me/i;
const SETTLES = ['giveUp', 'kneel', 'layDown', 'run', 'reach', 'attack', 'shootout'];
// Sitting on the curb for the medics, and a bank customer who is let out of the door: not arrests.
const NOT_ARRESTS = ['decide_sitonthecurbme', 'lady'];

function looseEnds(scene: SceneScript): string[] {
  const nodes = new Map(scene.nodes.map((n) => [n.id, n]));
  const seen = new Set<string>();
  const loose = new Set<string>();
  const walk = (id: string, arrested: boolean, settled: boolean): void => {
    const key = `${id} ${arrested} ${settled}`;
    if (seen.has(key) || NOT_ARRESTS.includes(id)) return;
    seen.add(key);
    const n = nodes.get(id)!;
    const done =
      settled || n.steps.some((s) => 'do' in s && !s.who?.startsWith('extra') && SETTLES.includes(s.do));
    if (n.fork) {
      for (const c of n.fork.choices) {
        const now = c.cmd === 'arrest' || c.cmd === 'behind' || ARREST.test(c.label);
        walk(c.next, arrested || now, arrested && done);
      }
      if (n.fork.silence) walk(n.fork.silence.next, arrested, done);
    } else if (n.next) walk(n.next, arrested, done);
    else if (n.branch) for (const b of n.branch) walk(b.next, arrested, done);
    else if (n.random) for (const b of n.random) walk(b, arrested, done);
    else if (arrested && !done && n.end === undefined) loose.add(id);
  };
  walk(scene.start, false, false);
  return [...loose];
}

test('every arrest in a talk ends with somebody who can be cuffed', () => {
  const loose = CATALOG.incidents.flatMap((i) =>
    (i.scenes ?? []).flatMap((s) => looseEnds(s).map((id) => `${i.id}: ${id}`)),
  );
  expect(loose).toEqual([]);
});

test('told to put his hands behind his back, a man with his hands up is cuffed on his feet', () => {
  const w = driverReady('comply', 'holding', { seed: 4 });
  setState(w, 'hands_up');
  w.driver.compliance = 80;
  w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
  expect(canCuff(w)).toBe(false);
  run(w, 0.1, { command: 'behind' });
  run(w, 1);
  expect(w.driver.state).toBe('hands_up');
  expect(w.driver.pose[HIPS_Y]).toBeGreaterThan(0.6);
  expect(canCuff(w)).toBe(true);
  expect(
    runUntil(
      w,
      (x) => x.driver.state === 'cuffed',
      3,
      () => ({ interact: true }),
    ),
  ).toBe(true);
  // On his feet before and after: nobody throws him down, and the hips never go near the ground.
  expect(w.events.some((e) => e.type === 'takedown')).toBe(false);
  run(w, 3);
  expect(w.driver.pose[HIPS_Y]).toBeGreaterThan(0.6);
});
