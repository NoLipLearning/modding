import { judgeParking } from './townJokes';
import { aboutPerson, dist2d, type Vec3 } from '@ci/shared';
import { say } from './dialogue/floor';
import { ahead, clearance, doing, goTo, cotReach, sideStep, standable, TREAT, type Medic } from './emsCrew';
import { ease, type MedicAct } from './emsPose';
import type { EmsCall, EmsOutcome } from './ems';
import { civOf, deadNow, lying, officerOf, patientPos, sexOf, suspectOf, type Stations } from './emsPatient';
import { atHead, bagSpot } from './emsBeside';
import { SHOCK, countDown, dozes, shockPatient } from './emsShock';
import { revive } from './officerDown';
import type { World } from './types';

/** The mattress above the wheels (m): legs folded, and at pushing height. */
export const DECK_LOW = 0.34;
export const DECK_HIGH = 0.74;

/**
 * What each of the two medics does for a patient, as two short lists of steps: who goes where, does what,
 * for how long, and what they wait for. The first (0) is in charge of the patient; the second (1) drives,
 * brings the stretcher and helps. `ems.ts` runs the lists side by side.
 */
export type Step = {
  /** Go here first. */
  go?: Spot;
  act: MedicAct;
  /** For at least this long (s). */
  s: number;
  /** And until this has happened (see `EmsCall.done`). */
  until?: string;
  /** Said as they start. */
  say?: string;
  /** Happens as they start, or once they finish: `EFFECTS`, or just a mark for the other to wait for. */
  starts?: string;
  ends?: string;
};

/** By the chest; by the knees; above the head; at the stretcher's handles; behind their partner's shoulder. */
export type Spot = 'treat' | 'chest' | 'legs' | 'head' | 'push' | 'by';

export function spotAt(world: World, p: Vec3, s: Stations, spot: Spot): { to: Vec3; face: number } {
  if (spot === 'by') {
    const at = (x: number, z: number) => ahead(sideStep(s.treat, s.treatFace, x), s.treatFace, z);
    const spots = [at(1.05, -0.35), at(-1.05, -0.35), at(0.6, -1.1), at(-0.6, -1.1), at(0, -1.3)];
    const to = spots.find((q) => standable(world, q) && world.cars.every((c) => clearance(c, q) > 0.4)) ?? spots[4]!; // prettier-ignore
    return { to, face: Math.atan2(p.x - to.x, p.z - to.z) };
  }
  if (spot === 'push') return { to: s.push, face: s.gurneyYaw };
  if (spot === 'treat') return { to: s.treat, face: s.treatFace };
  if (spot === 'head') return atHead(world, p, s.head, s.treat);
  // For compressions: out from under the nose of whoever is at the head.
  if (spot === 'chest') return { to: ahead(s.treat, s.head, -0.2), face: s.treatFace };
  return { to: ahead(s.treat, s.head, -0.75), face: s.treatFace };
}

export function medicSay(world: World, text: string): void {
  say(world, { type: 'speak', who: 'medic', text });
}

/** Where they are hurt the most (see `HIT_PARTS`); the chest, for anybody whose wounds aren't kept. */
function worst(world: World, id: string): number {
  const w = suspectOf(world, id)?.wounds ?? [];
  const most = Math.max(0, ...w);
  return most > 0 ? w.indexOf(most) : 1;
}

/** Things a step does to the world. Anything else in `starts` or `ends` is only remembered. */
const EFFECTS: Record<string, (world: World, e: EmsCall, m: Medic, id: string) => void> = {
  kit: (world, e, m, id) => {
    const at = bagSpot(world, m, id);
    e.kit = { x: at.x, z: at.z, yaw: m.yaw };
    delete m.bag;
  },
  gurney: (_world, e) => (e.grip = false),
  pads: (_world, e) => e.kit && (e.kit.defib = true),
  charged: (_world, e, _m, id) => (e.on = { ...e.on, id, pads: true }),
  bandage: (world, e, _m, id) => (e.on = { ...e.on, id, bandage: worst(world, id) }),
  mask: (_world, e, _m, id) => (e.on = { ...e.on, id, mask: true }),
  cover: (_world, e, _m, id) => e.covered.push(id),
  three: (world, _e, _m, id) => countDown(world, id, 3),
  two: (world, _e, _m, id) => countDown(world, id, 2),
  clear: (world, _e, _m, id) => countDown(world, id, 1),
  shock: (world, e, _m, id) => shockPatient(world, e, id),
  narcan: (world, _e, _m, id) => {
    const d = suspectOf(world, id);
    if (d && d.reviveAt <= 0) d.reviveAt = world.t + 3;
  },
  steady: (world, _e, _m, id) => {
    const c = civOf(world, id);
    if (c && c.state !== 'gone') c.stagger = 0;
  },
  onFeet: (world, _e, _m, id) => {
    const o = officerOf(world, id);
    if (o?.down) revive(world, o);
  },
};

