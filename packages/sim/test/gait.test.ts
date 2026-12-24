import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import stopJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, emptyInput, step, type PlayerInput, type World } from '../src/index';
import { damageDriver } from '../src/combat';
import { damageCivilian } from '../src/civilians/ai';
import { fightOf, fleeSpeed } from '../src/driver/fight';
import { personOf, runAct } from '../src/stage';
import { hordeCivilians } from '../src/horde';
import { groundShare, setOff, strideAmount, strideLength, strideRate, swing, type Stride } from '../src/gait';
import { CATALOG } from './content';
import { answering, makeWorld, run, runUntil } from './helpers';

/** One stride for everybody: whoever moves has one, and it goes round with the ground they cover. */

const DT = 1 / 30;
type Body = { pos: { x: number; z: number }; stride?: Stride; state: string };

/**
 * Steps the world, and for one body adds up the metres it covered, the metres its stride says it covered
 * (each tick's phase at that tick's speed), and how many ticks it moved without a stride or strode
 * without moving.
 */
function follow(
  w: World,
  who: () => Body | undefined,
  seconds: number,
  input: (w: World) => Partial<PlayerInput> = () => ({}),
  when: (b: Body) => boolean = () => true,
) {
  const got = { walked: 0, strode: 0, moving: 0, bare: 0, idle: 0, states: new Set<string>() };
  for (let i = 0; i < seconds * 30; i++) {
    const b = who();
    const from = b && { x: b.pos.x, z: b.pos.z };
    const before = b?.stride && { ...b.stride };
    step(w, { ...emptyInput(w), ...input(w) });
    const a = who();
    if (!a || a !== b || !from || !when(a)) continue;
    const d = Math.hypot(a.pos.x - from.x, a.pos.z - from.z);
    const v = d / DT;
    if (v > 0.5 && v < 12) {
      got.moving++;
      got.states.add(a.state);
      if (!a.stride) got.bare++;
    } else if (v < 0.05 && a.stride) got.idle++;
    if (a.stride && before && v > 0.3 && v < 12) {
      got.walked += d;
      got.strode += ((a.stride.phase - before.phase) / (2 * Math.PI)) * strideLength(v);
    }
  }
  return got;
}
/** The promise: hardly a tick of moving without a stride, and the phase covers the ground they covered. */
function inStep(got: ReturnType<typeof follow>, atLeast: number, off = 0.02) {
  expect(got.walked).toBeGreaterThan(atLeast);
  expect(got.bare / got.moving).toBeLessThan(0.02);
  expect(Math.abs(got.strode / got.walked - 1)).toBeLessThan(off);
}

/** Out of the car, standing, and doing nothing of his own accord. */
function standing(opts: Parameters<typeof makeWorld>[0] = {}): World {
  const w = makeWorld(opts);
  w.officer.hp = 1e6;
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.driver.exitAt = 0;
  expect(runUntil(w, (x) => x.driver.state === 'standing', 6)).toBe(true);
  w.driver.beatAt = 9999;
  return w;
}

