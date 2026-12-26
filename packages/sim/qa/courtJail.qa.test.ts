import { describe, expect, test } from 'vitest';
import { actorFor } from '@ci/shared';
import {
  createShift,
  emptyInput,
  RESIDENTS,
  restore,
  shiftWorld,
  snapshot,
  step,
  stepShift,
  streetSlot,
  type PlayerInput,
  type Shift,
  type Walker,
} from '../src/index';
import { findPath } from '../src/nav';
import { postPose } from '../src/residents';
import { walkerId } from '../src/raycast';
import { CATALOG } from '../test/content';
import { twinRun } from './sync';

/** Eric, Dec 26: a courthouse with a judge and a small jail that you can walk into, with people in them. */
const hood = CATALOG.levels.neighborhood!;
const COURT = { x: 11, z: -152 };
const JAIL = { x: 50.3, z: -152 };
const patrol = (seed = 3): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = s.nextOnViewAt = s.nextSightAt = 1e9;
  shiftWorld(s).officer.seated = false;
  return s;
};
const go = (s: Shift, seconds: number, press: (i: number) => Partial<PlayerInput> = () => ({})): void => {
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_o, k) => ({ ...emptyInput(w, k), ...(k ? {} : press(i)) })),
    );
  }
};
const who = (s: Shift, id: string): Walker => shiftWorld(s).walkers.find((w) => w.post?.id === id)!;
const nth = (s: Shift, id: string): number => shiftWorld(s).walkers.indexOf(who(s, id));
const put = (s: Shift, x: number, z: number, at: { x: number; z: number }): void => {
  const o = shiftWorld(s).officer;
  [o.pos.x, o.pos.z] = [x, z];
  o.yaw = Math.atan2(-(at.x - x), -(at.z - z));
};
const face = (s: Shift, at: { x: number; z: number }): number => {
  const o = shiftWorld(s).officer;
  return Math.atan2(-(at.x - o.pos.x), -(at.z - o.pos.z));
};

/** Walks the officer through these points on his own feet, opening what is shut. Says where he got stuck. */
function walkTo(s: Shift, points: { x: number; z: number }[]): string | null {
  const o = shiftWorld(s).officer;
  for (const p of points) {
    let n = 0;
    while (Math.hypot(p.x - o.pos.x, p.z - o.pos.z) > 0.25) {
      if (n++ > 30 * 12)
        return `stuck at ${o.pos.x.toFixed(1)},${o.pos.z.toFixed(1)} on the way to ${p.x},${p.z}`;
      go(
        s,
        1 / 30,
        () => ({ yaw: face(s, p), move: { x: 0, z: 1 }, interact: n % 40 === 20 && n > 30 }) as never,
      );
    }
  }
  return null;
}
const at = (b: { x: number; z: number }, x: number, z: number) => ({ x: b.x + x, z: b.z + z });

