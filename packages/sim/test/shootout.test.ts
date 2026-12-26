import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { SHOOT } from '../src/driver/shootout';
import { eyeOf } from '../src/player';
import { lineOfSight } from '../src/raycast';
import { CATALOG } from './content';

/** Plan 13 step 7: shooters fight from cover, always peek before they fire, and break differently. */

const hood = CATALOG.levels.neighborhood!;
const robbery = CATALOG.incidents.find((i) => i.id === 'robbery-in-progress')!;

function world(seed: number): World {
  const w = createWorld(hood, robbery, { seed, driverMode: 'fight' });
  w.officer.hp = 400;
  return w;
}

/** A simple officer: stands at the start, shoots whichever armed suspect he can see. */
function officerInput(w: World) {
  const o = w.officer;
  const all = [w.driver, ...w.extras];
  const eye = eyeOf(o);
  const seen = all.find(
    (d) => d.state === 'armed' && lineOfSight(w, eye, { x: d.pos.x, y: 0.82, z: d.pos.z }),
  );
  if (!seen) return { ...emptyInput(w), weapon: 1 as const, aim: true };
  const dx = seen.pos.x - eye.x;
  const dz = seen.pos.z - eye.z;
  const yaw = Math.atan2(-dx, -dz);
  const pitch = Math.atan2(0.82 - eye.y, Math.hypot(dx, dz));
  const fire = Math.floor(w.t * 30) % 12 === 0;
  return { ...emptyInput(w), yaw, pitch, weapon: 1 as const, aim: true, fire, reload: o.ammo === 0 };
}

describe('shootouts (plan 13)', () => {
  test('the call opens hot and the shooters take cover', () => {
    const w = world(2);
    const armed = [w.driver, ...w.extras].filter((d) => d.state === 'armed');
    expect(armed.length).toBeGreaterThanOrEqual(2);
    for (let i = 0; i < 30 * 6; i++) step(w, { ...emptyInput(w), weapon: 1 });
    expect(w.events.some((e) => e.type === 'shooter' && e.phase === 'inCover')).toBe(true);
  });

  test('a shooter never fires without a peek of at least 0.5 s (the shortest wind-up)', () => {
    for (const seed of [1, 2, 3]) {
      const w = world(seed);
      for (let i = 0; i < 30 * 40; i++) step(w, officerInput(w));
      const peeks = w.events.filter((e) => e.type === 'shooter' && e.phase === 'peek');
      const shots = w.events.filter((e) => e.type === 'shot' && e.by === 'driver');
      expect(peeks.length).toBeGreaterThan(0);
      for (const s of shots) {
        const peek = [...peeks].reverse().find((p) => p.t <= s.t && (p.si ?? 0) === (s.si ?? 0));
        expect(peek, `shot at ${s.t} without a peek`).toBeDefined();
        expect(s.t - peek!.t).toBeGreaterThanOrEqual(SHOOT.peekTell - 1e-6);
      }
    }
  }, 60_000);

  test('a few runs end at least three different ways', () => {
    const ends = new Set<string>();
    // Plan 16 N3: the wind-up before every round slows the shooters, so it takes a few more seeds.
    for (let seed = 1; seed <= 24 && ends.size < 3; seed++) {
      const w = world(seed);
      for (let i = 0; i < 30 * 60; i++) step(w, officerInput(w));
      const all = [w.driver, ...w.extras];
      const how = all
        .map((d) =>
          d.state === 'down'
            ? 'down'
            : d.state === 'flee'
              ? 'fled'
              : d.state === 'hands_up' || d.state === 'kneeling' || d.state === 'prone'
                ? 'gaveUp'
                : d.state === 'armed'
                  ? 'fighting'
                  : d.state,
        )
        .sort()
        .join('+');
      ends.add(w.officer.alive ? how : `officerDown:${how}`);
    }
    expect(ends.size).toBeGreaterThanOrEqual(3);
  }, 300_000);

  test('nobody walks into a wall for ever, or stands in his friend, when there is no officer in sight', () => {
    const w = world(5);
    w.officer.hp = 1e6;
    w.officer.pos.x -= 18;
    let still = 0;
    let worst = 0;
    let together = 0;
    let was = '';
    for (let i = 0; i < 30 * 90; i++) {
      step(w, emptyInput(w));
      const men = [w.driver, ...w.extras].filter((d) => d.state === 'armed' && d.shooter);
      if (i < 30 * 20) continue;
      const now = men.map((d) => `${d.shooter!.phase}${d.shooter!.rounds}`).join();
      still = now === was && men.length ? still + 1 : 0;
      was = now;
      worst = Math.max(worst, still);
      const near = men.some((a, k) =>
        men.slice(k + 1).some((b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z) < 0.3),
      );
      if (near) together++;
    }
    expect(worst / 30).toBeLessThan(12);
    expect(together / 30).toBeLessThan(4);
  }, 60_000);
});
