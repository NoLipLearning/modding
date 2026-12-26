import { describe, expect, test } from 'vitest';
import {
  ACT_ROLES,
  ACT_S,
  ACT_SPOTS,
  actRole,
  actRolling,
  addOfficer,
  createWorld,
  emptyInput,
  isFinished,
  restore,
  setOfficerAway,
  snapshot,
  stateHash,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { findPath } from '../src/nav';
import { lineOfSight } from '../src/raycast';
import { CATALOG } from './content';

/** Act out a scene with a friend (Eric, Dec 25). */
const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
const level = CATALOG.levels.neighborhood!;
function scene(spot = 'donuts', role = 'drunk', friends = 1): World {
  const w = createWorld(level, inc, {
    seed: 3,
    driverMode: 'comply',
    patrol: true,
    act: { spot, role },
  });
  for (let i = 0; i < friends; i++) addOfficer(w, `Friend ${i}`);
  return w;
}
const step = (w: World, secs: number, keys: (Partial<PlayerInput> | undefined)[] = []) => {
  for (let i = 0; i < Math.round(secs * 30); i++)
    stepAll(
      w,
      w.officers.map((_o, oi) => ({ ...emptyInput(w, oi), ...keys[oi] })),
    );
};
const YES = { interact: true };

describe('act out a scene', () => {
  test('nothing is filmed and no time passes until everybody said yes', () => {
    const w = scene();
    step(w, 5);
    step(w, 0.2, [YES]);
    step(w, 5);
    expect(actRolling(w)).toBe(false);
    expect(w.act!.left).toBe(ACT_S);
    step(w, 0.2, [undefined, YES]);
    expect(actRolling(w)).toBe(true);
  });

  test('three minutes, then it is over', () => {
    const w = scene();
    step(w, 0.1, [YES, YES]);
    step(w, ACT_S - 1);
    expect(isFinished(w)).toBe(false);
    step(w, 1.2);
    expect(isFinished(w)).toBe(true);
  });

  test('somebody who walks in stops the film until they said yes too', () => {
    const w = scene();
    step(w, 0.1, [YES, YES]);
    step(w, 3);
    addOfficer(w, 'Late');
    expect(actRolling(w)).toBe(false);
    const left = w.act!.left;
    step(w, 2);
    expect(w.act!.left).toBe(left);
    step(w, 0.1, [undefined, undefined, YES]);
    expect(actRolling(w)).toBe(true);
    // Whoever drops out does not hold the rest up.
    addOfficer(w, 'Gone');
    setOfficerAway(w, 3, true);
    expect(actRolling(w)).toBe(true);
  });

  test('nobody else is there: no people, no goals said, no radio', () => {
    const w = scene();
    step(w, 0.1, [YES, YES]);
    step(w, 60);
    expect(w.civilians).toHaveLength(0);
    expect(w.walkers).toHaveLength(0);
    expect(w.events.filter((e) => e.type === 'speak' || e.type === 'radio')).toEqual([]);
  });

  test('the first is the officer, the others are somebody else and carry no belt', () => {
    const w = scene('bank', 'liar', 2);
    expect(actRole(w, 0)).toBeNull();
    expect(actRole(w, 1)!.id).toBe('liar');
    expect(actRole(w, 2)!.id).toBe(ACT_ROLES[0]!.id);
    step(w, 0.1, [YES, YES, YES]);
    step(w, 0.5, [
      { weapon: 2, aim: true },
      { weapon: 1, aim: true },
    ]);
    expect(w.officers[0]!.weapon).toBe(2);
    expect(w.officers[1]!.weapon).toBe(0);
  });

  test('every place: both stand free, see each other and can walk over', () => {
    const chest = (p: { x: number; y: number; z: number }) => ({ x: p.x, y: p.y + 1.1, z: p.z });
    for (const s of ACT_SPOTS) {
      const w = scene(s.id);
      const [a, b] = w.officers.map((o) => ({ ...o.pos }));
      step(w, 1);
      w.officers.forEach((o, i) => {
        const from = i ? b! : a!;
        expect(Math.hypot(o.pos.x - from.x, o.pos.z - from.z), `${s.id} ${i} was pushed`).toBeLessThan(0.05);
      });
      // A front door may be shut between them: that is the scene.
      if (s.id !== 'house' && s.id !== 'motel')
        expect(lineOfSight(w, chest(w.officers[0]!.pos), chest(w.officers[1]!.pos)), s.id).toBe(true);
      const path = findPath(w.level, a!, b!);
      let far = 0;
      let at = a!;
      for (const p of path ?? []) {
        far += Math.hypot(p.x - at.x, p.z - at.z);
        at = p;
      }
      expect(path, s.id).not.toBeNull();
      expect(far, `${s.id}: the walk between them`).toBeLessThan(7);
    }
  });

  test('a friend who joins from a copy of it sees the same scene', () => {
    const w = scene('motel', 'neighbor');
    step(w, 0.1, [YES, YES]);
    step(w, 2);
    const w2 = restore(level, inc, JSON.parse(JSON.stringify(snapshot(w))));
    step(w, 3);
    step(w2, 3);
    expect(stateHash(w2)).toBe(stateHash(w));
    expect(actRole(w2, 1)!.id).toBe('neighbor');
  });
});
