import { carOnGround, trafficPlate, type Box, type Vec3 } from '@ci/shared';
import { CAR_ROOF } from './ragdoll/carSolid';
import { STOP_CAR } from './points';
import type { Vehicle, World } from './types';

/**
 * Cars as a round meets them (Dec 24: nobody in a car could be shot, every round stopped at a box). The body
 * is metal and stops it; the windows are the ones the client draws (`client/test/carGlass.test.ts` compares
 * them), and a round goes through: the first one brings that window down.
 *
 * Only things that are fired use this. Sight, walking and driving still meet the plain boxes.
 *
 * What a window does, for everybody alike:
 * - rounds and pellets shatter it and carry on;
 * - a beanbag shatters it and is spent on it: the next one goes in;
 * - taser darts and pepper spray stop at the glass; through a broken or wound-down window they get in.
 */

export type BodyType = 'sedan' | 'pickup' | 'hatch' | 'patrolSuv' | 'workTruck' | 'ambulance';
export const PANES = ['front', 'back', 'driver', 'passenger', 'rearLeft', 'rearRight'] as const;
export type PaneName = (typeof PANES)[number];
/** A window from the side: its corners [ahead of the middle, height]. */
type Side = readonly (readonly [z: number, y: number])[];
type End = { lo: readonly [z: number, y: number]; hi: readonly [z: number, y: number] };

export type Glazing = {
  /** The side of the car, nose to tail over the top; the two sloped windows are stretches of it. */
  line: readonly (readonly [number, number])[];
  /** Half its width below the windows. */
  low: number;
  /** Where the sides start to lean in, where they stop, and half the width of the cabin at each. */
  sill: readonly [y: number, x: number];
  eave: readonly [y: number, x: number];
  front: End;
  back?: End;
  door: Side;
  rear?: Side;
};

type P2 = readonly [number, number];
const car = (roof: number, fb: number, ft: number, rb: number, rt: number, tail: readonly P2[]): Glazing => {
  const gy = roof - 0.05;
  return {
    line: [
      [2.33, 0.2], [2.36, 0.62], [2.3, 0.84], [2.05, 0.91], [1.6, 0.95], [fb, 0.97], [ft, gy],
      [ft - 0.02, roof], [rt + 0.02, roof], [rt, gy], [rb, 0.97], ...tail, [-2.33, 0.2],
    ], // prettier-ignore
    low: 0.92,
    sill: [0.97, 0.8],
    eave: [gy, 0.71],
    front: { lo: [fb, 0.97], hi: [ft, gy] },
    back: { lo: [rb, 0.97], hi: [rt, gy] },
    door: [[fb, 0.97], [ft, gy], [-0.3, gy], [-0.3, 0.97]], // prettier-ignore
    rear: [[-0.3, 0.97], [-0.3, gy], [rt, gy], [rb, 0.97]], // prettier-ignore
  };
};

