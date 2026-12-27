import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import route9 from '../../../content/levels/route9.json';
import trafficStop from '../../../content/incidents/traffic-stop.json';
import {
  createShift,
  createWorld,
  emptyInput,
  shiftWorld,
  snapshot,
  restore,
  step,
  stepShift,
  type Shift,
  type World,
} from '../src/index';
import { makeBrain, noticed, remembers, trait } from '../src/brain';
import { CATALOG } from '../test/content';
import { twinRun } from './sync';

const hood = CATALOG.levels.neighborhood!;
const stopLevel = loadLevel(route9);
const stopCall = IncidentSchema.parse(trafficStop);
const barFight = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;

const patrol = (seed: number): Shift =>
  createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
const runShift = (s: Shift, seconds: number) => {
  for (let i = 0; i < Math.round(seconds * 30); i++)
    stepShift(
      s,
      shiftWorld(s).officers.map((_o, n) => emptyInput(shiftWorld(s), n)),
    );
};
const runWorld = (w: World, seconds: number, input: Partial<ReturnType<typeof emptyInput>> = {}) => {
  for (let i = 0; i < Math.round(seconds * 30); i++) step(w, { ...emptyInput(w), ...input });
};

describe('NPC brain (plan 16, N1)', () => {
  test('every kind of person has a brain: walkers, driver, dog, backup, civilians', () => {
    const s = patrol(11);
    runShift(s, 60);
    // (The people in the courthouse and the jail have a post instead of errands.)
    const walkers = shiftWorld(s).walkers.filter((w) => !w.post);
    expect(walkers.length).toBeGreaterThan(0);
    for (const w of walkers) expect(w.brain, 'walker').toBeDefined();

    // A traffic stop with the dog and Unit 14.
    const w = createWorld(stopLevel, stopCall, { seed: 3, driverMode: 'comply', k9: true });
    runWorld(w, 1);
    runWorld(w, 1, { command: 'backup' });
    runWorld(w, 40);
    expect(w.driver.brain).toBeDefined();
    expect(w.k9?.brain).toBeDefined();
    const unit14 = w.officers.find((o) => o.ai);
    expect(unit14?.brain).toBeDefined();
    expect(w.officers.find((o) => !o.ai)?.brain).toBeUndefined();

    // A call with bystanders and a second suspect.
    const bar = createWorld(hood, barFight, { seed: 5, driverMode: 'random' });
    expect(bar.civilians.length).toBeGreaterThan(0);
    for (const c of bar.civilians) expect(c.brain, c.id).toBeDefined();
    for (const x of bar.extras) expect(x.brain).toBeDefined();
    expect(bar.driver.brain).toBeDefined();
  });

  test('different seeds roll different traits; the same seed rolls the same ones', () => {
    const a = makeBrain(1, 'civ:x');
    expect(makeBrain(1, 'civ:x')).toEqual(a);
    expect(makeBrain(2, 'civ:x').traits).not.toEqual(a.traits);
    expect(makeBrain(1, 'civ:y').traits).not.toEqual(a.traits);
    // And through a whole world.
    const t = (seed: number) =>
      createWorld(hood, barFight, { seed, driverMode: 'random' }).civilians.map((c) => c.brain!.traits);
    expect(t(5)).toEqual(t(5));
    expect(t(5)).not.toEqual(t(6));
    for (const v of Object.values(a.traits)) expect(v >= 0 && v <= 1).toBe(true);
  });

  test('a nervous driver is nervous; a hostile one is rude or bold', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const nervous = createWorld(stopLevel, stopCall, {
        seed,
        driverMode: 'comply',
        personality: 'nervous',
        temper: 'nervous',
      });
      expect(trait(nervous.driver.brain!, 'nervous'), `seed ${seed}`).toBeGreaterThanOrEqual(0.6);
      const hostile = createWorld(stopLevel, stopCall, { seed, driverMode: 'comply', temper: 'hostile' });
      const b = hostile.driver.brain!;
      expect(Math.max(trait(b, 'rude'), trait(b, 'bold')), `seed ${seed}`).toBeGreaterThanOrEqual(0.6);
    }
    // A nervous personality keeps its nerves even when the temper rolls hostile.
    const mixed = createWorld(stopLevel, stopCall, {
      seed: 4,
      driverMode: 'comply',
      personality: 'nervous',
      temper: 'hostile',
    });
    expect(trait(mixed.driver.brain!, 'nervous')).toBeGreaterThanOrEqual(0.6);
  });

  test('memory keeps the last 12 things and answers "did you see it lately"', () => {
    const b = makeBrain(1, 'p');
    for (let i = 0; i < 20; i++) noticed(b, i % 2 ? 'shot' : 'taser', i, 'officer');
    expect(b.memory.events.length).toBe(12);
    expect(remembers(b, 'shot', 3, 19)).toBe(true);
    expect(remembers(b, 'shot', 0.5, 25)).toBe(false);
    expect(remembers(b, 'spray', 100, 19)).toBe(false);
  });

  test('people nearby note a shot and a taser; far away they do not; snapshots carry it', () => {
    const w = createWorld(hood, barFight, { seed: 5, driverMode: 'random' });
    const near = w.civilians[0]!;
    w.officers[0]!.pos = { ...near.pos };
    w.events.push({
      t: w.t,
      type: 'shot',
      by: 'officer',
      weapon: 'pistol',
      from: { ...near.pos },
      dir: { x: 0, y: 0, z: 1 },
      justified: true,
      reason: '',
      state: '',
      hit: null,
    });
    w.events.push({ t: w.t, type: 'taser', hit: false, a: { ...near.pos }, b: { ...near.pos } });
    runWorld(w, 0.2);
    expect(remembers(near.brain!, 'shot', 5, w.t)).toBe(true);
    expect(remembers(near.brain!, 'taser', 5, w.t)).toBe(true);
    const back = restore(hood, barFight, snapshot(w));
    expect(back.civilians[0]!.brain).toEqual(near.brain);
  });

  test('brains never draw from world.rng: calls, traffic and the shared dice match the base branch', () => {
    // Recorded on the branch before brains existed (same script, `git stash` of packages/sim/src):
    // the calls dispatch offered, a hash of every car's position each second, and the rng state.
    // (The car hashes were re-recorded for plan 16 N7: cars now swerve and yield; and again for NPC life: walkers now stop at
    // benches and shop doors, and cars brake for them. Calls and rng are unchanged both times.)
    // (Call ids re-recorded Dec 19 when the cartel call joined the pool: same seeds, cars and rng.)
    // (Car hashes re-recorded Dec 19 once every building got an interior and Cedar St houses turned to face the road:
    // walkers head for the moved shop doors. Calls and rng unchanged.)
    // (Car hashes re-recorded Dec 22 for the civic buildings: walkers spawn on moved sidewalks. Calls and rng unchanged.)
    // (Seed 5 re-recorded Dec 24 when Town Hall moved to Main and Cedar: with the old map it is as before. Calls and rng unchanged.)
    // (Car hashes re-recorded Dec 24: walkers step round cars and each other, and cars give them room. Calls and rng
    // unchanged.)
    // (Call ids re-recorded Dec 24: the union party moved to the night, so the night pool has one call more. Cars and
    // rng unchanged.)
    // (Call ids re-recorded Dec 25: a shift now builds from easy calls to a big one, so each slot picks from its own part of
    // the pool. Call seeds, cars and rng unchanged.)
    // (Seed 3 re-recorded Dec 26 when the shift start moved inside the rebuilt station: with the old start it is as before.
    // Calls and rng unchanged.)
    // (Seed 5 re-recorded Dec 26: Alder St is closed that shift, so cars go round. With no closed street it is as before. Calls
    // and rng unchanged.)
    // (Seeds 1 and 3 re-recorded Dec 26: people wait on the path to a door and sit on the bench instead of standing in them, so
    // cars stop for them at other moments. With the old places in `life.ts` both are as before. Calls and rng unchanged.)
    // (Seed 5 re-recorded Dec 27: somebody who smokes at a shop does it against the wall, not in front of the door, so cars stop for
    // them at other moments. Without the wall it is as before. Calls and rng unchanged.)
    const GOLD: { calls: string[]; carsHash: number; rng: number }[] = [
      {
        calls: [
          'unit-13|327514339|handedOff',
          'drunk-disorderly|312604012|handedOff',
          'traffic-stop|1589330206|handedOff',
        ],
        carsHash: 2514822432,
        rng: 3151602051,
      },
      {
        calls: [
          'case-chiefs-parking-spot|528101305|handedOff',
          'stuck-at-crossing|1645681693|handedOff',
          'ride-along|1448819478|handedOff',
        ],
        carsHash: 102308286,
        rng: 688200569,
      },
      {
        calls: [
          'case-chiefs-parking-spot|750861087|handedOff',
          'traffic-stop|464025670|handedOff',
          'slumped-driver|493406326|handedOff',
        ],
        carsHash: 4114739684,
        rng: 688200570,
      },
      {
        calls: [
          'case-chiefs-parking-spot|468976386|handedOff',
          'traffic-stop|84389518|handedOff',
          'alley-prowler|761358385|handedOff',
        ],
        carsHash: 1338421260,
        rng: 3151602054,
      },
      {
        calls: [
          'traffic-stop|1415301091|handedOff',
          'case-influencer-hostage|1620049277|handedOff',
          'ride-along|135235241|handedOff',
        ],
        carsHash: 264470210,
        rng: 688200572,
      },
    ];
    const run = (seed: number) => {
      const s = patrol(seed);
      s.nextCallAt = 2;
      let carsHash = 0;
      for (let i = 0; i < 30 * 100; i++) {
        stepShift(
          s,
          shiftWorld(s).officers.map((_o, n) => emptyInput(shiftWorld(s), n)),
        );
        // Keep dispatch busy so several calls get offered.
        if (i % 30 === 0 && s.nextCallAt > s.t + 3) s.nextCallAt = s.t + 2;
        if (i % 30 === 0)
          for (const c of shiftWorld(s).cars)
            carsHash =
              (Math.imul(carsHash ^ Math.round(c.pos.x * 1000), 16777619) ^ Math.round(c.pos.z * 1000)) >>> 0;
      }
      return {
        calls: s.calls.slice(0, 10).map((c) => `${c.incidentId}|${c.seed}|${c.state}`),
        carsHash,
        rng: shiftWorld(s).rng.state(),
      };
    };
    [1, 2, 3, 4, 5].forEach((seed, i) => expect(run(seed), `seed ${seed}`).toEqual(GOLD[i]));
  });

  test('twin shifts stay in step for 60 s, brains included', () => {
    const { a, b } = twinRun(7, 60);
    expect(a.patrol.walkers.map((w) => w.brain)).toEqual(b.patrol.walkers.map((w) => w.brain));
    expect(a.patrol.walkers.length).toBeGreaterThan(0);
  });
});
