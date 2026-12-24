import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createWorld,
  dealFall,
  emptyInput,
  lightFire,
  setFight,
  P,
  stateHash,
  step,
  stepAll,
  TASE_FALLS,
  type Ragdoll,
  type TaseFall,
  type World,
} from '../src/index';
import { hitCivilian, tasePartner } from '../src/combat';
import { newMedic } from '../src/emsCrew';
import { hordeCivilians } from '../src/horde';
import { CATALOG } from '../test/content';
import { aimAndFire, driverReady, makeWorld, run } from '../test/helpers';

/**
 * Eric (Dec 23): "the taser should work on everyone the same when they get tased, not suppose to be a jump in
 * the air, just a really shaky tense up to the ground", then "dont make every taser fall the same".
 *
 * So the rule is one (`check`, for every kind of person) and the falls are many (`ragdoll/tase.ts`).
 */
const FALLS = Object.keys(TASE_FALLS) as TaseFall[];
const idle = (w: World) =>
  w.officers.length > 1
    ? stepAll(
        w,
        w.officers.map((_, i) => emptyInput(w, i)),
      )
    : step(w, emptyInput(w));

/** Follows one of them from the probes landing until the cycle is nearly over. */
function check(w: World, body: () => Ragdoll | null | undefined, who: string, stood = true) {
  const first = body();
  expect(first, `${who}: a limp body`).toBeTruthy();
  const from = w.t;
  const at = (i: number, x: number) => body()!.pos[i * 3 + x]!;
  const floor = Math.min(at(P.footL, 1), at(P.footR, 1), at(P.pelvis, 1));
  const head = at(P.head, 1) - floor;
  let [shook, n] = [0, 0];
  let last: Float64Array | null = null;
  while (w.t - from < 5.2) {
    idle(w);
    const t = w.t - from;
    const say = `${who} at ${t.toFixed(2)}`;
    const p = body()!.pos;
    expect(body()!.tased, `${say}: the current is on`).toBeDefined();
    const ys = Array.from({ length: p.length / 3 }, (_, i) => p[i * 3 + 1]! - floor);
    expect(Math.min(...ys), `${say}: something touches the ground`).toBeLessThan(0.15);
    expect(ys[P.head]!, `${say}: the head does not go up`).toBeLessThan(head + 0.08);
    if (stood && t < 0.3) expect(ys[P.head]!, `${say}: still on their feet`).toBeGreaterThan(head * 0.85);
    // Somebody who came down against a car slides down the side of it.
    const propped = body()!.tased!.slid ? 0.4 : 0.15;
    if (t > 4) {
      expect(ys[P.pelvis]!, `${say}: lies there`).toBeLessThan(0.35);
      expect(ys[P.head]!, `${say}: lies there`).toBeLessThan(0.35 + propped);
    }
    if (last && t > 4) {
      n++;
      for (const i of [P.handL, P.handR, P.footL, P.footR])
        shook += Math.hypot(p[i * 3]! - last[i * 3]!, p[i * 3 + 2]! - last[i * 3 + 2]!) * 7.5;
    }
    last = p.slice();
  }
  // The average fall shakes 0.36. One face-first fall of the 105 here comes out at 0.24.
  expect(shook / n, `${who}: shakes on the ground`).toBeGreaterThan(0.22);
  return body()!.tased!.fall;
}

describe('a tased suspect', () => {
  test.each(['comply', 'flee', 'fight'] as const)(
    '%s: locks up, goes down, never leaves the ground, whichever way he falls',
    (intent) => {
      const seen = new Set<TaseFall>();
      for (let seed = 1; seed <= 21; seed++) {
        const w = driverReady(intent, intent === 'fight' ? 'armed' : 'holding', { seed });
        w.officer.hp = 1e6;
        w.tases = seed;
        if (seed % 2) run(w, 1.2);
        const stood = Math.abs(w.driver.pose[1] ?? 0) < 0.6 && (w.driver.pose[0] ?? 0) > 0.8;
        aimAndFire(w, 2);
        const who = `${intent} ${seed} ${w.driver.ragdoll?.tased?.fall}`;
        expect(w.driver.state, who).toBe('tased');
        seen.add(check(w, () => w.driver.ragdoll, who, stood));
      }
      expect(seen.size).toBeGreaterThanOrEqual(5);
    },
  );
});

/** Somebody who is not a suspect: the id their body is kept by, and how they get tased. */
type Case = { w: World; id: string; zap?: () => void };
const last = (w: World) => w.frames.at(-1)!;

function townWithFire(seed: number): World {
  const incident = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[incident.level]!, incident, {
    seed,
    driverMode: 'comply',
    twists: 'none',
  });
  for (let i = 0; i < 20; i++) step(w, emptyInput(w));
  const o = w.officer.pos;
  lightFire(w, { x: o.x + 5, y: 0, z: o.z + 5, size: 1.2, cause: 'bin' });
  for (let i = 0; i < 30 * 60 && !last(w).fireCrew?.men.some((m) => m.i === 0); i++) step(w, emptyInput(w));
  // On the ground with the rest, not up on the roof with the water cannon.
  setFight(w, 'hoses');
  return w;
}

