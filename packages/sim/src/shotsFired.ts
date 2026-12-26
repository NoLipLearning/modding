import { requestBackup, leadOfficer, MAX_BACKUP_OFFICERS } from './backup';
import { say } from './dialogue/floor';
import { requestEms } from './ems';
import { hasMod } from './modifiers';
import type { World } from './types';

/**
 * The first shot of a call: the officer calls it in by himself, and backup and an ambulance are on their way
 * that same second (Eric, Dec 26: "police need to immediately call in when shots are fired and EMS and backup
 * immediately gets dispatched"). Before, the player had to find both in the radio menu with bullets in the air,
 * and "Shots fired" on the radio sent nobody.
 *
 * Not for calls that are nothing but shooting by design (horde, the drone calls), the ride-along's lessons, the
 * serious call (it says its own), or a shot at a raccoon.
 */
export type ShotsFired = {
  /** When the first shot went off, and which player calls it in. */
  at: number;
  by: number;
  /** 1: called in. 2: dispatch has answered. */
  step: 0 | 1 | 2;
  /** When dispatch answers. */
  answer: number;
};

export const SHOTS_LINE = 'Unit 12, shots fired! Shots fired!';
const DISPATCH_LINE = 'All units, shots fired. Units responding code three.';
/** A breath after the bang before he is on the radio. */
const REACT_S = 0.7;

const off = (w: World): boolean =>
  !!w.opts.patrol ||
  !!w.opts.horde ||
  !!w.mission.tut ||
  !!w.incident.tutorial ||
  !!w.incident.fpv ||
  !!w.incident.swarm ||
  // Every word of it is written, and its ambulance is already there.
  !!w.incident.serious;

/** Backup and an ambulance, both without a word of their own: the call that sent them covers it. */
export function sendEverybody(w: World): void {
  w.proc.backupCalled = true;
  w.proc.emsCalled = true;
  requestBackup(w, MAX_BACKUP_OFFICERS, true);
  requestEms(w, true);
}

/** The first shot fired this tick, if there was one. */
function shotNow(w: World) {
  for (let i = w.events.length - 1; i >= 0 && w.events[i]!.t >= w.t - 0.05; i--) {
    const e = w.events[i]!;
    if (e.type !== 'shot' || e.critter) continue;
    // Where there are raccoons the shots are for them, missed or not, until somebody is hit.
    const person = e.hit?.kind === 'driver' || e.hit?.kind === 'civilian' || e.hit?.kind === 'officer';
    if (w.critters && e.by === 'officer' && !person) continue;
    return e;
  }
  return undefined;
}

export function updateShotsFired(w: World): void {
  const m = w.mission;
  if (off(w) || m.ended) return;
  const s = m.shots;
  if (!s) {
    const e = shotNow(w);
    if (!e) return;
    const shooter = e.by === 'officer' ? (e.oi ?? 0) : -1;
    const by = w.officers[shooter] && !w.officers[shooter]!.ai ? shooter : w.officers.indexOf(leadOfficer(w));
    m.shots = { at: w.t, by, step: 0, answer: 0 };
    return;
  }
  if (s.step === 0 && w.t >= s.at + REACT_S) {
    s.step = 1;
    s.answer = w.t + 0.4;
    sendEverybody(w);
    const o = w.officers[s.by];
    // Too hurt to say it: dispatch heard it over the open mic.
    if (!o?.alive || o.down || o.away) return;
    const tag = w.oiTag;
    w.oiTag = s.by;
    say(w, { type: 'cmd', id: 'shotsFired', text: SHOTS_LINE, group: 'radio' }, { how: 'cut' });
    w.oiTag = tag;
    const e = w.events.at(-1);
    s.answer = w.t + ((e?.type === 'cmd' && e.dur) || 2) + 0.3;
  } else if (s.step === 1 && w.t >= s.answer) {
    s.step = 2;
    say(w, { type: 'radio', text: DISPATCH_LINE, urgent: true }, { how: 'cut' });
    // Then the bad news.
    if (hasMod(w.opts.mods, 'budget')) requestBackup(w, MAX_BACKUP_OFFICERS);
  }
}
