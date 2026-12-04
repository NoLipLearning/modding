import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { chaosBot, createWorld, emptyInput, isFinished, step, type World } from '../src/index';
import { driverFire, TELL_S } from '../src/combat';
import { contentFolder } from './content';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';

/** Fighting feel (whole-game plan, W13): a tell before every first shot, hits that say where from, fair first shots. */

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

/** The suspect draws and is about to shoot; the officer stands `at` looking along `yaw`. */
function armed(): World {
  const w = makeWorld({ driverMode: 'fight', seed: 3 });
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  step(w, { ...emptyInput(w), command: 'hands' });
  w.driver.beatAt = w.t;
  runUntil(w, (x) => x.driver.state === 'armed', 6);
  return w;
}
const shots = (w: World) => w.events.filter((e) => e.type === 'shot' && e.by === 'driver');

describe('fighting feel (W13)', () => {
  test('across every call, an armed suspect shows it for at least 0.6 s before the first shot or swing', () => {
    let seen = 0;
    for (const inc of catalog.incidents) {
      for (const seed of [1, 2, 4]) {
        const w = createWorld(catalog.levels[inc.level]!, inc, {
          seed,
          driverMode: 'fight',
          twists: 'random',
        });
        const bot = chaosBot(seed);
        for (let i = 0; i < 60 * 30 && !isFinished(w); i++) step(w, bot(w, 0));
        const first = new Map<number, { tell?: number; act?: number }>();
        for (const e of w.events) {
          const r = first.get(e.si ?? 0) ?? {};
          if ((e.type === 'reach' || e.type === 'reveal') && r.tell === undefined) r.tell = e.t;
          if (((e.type === 'shot' && e.by === 'driver') || e.type === 'stab') && r.act === undefined)
            r.act = e.t;
          first.set(e.si ?? 0, r);
        }
        for (const [si, r] of first) {
          if (r.act === undefined) continue;
          seen++;
          const gap = r.tell === undefined ? -1 : r.act - r.tell;
          expect({ call: inc.id, seed, si, ok: gap >= TELL_S - 1e-6 }).toEqual({
            call: inc.id,
            seed,
            si,
            ok: true,
          });
        }
      }
    }
    expect(seen).toBeGreaterThan(2);
  }, 300_000);

  test('a suspect made to fire the instant the weapon shows holds the shot for the tell', () => {
    const w = armed();
    const tell = w.events.find((e) => e.type === 'reveal' || e.type === 'reach')!;
    // Wind the clock back to just after the tell and pull the trigger for them.
    const n = shots(w).length;
    delete w.driver.toldAt;
    const t = w.t;
    w.t = tell.t + 0.2;
    driverFire(w);
    expect(shots(w).length).toBe(n);
    w.t = tell.t + TELL_S;
    driverFire(w);
    expect(shots(w).length).toBe(n + 1);
    w.t = t;
  });

  test('a hit on the officer records where it came from', () => {
    const w = armed();
    runUntil(
      w,
      (x) => x.events.some((e) => e.type === 'officerHit'),
      30,
      (x) => aimAtDriver(x),
    );
    const hit = w.events.find((e) => e.type === 'officerHit')!;
    expect(hit).toBeDefined();
    if (hit.type !== 'officerHit') return;
    expect(Math.hypot(hit.at!.x - w.driver.pos.x, hit.at!.z - w.driver.pos.z)).toBeLessThan(3);
  });

  test("a suspect's first shot never hits an officer who is looking the other way; later ones can", () => {
    let firstHits = 0;
    let laterHits = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = makeWorld({ driverMode: 'fight', seed });
      w.officer.hp = 10_000;
      w.driver.exitAt = 0;
      runUntil(w, (x) => x.driver.state === 'standing', 5);
      step(w, { ...emptyInput(w), command: 'hands' });
      w.driver.beatAt = w.t;
      runUntil(w, (x) => x.driver.state === 'armed', 6);
      // Turn the officer's back to the suspect and keep it there.
      const away = aimAtDriver(w).yaw! + Math.PI;
      const hpAtFirst = () => w.officer.hp;
      const before = hpAtFirst();
      runUntil(
        w,
        (x) => shots(x).length >= 1,
        20,
        () => ({ yaw: away }),
      );
      if (!shots(w).length) continue;
      if (w.officer.hp < before) firstHits++;
      const mid = w.officer.hp;
      run(w, 8, { yaw: away });
      if (w.officer.hp < mid) laterHits++;
    }
    expect(firstHits).toBe(0);
    expect(laterHits).toBeGreaterThan(0);
  });

  test('every shot the officer fires carries its result in the same tick', () => {
    const w = armed();
    for (let i = 0; i < 5; i++) {
      run(w, 0.5, { ...aimAtDriver(w), aim: true });
      const t = w.t;
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, fire: true });
      const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer' && e.t >= t);
      // The event the screen and the speakers act on has the outcome on it: a hit, or what it struck.
      if (shot && shot.type === 'shot') expect('hit' in shot).toBe(true);
    }
    expect(w.events.some((e) => e.type === 'shot' && e.by === 'officer')).toBe(true);
  });
});
