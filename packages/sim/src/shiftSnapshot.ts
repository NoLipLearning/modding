import type { Incident, Level } from '@ci/shared';
import { createRng } from './rng';
import { restore, snapshot, type Snapshot } from './snapshot';
import { secondCar, shiftWorld, type Shift } from './shift';
import { addOfficer, setOfficerAway, stateHash } from './world';

/**
 * A JSON-safe copy of a whole Patrol Shift, for a player joining a co-op shift under way or one
 * who has drifted: the patrol world, the call on scene (if any) and the shift's own state. Earlier
 * calls keep their grades but not their recordings (too big to send; their videos stay with the
 * players who were there).
 */
export type ShiftSnapshot = {
  version: 1;
  levelId: string;
  incidentIds: string[];
  rng: number;
  state: string;
  patrol: Snapshot;
  call: Snapshot | null;
};

const SKIP = new Set(['level', 'rng', 'patrol', 'call', 'opts']);

export function shiftSnapshot(shift: Shift): ShiftSnapshot {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(shift)) if (!SKIP.has(k)) rest[k] = v;
  rest.calls = shift.calls.map(({ recording: _r, ...c }) => c);
  const { incidents, ...opts } = shift.opts;
  rest.opts = opts;
  return {
    version: 1,
    levelId: shift.level.id,
    incidentIds: incidents.map((i) => i.id),
    rng: shift.rng.state(),
    state: JSON.stringify(rest),
    patrol: snapshot(shift.patrol),
    call: shift.call ? snapshot(shift.call) : null,
  };
}

/** Rebuilds a shift from a snapshot; stepping it with the same inputs gives the same results. */
export function restoreShift(level: Level, incidents: readonly Incident[], snap: ShiftSnapshot): Shift {
  if (snap.version !== 1) throw new Error(`unknown shift snapshot version ${String(snap.version)}`);
  if (snap.levelId !== level.id) throw new Error(`shift snapshot is for ${snap.levelId}`);
  const byId = (id: string) => {
    const inc = incidents.find((i) => i.id === id);
    if (!inc) throw new Error(`this build has no call "${id}"`);
    return inc;
  };
  const rest = JSON.parse(snap.state) as Omit<Shift, 'level' | 'rng' | 'patrol' | 'call'>;
  const rng = createRng(0);
  rng.setState(snap.rng);
  return {
    ...rest,
    opts: { ...rest.opts, incidents: snap.incidentIds.map(byId) },
    level,
    rng,
    patrol: restore(level, byId(snap.patrol.incidentId), snap.patrol),
    call: snap.call ? restore(level, byId(snap.call.incidentId), snap.call) : null,
  };
}

/**
 * A short hash of the shift's state, for co-op drift checks. It covers the shift radio too: two
 * players hearing different dispatch lines is drift (ChatGPT found it passing the check, Dec 19).
 */
export function shiftHash(shift: Shift): string {
  const last = shift.radio.at(-1);
  let h = 0x811c9dc5;
  for (const ch of last ? `${last.who}:${last.text}` : '') {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return `${stateHash(shiftWorld(shift))}.${shift.calls.length}.${shift.call ? 1 : 0}.${shift.radio.length}.${h.toString(16)}`;
}

/** A player joins a shift under way: an officer of their own on patrol, and on the call if one is on. */
export function addShiftOfficer(shift: Shift, name: string): number {
  const oi = addOfficer(shift.patrol, name);
  if (shift.call) addOfficer(shift.call, name);
  // The third officer brings a second cruiser. On a call it parks there and comes back with the unit.
  secondCar(shift.call ?? shift.patrol);
  return oi;
}

/**
 * A co-op player dropped out (`away`) or came back: their officer, on patrol and on the call if one
 * is on, stands idle and cannot be hurt while they are gone.
 */
export function setShiftOfficerAway(shift: Shift, oi: number, away: boolean): void {
  setOfficerAway(shift.patrol, oi, away);
  if (shift.call) setOfficerAway(shift.call, oi, away);
}
