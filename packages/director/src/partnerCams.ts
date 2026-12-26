import type { Level, SimEvent, Vec3 } from '@ci/shared';
import { clearAt, fpvOf, fpvPilot, walkerIndex, type Frame, type Recording } from '@ci/sim';
import { weight } from './clip';
import { HIPS } from './limpBodies';

/**
 * Partner cameras (video plan, step V5; Eric, Dec 26: "switch to the officer with the best bodycam
 * perspective"). On a co-op call the replay, the saved clips and the shift's best moments go to whoever
 * has the best picture of what is happening: it is in front of their camera, nothing is in the way, and it
 * is neither a dot nor a shirt. Nobody's own camera wins by default, except when nothing is going on.
 * A solo call has no cuts, so its video is exactly what it was.
 */

/** A stretch of footage shown from officer `cam`'s bodycam. Outside every cut: the viewer's own. */
export type CamCut = { from: number; to: number; cam: number };

/** The cameras are compared this often (s). */
const STEP_S = 0.25;
/** An action is on show from this long before it to this long after it, a big one longer (they are still falling). */
const LEAD_S = 2;
const TAIL_S = 3;
const BIG_TAIL_S = 4;
/** What a cut costs, in seconds of a perfect picture: a slightly better view is not worth one. */
const CUT_COST = 0.6;
/** The viewer's own camera is worth this much extra a second: little while something happens, more when nothing does. */
const OWN = 0.04;
const OWN_IDLE = 0.5;
/** No shot from a partner is shorter than this. */
const MIN_S = 2;

type OfficerFrame = Frame['officer'];
const officersOf = (f: Frame): OfficerFrame[] => [f.officer, ...(f.others ?? [])];

function frameNear(frames: readonly Frame[], t: number): Frame | undefined {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (frames[m]!.t <= t) lo = m;
    else hi = m - 1;
  }
  return frames[lo];
}

/** The camera looks along (-sin yaw, -cos yaw) and up by `pitch`; past these two it is out of the picture. */
const SIDE = 0.55;
const TALL = 0.62;

/**
 * How good officer `o`'s bodycam view of the point is, 0 to 1: looking at it, from a few metres
 * away. Nothing for a camera lying on the ground or pointed the other way. With a height (`y`), looking
 * over or under it counts as not looking.
 */
export function viewScore(
  o: Pick<OfficerFrame, 'pos' | 'yaw' | 'pitch' | 'lying' | 'alive'>,
  at: { x: number; y?: number; z: number },
): number {
  if (o.lying || o.alive === false) return 0;
  const dx = at.x - o.pos.x;
  const dz = at.z - o.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.6) return 0.3;
  const facing = (dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw)) / d;
  if (facing < SIDE) return 0;
  if (at.y !== undefined && Math.abs(Math.atan2(at.y - o.pos.y - EYE, d) - o.pitch) > TALL) return 0;
  // Best from 2 to 8 metres; too close fills the frame with a shirt, too far shows a dot.
  const range = d < 2 ? d / 2 : d <= 8 ? 1 : Math.max(0, 1 - (d - 8) / 14);
  return facing * range;
}
const EYE = 1.35;

/** Where somebody is in a recorded moment, chest high (where they lie, when they are down). */
function whereIs(rec: Pick<Recording, 'civilians'>, f: Frame, id: string): Vec3 | undefined {
  const n = Number(id.split(':')[1]);
  const who:
    { pos: Vec3; body?: readonly number[] | undefined; ragdoll?: readonly number[] | null } | undefined =
    id === 'driver'
      ? f.driver
      : /^extra\d+$/.test(id)
        ? f.extras?.[Number(id.slice(5)) - 1]
        : id.startsWith('officer:')
          ? officersOf(f)[n]
          : id.startsWith('medic:')
            ? f.ems?.medics.find((m, i) => (m.i ?? i) === n)
            : walkerIndex(id) >= 0
              ? f.walkers?.[walkerIndex(id)]
              : f.civilians?.[(rec.civilians ?? []).findIndex((c) => c.id === id)];
  if (!who) return undefined;
  const b = who.body ?? who.ragdoll;
  return b ? { x: b[HIPS]!, y: b[HIPS + 1]!, z: b[HIPS + 2]! } : { ...who.pos, y: who.pos.y + 1 };
}