describe('the swing', () => {
  test('in and out again leaves the pose as it was, whatever the phase, size and limp', () => {
    const pose = Array.from({ length: 16 }, (_, i) => Math.sin(i * 1.7) * 0.8);
    for (const limp of [undefined, 'L', 'R', 'LR'] as const)
      for (let phase = -7; phase < 14; phase += 0.37)
        for (const amt of [0, 0.3, 1]) {
          const s: Stride = { phase, amt, ...(limp ? { limp } : {}) };
          const out = pose.slice();
          swing(out, s);
          if (amt) expect(out).not.toEqual(pose);
          swing(out, s, -1);
          out.forEach((v, i) => expect(v).toBeCloseTo(pose[i]!, 9));
        }
  });

  test('knees only ever fold the right way, and a sore leg swings less', () => {
    const at = (phase: number, limp?: 'L') => {
      const out = new Array<number>(16).fill(0);
      swing(out, { phase, amt: 1, ...(limp ? { limp } : {}) });
      return out;
    };
    for (let phase = 0; phase < 6.3; phase += 0.1) {
      expect(at(phase)[13]).toBeGreaterThanOrEqual(0);
      expect(at(phase)[15]).toBeGreaterThanOrEqual(0);
      expect(Math.abs(at(phase, 'L')[12]!)).toBeLessThanOrEqual(Math.abs(at(phase)[12]!));
      expect(at(phase, 'L')[14]).toBe(at(phase)[14]);
    }
  });

  test('faster means longer steps, more of them, and less time on the ground', () => {
    for (let v = 0.5; v < 6; v += 0.5) {
      expect(strideLength(v + 0.5)).toBeGreaterThan(strideLength(v));
      expect(strideRate(v + 0.5)).toBeGreaterThan(strideRate(v));
      expect(groundShare(v + 0.5)).toBeLessThanOrEqual(groundShare(v));
      expect(strideAmount(v + 0.5)).toBeGreaterThanOrEqual(strideAmount(v));
    }
    // A walk always has a foot on the ground; a run does not.
    expect(groundShare(1.4)).toBeGreaterThan(0.5);
    expect(groundShare(4.5)).toBeLessThan(0.5);
  });

  test('setting off starts with the feet together, and never goes back', () => {
    for (let p = -4; p < 20; p += 0.31) {
      expect(setOff(p)).toBeGreaterThanOrEqual(p);
      expect(Math.abs(Math.sin(setOff(p)))).toBeLessThan(1e-9);
    }
  });
});