describe('the courthouse and the jail', () => {
  test('you can walk from the pavement to the judge, and on into chambers', () => {
    const s = patrol();
    put(s, 19.5, -137, { x: 19.5, z: -150 });
    expect(
      walkTo(s, [at(COURT, 8.5, 10), at(COURT, 8.5, 3.4), at(COURT, 14.65, 5.2), at(COURT, 14.65, 2.4)]),
    ).toBe(null);
  });

  test('you can walk from the pavement to the desk, and into the premium cell', () => {
    const s = patrol();
    put(s, 52.85, -137, { x: 52.85, z: -150 });
    expect(
      walkTo(s, [at(JAIL, 2.55, 10), at(JAIL, 4.6, 6.4), at(JAIL, 6.75, 4.5), at(JAIL, 6.75, 2.9)]),
    ).toBe(null);
    // The other two are shut, and open like any gate.
    const w = shiftWorld(s);
    const shut = hood.doors!.flatMap((d, i) => (/jail.*cell[12]$/.test(d.id) ? [w.doors[i]!.open] : []));
    expect(shut).toEqual([false, false]);
  });

  test('everybody is in their place on patrol, and nobody is in a call', () => {
    const s = patrol();
    go(s, 20);
    const ids = shiftWorld(s).walkers.flatMap((w) => (w.post ? [w.post.id] : []));
    expect(ids).toEqual(hood.residents!.map((r) => r.id));
    expect(new Set(ids)).toEqual(new Set(Object.keys(RESIDENTS)));
    for (const r of hood.residents!) {
      const w = who(s, r.id);
      expect(Math.hypot(w.pos.x - r.at.x, w.pos.z - r.at.z), r.id).toBeLessThan(0.1);
      expect(postPose(hood, w), r.id).toBe(r.seat !== undefined ? 'seated' : r.pose);
      // Somebody can get to them (or the bars in front of them) if they are hurt.
      expect(findPath(hood, { x: 30, y: 0, z: -137 }, { ...(r.stand ?? r.at), y: 0 }), r.id).not.toBe(null);
    }
    // The two buildings are not on the list of places a call can use.
    for (const p of hood.sites ?? []) expect(JSON.stringify(p)).not.toMatch(/courthouse|jail/);
  });

  test('a gun out in court gets the judge down behind the bench, and she comes back up', () => {
    const s = patrol();
    const judge = who(s, 'judge');
    put(s, judge.pos.x, judge.pos.z + 4.5, judge.pos);
    go(s, 1);
    expect(judge.react).toBeUndefined();
    const up = judge.up!;
    go(s, 2, () => ({ weapon: 1, yaw: face(s, judge.pos) }) as never);
    expect(judge.react?.why).toBe('gun');
    expect(judge.up ?? 0).toBeLessThan(up);
    go(s, 6, () => ({ weapon: 0, yaw: face(s, judge.pos) }) as never);
    expect(judge.react).toBeUndefined();
    expect(judge.up).toBeCloseTo(up, 2);
  });

  test('somebody who is shot falls, stays off the chair, and the others get down', () => {
    const s = patrol();
    const guy = who(s, 'someGuy');
    put(s, guy.pos.x, guy.pos.z + 2.2, guy.pos);
    go(s, 1, () => ({ weapon: 1, yaw: face(s, guy.pos) }) as never);
    go(
      s,
      1.5,
      (i) => ({ weapon: 1, aim: true, fire: i % 10 === 5, yaw: face(s, guy.pos), pitch: -0.1 }) as never,
    );
    const w = shiftWorld(s);
    expect(w.events.some((e) => e.type === 'shot')).toBe(true);
    expect(guy.down || !!w.bodies?.[walkerId(nth(s, 'someGuy'))]).toBeTruthy();
    expect(who(s, 'judge').react?.why).toBe('shot');
    go(s, 3);
    expect(guy.up).toBeUndefined();
    expect(guy.post!.off).toBe(true);
    // The jail is forty metres off.
    expect(who(s, 'inmatePremium').react).toBeUndefined();
  });

  test('they each say their piece once, in a voice of their own', () => {
    for (const [i, r] of hood.residents!.entries())
      if (RESIDENTS[r.id]!.lines)
        expect(actorFor(streetSlot(i, r.id)), r.id).toBe(`w-${RESIDENTS[r.id]!.voice}`);
    const s = patrol();
    const clerk = who(s, 'jailClerk');
    put(s, clerk.pos.x, clerk.pos.z + 3, clerk.pos);
    go(s, 60, () => ({ yaw: face(s, clerk.pos) }) as never);
    const mine = Object.values(RESIDENTS).flatMap((r) => Object.values(r.lines ?? {}).flat());
    const said = s.radio.filter((l) => l.who === 'local' && mine.includes(l.text)).map((l) => l.text);
    expect(said).toContain('Dropping off or picking up?');
    expect(new Set(said).size).toBe(said.length);
    for (const t of mine) expect(t.split(' ').length, t).toBeLessThanOrEqual(12);
  });

  test('two games agree, gun and all, and so does one rebuilt from a snapshot', () => {
    const { a } = twinRun(5, 14, (s, i) => {
      const w = shiftWorld(s);
      const o = w.officer;
      if (i === 1) for (const x of w.officers) x.seated = false;
      const j = who(s, 'jailClerk').pos;
      return w.officers.map((_o, k) => ({
        ...emptyInput(w, k),
        yaw: Math.atan2(-(j.x - o.pos.x), -(j.z - o.pos.z)),
        ...(i > 90 ? { weapon: 1 as const, aim: true, fire: i % 40 === 0 } : {}),
      }));
    });
    const w = shiftWorld(a);
    const judge = w.walkers.find((x) => x.post?.id === 'judge')!;
    [w.officer.pos.x, w.officer.pos.z] = [judge.pos.x, judge.pos.z + 5];
    w.officer.seated = false;
    w.officer.yaw = 0;
    w.officer.weapon = 1;
    const twin = restore(w.level, w.incident, snapshot(w));
    for (let i = 0; i < 150; i++) {
      step(w, emptyInput(w));
      step(twin, emptyInput(twin));
    }
    expect(judge.react?.why).toBe('gun');
    expect(JSON.stringify(twin.walkers)).toBe(JSON.stringify(w.walkers));
  });
});
