import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  HOSE,
  hoseToTake,
  lightFire,
  restore,
  setFight,
  snapshot,
  stateHash,
  stepAll,
  useHint,
  type Fight,
  type PlayerInput,
  type World,
} from '../src/index';
import { onFoot } from '../src/carHit';
import { sanity } from '../src/chaos';
import { CATALOG } from '../test/content';

/**
 * Dec 25, from Eric's yes to "you hold the hose": an officer takes a nozzle off the fire department. It puts
 * fires out and people on their backs, it pushes, and after a while it has him. The crew gets on with it.
 */
const A = 30;
type Keys = Partial<PlayerInput>;
const go = (w: World, secs: number, keys: (w: World, i: number) => Keys = () => ({})): void => {
  for (let n = 0; n < secs * A; n++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...keys(w, i) })),
    );
};
/** A fire in the road, and the crew at work on it with their hoses. */
const scene = (seed: number, fight: Fight = 'hoses', coop = false, call = 'traffic-stop'): World => {
  const inc = CATALOG.incidents.find((i) => i.id === call)!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
  if (coop) addOfficer(w, 'Unit 2');
  go(w, 0.6);
  const by = w.officer.pos;
  const at = call === 'traffic-stop' ? { x: -1, z: 11 } : { x: by.x + 6, z: by.z + 4 };
  lightFire(w, { ...at, y: 0, size: 1.35, cause: 'car' });
  for (let n = 0; n < 60 * A && w.fireCrew?.phase !== 'work'; n++) go(w, 1 / A);
  setFight(w, fight);
  go(w, 6);
  return w;
};
/** Stands officer `i` next to somebody with a nozzle and has them press the use key. */
const take = (w: World, i = 0): void => {
  const o = w.officers[i]!;
  for (let n = 0; n < 12 * A && !o.hose; n++) {
    const m = [1, 3].map((k) => w.fireCrew!.men[k]!).find((x) => x.act === 'hose' && !holds(w, x));
    if (m) {
      o.pos.x = m.pos.x + 0.9;
      o.pos.z = m.pos.z;
      w.officer = o;
      if (hoseToTake(w, o) !== null) {
        expect(useHint(w)).toContain('hose');
        w.officer = w.officers[0]!;
        go(w, 1 / A, (_w, k) => (k === i ? { interact: true } : {}));
        continue;
      }
      w.officer = w.officers[0]!;
    }
    go(w, 1 / A);
  }
  expect(o.hose).toBeDefined();
};
const holds = (w: World, m: { act: string }) =>
  w.officers.some((o) => o.hose && w.fireCrew!.men[o.hose.man] === m);
const lookAt = (w: World, i: number, p: { x: number; z: number }) => {
  const o = w.officers[i]!;
  return { yaw: Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z)), pitch: 0 };
};

