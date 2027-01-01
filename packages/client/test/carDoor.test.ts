import { createWorld, emptyInput, step, type PlayerInput } from '@ci/sim';
import { expect, it } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { DOOR_PIVOT, drawnDoor } from '../src/render/carShapes';

/** The door's length, and what of a body has to stay clear of it. */
const LONG = 1.15;
const BODY = 0.2;

it.each([1, 2, 12])('whoever gets out does not stand in the open door of their car (seed %s)', (seed) => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply' });
  const car = w.level.props.find((p) => p.id === 'sedan')!;
  const [s, c] = [Math.sin(car.rotY ?? 0), Math.cos(car.rotY ?? 0)];
  let out = 0;
  let inIt = 0;
  for (let t = 0; t < 900; t++) {
    const p: PlayerInput = { ...emptyInput(w), yaw: 3, pitch: 0 };
    if (t > 60 && t < 180) p.move = { x: 0, z: 1 };
    if (t === 300 || t === 420) p.command = 'out';
    step(w, p);
    const d = w.driver;
    if (d.doorAngle > -0.95 || d.state === 'in_car' || d.state === 'exiting') continue;
    out++;
    const a = drawnDoor(d.doorAngle);
    const [x, z] = [d.pos.x - car.pos.x, d.pos.z - car.pos.z];
    const at = [x * c - z * s - DOOR_PIVOT.x, x * s + z * c - DOOR_PIVOT.z] as const;
    const way = [-Math.sin(a), -Math.cos(a)] as const;
    const along = Math.max(0, Math.min(LONG, at[0] * way[0] + at[1] * way[1]));
    if (Math.hypot(at[0] - along * way[0], at[1] - along * way[1]) < BODY) inIt++;
  }
  expect(out, 'ticks out of the car').toBeGreaterThan(60);
  expect(inIt, 'ticks in the door').toBe(0);
});
