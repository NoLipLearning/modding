import { dist2d, type Vec3 } from '@ci/shared';
import { lyingAbout } from './cotPath';
import { ahead, clearance, RADIUS, sideStep, standable, type Medic } from './emsCrew';
import { civOf, lying, patientPos, suspectOf, headDir } from './emsPatient';
import { walkable } from './nav';
import { forwardKinematics } from './skeleton';
import type { World } from './types';

/**
 * Room beside somebody on the floor: where a medic kneels, where the bag goes, and the way round them. In a
 * small flat the medic came to kneel on the old man's head, with the bag in his side and their face in the
 * officer's (Eric's report 587).
 */

/** How far from the middle of them a medic kneels (m). */
const KNEEL = 0.62;
/** What a medic on their knees and an officer looking on need between them (m). */
const APART = 0.75;

const free = (world: World, p: Vec3): boolean =>
  standable(world, p) && world.cars.every((c) => clearance(c, p) > 0.1);
/** No officer on their feet right there. */
export const nobodyAt = (world: World, p: Vec3): boolean =>
  world.officers.every((o) => o.away || o.down || dist2d(o.pos, p) > APART);

/** Level with the chest first, then the belly, the shoulder and the thigh; past the head; past the feet. */
const ALONG = [0.3, 0.05, 0.5, -0.25, -0.5];
export function kneelBeside(world: World, p: Vec3, head: number, from: number): { at: Vec3; face: number } {
  const near = head + (Math.sin(from - head) >= 0 ? 1 : -1) * (Math.PI / 2);
  const sides = [near, near + Math.PI].flatMap((side) =>
    ALONG.map((d) => ({ at: ahead(ahead(p, side, KNEEL), head, d), face: side + Math.PI })),
  );
  const ends = [
    { at: ahead(p, head, 1.38), face: head + Math.PI },
    { at: ahead(p, head, -1.3), face: head },
  ];
  const all = [...sides, ...ends].filter((s) => free(world, s.at));
  return all.find((s) => nobodyAt(world, s.at)) ?? all[0] ?? sides[0]!;
}

/** Above the head, or, with an officer there, at one shoulder. */
export function atHead(world: World, p: Vec3, head: number, treat: Vec3): { to: Vec3; face: number } {
  const above = { to: ahead(p, head, 1.38), face: head + Math.PI };
  if (nobodyAt(world, above.to) && free(world, above.to)) return above;
  const side = (x: number) => sideStep(ahead(p, head, 0.5), head, x);
  const spots = [side(KNEEL), side(-KNEEL)].sort((a, b) => dist2d(a, treat) - dist2d(b, treat));
  const to = spots.find((q) => free(world, q) && nobodyAt(world, q));
  return to
    ? { to, face: Math.atan2(p.x + Math.sin(head) * 0.7 - to.x, p.z + Math.cos(head) * 0.7 - to.z) }
    : above;
}

/** Points all over somebody lying down, their arms included. */
function bodyPoints(world: World, id: string): { x: number; z: number }[] {
  const rd = suspectOf(world, id)?.ragdoll ?? world.bodies?.[id]?.rd;
  if (rd)
    return Array.from({ length: rd.pos.length / 3 }, (_, i) => ({
      x: rd.pos[i * 3]!,
      z: rd.pos[i * 3 + 2]!,
    }));
  const who = suspectOf(world, id) ?? civOf(world, id);
  if (!who) return lyingAbout(world);
  const s = forwardKinematics(who.pose, who.pos, who.yaw);
  const [hips, neck] = [s.hips.p, s.neck.p];
  // The rig stops at the neck: the head is a hand and a half further on.
  const top = { x: neck.x + (neck.x - hips.x) * 0.55, z: neck.z + (neck.z - hips.z) * 0.55 };
  const lines = [
    [hips, neck],
    [neck, top],
    [s.shoulderL.p, s.elbowL.p],
    [s.elbowL.p, s.handL.p],
    [s.shoulderR.p, s.elbowR.p],
    [s.elbowR.p, s.handR.p],
    [s.hipL.p, s.kneeL.p],
    [s.kneeL.p, s.footL.p],
    [s.hipR.p, s.kneeR.p],
    [s.kneeR.p, s.footR.p],
  ];
  return lines.flatMap(([a, b]) =>
    [0, 0.5, 1].map((k) => ({ x: a!.x + (b!.x - a!.x) * k, z: a!.z + (b!.z - a!.z) * k })),
  );
}