export const GLAZING: Record<BodyType, Glazing> = {
  sedan: car(CAR_ROOF, 0.95, 0.7, -1.62, -1.28, [[-2.05, 0.98], [-2.3, 0.93], [-2.36, 0.7]]), // prettier-ignore
  hatch: car(CAR_ROOF, 0.95, 0.7, -2.08, -1.88, [[-2.2, 0.96], [-2.36, 0.74]]), // prettier-ignore
  pickup: car(CAR_ROOF, 0.95, 0.72, -1.5, -1.45, [[-1.53, 0.86], [-2.3, 0.86], [-2.3, 1.24], [-2.36, 1.24]]), // prettier-ignore
  patrolSuv: {
    line: [
      [2.36, 0.2], [2.4, 0.56], [2.37, 0.82], [2.14, 1.01], [1.4, 1.03], [0.6, 1.7], [0.3, 1.81],
      [-1.4, 1.82], [-2.12, 1.77], [-2.12, 1.71], [-2.27, 0.96], [-2.36, 0.9], [-2.38, 0.5], [-2.36, 0.2],
    ], // prettier-ignore
    low: 0.92,
    sill: [0.96, 0.84],
    eave: [1.77, 0.73],
    front: { lo: [1.4, 1.03], hi: [0.6, 1.7] },
    back: { lo: [-2.27, 0.96], hi: [-2.12, 1.71] },
    door: [[0.95, 0.97], [0.62, 1.77], [-0.3, 1.77], [-0.3, 0.97]], // prettier-ignore
    rear: [[-0.36, 0.96], [-0.36, 1.69], [-1.29, 1.69], [-1.29, 0.96]], // prettier-ignore
  },
  workTruck: {
    line: [
      [2.9, 0.3], [2.9, 1], [2.84, 1.12], [2.6, 1.2], [1.6, 1.24], [1.21, 1.17], [0.66, 1.9], [0.62, 1.95],
      [-1.18, 1.95], [-1.2, 1.85], [-1.29, 1.16], [-1.33, 1.03], [-2.95, 1.03], [-2.95, 0.3],
    ], // prettier-ignore
    low: 0.99,
    sill: [1.12, 0.945],
    eave: [1.84, 0.8],
    front: { lo: [1.21, 1.17], hi: [0.66, 1.9] },
    back: { lo: [-1.29, 1.16], hi: [-1.2, 1.85] },
    door: [[1.02, 1.12], [0.6, 1.82], [-0.23, 1.82], [-0.23, 1.12]], // prettier-ignore
    rear: [[-0.34, 1.12], [-0.34, 1.84], [-1.1, 1.84], [-1.18, 1.12]], // prettier-ignore
  },
  ambulance: {
    line: [
      [2.9, 0.4], [2.9, 1.02], [2.7, 1.22], [2.09, 1.39], [2.062, 1.43], [1.662, 2], [1.55, 2.14],
      [0.55, 2.14], [0.55, 2.56], [-2.9, 2.56], [-2.9, 0.4],
    ], // prettier-ignore
    low: 1,
    sill: [1.36, 0.95],
    eave: [1.98, 0.95],
    front: { lo: [2.062, 1.43], hi: [1.662, 2] },
    door: [[1.39, 1.36], [1.39, 1.98], [0.78, 1.98], [0.78, 1.36]], // prettier-ignore
  },
};

/** The same number for the same words, always. */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const CIVILIAN = ['sedan', 'pickup', 'hatch'] as const;
/** The body type of a civilian car: a fair mix, so sedans (the patrol car's shape) are only a third. */
export const carTypeFor = (plate: string, color: number): (typeof CIVILIAN)[number] =>
  CIVILIAN[hash(`${plate}/${color}`) % 3]!;

type Drawn = { color?: number; police?: boolean; plate?: string; was?: string; type?: string };
/** The body a placed car is drawn with. */
export function bodyTypeOf(p: Drawn): BodyType {
  if (p.police) return p.type === 'patrolSuv' ? 'patrolSuv' : 'sedan';
  if (p.type && p.type !== 'patrolSuv') return p.type as BodyType;
  return carTypeFor(p.was ?? p.plate ?? 'HC-0000', p.color!);
}
/** The paint of a car in traffic that has none of its own. */
const GREY = 0x6e7378;

type Place = Pick<World, 'level' | 'cars' | 'glass'>;
type Target = {
  /** What its broken windows are filed under: the car's id, or where a parked one stands. */
  key: string;
  shape: Glazing;
  pos: Vec3;
  yaw: number;
  nose: number;
  left: number;
  vehicle?: Vehicle;
};

/** A parked car that is part of the place has no name: it goes by where it stands. */
export const parkedKey = (p: { x: number; z: number }): string => `at:${p.x.toFixed(1)},${p.z.toFixed(1)}`;

/** Which of the place's boxes. */
type Boxes = { has(i: number): boolean };
type Body = { i: number; x: number; z: number };
type Prop = World['level']['props'][number];
/** What stays the same from one look to the next: the parked cars, and the boxes that are cars. */
type Parked = {
  props: World['level']['props'];
  stop: Prop | undefined;
  body: Body[];
  /** Each parked car as rounds meet it with its own boxes; not the ones that are only a picture. */
  here: { p: Prop; own: number[]; car: Target }[];
  /** The last answer, and which of `here` were gone from their place in it. */
  gone: string;
  left: Target[];
  mine: Set<number>;
};
const parkedIn = new WeakMap<readonly Box[], Parked>();

