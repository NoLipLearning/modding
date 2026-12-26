import { describe, expect, it } from 'vitest';
import { buildCatalog, dist2d } from '@ci/shared';
import {
  addOfficer,
  carPoint,
  createShift,
  createWorld,
  emptyInput,
  EXTINGUISHER,
  lightFire,
  officerFalls,
  pointAt,
  sceneChoices,
  sceneUse,
  stateHash,
  stepAll,
  stopCar,
  useHint,
  type PlayerInput,
  type World,
} from '../src/index';
import { CATALOG, contentFolder } from '../test/content';

/** The gas station fire for a crew: the truck, the man and the fire, all at once (Dec 26). */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-ten-dollars-of-regular')!;
type Keys = Partial<PlayerInput>;
const go = (w: World, secs: number, keys: (oi: number) => Keys = () => ({}), done = () => false): boolean => {
  for (let n = 0; n < secs * 30 && !done(); n++)
    stepAll(
      w,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...keys(i) })),
    );
  return done();
};
const flag = (w: World, f: string) => w.mission.flags.includes(f);
const wears = (w: World) => w.driver.stage?.wear ?? [];
const at = (w: World, oi: number, p: { x: number; z: number }) =>
  Object.assign(w.officers[oi]!.pos, { x: p.x, z: p.z });
const look = (w: World, oi: number, p: { x: number; z: number }, y = 0.3): Keys => {
  const o = w.officers[oi]!;
  const [x, z] = [p.x - o.pos.x, p.z - o.pos.z];
  return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y - 1.35, Math.hypot(x, z)) };
};
const hint = (w: World, oi: number) => useHint({ ...w, officer: w.officers[oi]! });
const trunk = (w: World) =>
  carPoint(
    w.cars.find((c) => c.police)!,
    { x: 0, z: -2.7 },
  );

/** He has been tased at the pump. */
function lit(crew: number, seed = 1): World {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  go(w, 3);
  at(w, 0, pointAt(w, 'talkSpot')!);
  go(w, 0.2);
  w.driver.state = 'tased';
  w.events.push({ t: w.t, type: 'tased' });
  expect(go(w, 2, undefined, () => flag(w, 'onFire'))).toBe(true);
  return w;
}
function take(w: World, oi: number): void {
  at(w, oi, trunk(w));
  go(w, 0.1);
  expect(hint(w, oi)).toBe('F  Take the fire extinguisher');
  go(w, 0.05, (i) => ({ interact: i === oi }));
  go(w, 0.1);
  expect(w.officers[oi]!.ext).toBeDefined();
}

describe('the gas station fire takes three', () => {
  it('one takes the truck, one rolls him over, one puts the fire out, at the same time', () => {
    const w = lit(3);
    take(w, 2);
    const spill = pointAt(w, 'spill')!;
    at(w, 2, { x: spill.x - 1, z: spill.z - 3 });
    expect(
      go(
        w,
        30,
        () => ({}),
        () => flag(w, 'manDown'),
      ),
    ).toBe(true);
    // Two of them are where they are needed; the third has been at the fire all along.
    at(w, 1, { x: w.driver.pos.x + 1, z: w.driver.pos.z });
    at(w, 0, pointAt(w, 'driverDoor')!);
    const spray = (i: number): Keys => (i === 2 ? { ...look(w, 2, spill), fire: true } : {});
    expect(go(w, 3, spray, () => sceneChoices(w).length > 0)).toBe(true);
    expect(hint(w, 1)).toBe('F  Roll him over');
    expect(hint(w, 0)).toBe('F  Move the truck');
    go(w, 0.05, (i) => ({ ...spray(i), interact: i === 0 }));
    expect(go(w, 4, spray, () => !!sceneUse({ ...w, officer: w.officers[1]! }))).toBe(true);
    // He is seen to while the truck is still on its way.
    expect(flag(w, 'arrived:clear')).toBe(false);
    go(w, 0.05, (i) => ({ ...spray(i), interact: i === 1 }));
    expect(go(w, 24, spray, () => flag(w, 'manOut') && flag(w, 'fireOut') && flag(w, 'truckMoved'))).toBe(
      true,
    );
    expect(wears(w).some((x) => x.startsWith('flames'))).toBe(false);
    at(w, 1, { x: w.driver.pos.x + 1, z: w.driver.pos.z });
    expect(go(w, 200, undefined, () => w.mission.ended)).toBe(true);
    const lines = w.events.flatMap((e) => (e.type === 'speak' ? [e.text] : []));
    expect(lines).toContain('Oh. You got it.');
    expect(lines).not.toContain('Hey, partner, how do you put this out?');
    expect(flag(w, 'seated')).toBe(true);
  });

  it('the powder puts him out as well, and then nobody has to roll him', () => {
    const w = lit(2, 2);
    take(w, 1);
    go(w, 30, undefined, () => flag(w, 'manDown'));
    at(w, 1, { x: w.driver.pos.x + 2, z: w.driver.pos.z });
    go(w, 1, (i) => (i === 1 ? { ...look(w, 1, w.driver.pos), fire: true } : {}));
    expect(wears(w)).toEqual(expect.arrayContaining(['smoulder']));
    expect(wears(w).some((x) => x.startsWith('flames'))).toBe(false);
    expect(go(w, 240, undefined, () => w.mission.ended)).toBe(true);
    expect(flag(w, 'seated')).toBe(true);
  });

  it('the driver of the truck dies on the way: his buddy finishes it and the call still ends', () => {
    const w = lit(2, 3);
    go(w, 30, undefined, () => flag(w, 'manDown'));
    at(w, 0, pointAt(w, 'driverDoor')!);
    go(w, 0.2);
    go(w, 0.05, (i) => ({ interact: i === 0 }));
    go(w, 1);
    expect(w.officers[0]!.seated).toBe(true);
    officerFalls(w, w.officers[0]!);
    expect(go(w, 240, undefined, () => w.mission.ended)).toBe(true);
    expect(flag(w, 'manOut')).toBe(true);
    expect(stopCar(w)!.pos.z).toBeGreaterThan(9);
  });
});

