import { describe, expect, test } from 'vitest';
import { emptyInput, step, stateHash, type World } from '../src/index';
import { P } from '../src/ragdoll/body';
import { BRACE } from '../src/ragdoll/brace';
import { DOMINO } from '../src/tumble';
import { WOOZY, luck, swaying } from '../src/woozy';
import { knockOver, shoveAway } from '../src/handsOn';
import { onFoot } from '../src/carHit';
import { crowdPose } from '../src/crowd';
import { openRoad, PEOPLE, run } from './people';

/** Funnier falls (Eric, Dec 25: yes, "but polish this more, it looks odd and weird"). */

/** `n` passers-by in a row out on the road, the officer in front of the first. */
function row(n: number, gap = 0.75): { w: World; who: World['walkers']; dir: { x: number; z: number } } {
  const { w } = PEOPLE['passer-by']!();
  const { spot } = openRoad(w);
  const one = w.walkers[0]!;
  w.cars = [];
  w.walkers = Array.from({ length: n }, (_, i) => ({
    ...structuredClone(one),
    pos: { x: spot.x + (i % 2 ? 0.08 : -0.06), y: 0, z: spot.z + i * gap },
    path: [],
  })) as World['walkers'];
  Object.assign(w.officer.pos, { x: spot.x, z: spot.z - 0.9 });
  return { w, who: w.walkers, dir: { x: 0, z: 1 } };
}
const firstUp = (w: World) => onFoot(w).find((p) => p.id === 'walker:0')!;

describe('one shove drops a crowd', () => {
  test('a queue goes down one after the other, six at the most, and they all get up', () => {
    const { w } = row(9);
    shoveAway(w, w.officer, firstUp(w));
    const fell = new Map<number, number>();
    for (let n = 0; n < 4 * 30; n++) {
      step(w, emptyInput(w));
      w.walkers.forEach((p, i) => p.down && !fell.has(i) && fell.set(i, n));
    }
    expect(fell.size).toBeGreaterThan(3);
    expect(fell.size).toBeLessThanOrEqual(DOMINO.most);
    run(w, 14);
    expect(w.walkers.filter((p) => p.down)).toEqual([]);
    expect(w.bodies ?? {}).toEqual({});
  });

  test('with nobody behind them it stays with a stumble', () => {
    const { w, who } = row(1);
    shoveAway(w, w.officer, firstUp(w));
    run(w, 3);
    expect(who[0]!.down).toBeFalsy();
  });

  test('the officer and the suspect are knocked off balance, no more', () => {
    const { w, who } = row(1);
    const o = w.officer;
    Object.assign(o.pos, { x: who[0]!.pos.x, z: who[0]!.pos.z + 0.8 });
    knockOver(w, firstUp(w), { x: 0, z: 1 });
    let swayed = false;
    for (let n = 0; n < 40; n++) {
      step(w, emptyInput(w));
      swayed ||= !!w.reels?.['officer:0'];
    }
    expect(swayed).toBe(true);
    expect(o.down).toBeFalsy();
  });

  test('both players see the same heap', () => {
    const go = () => {
      const { w } = row(7);
      shoveAway(w, w.officer, firstUp(w));
      run(w, 9);
      return stateHash(w);
    };
    expect(go()).toEqual(go());
  });
});

describe('they fight the fall', () => {
  test('the arms go round, and it does not carry them further or higher', () => {
    const fall = (brace: boolean) => {
      const { w, who } = row(1);
      const from = { ...who[0]!.pos };
      knockOver(w, firstUp(w), { x: 0, z: 1 });
      const rd = w.bodies!['walker:0']!.rd;
      expect(rd.brace).toBeDefined();
      if (!brace) delete rd.brace;
      let high = 0;
      // How far each hand gets out in front of its shoulder, the way they are going.
      const front = [0, 0];
      for (let n = 0; n < 30; n++) {
        const ahead = (h: number, sh: number) => rd.pos[h * 3 + 2]! - rd.pos[sh * 3 + 2]!;
        if (n < 9) {
          front[0] = Math.max(front[0]!, ahead(P.handL, P.shoulderL));
          front[1] = Math.max(front[1]!, ahead(P.handR, P.shoulderR));
        }
        high = Math.max(high, rd.pos[P.pelvis * 3 + 1]!);
        step(w, emptyInput(w));
      }
      return { front, high, far: Math.hypot(who[0]!.pos.x - from.x, who[0]!.pos.z - from.z) };
    };
    const [now, plank] = [fall(true), fall(false)];
    expect(Math.min(...now.front)).toBeGreaterThan(0.2);
    expect(Math.min(...plank.front)).toBeLessThan(0.1);
    expect(now.high).toBeLessThan(plank.high + 0.05);
    expect(Math.abs(now.far - plank.far)).toBeLessThan(0.5);
    expect(BRACE.end).toBeLessThan(1);
  });
});

test('some sway when they get up, not all of them', () => {
  const n = 400;
  let some = 0;
  for (let i = 0; i < n; i++) if (luck(`walker:${i % 20}`, i * 1.37, 11) < WOOZY.some) some++;
  expect(some / n).toBeGreaterThan(0.3);
  expect(some / n).toBeLessThan(0.55);
});

test.each(['passer-by', 'bystander'])('a %s who sways does it on their feet, not on their knees', (kind) => {
  let seen = 0;
  for (let k = 0; k < 14 && !seen; k++) {
    const { w, who, aimed = '' } = PEOPLE[kind]!();
    run(w, k * 0.21);
    knockOver(
      w,
      onFoot(w).find((p) => p.id === aimed)!,
      { x: 0, z: 1 },
    );
    for (let n = 0; n < 300 && !seen; n++) {
      step(w, emptyInput(w));
      const r = w.reels?.[aimed];
      if (!r || !swaying(w, aimed) || w.t < r.at + 0.5) continue;
      seen++;
      const knees =
        'walk' in who
          ? crowdPose(who as never) === 'kneel'
          : (who as unknown as { pose: number[] }).pose[0]! < 0.75;
      expect(knees).toBe(false);
    }
  }
  expect(seen).toBe(1);
});
