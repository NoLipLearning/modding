import { moveSite, withStoppedCar, type Incident } from '@ci/shared';
import { crashTargets } from './pursuit';
import type { Shift, ShiftCall } from './shift';

/**
 * The pursuit's aftermath (plan 08, step K5): once the runner has stopped (spiked or not, it ends
 * in a building), the driver is still in the car. Dispatch sends the unit to the crash, and the
 * call there is one of a few short stories, staged around the wrecked car like an on-view stop.
 * Which one comes from the shift's seed, so the next shift's pursuit (seed + 1) never gets the
 * same one, and co-op players get the same one.
 */

/** The site kind aftermath calls are made for. Dispatch never sends these as ordinary calls. */
export const AFTERMATH_KIND = 'crashSite';
/** The aftermath calls, in the order the seed walks through them. */
export const AFTERMATHS = [
  'aftermath-drive-through',
  'aftermath-flip-flops',
  'aftermath-receipt',
  'aftermath-gnomes',
] as const;
/** The runner's car id on the patrol map (see `pursuit.ts`). */
const RUNNER = 'runner';
const SENT = 'Unit 12, the vehicle is stopped at {crash}. The driver is still on scene. Go make contact.';

/** The aftermath a shift with this seed gets, from the calls it has. */
export function aftermathFor(seed: number, incidents: readonly Incident[]): Incident | undefined {
  const have = AFTERMATHS.map((id) => incidents.find((i) => i.id === id)).filter((i): i is Incident => !!i);
  return have.length ? have[((seed % have.length) + have.length) % have.length] : undefined;
}

/**
 * The call to the crash, staged around the runner's car where it stopped, or null when there is no
 * car to go to (it never came, or the level has no roadside scene to stage).
 */
export function aftermathCall(shift: Shift): { call: ShiftCall; radio: string } | null {
  const inc = aftermathFor(shift.seed, shift.opts.incidents);
  const car = shift.patrol.cars.find((c) => c.id === RUNNER);
  const template = shift.level.sites?.find((s) => s.kinds.includes(AFTERMATH_KIND) && s.points?.suspectCar);
  if (!inc || !car || !template) return null;
  const n = shift.calls.length + 1;
  const site = withStoppedCar(
    moveSite(template, 'suspectCar', car.pos, car.yaw, `aftermath-${n}`),
    car.color,
  );
  const hit = shift.patrol.crashes?.at(-1);
  const name =
    (hit && crashTargets(shift.level).find((t) => t.id === hit.target)?.name) ?? 'the side of the road';
  const call: ShiftCall = {
    n,
    incidentId: inc.id,
    siteId: site.id,
    site,
    kind: 'Crash',
    place: 'the crash',
    address: name,
    seed: (shift.seed * 2654435761) >>> 1,
    storyVars: { reason: 'running from three police cars', crash: name },
    state: 'enRoute',
    offeredAt: shift.t,
    acceptedAt: shift.t,
    at: { ...(site.points!.playerStart ?? car.pos) },
    carId: RUNNER,
  };
  return { call, radio: SENT.replace('{crash}', name) };
}