describe('the extinguisher', () => {
  const hood = CATALOG.levels.neighborhood!;
  const road = (crew = 1): World => {
    const w = createShift(hood, { seed: 1, incidents: CATALOG.incidents }).patrol;
    w.cars = w.cars.filter((c) => !c.ai);
    w.walkers = [];
    for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
    go(w, 0.5);
    return w;
  };
  /** A few metres behind the cruiser. */
  const burn = (w: World) => {
    const p = carPoint(
      w.cars.find((c) => c.police)!,
      { x: 0, z: -9 },
    );
    return lightFire(w, { ...p, y: 0, size: 1.35, cause: 'bin' })!;
  };

  it('is only there when something burns, puts out any fire in any call, and runs empty', () => {
    const w = road();
    at(w, 0, trunk(w));
    go(w, 0.1);
    expect(hint(w, 0) ?? '').not.toContain('extinguisher');
    const f = burn(w);
    f.heat = 1;
    take(w, 0);
    at(w, 0, { x: f.x, z: f.z - 4 });
    expect(
      go(
        w,
        9,
        () => ({ ...look(w, 0, f), fire: true }),
        () => f.outAt !== undefined,
      ),
    ).toBe(true);
    go(w, EXTINGUISHER.holds, () => ({ fire: true }));
    expect(w.officer.ext!.left).toBe(0);
    const puffs = () => w.events.filter((e) => e.type === 'extinguisher' && e.phase === 'puff').length;
    const n = puffs();
    go(w, 1, () => ({ fire: true }));
    expect(puffs()).toBe(n);
    expect(hint(w, 0)).toContain('empty');
    go(w, 0.05, () => ({ interact: true }));
    expect(w.officer.ext).toBeUndefined();
  });

  it('blinds a partner who stands in the way, once, and does not reach him through a wall of distance', () => {
    const w = road(2);
    burn(w);
    take(w, 0);
    const me = w.officers[0]!.pos;
    at(w, 1, { x: me.x, z: me.z - 2 });
    const face = () => (i: number) => (i === 0 ? { ...look(w, 0, w.officers[1]!.pos, 1.3), fire: true } : {});
    const hit = () => w.events.filter((e) => e.type === 'officerHit' && e.by === 'spray').length;
    go(w, 1, face());
    expect(dist2d(w.officers[0]!.pos, w.officers[1]!.pos)).toBeLessThan(EXTINGUISHER.range);
    expect(hit()).toBe(1);
  });

  it('is the same on every machine', () => {
    const [a, b] = [road(), road()];
    for (const w of [a, b]) {
      burn(w);
      take(w, 0);
      go(w, 2, () => ({ fire: true }));
    }
    expect(stateHash(a)).toBe(stateHash(b));
    b.officer.ext!.left -= 1;
    expect(stateHash(a)).not.toBe(stateHash(b));
  });
});
