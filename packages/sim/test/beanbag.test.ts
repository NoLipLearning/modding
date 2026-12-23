import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { computeReview, emptyInput, freshGun, step, toRecording, type World } from '../src/index';
import { aimAtDriver, driverReady, run } from './helpers';

// Trunk and long guns plan, step L3: the beanbag shotgun.
type Bag = Extract<SimEvent, { type: 'beanbag' }>;
const bags = (w: World) => w.events.filter((e): e is Bag => e.type === 'beanbag');

/** A driver out of the car and holding his phone, the officer with the beanbag gun up. */
function withBeanbag(seed = 1): World {
  const w = driverReady('comply', 'holding', { seed });
  w.officer.longGun = freshGun('beanbag', w.equipment);
  w.officer.weapon = 4;
  return w;
}
function aimAndFire(w: World): void {
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4 });
  step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: true });
}

describe('beanbag shotgun', () => {
  test('a body hit inside 15 metres puts a standing suspect down every time, and never kills', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = withBeanbag(seed);
      const hp = w.driver.hp;
      aimAndFire(w);
      const e = bags(w)[0];
      expect(e, `seed ${seed}`).toMatchObject({ hit: true, down: true });
      expect(e!.zone).not.toBe('head');
      expect(w.driver.state).toBe('tased');
      expect(w.driver.hp).toBe(hp);
      run(w, 3);
      expect(w.events.some((x) => x.type === 'down' && x.dead)).toBe(false);
      expect(w.officer.longGun!.mag).toBe(4);
    }
  });

  test('past the knock-down range it only staggers', () => {
    const w = withBeanbag();
    const d = w.driver.pos;
    const o = w.officer.pos;
    const k = 18 / Math.hypot(o.x - d.x, o.z - d.z);
    w.officer.pos = { x: d.x + (o.x - d.x) * k, y: 0, z: d.z + (o.z - d.z) * k };
    aimAndFire(w);
    const e = bags(w)[0]!;
    if (e.hit) {
      expect(e.down).toBe(false);
      expect(w.driver.state).not.toBe('tased');
    }
  });

  test('the review grades it like the taser: less-lethal, within policy', () => {
    const w = withBeanbag();
    aimAndFire(w);
    run(w, 1);
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t]) => t === 'Less-lethal force (beanbag shotgun) used')).toBe(true);
    expect(r.items.some(([t]) => /rounds? fired with no deadly threat/.test(t))).toBe(false);
    expect(r.verdict.text).not.toBe('Use of force: outside policy');
  });

  test('shells load one at a time from the spares, and an empty gun clicks', () => {
    const w = withBeanbag();
    const lg = w.officer.longGun!;
    lg.mag = 0;
    lg.spare = 5;
    step(w, { ...emptyInput(w), weapon: 4, fire: true });
    expect(w.events.some((e) => e.type === 'dryFire')).toBe(true);
    step(w, { ...emptyInput(w), weapon: 4, reload: true });
    run(w, 0.6, { weapon: 4 });
    expect(lg.mag).toBe(1);
    run(w, 3, { weapon: 4 });
    expect(lg.mag).toBe(5);
    expect(lg.spare).toBe(0);
  });
});