describe('a suspect on the move', () => {
  test('running away', () => {
    const w = standing({ driverMode: 'flee' });
    fightOf(w, w.driver).sly = false;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    const got = follow(
      w,
      () => w.driver,
      6,
      undefined,
      (d) => d.state === 'flee',
    );
    expect(got.states).toEqual(new Set(['flee']));
    inStep(got, 10);
  });

  test('charging with a knife', () => {
    const w = standing({ driverMode: 'fight' });
    w.driver.state = 'armed';
    w.driver.t = 0;
    w.driver.knifeOut = true;
    w.officer.pos = { x: w.driver.pos.x - 9, y: 0, z: w.driver.pos.z };
    const got = follow(
      w,
      () => w.driver,
      5,
      undefined,
      (d) => d.state === 'armed',
    );
    expect(w.driver.knifeOut).toBe(true);
    inStep(got, 4);
  });

  test('pacing and circling in front of a fight', () => {
    for (const stage of ['pace', 'circle'] as const) {
      const w = standing({ driverMode: 'fight', seed: 3 });
      w.officer.pos = { x: w.driver.pos.x - 2.5, y: 0, z: w.driver.pos.z };
      const got = follow(
        w,
        () => {
          // Held in the one stage and the one mood, however long the test needs them.
          const f = fightOf(w, w.driver);
          Object.assign(f, { stage, at: w.t, len: 9, dir: f.dir || 1 });
          w.driver.mood.anger = 95;
          return w.driver;
        },
        4,
        undefined,
        (d) => d.state === 'standing',
      );
      inStep(got, 1);
    }
  });

  test('gunmen running and creeping between cover', () => {
    const robbery = CATALOG.incidents.find((i) => i.id === 'robbery-in-progress')!;
    let far = 0;
    for (const seed of [1, 2, 3]) {
      const w = createWorld(CATALOG.levels[robbery.level]!, robbery, { seed, driverMode: 'fight' });
      w.officer.hp = 1e6;
      const got = follow(
        w,
        () => w.driver,
        25,
        undefined,
        (d) => d.state === 'armed',
      );
      if (!got.moving) continue;
      // Only the tick or two of coming up out of a crouch go without.
      expect(got.bare, `seed ${seed}`).toBeLessThan(4);
      if (got.walked > 1) expect(Math.abs(got.strode / got.walked - 1)).toBeLessThan(0.02);
      far += got.walked;
    }
    expect(far).toBeGreaterThan(5);
  });

  test('a man shot in the leg limps on that side', () => {
    const w = standing({ driverMode: 'flee' });
    w.driver.hp = 1e4;
    damageDriver(w, 'leg', { part: 10, dir: { x: 0, y: 0, z: 1 } });
    w.driver.ragdoll = null;
    delete w.driver.fight;
    w.driver.flinch = 0;
    w.driver.state = 'flee';
    w.driver.t = 0;
    const limps = new Set<string | undefined>();
    for (let i = 0; i < 60; i++) {
      step(w, emptyInput(w));
      if (w.driver.stride) limps.add(w.driver.stride.limp);
    }
    expect(limps).toEqual(new Set(['R']));
  });

  test('a runner tires: slower and bent over, but still in step', () => {
    const w = standing({ driverMode: 'flee' });
    fightOf(w, w.driver).sly = false;
    const top = (t: number) => {
      w.driver.t = t;
      return fleeSpeed(w, 4.9);
    };
    expect(top(4)).toBe(top(2));
    expect(top(8)).toBeLessThan(top(4));
    expect(top(12) / top(4)).toBeCloseTo(0.7, 5);
    expect(top(60)).toBe(top(12));
    expect(top(60)).toBeGreaterThan(2.5);
  });

  test('a call can send somebody in with a limp, on every crash and both bar fights', () => {
    const limps: string[] = [];
    for (const incident of CATALOG.incidents)
      for (const [who, p] of Object.entries(incident.stage?.people ?? {})) {
        if (!p.limp) continue;
        const w = createWorld(CATALOG.levels[incident.level]!, incident, { seed: 2, driverMode: 'comply' });
        const body = personOf(w, who)!;
        expect(body.sore, incident.id).toBe(p.limp);
        // Walked over to the officer: in step with the ground, limping all the way, and slower than most.
        w.officer.pos = { x: body.pos.x + 4, y: 0, z: body.pos.z };
        delete w.scene;
        runAct(w, { who, do: 'walk', to: 'officer', stop: 1 });
        const seen = new Set<string | undefined>();
        const got = follow(
          w,
          () => {
            if (body.stride) seen.add(body.stride.limp);
            return body;
          },
          6,
          undefined,
          () => !!body.stage?.walk,
        );
        expect(got.walked, incident.id).toBeGreaterThan(0.8);
        expect(got.walked / (got.moving / 30), incident.id).toBeLessThan(1.15);
        expect(seen, incident.id).toEqual(new Set([p.limp]));
        limps.push(incident.id);
      }
    expect(limps.sort()).toEqual([
      'aftermath-drive-through',
      'aftermath-flip-flops',
      'aftermath-gnomes',
      'aftermath-receipt',
      'bar-fight',
      'case-karaoke-night',
    ]);
  });

  test('no stride while he sits in the car or stands still', () => {
    const w = makeWorld();
    for (let i = 0; i < 60; i++) {
      step(w, emptyInput(w));
      expect(w.driver.state).toBe('in_car');
      expect(w.driver.stride).toBeUndefined();
    }
    const s = standing();
    run(s, 1.5);
    let still = 0;
    for (let i = 0; i < 90; i++) {
      const p = { ...s.driver.pos };
      step(s, emptyInput(s));
      if (Math.hypot(s.driver.pos.x - p.x, s.driver.pos.z - p.z) > 1e-6) continue;
      still++;
      expect(s.driver.stride).toBeUndefined();
    }
    expect(still).toBeGreaterThan(60);
    expect(s.frames.at(-1)!.driver).not.toHaveProperty('stride');
  });
});

