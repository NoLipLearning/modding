import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  sceneChoices,
  stepAll,
  useHint,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** "Professional Courtesy": one talks at the window, the other looks in his car, and it comes up in the talk. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-professional-courtesy')!;

function atTheCar(crew: number): World {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed: 3, driverMode: 'asHappened' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  tick(w, 5);
  w.officers[0]!.pos = { x: w.driver.pos.x + 1.4, y: 0, z: w.driver.pos.z };
  for (let i = 0; i < 60 && !w.events.some((e) => e.type === 'speak'); i++) tick(w, 1);
  return w;
}
function tick(w: World, n: number, press = -1, ask?: string): void {
  for (let i = 0; i < n; i++)
    stepAll(
      w,
      w.officers.map((_o, oi) => ({
        ...emptyInput(w),
        interact: i === 0 && oi === press,
        ...(ask && i === 0 && oi === 0 ? { ask } : {}),
      })),
    );
}
/** Runs the talk on until the choices of `node` are open. */
function until(w: World, node: string): string[] {
  for (let i = 0; i < 60 * 30 && !(w.scene!.node === node && sceneChoices(w).length); i++) tick(w, 1);
  expect(w.scene!.node).toBe(node);
  return sceneChoices(w).map((c) => c.choice.label);
}
const goTo = (w: World, node: string) =>
  Object.assign(w.scene!, { node, i: 0, step: 0, at: w.t, forkAt: -1 });
const farSide = (w: World, z: number) => ({ x: w.driver.pos.x - 1.95, y: 0, z });
const CUPS = 'Eleven cups in the back';

describe('looking in his car', () => {
  it('what the partner finds on the far side can be asked at the window, once', () => {
    const w = atTheCar(2);
    w.officers[1]!.pos = farSide(w, 6.2);
    tick(w, 2);
    expect(useHint({ ...w, officer: w.officers[1]! })).toContain('Look at the cups');
    tick(w, 2, 1);
    expect(w.mission.flags).toContain('cups');
    goTo(w, 'join');
    expect(until(w, 'joinAsk')).toContain(CUPS);
    tick(w, 1, -1, sceneChoices(w).find((c) => c.choice.label === CUPS)!.id);
    expect(w.scene!.node).toBe('joinAskCups');
    // The talk comes back to where it was, without the question that has been asked.
    const again = until(w, 'joinAsk');
    expect(again).not.toContain(CUPS);
    expect(again).toHaveLength(3);
    expect(w.mission.flags).toContain('askedCups');
  });

  it('nothing about it is offered when nobody looked', () => {
    const w = atTheCar(2);
    goTo(w, 'join');
    expect(until(w, 'joinAsk')).toHaveLength(3);
    goTo(w, 'last');
    expect(until(w, 'last')).toHaveLength(2);
  });

  it('one officer alone can walk round and look too, and is not told to', () => {
    const w = atTheCar(1);
    w.officer.pos = farSide(w, 7.7);
    tick(w, 2);
    expect(useHint(w)).toContain('Take the card');
    tick(w, 2, 0);
    expect(w.mission.flags).toContain('card');
    expect(w.mission.flags).not.toContain('lookIn');
  });
});