const boxesAt = (body: readonly Body[], p: { x: number; z: number }): number[] => {
  const own: number[] = [];
  for (const b of body)
    if (Math.abs(b.x - p.x) < 0.6 && Math.abs(b.z - p.z) < 0.6 && Math.hypot(b.x - p.x, b.z - p.z) < 0.6)
      own.push(b.i);
  return own;
};

/**
 * Worked out once for a list of boxes, which nobody changes (`geometryNow` makes a new one when the stopped car
 * moves): the HUD alone looks through car windows dozens of times a picture.
 */
function parkedAt(world: Place, boxes: readonly Box[]): Parked {
  const known = parkedIn.get(boxes);
  if (known?.props === world.level.props) return known;
  const body: Body[] = [];
  boxes.forEach((b, i) => b.tag === 'car' && body.push({ i, x: b.center.x, z: b.center.z }));
  const cars = world.level.props.filter((p) => p.kind === 'car');
  const here: Parked['here'] = [];
  for (const p of cars) {
    const own = boxesAt(body, p.pos);
    // One with no box of its own is only a picture: rounds have always gone by it.
    if (!own.length) continue;
    const shape = GLAZING[bodyTypeOf((p.params ?? {}) as Drawn)];
    const car = { key: parkedKey(p.pos), shape, pos: p.pos, yaw: p.rotY ?? 0, nose: 0, left: 0 };
    here.push({ p, own, car });
  }
  const made: Parked = {
    props: world.level.props,
    stop: cars.find((p) => p.id === STOP_CAR),
    body,
    here,
    gone: '',
    left: here.map((h) => h.car),
    mine: new Set(here.flatMap((h) => h.own)),
  };
  parkedIn.set(boxes, made);
  return made;
}

/** The cars standing in this world, and which of the place's boxes they take the place of. */
function carsNow(world: Place, boxes: readonly Box[]): { cars: Target[]; mine: Boxes } {
  const parked = parkedAt(world, boxes);
  const cars: Target[] = [];
  const under: number[] = [];
  for (const v of world.cars) {
    // The fire engine and the railway's truck are left as they were: nobody in them can be hit.
    if (v.engine || v.hirail) continue;
    const stop = v.id === STOP_CAR ? parked.stop : undefined;
    const type: BodyType = v.ambulance
      ? 'ambulance'
      : stop
        ? bodyTypeOf(stop.params as Drawn)
        : v.police
          ? v.suv
            ? 'patrolSuv'
            : 'sedan'
          : carTypeFor(trafficPlate(v.color), v.color ?? GREY);
    under.push(...boxesAt(parked.body, v.pos));
    const on = carOnGround(world.level, v.pos, v.yaw);
    cars.push({
      key: v.id,
      shape: GLAZING[type],
      pos: { x: v.pos.x, y: stop ? v.pos.y : on.y, z: v.pos.z },
      yaw: v.yaw,
      nose: stop ? 0 : on.nose,
      left: stop ? 0 : on.left,
      vehicle: v,
    });
  }
  // One that drives now, or that another car stands in the place of, is not parked there.
  let gone = '';
  if (world.cars.length)
    parked.here.forEach(({ p }, i) => {
      if (
        world.cars.some(
          (v) =>
            (v.id === STOP_CAR && v.id === p.id) ||
            (Math.abs(v.pos.x - p.pos.x) < 0.6 && Math.hypot(v.pos.x - p.pos.x, v.pos.z - p.pos.z) < 0.6),
        )
      )
        gone += `${i} `;
    });
  if (gone !== parked.gone) {
    const out = new Set(gone.split(' '));
    const left = parked.here.filter((_, i) => !out.has(String(i)));
    parked.gone = gone;
    parked.left = left.map((h) => h.car);
    parked.mine = new Set(left.flatMap((h) => h.own));
  }
  const { left, mine } = parked;
  return {
    cars: cars.length ? [...cars, ...left] : left,
    mine: under.length ? { has: (i) => mine.has(i) || under.includes(i) } : mine,
  };
}

