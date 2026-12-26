import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  HEAVE,
  setOfficerAway,
  stateHash,
  stepAll,
  useHint,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** "The Eighty Dollar Ticket": with a crew, everybody has to take hold of her. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-eighty-dollar-ticket')!;

/** She sits on the ground in cuffs, they stand round her, and "Lift her up" is open. */
function onTheGround(crew: number, seed = 1): World {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  tick(w, 5);
  w.driver.state = 'cuffed';
  w.driver.pos = { x: w.officer.pos.x, y: 0, z: w.officer.pos.z + 3 };
  w.officers.forEach((o, i) => {
    o.pos = {
      x: w.driver.pos.x + Math.sin(i * 1.5) * 1.2,
      y: 0,
      z: w.driver.pos.z + Math.cos(i * 1.5) * 1.2,
    };
  });
  const on = CALL.scenes!.findIndex((s) => s.id === 'custody');
  Object.assign(w.scene!, { on, node: 'satUp', i: 0, at: w.t, forkAt: -1 });
  for (let i = 0; i < 60 * 30 && w.scene!.forkAt < 0; i++) tick(w, 1);
  expect(w.scene!.node).toBe('satUp');
  return w;
}
function tick(w: World, n: number, press: number[] = []): void {
  for (let i = 0; i < n; i++)
    stepAll(
      w,
      w.officers.map((_o, oi) => ({ ...emptyInput(w), interact: i === 0 && press.includes(oi) })),
    );
}
const heaves = (w: World) => w.events.filter((e) => e.type === 'heave').length;

describe('it takes the whole crew', () => {
  it('alone, one press does it', () => {
    const w = onTheGround(1);
    tick(w, 2, [0]);
    expect(w.scene!.node).toBe('up');
    expect(heaves(w)).toBe(0);
  });

  it('with three, nothing moves until the third has hold, and nobody counts twice', () => {
    const w = onTheGround(3);
    tick(w, 3, [0]);
    expect(useHint({ ...w, officer: w.officers[0]! })).toBe('Got hold. 1 of 3. Get the others!');
    expect(useHint({ ...w, officer: w.officers[1]! })).toBe('F  Lift her up (1 of 3)');
    tick(w, 3, [0]);
    tick(w, 3, [1]);
    expect(heaves(w)).toBe(2);
    // The talk's own silence (4 s) does not lift her for them.
    tick(w, 6 * 30);
    expect(w.scene!.node).toBe('satUp');
    tick(w, 3, [2]);
    expect(w.scene!.node).toBe('up');
    expect(w.events.some((e) => e.type === 'speak' && e.text === "Don't you drop me.")).toBe(true);
  });

  it('a friend who never comes does not hold the call up, and one who drops out is not counted', () => {
    const w = onTheGround(2);
    tick(w, 3, [0]);
    tick(w, (HEAVE.wait + 1) * 30);
    expect(w.scene!.node).not.toBe('satUp');
    const v = onTheGround(2);
    tick(v, 3, [0]);
    setOfficerAway(v, 1, true);
    tick(v, 3);
    expect(v.scene!.node).toBe('up');
  });

  it('walking off lets go of her', () => {
    const w = onTheGround(2);
    tick(w, 3, [0]);
    w.officers[0]!.pos.x += 8;
    tick(w, 3);
    expect(w.scene!.heave).toBeUndefined();
  });

  it('plays the same on both computers', () => {
    const run = () => {
      const w = onTheGround(4, 5);
      tick(w, 40, [0, 1]);
      tick(w, 200, [2, 3]);
      return stateHash(w);
    };
    expect(run()).toBe(run());
  });
});
