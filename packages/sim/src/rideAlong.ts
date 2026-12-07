import { pointAt } from './points';
import { DT, type PlayerInput, type World } from './types';
import { setFlag } from './tutorial';
import { carPoint, DOORS, seatOf, useCar } from './vehicle';
import { matchingSites } from './world';
import type { Shift, ShiftCall } from './shift';

/**
 * The ride-along, run as a short guided Patrol Shift in the town (plan W3): Sgt. Dozer's steps
 * (the incident's `tutorial`) start in the station lot and go on through the call itself. The
 * patrol world and the call world share one step counter, so the steps carry across.
 *
 * Each tick this sets the flags the steps' conditions read, on whichever world is current:
 * did:nearCar, did:seated, did:lights, shift:offered, shift:answered, shift:onScene. When the
 * "answer" step comes up, dispatch puts out the ride-along's call at a roadside site a couple of
 * blocks away. Holding the skip key for a second does the current step for you.
 */

/** Seconds the skip key is held before the step is done for you. */
export const SKIP_HOLD = 1;
/** The ride-along's call goes to the nearest roadside site at least this far from the station (m). */
const MIN_CALL_DIST = 40;

const unitCar = (w: World) => w.cars.find((c) => !c.ai && c.police) ?? null;

/** The current step's id, or null once the script is over. */
export function rideAlongStep(shift: Shift): string | null {
  const w = shift.call ?? shift.patrol;
  const tut = w.mission.tut;
  return (tut && w.incident.tutorial?.[tut.step]?.id) ?? null;
}

/** Runs before the shift steps its world; returns the inputs to step it with (a skip adds to them). */
export function rideAlongTick(shift: Shift, inputs: readonly PlayerInput[]): readonly PlayerInput[] {
  const tutInc = shift.opts.tutorial;
  if (!tutInc) return inputs;
  const w = shift.call ?? shift.patrol;
  const o = w.officers[0]!;
  const car = unitCar(w);
  const c = shift.calls[0];
  if (seatOf(w, 0)) setFlag(w, 'did:seated');
  if (seatOf(w, 0) || (car && Math.hypot(car.pos.x - o.pos.x, car.pos.z - o.pos.z) < 3.6))
    setFlag(w, 'did:nearCar');
  if (car?.lights) setFlag(w, 'did:lights');
  if (c) setFlag(w, 'shift:offered');
  if (c && c.state !== 'offered') setFlag(w, 'shift:answered');
  if (shift.call) setFlag(w, 'shift:onScene');
  const id = rideAlongStep(shift);
  if (id === 'answer' && !c) offerRideAlongCall(shift);

  const inp = inputs[0];
  shift.skipHeld = inp?.skipStep ? (shift.skipHeld ?? 0) + DT : 0;
  if (!inp || !id || shift.skipHeld < SKIP_HOLD) return inputs;
  shift.skipHeld = -9999; // once per hold
  return [skip(shift, w, id, { ...inp }), ...inputs.slice(1)];
}

/** Does the step for the player: moves things where the step needs them, or gives the order. */
function skip(shift: Shift, w: World, id: string, inp: PlayerInput): PlayerInput {
  const o = w.officers[0]!;
  const car = unitCar(w);
  const c = shift.calls[0];
  const tut = w.mission.tut!;
  const next = () => {
    tut.step += 1;
    tut.at = -1;
  };
  switch (id) {
    case 'walk':
    case 'getIn':
      if (car && !seatOf(w, 0)) {
        o.pos = carPoint(car, DOORS[0]!);
        useCar(w);
      }
      break;
    case 'answer':
      inp.answer = true;
      break;
    case 'lights':
      if (car) car.lights = true;
      break;
    case 'drive':
      if (car && c && c.state === 'enRoute') {
        car.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
        car.speed = 0;
      }
      break;
    case 'approach': {
      // The stop's own door spot (the town map has none of its own).
      const door = pointAt(w, 'driverDoor');
      if (door) o.pos = { x: door.x + 1.4, y: 0, z: door.z };
      break;
    }
    case 'out':
      inp.command = 'out';
      break;
    case 'knees':
      inp.command = 'knees';
      break;
    case 'cuff':
      o.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
      o.autoCuff = true;
      break;
    case 'search':
      o.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
      inp.command = 'search';
      break;
    case 'clear':
      inp.clear = true;
      break;
    default:
      next();
  }
  return inp;
}

/** Dispatch's call for the ride-along: the incident at the nearest roadside site past the lot. */
function offerRideAlongCall(shift: Shift): void {
  const inc = shift.opts.tutorial!;
  const start = shift.patrol.officers[0]!.pos;
  const sites = matchingSites(shift.level, inc)
    .map((s) => {
      const p = s.points?.playerStart ?? shift.level.points.playerStart;
      return { s, p, d: Math.hypot(p.x - start.x, p.z - start.z) };
    })
    .filter((x) => x.d >= MIN_CALL_DIST)
    .sort((a, b) => a.d - b.d);
  const pick = sites[0];
  if (!pick) return;
  const address = pick.s.address ?? pick.s.id;
  const call: ShiftCall = {
    n: 1,
    incidentId: inc.id,
    siteId: pick.s.id,
    kind: 'Traffic stop',
    place: address,
    address,
    seed: Math.floor(shift.rng.next() * 2 ** 31),
    state: 'offered',
    offeredAt: shift.t,
    at: { ...pick.p },
  };
  shift.calls.push(call);
  shift.radio.push({
    t: shift.t,
    who: 'dispatch',
    text: `${shift.patrol.officers[0]!.name}, gray sedan blew the stop sign on ${address}. Can you take it?`,
  });
}