/** What there is to look at in an event: a person, or a spot. Nothing for one there is nothing to see of. */
function subjectOf(e: SimEvent): string | Vec3 | undefined {
  const suspect = e.si ? `extra${e.si}` : 'driver';
  switch (e.type) {
    case 'shot':
      if (e.hit?.kind === 'civilian') return e.hit.id;
      return e.critter ? (e.hit?.kind === 'world' ? e.hit.p : undefined) : suspect;
    case 'taser':
    case 'beanbag':
      return e.critter ? e.b : suspect;
    case 'speak':
      // The officer's own words need no picture of anybody.
      return e.who === 'driver'
        ? suspect
        : e.who === 'civilian'
          ? e.civ
          : e.who === 'medic'
            ? 'medic:0'
            : undefined;
    case 'punch':
      return e.phase !== 'land' || !e.hit
        ? undefined
        : e.by === 'driver'
          ? (e.from ?? suspect)
          : (e.target ?? suspect);
    case 'officerFell':
    case 'officerUp':
    case 'officerHit':
    case 'officerDown':
      return `officer:${e.oi ?? 0}`;
    case 'splat':
      return `officer:${e.oi ?? 0}`;
    case 'wiped':
      return `officer:${e.who}`;
    case 'trip':
      return e.phase === 'hit' ? `officer:${e.oi}` : undefined;
    case 'civilianHit':
    case 'brawlHit':
    case 'intervene':
    case 'pulled':
      return e.id;
    case 'carHit':
    case 'carThump':
      return e.who;
    case 'emsBoom':
    case 'swarmBoom':
      return e.at;
    case 'carCrash':
      return e.at;
    case 'crash':
    case 'rammed':
      return e.pos;
    case 'extinguisher':
      return e.phase === 'puff' ? e.b : undefined;
    case 'heave':
      return suspect;
    case 'critterHit':
    case 'k9Hit':
      return e.p;
    case 'spray':
    case 'tased':
    case 'takedown':
    case 'cuffed':
    case 'down':
    case 'fall':
    case 'getUp':
    case 'reveal':
    case 'reach':
    case 'flee':
    case 'escaped':
    case 'grab':
    case 'stab':
    case 'caught':
    case 'revived':
      return suspect;
    default:
      return undefined;
  }
}
/** What the clips do not rate, but a camera has to be on. The rest is worth what it is worth to a clip. */
const WORTH: Partial<Record<SimEvent['type'], number>> = {
  officerFell: 9,
  officerUp: 5,
  tased: 6,
  fall: 6,
  carThump: 8,
  crash: 8,
  rammed: 7,
  trip: 7,
  grab: 6,
  punch: 5,
  pulled: 4,
  intervene: 4,
  k9Hit: 5,
  getUp: 3,
  critterHit: 3,
  swarmBoom: 3,
  extinguisher: 3,
  heave: 4,
  speak: 2.5,
};
/** Better seen by the one who does it, and better seen by somebody else (theirs is full of a shirt). */
const DOER: readonly SimEvent['type'][] = ['shot', 'taser', 'beanbag', 'spray', 'reveal', 'reach', 'flee'];
const WATCHER: readonly SimEvent['type'][] = ['takedown', 'cuffed', 'pulled', 'punch', 'grab'];
const NUDGE = 0.2;

type Moment = { e: SimEvent; from: number; to: number; worth: number; on: string | Vec3 };
function momentsOf(events: readonly SimEvent[]): Moment[] {
  return events.flatMap((e): Moment[] => {
    const on = subjectOf(e);
    const w = WORTH[e.type] ?? weight(e);
    if (on === undefined || w <= 0) return [];
    if (e.type === 'speak') return [{ e, on, from: e.t - 0.5, to: e.t + (e.dur ?? 2.2) + 0.4, worth: w / 8 }];
    return [
      { e, on, from: e.t - LEAD_S, to: e.t + (w >= 7 ? BIG_TAIL_S : TAIL_S), worth: Math.min(1, w / 8) },
    ];
  });
}

/** How well each officer's camera shows a moment, 0 to 1 (a little more with a nudge). */
function scoresFor(
  rec: Pick<Recording, 'civilians'>,
  f: Frame,
  m: Moment,
  level: Level | undefined,
): number[] {
  const all = officersOf(f);
  const at = typeof m.on === 'string' ? whereIs(rec, f, m.on) : m.on;
  if (!at) return all.map(() => 0);
  return all.map((o, i) => {
    if (m.on === `officer:${i}`) return 0;
    // With the goggles on, their footage is their drone's.
    const drone = f.fpv && f.fpv.phase !== 'open' && fpvPilot(f.fpv, i) ? fpvOf(f.fpv, i) : undefined;
    let s = drone
      ? viewScore(
          { pos: { ...drone.pos, y: drone.pos.y - EYE }, yaw: drone.yaw, pitch: drone.pitch, alive: true },
          at,
        )
      : viewScore(o, at);
    if (s <= 0) return 0;
    const eye = drone
      ? drone.pos
      : { ...o.pos, y: o.pos.y + (o.seated ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : EYE) };
    const d = Math.hypot(at.x - eye.x, at.z - eye.z);
    if (level && d > 0.6) {
      // Up to just in front of them: what they lie on or lean against does not hide them.
      const k = 1 - Math.min(0.5, 0.35 / d);
      const to = {
        x: eye.x + (at.x - eye.x) * k,
        y: eye.y + (at.y - eye.y) * k,
        z: eye.z + (at.z - eye.z) * k,
      };
      if (!clearAt(level, f, eye, to) && !clearAt(level, f, eye, { ...to, y: to.y + 0.35 })) return 0;
    }
    // A partner's back in the middle of the picture.
    const blocked = all.some((b, j) => {
      if (j === i || b.lying || m.on === `officer:${j}` || d < 0.6) return false;
      const along = ((b.pos.x - eye.x) * (at.x - eye.x) + (b.pos.z - eye.z) * (at.z - eye.z)) / d;
      if (along < 0.2 || along > d - 0.5) return false;
      const k = along / d;
      return Math.hypot(b.pos.x - eye.x - (at.x - eye.x) * k, b.pos.z - eye.z - (at.z - eye.z) * k) < 0.35;
    });
    if (blocked) s *= 0.4;
    const doer = i === (m.e.oi ?? 0);
    if (doer && DOER.includes(m.e.type) && !('by' in m.e && m.e.by === 'driver')) s += NUDGE;
    if (!doer && WATCHER.includes(m.e.type)) s += NUDGE;
    return s;
  });
}

