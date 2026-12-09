import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  computeReview,
  emptyInput,
  freshGun,
  restore,
  snapshot,
  stateHash,
  step,
  toRecording,
  type World,
} from '../src/index';
import { pelletScale, shotgunStats } from '../src/shotgun';
import { aimAtDriver, driverReady, incident, level, run } from './helpers';

// Trunk and long guns plan, step L4: the shotgun.
type Shot = Extract<SimEvent, { type: 'shot' }>;
const pulls = (w: World) => w.events.filter((e): e is Shot => e.type === 'shot' && e.by === 'officer');
/** Pellets of one pull that landed on a suspect. */
const landed = (s: Shot) =>
  [s.hit, ...(s.pellets ?? []).map((p) => p.hit)].filter((h) => h?.kind === 'driver').length;

/** A driver out of the car, standing with his phone, the officer `dist` metres off with the shotgun up. */
function withShotgun(seed = 1, dist = 5): World {
  const w = driverReady('comply', 'holding', { seed });
  w.officer.longGun = freshGun('shotgun', w.equipment);
  w.officer.weapon = 4;
  const d = w.driver.pos;
  const o = w.officer.pos;
  const k = dist / Math.hypot(o.x - d.x, o.z - d.z);
  w.officer.pos = { x: d.x + (o.x - d.x) * k, y: 0, z: d.z + (o.z - d.z) * k };
  return w;
}
function aimAndFire(w: World): void {
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4 });
  step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: true });
}

describe('shotgun', () => {
  test('damage is full up close and falls to a quarter by 20 metres', () => {
    expect(pelletScale(3, [8, 20], 0.25)).toBe(1);
    expect(pelletScale(14, [8, 20], 0.25)).toBeCloseTo(0.625);
    expect(pelletScale(40, [8, 20], 0.25)).toBe(0.25);
  });

  test('at 5 metres at least 6 of the 8 pellets land on a standing target, and one pull ends it', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const w = withShotgun(seed, 5);
      aimAndFire(w);
      const s = pulls(w);
      expect(s.length, `seed ${seed}`).toBe(1);
      expect(s[0]!.gun).toBe('shotgun');
      expect((s[0]!.pellets?.length ?? 0) + 1).toBe(shotgunStats(w).pellets);
      expect(landed(s[0]!), `seed ${seed}`).toBeGreaterThanOrEqual(6);
      expect(w.driver.state).toBe('down');
      expect(w.driver.ragdoll).toBeTruthy();
      expect(w.events.filter((e) => e.type === 'down').length).toBe(1);
      expect(w.officer.longGun!.mag).toBe(shotgunStats(w).shells - 1);
    }
  });

  test('at 25 metres no more than 3 pellets land, and they only wound', () => {
    let total = 0;
    for (let seed = 1; seed <= 8; seed++) {
      const w = withShotgun(seed, 25);
      w.cars = [];
      const hp = w.driver.hp;
      aimAndFire(w);
      const n = landed(pulls(w)[0]!);
      total += n;
      // The barrel-bodied people are a wider target than the slim ones were: one more pellet can land.
      expect(n, `seed ${seed}`).toBeLessThanOrEqual(3);
      expect(w.driver.hp).toBeGreaterThan(hp - 3 * 48 * 0.25 - 1e-6);
    }
    // Not a guaranteed miss either: it peppers.
    expect(total).toBeGreaterThan(0);
  });

  test('the close blast throws the body back along the shot', () => {
    const w = withShotgun(2, 4);
    const from = { ...w.driver.pos };
    const o = w.officer.pos;
    const away = { x: from.x - o.x, z: from.z - o.z };
    const l = Math.hypot(away.x, away.z);
    aimAndFire(w);
    run(w, 1.5, { weapon: 4 });
    const moved = { x: w.driver.pos.x - from.x, z: w.driver.pos.z - from.z };
    expect((moved.x * away.x + moved.z * away.z) / l).toBeGreaterThan(0.3);
  });

  test('pellets that miss the suspect hit what is behind: a bystander is hit once and the review says so', () => {
    let hitOnce = 0;
    for (let seed = 1; seed <= 10 && !hitOnce; seed++) {
      const w = withShotgun(seed, 14);
      const d = w.driver.pos;
      const o = w.officer.pos;
      const k = 1 / Math.hypot(d.x - o.x, d.z - o.z);
      const along = { x: (d.x - o.x) * k, z: (d.z - o.z) * k };
      // Two passers-by just behind him, one either side of the line of fire.
      for (const side of [-0.45, 0.45])
        w.walkers.push({
          pos: { x: d.x + along.x * 1.2 - along.z * side, y: 0, z: d.z + along.z * 1.2 + along.x * side },
          yaw: 0,
          walk: '',
          next: 0,
          speed: 0,
          phase: 0,
        });
      aimAndFire(w);
      const civ = w.events.filter((e) => e.type === 'civilianHit');
      if (!civ.length) continue;
      hitOnce++;
      // However many pellets reached a person, they are hit (and logged) once.
      expect(new Set(civ.map((e) => (e.type === 'civilianHit' ? e.id : ''))).size).toBe(civ.length);
      run(w, 1, { weapon: 4 });
      const r = computeReview(toRecording(w));
      expect(r.items.some(([t]) => /bystander/i.test(t))).toBe(true);
    }
    expect(hitOnce).toBe(1);
  });

  test('one pull a second (the pump), one round counted per pull, and shells load one at a time', () => {
    const w = withShotgun(3, 30);
    w.driver.hp = 10_000;
    aimAndFire(w);
    for (let i = 0; i < 20; i++)
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: i % 2 === 0 });
    expect(pulls(w).length).toBe(1);
    run(w, 0.5, { weapon: 4 });
    step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: true });
    expect(pulls(w).length).toBe(2);
    const lg = w.officer.longGun!;
    const before = { mag: lg.mag, spare: lg.spare };
    step(w, { ...emptyInput(w), weapon: 4, reload: true });
    run(w, 0.6, { weapon: 4 });
    expect(lg.mag).toBe(before.mag + 1);
    expect(lg.spare).toBe(before.spare - 1);
    lg.mag = 0;
    run(w, 1.2, { weapon: 4 });
    const n = w.events.filter((e) => e.type === 'dryFire').length;
    lg.loadAt = 0;
    lg.spare = 0;
    lg.mag = 0;
    step(w, { ...emptyInput(w), weapon: 4, fire: true });
    expect(w.events.filter((e) => e.type === 'dryFire').length).toBe(n + 1);
  });

  test('solo and co-op agree: the same pull plays out the same, also from a copy of the world', () => {
    const play = (w: World) => {
      aimAndFire(w);
      run(w, 2, { weapon: 4 });
      return stateHash(w);
    };
    const a = withShotgun(5, 6);
    const b = withShotgun(5, 6);
    const copy = restore(level, incident, snapshot(a));
    const ha = play(a);
    expect(play(b)).toBe(ha);
    expect(play(copy)).toBe(ha);
    const pa = pulls(a)[0]!;
    const pc = pulls(copy)[0]!;
    expect(pc.pellets).toEqual(pa.pellets);
  });
});
