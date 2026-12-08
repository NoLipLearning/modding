import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  isFinished,
  stateHash,
  stepAll,
  type World,
} from '../src/index';
import { hordeIncident } from '../src/horde';
import { contentFolder } from './content';

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
function hordeWorld(seed: number): World {
  const incident = hordeIncident(catalog.incidents.find((i) => i.id === 'bar-fight')!);
  return createWorld(catalog.levels[incident.level]!, incident, { seed, driverMode: 'comply', horde: true });
}

/** Co-op Mandatory Overtime: rioters split between officers; the run ends only when both are down. */
describe('co-op horde', () => {
  test('fighters go after both officers, and one officer down does not end it', () => {
    const w = hordeWorld(4);
    addOfficer(w, 'Unit 2');
    const [a, b] = w.officers;
    a!.hp = 1e9;
    b!.hp = 1e9;
    b!.pos = { x: a!.pos.x + 6, y: 0, z: a!.pos.z };
    const idle = () => w.officers.map((_o, i) => emptyInput(w, i));
    const targets = new Set<number>();
    for (let i = 0; i < 30 * 25; i++) {
      stepAll(w, idle());
      for (const c of w.civilians) if (c.fighter?.target !== undefined) targets.add(c.fighter.target);
    }
    expect(targets).toEqual(new Set([0, 1]));
    // Officer 1 goes down: still on, fighters turn to officer 2.
    a!.alive = false;
    stepAll(w, idle());
    expect(isFinished(w)).toBe(false);
    stepAll(w, idle());
    const after = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
    expect(after.every((c) => c.fighter!.target === 1)).toBe(true);
    b!.alive = false;
    for (let i = 0; i < 30 * 4; i++) stepAll(w, idle());
    expect(isFinished(w)).toBe(true);
  }, 60_000);

  test('same seed, same inputs: two co-op horde runs stay in sync', () => {
    const run = () => {
      const w = hordeWorld(9);
      addOfficer(w, 'Unit 2');
      for (let i = 0; i < 30 * 20; i++)
        stepAll(
          w,
          w.officers.map((_o, k) => emptyInput(w, k)),
        );
      return stateHash(w);
    };
    expect(run()).toBe(run());
  }, 60_000);
});