const bit = (pane: PaneName): number => 1 << PANES.indexOf(pane);
const brokenIn = (world: Pick<World, 'glass'>, c: Pick<Target, 'key' | 'vehicle'>): number =>
  c.vehicle ? (c.vehicle.glass ?? 0) : (world.glass?.[c.key] ?? 0);

/** A window a round goes through on its way: whole until now. */
export type PaneHit = { car: string; pane: PaneName; p: Vec3; n: Vec3; dist: number };
type Meets = { dist: number; n: Vec3; pane?: PaneName };

const within = (poly: Side, z: number, y: number): boolean => {
  let odd = false;
  for (let i = 0; i < poly.length; i++) {
    const [az, ay] = poly[i]!;
    const [bz, by] = poly[(i + 1) % poly.length]!;
    if (ay > y !== by > y && z < ((bz - az) * (y - ay)) / (by - ay) + az) odd = !odd;
  }
  return odd;
};
/** The pillars are as wide as they are drawn: this much of a window's edge (m) is behind one. */
const POST = 0.035;
const EPS = 1e-9;

/** Every place a line goes through the skin of a car, in the car's own frame. */
function skin(g: Glazing, o: Vec3, d: Vec3, max: number): Meets[] {
  const out: Meets[] = [];
  const [y0, x0] = g.sill;
  const [y1, x1] = g.eave;
  const lean = (x1 - x0) / (y1 - y0);
  const cabin = (y: number) => x0 + (y - y0) * lean;
  const wide = (y: number) => (y > y0 ? cabin(y) : g.low);
  const at = (t: number) => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });
  // Nose, windshield, roof, back window, tail.
  g.line.forEach(([az, ay], i) => {
    const [bz, by] = g.line[(i + 1) % g.line.length]!;
    const [nz, ny] = [-(by - ay), bz - az];
    const den = d.z * nz + d.y * ny;
    if (Math.abs(den) < EPS) return;
    const t = ((az - o.z) * nz + (ay - o.y) * ny) / den;
    if (t < 0 || t > max) return;
    const p = at(t);
    const k = ((p.z - az) * (bz - az) + (p.y - ay) * (by - ay)) / ((bz - az) ** 2 + (by - ay) ** 2);
    if (k < 0 || k > 1 || Math.abs(p.x) > wide(p.y)) return;
    const l = Math.hypot(nz, ny) * -Math.sign(den);
    const is = (e?: End) =>
      !!e &&
      ((az === e.lo[0] && ay === e.lo[1] && bz === e.hi[0] && by === e.hi[1]) ||
        (az === e.hi[0] && ay === e.hi[1] && bz === e.lo[0] && by === e.lo[1]));
    const pane =
      Math.abs(p.x) > wide(p.y) - POST ? undefined : is(g.front) ? 'front' : is(g.back) ? 'back' : undefined;
    out.push({ dist: t, n: { x: 0, y: ny / l, z: nz / l }, ...(pane ? { pane } : {}) });
  });
  for (const s of [1, -1]) {
    // The doors, up to the windows.
    if (Math.abs(d.x) > EPS) {
      const t = (s * g.low - o.x) / d.x;
      const p = at(t);
      if (t >= 0 && t <= max && p.y <= y0 && within(g.line, p.z, p.y))
        out.push({ dist: t, n: { x: -Math.sign(d.x), y: 0, z: 0 } });
    }
    // The windows and the posts between them, leaning in to the roof.
    const den = d.x - s * lean * d.y;
    if (Math.abs(den) < EPS) continue;
    const t = (s * cabin(o.y) - o.x) / den;
    const p = at(t);
    if (t < 0 || t > max || p.y <= y0 || !within(g.line, p.z, p.y)) continue;
    const glassed = (w?: Side) => !!w && within(w, p.z - POST, p.y) && within(w, p.z + POST, p.y);
    const pane = glassed(g.door)
      ? s > 0
        ? 'driver'
        : 'passenger'
      : glassed(g.rear)
        ? s > 0
          ? 'rearLeft'
          : 'rearRight'
        : undefined;
    const l = Math.hypot(1, lean) * -Math.sign(den);
    out.push({ dist: t, n: { x: 1 / l, y: (-s * lean) / l, z: 0 }, ...(pane ? { pane } : {}) });
  }
  // The sill the windows stand back on.
  if (Math.abs(d.y) > EPS) {
    const t = (y0 - o.y) / d.y;
    const p = at(t);
    const x = Math.abs(p.x);
    if (t >= 0 && t <= max && x > x0 && x <= g.low && within(g.line, p.z, y0 + 0.02))
      out.push({ dist: t, n: { x: 0, y: -Math.sign(d.y), z: 0 } });
  }
  return out;
}

