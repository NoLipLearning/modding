import { findPath } from '../src/nav';
import {
  createWorld,
  emptyInput,
  sceneChoices,
  step,
  type DriverMode,
  type World,
  type WorldOpts,
} from '../src/index';
import { CATALOG } from '../test/content';

const town = CATALOG.levels['neighborhood']!;
export const callOf = (id: string) => CATALOG.incidents.find((i) => i.id === id)!;

/** Walks up, stays near the driver, and takes a choice labelled `want` whenever one is offered (else the first). */
export function talkAt(
  id: string,
  want: string | string[],
  mode: DriverMode = 'comply',
  record = 'clean',
  site: string | undefined = 'elm-motel',
  more: Partial<WorldOpts> = {},
  /** Every door on the way is already open (kicked in, or a shop's). */
  doorsOpen = false,
  /** Stops as soon as someone has said this. */
  until?: string,
): World {
  const wants = [want].flat();
  const w = createWorld(town, callOf(id), {
    seed: 2,
    driverMode: mode,
    ...(site ? { site } : {}),
    storyVars: { record },
    ...more,
  });
  if (doorsOpen) for (const d of Object.values(w.doors)) Object.assign(d, { open: true, locked: false });
  // Until a scene with the main person is over (a word with a bystander on the way in doesn't count).
  const scenes = callOf(id).scenes ?? [];
  const met = () => w.scene?.done.some((d) => (scenes[d.i]?.with ?? 'driver') === 'driver');
  let heardUpTo = 0;
  let next = w.driver.pos;
  for (let i = 0; i < 30 * 280 && !w.mission.ended && !met(); i++) {
    for (; until && heardUpTo < w.events.length; heardUpTo++) {
      const e = w.events[heardUpTo]!;
      if ('text' in e && e.text === until) return w;
    }
    const input = emptyInput(w);
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    input.yaw = Math.atan2(-dx, -dz);
    // Someone in the car: up along its side to the window, not into the bumper.
    const window = w.driver.state === 'in_car' ? w.site?.points?.driverStand : undefined;
    if (window) {
      const [wx, wz] = [window.x + 0.5 - w.officer.pos.x, window.z - w.officer.pos.z];
      if (Math.hypot(wx, wz) > 0.5) {
        input.yaw = Math.atan2(-wx, -wz);
        input.move = { x: 0, z: 1 };
      }
    } else if (Math.hypot(dx, dz) > 1.9) {
      // Round the walls and through the door, like anyone.
      if (i % 6 === 0 || Math.hypot(next.x - w.officer.pos.x, next.z - w.officer.pos.z) < 0.3)
        next = findPath(w.level, w.officer.pos, w.driver.pos)?.[0] ?? w.driver.pos;
      input.yaw = Math.atan2(w.officer.pos.x - next.x, w.officer.pos.z - next.z);
      input.move = { x: 0, z: 1 };
    }
    const open = sceneChoices(w);
    // The first thing wanted that is on offer.
    const pick = wants.map((x) => open.find((o) => o.choice.label === x)).find((o) => o);
    if (open.length) input.ask = (pick ?? open[0]!).id;
    step(w, input);
  }
  for (let i = 0; i < 30 * 10 && !w.mission.ended; i++) step(w, emptyInput(w));
  return w;
}
