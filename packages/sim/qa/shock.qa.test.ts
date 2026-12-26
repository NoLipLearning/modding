import { describe, expect, test } from 'vitest';
import {
  createWorld,
  emptyInput,
  issueCommand,
  restore,
  snapshot,
  stateHash,
  step,
  type World,
} from '../src/index';
import { SHOCK } from '../src/emsShock';
import { stagePatient } from '../src/emsPatient';
import { P } from '../src/ragdoll/body';
import { CATALOG } from '../test/content';

/**
 * Dec 25: the medic's countdown. A heart that has stopped gets a shock: three, two, one, clear. Whoever still
 * has a hand on him gets it too, like the taser: stiff, shaking, over, and nobody jumps in the air.
 */
function stopScene(seed: number): World {
  const incident = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[incident.level]!, incident, {
    seed,
    driverMode: 'comply',
    twists: 'none',
  });
  w.driver.exitAt = 0;
  for (let i = 0; i < 345 && w.driver.state !== 'standing'; i++) step(w, emptyInput(w));
  w.driver.pos = { x: w.driver.pos.x + 2.4, y: 0, z: w.driver.pos.z - 1 };
  w.officer.pos = { x: w.driver.pos.x + 3, y: 0, z: w.driver.pos.z - 2 };
  stagePatient(w, 'dead');
  issueCommand(w, 'ems');
  return w;
}
const shockOf = (w: World) => w.events.find((e) => e.type === 'emsShock');
const until = (w: World, yes: (w: World) => boolean, secs = 120, each?: (w: World) => void): boolean => {
  for (let i = 0; i < 30 * secs; i++) {
    if (yes(w)) return true;
    each?.(w);
    step(w, emptyInput(w));
  }
  return false;
};
const said = (w: World) => w.events.flatMap((e) => (e.type === 'speak' && e.who === 'medic' ? [e] : []));
/** The officer walks up and stands right against him. */
const lean = (w: World): void => {
  const rd = w.driver.ragdoll;
  if (!rd || !w.officer.alive) return;
  w.officer.pos.x = rd.pos[P.footL * 3]! + 0.2;
  w.officer.pos.z = rd.pos[P.footL * 3 + 2]!;
};

describe('three, two, one, clear', () => {
  test('counted out loud, in order, and nobody else is hurt who kept away', () => {
    for (const seed of [3, 4, 5]) {
      const w = stopScene(seed);
      expect(
        until(w, (x) => !!shockOf(x)),
        `seed ${seed}`,
      ).toBe(true);
      const e = shockOf(w)!;
      const lines = said(w).filter((l) => l.t > e.t - 3.4 && l.t < e.t);
      expect(lines.map((l) => /Three|Two|One/.exec(l.text)?.[0])).toEqual(['Three', 'Two', 'One']);
      expect(e.got.filter((id) => !id.startsWith('medic:'))).toEqual([]);
      expect(w.officer.alive).toBe(true);
    }
  });

  test('an officer leaning on him is told, gets it, stays on the ground and gets up unhurt', () => {
    const w = stopScene(3);
    expect(until(w, (x) => !!shockOf(x), 120, (x) => said(x).some((l) => /Three/.test(l.text)) && lean(x))).toBe(true); // prettier-ignore
    expect(shockOf(w)!.got).toContain('officer:0');
    expect(said(w).some((l) => /^Two\. ./.test(l.text))).toBe(true);
    const hp = w.officer.hp;
    let high = 0;
    until(
      w,
      (x) => x.officer.alive,
      12,
      (x) => {
        const rd = x.bodies?.['officer:0']?.rd;
        if (rd) high = Math.max(high, rd.pos[P.pelvis * 3 + 1]!);
        const p = x.driver.ragdoll;
        if (p) high = Math.max(high, p.pos[P.pelvis * 3 + 1]!);
      },
    );
    // Standing height at the very most: tensed up, not thrown.
    expect(high).toBeLessThan(1.15);
    expect(w.officer.alive).toBe(true);
    expect(w.officer.hp).toBe(hp);
    // The crew finishes the job.
    expect(until(w, (x) => x.ems!.phase === 'gone')).toBe(true);
    expect(w.ems!.covered).toContain('driver');
    expect(w.events.filter((e) => e.type === 'emsShock')).toHaveLength(1);
  });

  test('now and then his partner is not listening, and they still get the job done', () => {
    let dozy = 0;
    const seeds = 14;
    for (let seed = 1; seed <= seeds; seed++) {
      const w = stopScene(seed);
      expect(
        until(w, (x) => !!shockOf(x)),
        `seed ${seed}`,
      ).toBe(true);
      if (!shockOf(w)!.got.includes('medic:1')) continue;
      dozy++;
      if (dozy > 2) continue;
      expect(
        until(w, (x) => x.ems!.phase === 'gone'),
        `seed ${seed}`,
      ).toBe(true);
      expect(w.ems!.covered).toContain('driver');
      expect(w.events.filter((e) => e.type === 'emsShock')).toHaveLength(1);
    }
    expect(dozy).toBeGreaterThan(0);
    expect(dozy).toBeLessThan(seeds / 2);
  });

  test('everybody who can stand there gets the same, and two machines agree', () => {
    const w = stopScene(6);
    expect(until(w, (x) => said(x).some((l) => /One/.test(l.text)))).toBe(true);
    lean(w);
    const b = restore(w.level, w.incident, snapshot(w));
    for (let i = 0; i < 240; i++) {
      step(w, emptyInput(w));
      step(b, emptyInput(b));
    }
    expect(shockOf(w)!.got).toContain('officer:0');
    expect(stateHash(b)).toBe(stateHash(w));
    expect(SHOCK.patient).toBeLessThan(1.5);
  });
});