/** Where the open bag goes: within the medic's reach, on bare floor. */
export function bagSpot(world: World, m: Medic, id: string): Vec3 {
  const them = bodyPoints(world, id);
  const room = (q: Vec3) =>
    Math.min(
      ...them.map((b) => Math.hypot(b.x - q.x, b.z - q.z) - 0.42),
      ...world.officers.map((o) => (o.away ? 9 : dist2d(o.pos, q) - 0.4)),
      standable(world, q) ? 9 : -0.2,
    );
  const at = (x: number, z: number) => sideStep(ahead(m.pos, m.yaw, z), m.yaw, x);
  const spots = [at(0.55, -0.1), at(-0.55, -0.1), at(0.6, -0.4), at(-0.6, -0.4), at(0.25, -0.7), at(-0.25, -0.7), at(0, -0.85)]; // prettier-ignore
  return spots.find((q) => room(q) >= 0) ?? spots.reduce((a, b) => (room(b) > room(a) ? b : a));
}

/** Everybody on the ground: points along the middle of them, and the corners to go round them by. */
function lengths(world: World): { pts: Vec3[]; round: Vec3[] }[] {
  const ids = [
    ...[world.driver, ...world.extras].map((_, i) => (i ? `extra${i}` : 'driver')),
    ...world.civilians.map((c) => c.id),
  ];
  return ids.flatMap((id) => {
    const away = world.ems?.taken?.includes(id) || (world.ems?.held && world.ems.patient === id);
    if (away || !lying(world, id)) return [];
    const p = patientPos(world, id);
    const head = headDir(world, id);
    const pts = [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75].map((d) => ahead(p, head, d));
    const round = [1.2, 0.3, -0.4, -1.2].flatMap((d) =>
      [KNEEL, -KNEEL].map((x) => sideStep(ahead(p, head, d), head, x)),
    );
    return [{ pts, round }];
  });
}
const offLine = (p: Vec3, a: Vec3, b: Vec3): number => {
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
};
/** The same way, but round whoever lies across it, if there is room to. */
export function roundPeople(world: World, from: Vec3, way: Vec3[]): Vec3[] {
  let path = [from, ...way];
  for (const { pts, round } of lengths(world)) {
    const over = (a: Vec3, b: Vec3) => pts.some((p) => offLine(p, a, b) < RADIUS);
    const first = path.findIndex((b, i) => i > 0 && over(path[i - 1]!, b));
    if (first < 0) continue;
    // From the last corner clear of them to the first one clear of them again.
    let i = first - 1;
    while (i > 0 && over(path[i]!, path[i]!)) i--;
    let j = path.length - 1;
    while (j > first && !over(path[j - 1]!, path[j]!)) j--;
    while (j < path.length - 1 && over(path[j]!, path[j]!)) j++;
    const via = corners(world, path[i]!, path[j]!, round, over);
    if (via) path = [...path.slice(0, i + 1), ...via, ...path.slice(j)];
  }
  return path.slice(1);
}
/** The shortest way from `a` to `b` by some of these corners. */
function corners(
  world: World,
  a: Vec3,
  b: Vec3,
  round: readonly Vec3[],
  over: (a: Vec3, b: Vec3) => boolean,
): Vec3[] | null {
  const nodes = [a, ...round.filter((q) => standable(world, q)), b];
  // An officer stood in the only gap: it is a step over their legs, then.
  const inWay = (p: Vec3, q: Vec3) => world.officers.some((o) => !o.away && offLine(o.pos, p, q) < 0.5);
  const cost = nodes.map((_, i) => (i ? Infinity : 0));
  const by = nodes.map(() => -1);
  const left = new Set(nodes.keys());
  while (left.size) {
    const i = [...left].reduce((x, y) => (cost[y]! < cost[x]! ? y : x));
    left.delete(i);
    if (cost[i] === Infinity) return null;
    if (i === nodes.length - 1) break;
    for (const k of left) {
      const [p, q] = [nodes[i]!, nodes[k]!];
      const c = cost[i]! + dist2d(p, q);
      if (c >= cost[k]! || over(p, q) || inWay(p, q) || !walkable(world.level, p, q)) continue;
      cost[k] = c;
      by[k] = i;
    }
  }
  const out: Vec3[] = [];
  for (let k = by.at(-1)!; k > 0; k = by[k]!) out.unshift({ ...nodes[k]! });
  return out;
}