/**
 * Whose camera to show when, for each officer's own video: `[viewer][cut]`, in time order. Every quarter of
 * a second the cameras are scored on the biggest thing going on that somebody can see; the cuts are then
 * the line through those scores that shows the most for the fewest cuts.
 */
export function partnerCuts(
  rec: Pick<Recording, 'events' | 'frames' | 'officers' | 'duration'> & Pick<Partial<Recording>, 'civilians'>,
  level?: Level,
): CamCut[][] {
  const n = rec.officers?.length ?? 1;
  if (n < 2 || !rec.frames.length) return [];
  const moments = momentsOf(rec.events).sort((a, b) => a.from - b.from);
  const steps = Math.ceil(rec.duration / STEP_S);
  const table: (number[] | null)[] = [];
  let next = 0;
  let on: Moment[] = [];
  for (let k = 0; k < steps; k++) {
    const t = (k + 0.5) * STEP_S;
    while (next < moments.length && moments[next]!.from <= t) on.push(moments[next++]!);
    on = on.filter((m) => m.to > t);
    const f = on.length ? frameNear(rec.frames, t) : undefined;
    const now = (m: Moment) => m.worth * (1 - 0.4 * (Math.abs(t - m.e.t) / (m.to - m.from)));
    let row: number[] | null = null;
    // Two or three things at once at most: the biggest one that anybody's camera has.
    for (const m of f ? [...on].sort((a, b) => now(b) - now(a)).slice(0, 3) : []) {
      const s = scoresFor(rec as Recording, f!, m, level);
      if (!s.some((x) => x > 0)) continue;
      row = Array.from({ length: n }, (_, i) => (s[i] ?? 0) * now(m));
      break;
    }
    table.push(row);
  }
  return Array.from({ length: n }, (_, own) => cutsFor(table, n, own, rec.duration));
}

function cutsFor(table: readonly (number[] | null)[], n: number, own: number, duration: number): CamCut[] {
  // The best total up to here ending on each camera, and which camera came before.
  let total = Array.from({ length: n }, (_, i) => (i === own ? 0 : -CUT_COST));
  const came: number[][] = [];
  for (const row of table) {
    let top = 0;
    total.forEach((x, i) => {
      if (x > total[top]!) top = i;
    });
    const before = total.map((x, i) => (total[top]! - CUT_COST > x ? top : i));
    total = before.map(
      (b, i) =>
        total[b]! -
        (b === i ? 0 : CUT_COST) +
        ((row?.[i] ?? 0) + (i === own ? (row ? OWN : OWN_IDLE) : 0)) * STEP_S,
    );
    came.push(before);
  }
  let cam = own;
  total.forEach((x, i) => {
    if (x > total[cam]!) cam = i;
  });
  const cams: number[] = [];
  for (let k = table.length - 1; k >= 0; k--) {
    cams[k] = cam;
    cam = came[k]![cam]!;
  }
  const out: CamCut[] = [];
  for (let k = 0; k < cams.length;) {
    let j = k;
    while (j < cams.length && cams[j] === cams[k]) j++;
    const cut = { from: k * STEP_S, to: Math.min(duration, j * STEP_S), cam: cams[k]! };
    const last = out.at(-1);
    // Too short to read: the picture stays where it was.
    if (last && cut.to - cut.from < MIN_S) last.to = cut.to;
    else if (last?.cam === cut.cam) last.to = cut.to;
    else out.push(cut);
    k = j;
  }
  return out.filter((c) => c.cam !== own && c.to - c.from >= MIN_S);
}

/** Whose bodycam shows `t` in the video of the viewer whose own officer is `own`. */
export const camAt = (cuts: readonly (readonly CamCut[])[] | undefined, t: number, own: number): number =>
  cuts?.[own]?.find((c) => t >= c.from && t < c.to)?.cam ?? own;