const PEOPLE: Record<string, (seed: number) => Case> = {
  bystander(seed) {
    const incident = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const w = createWorld(CATALOG.levels[incident.level]!, incident, { seed, driverMode: 'comply' });
    run(w, 1);
    const c = w.civilians[0]!;
    return { w, id: c.id };
  },
  rioter(seed) {
    const base = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w = createWorld(CATALOG.levels[incident.level]!, incident, {
      seed,
      driverMode: 'comply',
      horde: true,
    });
    w.officer.hp = 1e9;
    for (let i = 0; i < 900 && !w.civilians.some((c) => c.fighter && c.state !== 'gone'); i++) idle(w);
    run(w, 1);
    const c = w.civilians.find((x) => x.fighter && x.state !== 'gone' && x.state !== 'down')!;
    return { w, id: c.id };
  },
  'passer-by'(seed) {
    const w = makeWorld({ seed });
    w.walkers = [
      {
        pos: { x: 6, y: 0, z: 6 },
        yaw: 1,
        phase: 0,
        path: [],
        speed: 0,
      } as unknown as World['walkers'][number],
    ];
    return { w, id: 'walker:0' };
  },
  medic(seed) {
    const w = makeWorld({ seed });
    w.ems = {
      phase: 'work',
      at: 0,
      medics: [newMedic({ x: 4, y: 0, z: 4 }, 0), newMedic({ x: 5, y: 0, z: 4 }, 0)],
      gurney: { visible: false, pos: { x: 0, y: 0, z: 0 }, yaw: 0 },
    } as unknown as World['ems'];
    return { w, id: 'medic:0' };
  },
  firefighter(seed) {
    const w = townWithFire(seed);
    return { w, id: 'fire:0' };
  },
  partner(seed) {
    const w = makeWorld({ seed });
    addOfficer(w, 'P2');
    stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
    return { w, id: 'officer:1', zap: () => tasePartner(w, 1, 0) };
  },
};

describe('everyone else goes down by the same rule, with the same mix', () => {
  test.each(Object.keys(PEOPLE))('%s', (kind) => {
    const seen: TaseFall[] = [];
    for (let n = 0; n < FALLS.length; n++) {
      const { w, id, zap } = PEOPLE[kind]!(3);
      w.tases = n;
      if (zap) zap();
      else hitCivilian(w, id, 'torso', 1, 'officer', 'taser');
      seen.push(check(w, () => w.bodies?.[id]?.rd, `${kind} ${dealFall(w.seed, n)}`));
      expect(seen[n]).toBe(dealFall(w.seed, n));
    }
    // All seven, one of each, whoever they are.
    expect(new Set(seen).size).toBe(FALLS.length);
  });

  test('never the same fall twice running', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const dealt = Array.from({ length: 35 }, (_, n) => dealFall(seed, n));
      dealt.forEach((f, n) => n && expect(f, `seed ${seed}, tase ${n}`).not.toBe(dealt[n - 1]));
      for (const f of FALLS) expect(dealt.filter((x) => x === f).length).toBe(5);
    }
  });

  test('they look different: where the head goes, how long it takes, what is bent', () => {
    const shapes = FALLS.map((_, n) => {
      const { w, id } = PEOPLE.bystander!(3);
      w.tases = n;
      const { yaw, pos } = w.civilians[0]!;
      const from = { ...pos };
      hitCivilian(w, id, 'torso', 1, 'officer', 'taser');
      // Where the head, the hips and a foot are at three moments, as seen from where they stood.
      return [0.9, 0.7, 1.4].flatMap((s) => {
        run(w, s);
        const p = w.bodies![id]!.rd.pos;
        return [P.head, P.pelvis, P.footL].flatMap((i) => {
          const [x, z] = [p[i * 3]! - from.x, p[i * 3 + 2]! - from.z];
          return [
            x * Math.cos(yaw) - z * Math.sin(yaw),
            p[i * 3 + 1]!,
            x * Math.sin(yaw) + z * Math.cos(yaw),
          ];
        });
      });
    });
    shapes.forEach((a, i) =>
      shapes.slice(0, i).forEach((b, j) => {
        const apart = Math.hypot(...a.map((v, k) => v - b[k]!));
        expect(apart, `${dealFall(3, i)} and ${dealFall(3, j)}`).toBeGreaterThan(0.6);
      }),
    );
  });

  test('behind the wheel: locked in the seat for the cycle, and still in it afterwards', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply' });
    run(w, 0.5);
    w.driver.zapped = { at: w.t };
    run(w, 1);
    expect(last(w).driver.tased?.for).toBeGreaterThan(0.9);
    expect(w.driver.pose[8]!).toBeLessThan(-1.5);
    run(w, 5);
    expect(w.driver.state).toBe('in_car');
    expect(w.driver.pose[8]!).toBeGreaterThan(-1.5);
  });

  test('two copies of the game agree on all of it', () => {
    const play = () => {
      const w = driverReady('flee', 'holding', { seed: 9 });
      aimAndFire(w, 2);
      run(w, 7);
      return stateHash(w);
    };
    expect(play()).toBe(play());
  });
});