describe('you hold the hose', () => {
  test.each([1, 2, 3, 4])('it pushes, then it has you, and the crew catches it again (seed %i)', (seed) => {
    const w = scene(seed);
    take(w);
    const o = w.officer;
    const man = o.hose!.man;
    // Letting the key go and holding fire: the gun stays where it is.
    const shots = w.events.filter((e) => e.type === 'shot').length;
    const at = { ...o.pos };
    const away = { x: o.pos.x + 20, z: o.pos.z };
    go(w, 2, (x) => ({ fire: true, ...lookAt(x, 0, away) }));
    expect(at.x - o.pos.x).toBeGreaterThan(0.4);
    expect(w.fireCrew!.jets.some((j) => j.by === 0)).toBe(true);
    let t = 0;
    for (; t < 8 && o.hose; t += 1 / A) go(w, 1 / A, (x) => ({ fire: true, ...lookAt(x, 0, away) }));
    expect(t).toBeGreaterThan(1);
    expect(o.hose).toBeUndefined();
    expect(o.down?.winded).toBe(true);
    expect(w.events.filter((e) => e.type === 'shot').length).toBe(shots);
    // Up again by himself, and the hose is back where it belongs.
    go(w, 9);
    expect(o.alive).toBe(true);
    expect(w.fireCrew!.loose ?? []).toEqual([]);
    expect(w.fireCrew!.men[man]!.act).not.toBe('panic');
    for (let n = 0; n < 120 && w.fireCrew?.phase !== 'gone'; n++) {
      go(w, 1);
      expect(sanity(w).map(([k]) => k)).toEqual([]);
    }
    expect(w.fireCrew?.phase).toBe('gone');
  });

  test('on one knee it can be held much longer, and letting up lets it settle', () => {
    // (A run in which no burning tyre bowls him over.)
    const w = scene(2);
    take(w);
    go(w, 0.1, () => ({}));
    go(w, 1 / A, () => ({ crouchToggle: true }));
    go(w, HOSE.stand + 1, () => ({ fire: true }));
    expect(w.officer.hose!.load).toBeLessThan(0.7);
    go(w, 2);
    expect(w.officer.hose!.load).toBe(0);
  });

  test('water puts everybody on their back: whoever is in the way', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3]) {
      const w = scene(seed, 'hoses', true, seed === 2 ? 'traffic-stop' : 'shoplifter');
      take(w);
      for (let n = 0; n < 30 * A; n++) {
        const o = w.officer;
        if (!o.hose) break;
        o.hose.load = Math.min(o.hose.load, 0.3);
        // Whoever is nearest that has not had a turn.
        const next = onFoot(w)
          .filter((p) => p.id !== 'officer:0' && !seen.has(p.id))
          .sort(
            (a, b) =>
              Math.hypot(a.pos.x - o.pos.x, a.pos.z - o.pos.z) -
              Math.hypot(b.pos.x - o.pos.x, b.pos.z - o.pos.z),
          )[0];
        if (!next) break;
        o.pos.x = next.pos.x + 2.5;
        o.pos.z = next.pos.z;
        go(w, 1 / A, (x, i) => (i ? {} : { fire: true, ...lookAt(x, 0, next.pos) }));
        for (const e of w.events)
          if (e.type === 'carHit' && e.car === 'hose' && e.kind === 'hit') seen.add(e.who);
      }
    }
    const kinds = new Set([...seen].map((id) => id.split(':')[0]));
    expect([...kinds]).toEqual(expect.arrayContaining(['suspect', 'officer', 'fire']));
  });

  test('the crew round them stay out of their way: nobody is inside anybody', () => {
    const w = scene(4);
    take(w);
    let worst = 9;
    for (let n = 0; n < 8 * A && w.officer.hose; n++) {
      go(w, 1 / A, () => ({ fire: true, ...lookAt(w, 0, { x: -1, z: 11 }) }));
      if (w.officer.hose && n > 5)
        for (const m of w.fireCrew!.men)
          if (!m.gone && !m.up && (m.act === 'stand' || m.act === 'hoseBack' || m.act === 'wave'))
            worst = Math.min(worst, Math.hypot(m.pos.x - w.officer.pos.x, m.pos.z - w.officer.pos.z));
    }
    expect(worst).toBeGreaterThan(0.6);
  });

  test('it puts a fire out', () => {
    const w = scene(2);
    take(w);
    const f = lightFire(w, {
      x: w.officer.pos.x + 6,
      y: 0,
      z: w.officer.pos.z + 3,
      size: 0.8,
      cause: 'bin',
    })!;
    const far = (x: World) => Math.hypot(x.officer.pos.x - f.x, x.officer.pos.z - f.z);
    for (let n = 0; n < 25 * A && f.outAt === undefined; n++) {
      if (w.officer.hose) w.officer.hose.load = 0;
      go(w, 1 / A, (x) => ({
        fire: true,
        ...lookAt(x, 0, f),
        pitch: -0.12,
        // It pushes; anybody walks into it.
        move: { x: 0, z: far(x) > 5.5 ? 1 : 0 },
      }));
    }
    expect(f.outAt).toBeDefined();
  });

  test('hurt, he drops it; and with the roof gun or the blanket there is a spare one on the engine', () => {
    const w = scene(3);
    take(w);
    w.officer.hp -= 10;
    go(w, 0.1);
    expect(w.officer.hose).toBeUndefined();
    expect(w.fireCrew!.loose).toHaveLength(1);
    for (const how of ['cannon', 'blanket'] as const) {
      const x = scene(4, how);
      const car = x.cars.find((c) => c.id === 'engine')!;
      let got = false;
      for (const s of [1, -1]) {
        x.officer.pos.x = car.pos.x + Math.cos(car.yaw) * 1.7 * s + Math.sin(car.yaw) * 0.3;
        x.officer.pos.z = car.pos.z - Math.sin(car.yaw) * 1.7 * s + Math.cos(car.yaw) * 0.3;
        got ||= hoseToTake(x) !== null;
        if (got) break;
      }
      expect(got, how).toBe(true);
      go(x, 1 / A, () => ({ interact: true }));
      expect(x.officer.hose, how).toBeDefined();
      go(x, 2, () => ({ fire: true }));
      expect(x.fireCrew!.jets.some((j) => j.by === 0)).toBe(true);
    }
  });

  test('two players each with one, and one who joins late, see the same', () => {
    const a = scene(5, 'hoses', true);
    take(a);
    take(a, 1);
    expect(a.officers[0]!.hose!.man).not.toBe(a.officers[1]!.hose!.man);
    let b = restore(a.level, a.incident, JSON.parse(JSON.stringify(snapshot(a))));
    const keys = (w: World, i: number): Keys => ({
      fire: Math.floor(w.t) % 5 !== 4,
      yaw: w.t * (i ? 0.7 : -0.9),
    });
    for (let n = 0; n < 25; n++) {
      go(a, 1, keys);
      go(b, 1, keys);
      expect(stateHash(b)).toBe(stateHash(a));
      if (n % 6 === 3) b = restore(b.level, b.incident, JSON.parse(JSON.stringify(snapshot(b))));
    }
    expect(a.events.some((e) => e.type === 'hose' && e.phase === 'flung')).toBe(true);
  });
});