/** World to the car's own frame and back, turned the way the client turns it (yaw, then nose, then lean). */
function frameOf(c: Target) {
  const [sy, cy] = [Math.sin(c.yaw), Math.cos(c.yaw)];
  const [sx, cx] = [Math.sin(-c.nose), Math.cos(-c.nose)];
  const [sz, cz] = [Math.sin(c.left), Math.cos(c.left)];
  return {
    into(v: Vec3): Vec3 {
      const x = v.x * cy - v.z * sy;
      const z = v.x * sy + v.z * cy;
      const y = v.y * cx + z * sx;
      return { x: x * cz + y * sz, y: y * cz - x * sz, z: z * cx - v.y * sx };
    },
    out(v: Vec3): Vec3 {
      const x = v.x * cz - v.y * sz;
      const y1 = v.x * sz + v.y * cz;
      const y = y1 * cx - v.z * sx;
      const z = y1 * sx + v.z * cx;
      return { x: x * cy + z * sy, y, z: z * cy - x * sy };
    },
  };
}

/** The driver's window can be wound down: how high its glass comes. */
const gone = (c: Target, pane: PaneName, y: number, broken: number): boolean => {
  if (broken & bit(pane)) return true;
  const up = c.vehicle?.window;
  if (pane !== 'driver' || up === undefined) return false;
  return y > c.shape.sill[0] + (c.shape.eave[0] - c.shape.sill[0]) * up;
};

/**
 * What a shot meets of the cars in its way: the first metal, and the whole windows in front of it. `boxes` are
 * the place's boxes, and `mine` the ones these cars stand in for.
 */
export function throughCars(
  world: Place,
  boxes: readonly Box[],
  origin: Vec3,
  dir: Vec3,
  max: number,
): { metal: { dist: number; n: Vec3 } | null; panes: PaneHit[]; mine: Boxes } {
  const { cars, mine } = carsNow(world, boxes);
  const panes: PaneHit[] = [];
  let metal: { dist: number; n: Vec3 } | null = null;
  for (const c of cars) {
    const dx = c.pos.x - origin.x;
    const dz = c.pos.z - origin.z;
    const along = Math.max(0, Math.min(max, dx * dir.x + dz * dir.z));
    if (Math.hypot(dx - dir.x * along, dz - dir.z * along) > 3.6) continue;
    const f = frameOf(c);
    const o = f.into({ x: -dx, y: origin.y - c.pos.y, z: -dz });
    const d = f.into(dir);
    const broken = brokenIn(world, c);
    for (const m of skin(c.shape, o, d, max)) {
      if (!m.pane) {
        if (!metal || m.dist < metal.dist) metal = { dist: m.dist, n: f.out(m.n) };
      } else if (!gone(c, m.pane, o.y + d.y * m.dist, broken))
        panes.push({
          car: c.key,
          pane: m.pane,
          dist: m.dist,
          n: f.out(m.n),
          p: { x: origin.x + dir.x * m.dist, y: origin.y + dir.y * m.dist, z: origin.z + dir.z * m.dist },
        });
    }
  }
  const end = metal?.dist ?? Infinity;
  return { metal, panes: panes.filter((p) => p.dist < end).sort((a, b) => a.dist - b.dist), mine };
}

/** Brings down the windows a shot went through (each only once). */
export function breakPanes(world: World, panes: readonly PaneHit[]): void {
  for (const { car: key, pane, p, n } of panes) {
    const v = world.cars.find((c) => c.id === key);
    const was = brokenIn(world, { key, vehicle: v });
    if (was & bit(pane)) continue;
    if (v) v.glass = was | bit(pane);
    else (world.glass ??= {})[key] = was | bit(pane);
    world.events.push({ t: world.t, type: 'carGlass', pane, p, n });
  }
}