function happen(world: World, e: EmsCall, m: Medic, what: string | undefined): void {
  if (!what) return;
  if (e.patient) EFFECTS[what]?.(world, e, m, e.patient);
  if (!e.done.includes(what)) e.done.push(what);
}

/** What the crew makes of them. */
export function assess(world: World, id: string): EmsOutcome {
  if (deadNow(world, id)) return 'dead';
  if (officerOf(world, id)) return 'release';
  const c = civOf(world, id);
  if (c) return c.state === 'down' ? 'transport' : 'release';
  const d = suspectOf(world, id);
  if (!d) return 'transport';
  if (d.state === 'in_car') return d.slump === 'overdose' ? 'narcan' : 'fine';
  const hurt =
    d.wounded ||
    d.hp < 100 ||
    d.slump === 'overdose' ||
    (id === 'driver' && !!world.incident.roles.driver.startsDown);
  return hurt ? 'transport' : 'fine';
}

/** Bleeding (rather than ill). */
function bleeding(world: World, id: string): boolean {
  const d = suspectOf(world, id);
  return d ? d.wounded || d.hp < 100 : true;
}

/** Nobody does CPR on that: hit in the head, or not the first body they have been to. */
function beyondHelp(world: World, e: EmsCall, id: string): boolean {
  if (e.seen.length) return true;
  const d = suspectOf(world, id);
  if (d) return (d.wounds[0] ?? 0) > 0;
  return world.events.some((x) => x.type === 'civilianHit' && x.id === id && x.zone === 'head');
}

const OFFICER = [
  "Officer down! I've got you. Stay with me. You're not dying on my shift, I get off at six.",
  "Okay, officer, that's a scratch. A big one. Up you get.",
];

