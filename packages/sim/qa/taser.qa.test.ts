import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  createWorld,
  crewPose,
  emptyInput,
  lightFire,
  P,
  POSES,
  stateHash,
  step,
  stepAll,
  TASED,
  tasedPose,
  type TasedFrame,
  type World,
} from '../src/index';
import { hitCivilian, tasePartner } from '../src/combat';
import { newMedic } from '../src/emsCrew';
import { hordeCivilians } from '../src/horde';
import { CATALOG } from '../test/content';
import { aimAndFire, driverReady, makeWorld, run } from '../test/helpers';

/**
 * Eric (Dec 23): "the taser should work on everyone the same when they get tased, not suppose to be a jump in
 * the air, just a really shaky tense up to the ground."
 *
 * Before: 72 of 72 tased suspects who went down were thrown clear off the ground (their lowest point got 0.5 to
 * 1.4 m up), and a few did not go down at all.
 */
const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1);
const idle = (w: World) =>
  w.officers.length > 1
    ? stepAll(
        w,
        w.officers.map((_, i) => emptyInput(w, i)),
      )
    : step(w, emptyInput(w));

describe('a tased suspect', () => {
  test.each(['comply', 'flee', 'fight'] as const)(
    '%s: locks up, goes down, never leaves the ground',
    (intent) => {
      for (const seed of SEEDS) {
        const w = driverReady(intent, intent === 'fight' ? 'armed' : 'holding', { seed });
        w.officer.hp = 1e6;
        if (seed % 2) run(w, 1.2);
        aimAndFire(w, 2);
        const who = `${intent} ${seed}`;
        expect(w.driver.state, who).toBe('tased');
        const stood = Math.abs(w.driver.pose[1] ?? 0) < 0.6 && (w.driver.pose[0] ?? 0) > 0.8;
        const head = w.driver.ragdoll!.pos[P.head * 3 + 1]!;
        let shook = 0;
        let n = 0;
        let last: Float64Array | null = null;
        while (w.driver.state === 'tased') {
          const p = w.driver.ragdoll!.pos;
          const ys = Array.from({ length: p.length / 3 }, (_, i) => p[i * 3 + 1]!);
          const t = w.driver.t;
          expect(Math.min(...ys), `${who}: something touches the ground at ${t}`).toBeLessThan(0.15);
          expect(ys[P.head]!, `${who}: the head does not go up at ${t}`).toBeLessThan(head + 0.08);
          if (stood && t < TASED.lock - 0.1)
            expect(ys[P.head]!, `${who}: still on his feet at ${t}`).toBeGreaterThan(head * 0.85);
          if (t > 1.6) expect(ys[P.pelvis]!, `${who}: lies flat at ${t}`).toBeLessThan(0.3);
          if (last && t > 1.6 && t < 5) {
            n++;
            for (const i of [P.handL, P.handR, P.footL, P.footR])
              shook += Math.hypot(p[i * 3]! - last[i * 3]!, p[i * 3 + 2]! - last[i * 3 + 2]!) * 7.5;
          }
          last = p.slice();
          step(w, emptyInput(w));
        }
        expect(shook / n, `${who}: shakes on the ground`).toBeGreaterThan(0.25);
      }
    },
  );
});

/** Somebody who is not a suspect: how they get tased, and the pose they are drawn in. */
type Case = { w: World; zap: () => void; pose: () => readonly number[]; tased: () => TasedFrame | undefined };
const last = (w: World) => w.frames.at(-1)!;
const drawn = (z: TasedFrame | undefined) => (z ? tasedPose(POSES.idle, z.for, z.back) : POSES.down);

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
  return w;
}

const PEOPLE: Record<string, (seed: number) => Case> = {
  bystander(seed) {
    const incident = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const w = createWorld(CATALOG.levels[incident.level]!, incident, { seed, driverMode: 'comply' });
    run(w, 1);
    const c = w.civilians[0]!;
    const n = w.civilians.indexOf(c);
    const at = () => last(w).civilians![n]!;
    return {
      w,
      zap: () => hitCivilian(w, c.id, 'torso', 1, 'officer', 'taser'),
      pose: () => at().pose,
      tased: () => at().tased,
    };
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
    const n = w.civilians.indexOf(c);
    const at = () => last(w).civilians![n]!;
    return {
      w,
      zap: () => hitCivilian(w, c.id, 'torso', 1, 'officer', 'taser'),
      pose: () => at().pose,
      tased: () => at().tased,
    };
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
    const at = () => last(w).walkers![0]!;
    return {
      w,
      zap: () => hitCivilian(w, 'walker:0', 'torso', 1, 'officer', 'taser'),
      pose: () => drawn(at().tased),
      tased: () => at().tased,
    };
  },
  medic(seed) {
    const w = makeWorld({ seed });
    w.ems = {
      phase: 'work',
      at: 0,
      medics: [newMedic({ x: 4, y: 0, z: 4 }, 0), newMedic({ x: 5, y: 0, z: 4 }, 0)],
      gurney: { visible: false, pos: { x: 0, y: 0, z: 0 }, yaw: 0 },
    } as unknown as World['ems'];
    const at = () => last(w).ems!.medics[0]!;
    return {
      w,
      zap: () => hitCivilian(w, 'medic:0', 'torso', 1, 'officer', 'taser'),
      pose: () => at().pose,
      tased: () => at().tased,
    };
  },
  firefighter(seed) {
    const w = townWithFire(seed);
    const at = () => last(w).fireCrew!.men.find((m) => m.i === 0)!;
    return {
      w,
      zap: () => hitCivilian(w, 'fire:0', 'torso', 1, 'officer', 'taser'),
      pose: () => crewPose(at().act, at().for, 0),
      tased: () => (at().act === 'tased' ? { for: at().for, back: true } : undefined),
    };
  },
  partner(seed) {
    const w = makeWorld({ seed });
    addOfficer(w, 'P2');
    stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
    const at = () => last(w).others![0]!;
    return { w, zap: () => tasePartner(w, 1, 0), pose: () => drawn(at().tased), tased: () => at().tased };
  },
};

describe('everyone else goes down the same way', () => {
  test.each(Object.keys(PEOPLE))(
    '%s: locked standing, over like a plank, flat until the cycle ends',
    (kind) => {
      for (const seed of [1, 2, 3]) {
        const { w, zap, pose, tased } = PEOPLE[kind]!(seed);
        const from = w.t;
        zap();
        for (let i = 0; i < 30 * 5.2; i++) {
          idle(w);
          const s = w.t - from;
          const z = tased();
          const who = `${kind} ${seed} at ${s.toFixed(2)}`;
          expect(z, who).toBeDefined();
          expect(Math.abs(z!.for - s), who).toBeLessThan(0.07);
          const p = pose();
          // Nobody gets any higher than they stood, and nobody is down before the rest.
          expect(p[0]!, who).toBeLessThan(1.02);
          if (s > 0.2 && s < TASED.lock) expect(Math.abs(p[1]!), who).toBeLessThan(0.15);
          if (s > TASED.lock + TASED.fall + 0.1) {
            expect(Math.abs(p[1]!), who).toBeGreaterThan(1.4);
            expect(p[0]!, who).toBeLessThan(0.25);
          }
        }
      }
    },
  );

  test('behind the wheel: locked in the seat for the cycle, and still in it afterwards', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply' });
    run(w, 0.5);
    w.driver.zapped = { at: w.t, back: true };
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