describe('everybody else on the move', () => {
  const one = (b: string) => ({ calm: 0, panic: 0, freeze: 0, film: 0, refuse: 0, [b]: 1 });
  const hallway = (behavior: 'calm' | 'panic') => {
    const incident = IncidentSchema.parse({
      ...stopJson,
      scenes: undefined,
      site: { kind: 'domestic' },
      roles: { driver: { exitAfter: [99, 99], seat: 'suspectStart', onFoot: true } },
      civilians: [
        {
          id: 'neighbor',
          name: 'Neighbor',
          start: 'neighborStart',
          exit: 'hallExit',
          odds: one(behavior),
          asHappened: behavior,
        },
      ],
    });
    const w = createWorld(loadLevel(apartmentJson), incident, { seed: 3, driverMode: 'comply' });
    w.driver.beatAt = 999;
    return w;
  };

  test('a neighbor told to leave walks out in step', () => {
    const w = hallway('calm');
    w.officer.pos = { x: 6.5, y: 0, z: -1.2 };
    w.officer.yaw = -Math.PI / 2;
    run(w, 0.5, { yaw: w.officer.yaw });
    expect(w.civilians[0]!.stride).toBeUndefined();
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, command: 'leave' });
    const c = w.civilians[0]!;
    // Round a corner they cut a little of the tick's walk, so this one is not to the centimetre.
    const got = follow(
      w,
      () => c,
      10,
      () => ({ yaw: w.officer.yaw }),
      (b) => b.state === 'walk',
    );
    inStep(got, 2, 0.06);
    const strides = w.frames.filter((f) => f.civilians?.[0]?.stride);
    expect(strides.length).toBeGreaterThan(5);
    expect(new Set(strides.map((f) => f.civilians![0]!.stride!.phase)).size).toBeGreaterThan(5);
  });

  test('a frightened one runs, with a bigger swing than a walk', () => {
    const amt = (behavior: 'calm' | 'panic') => {
      const w = hallway(behavior);
      const c = w.civilians[0]!;
      if (behavior === 'panic') {
        w.officer.weapon = 1;
        w.officer.pos = { x: 1.95, y: 0, z: -1 };
        step(w, { ...emptyInput(w), yaw: Math.PI, pitch: -0.6, fire: true });
        inStep(
          follow(
            w,
            () => c,
            1.5,
            () => ({ yaw: Math.PI }),
            (b) => b.state === 'walk',
          ),
          1,
          0.06,
        );
      } else {
        w.officer.pos = { x: 6.5, y: 0, z: -1.2 };
        step(w, { ...emptyInput(w), yaw: -Math.PI / 2, command: 'leave' });
        runUntil(
          w,
          () => !!c.stride,
          5,
          () => ({ yaw: -Math.PI / 2 }),
        );
        run(w, 0.3, { yaw: -Math.PI / 2 });
      }
      expect(c.stride).toBeDefined();
      return c.stride!.amt;
    };
    expect(amt('panic')).toBeGreaterThan(amt('calm') + 0.1);
  });

  test('horde fighters step as fast as they go', () => {
    const base = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
    const w = createWorld(CATALOG.levels[incident.level]!, incident, {
      seed: 2,
      driverMode: 'comply',
      horde: true,
    });
    w.officer.hp = 1e9;
    run(w, 3, { weapon: 1 });
    let walked = 0;
    let strode = 0;
    let moving = 0;
    let bare = 0;
    for (let i = 0; i < 30 * 25; i++) {
      const was = w.civilians.map((c) => ({
        x: c.pos.x,
        z: c.pos.z,
        phase: c.stride?.phase,
        state: c.state,
      }));
      step(w, { ...emptyInput(w), weapon: 1 });
      w.civilians.forEach((c, j) => {
        const p = was[j]!;
        const d = Math.hypot(c.pos.x - p.x, c.pos.z - p.z);
        const v = d / DT;
        if (!c.fighter || c.state === 'down' || c.state === 'gone' || c.state !== p.state) return;
        if (v < 0.8 || v > 8) return;
        moving++;
        if (!c.stride) bare++;
        if (!c.stride || p.phase === undefined) return;
        walked += d;
        strode += ((c.stride.phase - p.phase) / (2 * Math.PI)) * strideLength(v);
      });
    }
    expect(walked).toBeGreaterThan(20);
    expect(bare / moving).toBeLessThan(0.05);
    expect(Math.abs(strode / walked - 1)).toBeLessThan(0.1);
    expect(w.frames.some((f) => f.civilians?.some((c) => c.stride))).toBe(true);
  }, 60_000);
});

