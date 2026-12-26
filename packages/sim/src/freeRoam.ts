import type { Incident } from '@ci/shared';
import { startle } from './crowd';
import { FUEL_SIZE } from './fuel';
import { lightFire } from './fires';
import { hashSeed } from './modifiers';
import type { Shift, ShiftLine } from './shift';

/**
 * Free roam (Eric, Dec 26: "true freeroam like lspdfr... without feeling like they need to have a time limit
 * or get something done"). The same town and the same calls as a Patrol Shift, with no clock, no order to the
 * calls and no last one: take them or don't, and sign off when you have had enough. Anybody on the street can
 * be stopped (`streetStop.ts`). The rules that only free roam has are here.
 */

/** Longer than anybody will play (s). A number and not Infinity, which a co-op copy can't carry. */
export const FREE_ROAM_LENGTH = 1e7;
/** When the first call comes, and how long the radio leaves you alone after each (s). */
export const ROAM_FIRST: [number, number] = [40, 55];
export const ROAM_GAP: [number, number] = [55, 95];
/** Press the key once to be asked, and again within this long (s) to go. */
export const SIGN_OFF_S = 6;
/** Recordings kept for the report at the end; older calls keep their result only. */
export const ROAM_VIDEOS = 12;
/** More people and cars about than on a shift (added to its own numbers). */
export const ROAM_PEOPLE = 14;
export const ROAM_CARS = 3;

/** This long after a call is answered, the key does nothing else (s). */
export const ANSWERED_S = 3;

/** Signing off takes two presses by the same officer (`by`: who pressed, or -1). True on the second. */
export function signedOff(shift: Shift, by: number): boolean {
  if (shift.bye && shift.t - shift.bye.at > SIGN_OFF_S) delete shift.bye;
  if (by < 0) return false;
  if (shift.bye?.by === by) return true;
  shift.bye = { at: shift.t, by };
  return false;
}

const GAS_STATION = 'gas-station';
/** The call that goes wrong when nobody comes: a man, a pump and four dollars and twelve cents. */
const GAS_CALL = 'pump-dispute';
export const GAS_FIRE_LINE = "All units, the Quik Fuel's on fire. He never did pay.";
/** After Unit 14 has been sent: when dispatch hears, and how long after that it is alight (s). */
const HEARS_IN = 9;
const LIT_IN = 4.5;

/** That call is dispatch's first or second, so nobody has to wait for it. */
export function gasCall<T extends { inc: Incident }>(shift: Shift, options: T[]): T[] {
  const sent = shift.calls.filter((c) => !c.site).length;
  if (sent < hashSeed(`gas:${shift.seed}`) % 2) return [];
  return options.filter((o) => o.inc.id === GAS_CALL);
}

/** Leave the man at the pump to it and the pump goes up: smoke over the town, and Engine 1. */
export function updateGasFire(
  shift: Shift,
  quiet: number,
  say: (who: ShiftLine['who'], text: string) => void,
): void {
  const g = shift.gasFire;
  if (!g) {
    if (shift.calls.some((c) => c.state === 'handedOff' && c.incidentId === GAS_CALL && !c.acceptedAt))
      shift.gasFire = { at: shift.t + HEARS_IN };
    return;
  }
  if (g.lit) return;
  if (g.told === undefined) {
    if (shift.t < g.at || quiet < 1) return;
    g.told = shift.t;
    say('dispatch', GAS_FIRE_LINE);
    return;
  }
  if (shift.t < g.told + LIT_IN) return;
  g.lit = true;
  const w = shift.patrol;
  const site = shift.level.sites?.find((s) => s.id === GAS_STATION)?.points?.playerStart;
  const pump = w.level.colliders
    .filter((c) => c.tag === 'pump')
    .sort(
      (a, b) =>
        Math.hypot(a.center.x - (site?.x ?? 0), a.center.z - (site?.z ?? 0)) -
        Math.hypot(b.center.x - (site?.x ?? 0), b.center.z - (site?.z ?? 0)),
    )[0];
  if (!pump) return;
  const at = { x: pump.center.x, y: 0, z: pump.center.z };
  lightFire(w, { ...at, size: FUEL_SIZE.pump, cause: 'pump' });
  startle(w, at);
}
