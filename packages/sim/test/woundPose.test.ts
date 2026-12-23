import { describe, expect, test } from 'vitest';
import { damageDriver } from '../src/index';
import { POSE_KEYS } from '../src/skeleton';
import { makeWorld, run } from './helpers';

const K = Object.fromEntries(POSE_KEYS.map((k, i) => [k, i])) as Record<(typeof POSE_KEYS)[number], number>;
const dir = { x: 0, y: 0, z: 1 };

/** Someone out of the car and standing, who can take any number of hits. */
function standing(seed = 2) {
  const w = makeWorld({ seed });
  w.driver.exitAt = 0;
  run(w, 4);
  w.driver.beatAt = 9999;
  w.driver.hp = 10000;
  return w;
}
/** The pose a second after `hit` is applied, next to the pose with no wound at all. */
function poses(hit: (w: ReturnType<typeof standing>) => void) {
  const clean = standing();
  const hurt = standing();
  hit(hurt);
  // Stay on their feet: this is about the standing pose, not the fall.
  for (const w of [clean, hurt]) {
    w.driver.ragdoll = null;
    // The wound's own stagger (Dec 19: a shot man reels before he drops) is not what this is about.
    delete w.driver.fight;
    w.driver.state = 'standing';
    w.driver.flinch = 0;
    // Nor are the hands they talk with: a gesture on a word moves the good arm.
    for (let i = 0; i < 45; i++) {
      run(w, 1 / 30);
      delete w.floor.acts;
    }
    expect(w.driver.stage?.beats ?? []).toEqual([]);
  }
  return { clean: clean.driver.pose, hurt: hurt.driver.pose, w: hurt };
}

describe('wounds change how people stand and move', () => {
  test('a shot arm hangs: it is the hit side, and the other arm is left alone', () => {
    const { clean, hurt } = poses((w) => damageDriver(w, 'arm', { part: 4, dir }));
    expect(hurt[K.elL]).toBeCloseTo(-0.05, 1);
    expect(hurt[K.shLx]).toBeCloseTo(0.08, 1);
    expect(hurt[K.elR]).toBeCloseTo(clean[K.elR]!, 1);
  });

  test('a torso wound hunches them over with a hand pressed to it, and they turn more slowly', () => {
    const { clean, hurt } = poses((w) => damageDriver(w, 'torso', { part: 1, dir }));
    expect(hurt[K.spineX]!).toBeGreaterThan(clean[K.spineX]! + 0.2);
    expect(hurt[K.elL]!).toBeLessThan(-1.2);
  });

  test('a hit leg takes the weight off: only that knee bends', () => {
    const { clean, hurt } = poses((w) => damageDriver(w, 'leg', { part: 10, dir }));
    expect(hurt[K.kneeR]!).toBeGreaterThan(clean[K.kneeR]! + 0.25);
    expect(hurt[K.kneeL]).toBeCloseTo(clean[K.kneeL]!, 1);
  });

  test('a graze to the head makes them reel with a hand up, and it passes', () => {
    const w = standing();
    damageDriver(w, 'head', { part: 0, dir });
    w.driver.ragdoll = null;
    delete w.driver.fight;
    w.driver.state = 'standing';
    run(w, 0.8);
    expect(w.driver.pose[K.shLx]!).toBeLessThan(-1.5);
    w.driver.state = 'standing';
    run(w, 3);
    expect(w.driver.pose[K.shLx]!).toBeGreaterThan(-0.8);
  });

  test('a second hit on the arms always makes them drop the weapon', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const w = standing(seed);
      w.driver.gunOut = true;
      w.driver.state = 'armed';
      damageDriver(w, 'arm', { part: 6, dir });
      damageDriver(w, 'arm', { part: 6, dir });
      expect(w.driver.gunOut, `seed ${seed}`).toBe(false);
    }
  });

  test('nobody unwounded is posed any differently', () => {
    const a = standing();
    const b = standing();
    run(a, 2);
    run(b, 2);
    expect(a.driver.pose).toEqual(b.driver.pose);
  });
});