test('two runs of one seed step the same', () => {
  const play = () => {
    const w = standing({ driverMode: 'flee', seed: 7 });
    fightOf(w, w.driver).sly = false;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    run(w, 5);
    return w.frames.map((f) => ({ pose: f.driver.pose, stride: f.driver.stride }));
  };
  const a = play();
  expect(a.filter((f) => f.stride).length).toBeGreaterThan(10);
  expect(play()).toEqual(a);
});

describe('nobody keeps a stride they are not walking', () => {
  test('a man shot dead on the run', () => {
    const w = standing({ driverMode: 'flee', seed: 7 });
    fightOf(w, w.driver).sly = false;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    expect(runUntil(w, (x) => !!x.driver.stride, 8)).toBe(true);
    w.driver.hp = 1;
    damageDriver(w, 'torso', { part: 1, dir: { x: 0, y: 0, z: 1 } });
    run(w, 3);
    expect(w.driver.stride).toBeUndefined();
    expect(w.frames.at(-1)!.driver).not.toHaveProperty('stride');
  });

  test('a rioter shot on the run', () => {
    const base = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const w = createWorld(
      CATALOG.levels[base.level]!,
      { ...base, civilians: hordeCivilians(base.civilians![0]!) },
      { seed: 2, driverMode: 'comply', horde: true },
    );
    w.officer.hp = 1e9;
    let shot = 0;
    for (let i = 0; i < 30 * 12; i++) {
      step(w, emptyInput(w));
      const c = w.civilians.find((x) => x.fighter && x.stride && x.state !== 'down');
      if (c && i % 30 === 0) {
        damageCivilian(w, c, 'torso', 1e4, 'officer', 'pistol');
        shot++;
      }
      for (const x of w.civilians)
        if (x.state === 'down' && x.fighter!.downAt >= 0 && x.fighter!.downAt < w.t - 0.1)
          expect(x.stride).toBeUndefined();
    }
    expect(shot).toBeGreaterThan(3);
  });
});

test('people the call walks about step too', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'barricaded-man')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply' });
  let moving = 0;
  let bare = 0;
  for (let i = 0; i < 30 * 40; i++) {
    const was = w.civilians.map((c) => ({ ...c.pos }));
    step(w, { ...emptyInput(w), ...answering(w) });
    w.civilians.forEach((c, j) => {
      const v = Math.hypot(c.pos.x - was[j]!.x, c.pos.z - was[j]!.z) / DT;
      if (v < 0.5 || v > 12 || c.state === 'down') return;
      moving++;
      if (!c.stride) bare++;
    });
  }
  expect(moving).toBeGreaterThan(20);
  expect(bare / moving).toBeLessThan(0.05);
});

test('an arm that is shot, or up, is not swung, and taking the stride out finds it where it was', () => {
  const w = standing({ driverMode: 'flee' });
  w.driver.hp = 1e4;
  damageDriver(w, 'arm', { part: 3, dir: { x: 0, y: 0, z: 1 } });
  w.driver.ragdoll = null;
  delete w.driver.fight;
  w.driver.state = 'flee';
  w.driver.t = 0;
  let seen = 0;
  for (let i = 0; i < 60; i++) {
    step(w, emptyInput(w));
    const d = w.driver;
    if (!d.stride || d.state !== 'flee' || d.staggerUntil > w.t) continue;
    seen++;
    const still = d.pose.slice();
    swing(still, d.stride, -1);
    expect(still[6]).toBeCloseTo(0.08, 6);
    expect(d.pose[6]).toBeCloseTo(0.08, 6);
  }
  expect(seen).toBeGreaterThan(20);
});