/** Both lists for this patient. */
export function carePlan(world: World, e: EmsCall, id: string, outcome: EmsOutcome): [Step[], Step[]] {
  const says = aboutPerson(world.rng.pick(TREAT[outcome]), sexOf(world, id));
  if (officerOf(world, id))
    return [
      [
        { go: 'treat', act: 'check', s: 1.2, starts: 'kit', say: world.rng.pick(OFFICER) },
        { act: 'press', s: 1.8 },
        { act: 'wrap', s: 2, ends: 'onFeet' },
      ],
      [{ go: 'legs', act: 'legs', s: 0.5, until: 'treated' }],
    ];
  if (outcome === 'transport') {
    const wound = bleeding(world, id);
    return [
      [
        { go: 'treat', act: 'check', s: 1.4, starts: 'kit', say: says },
        ...(wound
          ? ([
              { act: 'press', s: 1.8 },
              { act: 'wrap', s: 2.1, ends: 'bandage' },
            ] as Step[])
          : ([{ act: 'comfort', s: 1.4 }] as Step[])),
        { go: 'head', act: 'mask', s: 1.4, ends: 'mask' },
      ],
      [
        { go: 'push', act: 'lower', s: 1, ends: 'gurney' },
        { go: 'legs', act: 'legs', s: 1, until: 'treated' },
      ],
    ];
  }
  if (outcome === 'dead') {
    if (beyondHelp(world, e, id))
      return [
        [{ go: 'treat', act: 'check', s: 2, starts: 'kit', say: says, ends: 'called' }],
        [
          { go: 'head', act: 'comfort', s: 0.4, until: 'called' },
          { act: 'sheet', s: 1.7, ends: 'cover' },
        ],
      ];
    return [
      [
        { go: 'chest', act: 'check', s: 1.4, starts: 'kit', say: 'Not breathing. Starting compressions.' },
        { act: 'cpr', s: 3.4, until: 'charged' },
        { act: 'pads', s: SHOCK.beat, starts: 'three' },
        { act: 'pads', s: SHOCK.beat, starts: 'two' },
        { act: 'clear', s: 0.95, starts: 'clear' },
        { act: 'clear', s: 1.1, starts: 'shock' },
        { act: 'cpr', s: 3.2 },
        { act: 'check', s: 1.8, say: says, ends: 'called' },
      ],
      [
        { go: 'head', act: 'pads', s: 1.8, starts: 'pads', ends: 'charged' },
        // Hands off with everybody else; now and then he has not been listening.
        ...((dozes(world, e)
          ? [{ act: 'mask', s: 0.1, until: 'shock' }]
          : [
              { act: 'mask', s: 0.1, until: 'two' },
              { act: 'clear', s: 0.4, until: 'shock' },
            ]) as Step[]),
        { act: 'mask', s: 0.5, until: 'called' },
        { act: 'sheet', s: 1.7, ends: 'cover' },
      ],
    ];
  }
  // No stretcher needed: the clipboard is.
  const partner: Step[] = [{ go: 'by', act: 'notes', s: 0.5, until: 'treated' }];
  if (outcome === 'narcan')
    return [
      [
        { go: 'treat', act: 'pulse', s: 1, say: says },
        { act: 'narcan', s: 1.3, starts: 'narcan' },
        { act: 'bag', s: 2.6 },
        { act: 'light', s: 1.2 },
      ],
      partner,
    ];
  const down = lying(world, id);
  if (outcome === 'release')
    return [
      [
        { go: 'treat', act: down ? 'check' : 'light', s: 1.7, say: says },
        { act: down ? 'wrap' : 'dab', s: 2.2, ends: 'steady' },
        { act: down ? 'comfort' : 'pulse', s: 1.4 },
      ],
      partner,
    ];
  return [
    [
      { go: 'treat', act: down ? 'check' : 'light', s: 1.8, say: says },
      { act: down ? 'check' : 'pulse', s: 1.6 },
      { act: 'shrug', s: 1.4 },
    ],
    partner,
  ];
}

/** A wait that never ends isn't one: the other one is stuck behind something. */
const PATIENCE = 22;

/** One tick of a medic's list. True once there is nothing left on it. */
export function work(world: World, e: EmsCall, m: Medic): boolean {
  const step = m.todo[0];
  if (!step) return true;
  if (!m.busy) {
    // Hands free for this: the stretcher stays where it is.
    if (e.grip && m === e.medics[1] && step.go !== 'push') e.grip = false;
    if (step.go && e.plan) {
      const { to, face } = spotAt(world, e.plannedAt ?? patientPos(world, e.patient), e.plan, step.go);
      if (!goTo(world, m, to, face)) return false;
      // Turned to it, too: nobody kneels down sideways.
      if (Math.abs(Math.sin((m.yaw - face) / 2)) > 0.12) return false;
    }
    m.busy = true;
    m.act = step.act;
    m.since = world.t;
    if (step.say) medicSay(world, step.say);
    if (step.act === 'notes') judgeParking(world);
    happen(world, e, m, step.starts);
  }
  doing(world, m, step.act);
  const been = world.t - m.since;
  if (step.act === 'lower' && e.grip) {
    const k = ease(been / step.s);
    e.gurney.deck = DECK_HIGH + (DECK_LOW - DECK_HIGH) * k;
  }
  if (been < step.s) return false;
  if (step.until && !e.done.includes(step.until) && been < PATIENCE) return false;
  happen(world, e, m, step.ends);
  m.todo.shift();
  m.busy = false;
  return !m.todo.length;
}

/** Off with the gurney again: to its handles, and hold of them. */
export function takeGurney(world: World, e: EmsCall, b: Medic): boolean {
  if (e.grip) return true;
  const g = e.gurney;
  if (!goTo(world, b, ahead(g.pos, g.yaw, -cotReach(g.tilt)), g.yaw, 8)) return false;
  if (Math.abs(Math.sin((b.yaw - g.yaw) / 2)) > 0.1) return false;
  // If something kept them from the handles, the gurney comes to them.
  if (dist2d(b.pos, ahead(g.pos, g.yaw, -cotReach(g.tilt))) > 0.3) b.yaw = g.yaw;
  e.grip = true;
  return true;
}
