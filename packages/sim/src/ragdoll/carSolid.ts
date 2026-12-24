import { PARTICLE_COUNT, PARTICLE_RADIUS, SUBSTEPS, TICK, P, type Ragdoll } from './body';

/**
 * A car as a limp body meets it (Eric, Dec 23: "make sure when the car is hitting them they aren't levitating,
 * and that their ragdoll interacts with the car"). Not a box: the same outline the car is drawn with, so a body
 * lies ON the hood, folds against the windshield and slides off the roof, touching the metal all the way.
 */
export type CarSolid = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Metres a second along its nose. */
  speed: number;
  /** Half its width low down and at the roof. */
  low: number;
  high: number;
  /** Half its length. */
  long: number;
  /** The outline from the side, nose to tail over the top: [ahead of the middle, height]. */
  line: readonly (readonly [number, number])[];
};

type Line = CarSolid['line'];
/** How high the roof of an ordinary car is, drawn and touched: people sit up under it (`HEADROOM`). */
export const CAR_ROOF = 1.78;
const SEDAN: Line = [
  [2.33, 0.2], [2.36, 0.62], [2.3, 0.84], [2.05, 0.91], [1.6, 0.95], [0.95, 0.97],
  [0.7, CAR_ROOF], [-1.28, CAR_ROOF], [-1.62, 0.97], [-2.05, 0.98], [-2.3, 0.93], [-2.36, 0.7], [-2.33, 0.2],
]; // prettier-ignore
const SUV: Line = [
  [2.36, 0.2], [2.4, 0.56], [2.37, 0.82], [2.14, 1.01], [1.6, 1.05], [0.95, 1.05],
  [0.64, 1.75], [0.3, 1.81], [-1.4, 1.82], [-2.18, 1.77], [-2.36, 0.94], [-2.38, 0.5], [-2.36, 0.2],
]; // prettier-ignore
const TRUCK: Line = [
  [2.9, 0.3], [2.9, 1], [2.84, 1.12], [2.6, 1.2], [1.3, 1.22], [0.85, 1.93], [-1.1, 1.95],
  [-1.33, 1.1], [-1.5, 1.03], [-2.95, 1.03], [-2.95, 0.3],
]; // prettier-ignore
const AMBULANCE: Line = [
  [2.42, 0.2], [2.42, 0.85], [2.3, 1.05], [1.35, 1.15], [0.8, 1.9], [0.8, 2.5], [-2.4, 2.5], [-2.42, 0.2],
]; // prettier-ignore
const ENGINE: Line = [
  [3.42, 0.3], [3.42, 1.3], [3.3, 2.2], [3.02, 2.6], [1.5, 2.6], [-3.5, 2.6], [-3.6, 0.3],
]; // prettier-ignore

type Shaped = {
  half?: { x: number; z: number };
  suv?: true;
  ambulance?: boolean;
  engine?: true;
};
export function carSolid(
  car: Shaped & { pos: { x: number; y: number; z: number }; yaw: number; speed: number },
): CarSolid {
  const line = car.engine
    ? ENGINE
    : car.ambulance
      ? AMBULANCE
      : car.suv
        ? SUV
        : (car.half?.z ?? 0) > 2.7
          ? TRUCK
          : SEDAN;
  const low = Math.min(0.92, car.half?.x ?? 0.92);
  const boxy = !!car.engine || !!car.ambulance;
  return {
    ...car.pos,
    yaw: car.yaw,
    speed: car.speed,
    low: boxy ? (car.half?.x ?? 0.99) : low,
    high: boxy ? (car.half?.x ?? 0.99) : 0.74,
    long: Math.max(...line.map(([z]) => z)),
    line,
  };
}

type Touch = { depth: number; nx: number; ny: number; nz: number };

/**
 * How deep a ball of radius `r` at (lx, ly, lz) in the car's own frame is in the metal, and the way out.
 * Negative: that far clear of it.
 */
function touch(c: CarSolid, lx: number, ly: number, lz: number, r: number): Touch {
  const { line } = c;
  let best = Infinity;
  let bz = 0;
  let by = 1;
  let inside = false;
  for (let i = 0; i < line.length; i++) {
    const [az, ay] = line[i]!;
    const last = i === line.length - 1;
    const [ez, ey] = line[last ? 0 : i + 1]!;
    if (ay > ly !== ey > ly && lz < ((ez - az) * (ly - ay)) / (ey - ay) + az) inside = !inside;
    // The floor pan: nobody is pushed out through it.
    if (last) continue;
    const dz = ez - az;
    const dy = ey - ay;
    const k = Math.min(1, Math.max(0, ((lz - az) * dz + (ly - ay) * dy) / (dz * dz + dy * dy)));
    const oz = lz - (az + dz * k);
    const oy = ly - (ay + dy * k);
    const d = Math.hypot(oz, oy);
    if (d >= best) continue;
    best = d;
    // Square on to the panel, or away from its corner.
    const l = Math.hypot(dz, dy);
    if (d < 1e-6 || (k > 0 && k < 1)) [bz, by] = [dy / l, -dz / l];
    else [bz, by] = [oz / d, oy / d];
    if (k === 0 || k === 1) {
      const out = oz * (dy / l) + oy * (-dz / l);
      if (out < 0 && d >= 1e-6) [bz, by] = [-bz, -by];
    }
  }
  const top = Math.min(1, Math.max(0, (ly - 1) / 0.5));
  const wide = c.low + (c.high - c.low) * top;
  const flank = wide + r - Math.abs(lx);
  const over = (inside ? best : -best) + r;
  if (flank < over) return { depth: flank, nx: Math.sign(lx) || 1, ny: 0, nz: 0 };
  return { depth: over, nx: 0, ny: by, nz: bz };
}

/** Something small and loose: a raccoon, the K9, or one point of either. */
export type Loose = { x: number; y: number; z: number; vx: number; vy: number; vz: number };
/**
 * A ball `r` thick against one car's metal, the same way a person meets it (`meetCars`). True: it touches.
 * `c.x`, `c.z` are where the car is at that moment.
 */
export function ballOnCar(c: CarSolid, b: Loose, r: number): boolean {
  const [dx, dz] = [b.x - c.x, b.z - c.z];
  if (Math.abs(dx) + Math.abs(dz) > c.long * 2 + 1) return false;
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  const t = touch(c, dx * k - dz * s, b.y - c.y, dx * s + dz * k, r);
  if (t.depth <= 0) return false;
  const nx = t.nx * k + t.nz * s;
  const nz = t.nz * k - t.nx * s;
  const ny = t.ny;
  let vx = b.vx - s * c.speed;
  let vy = b.vy;
  let vz = b.vz - k * c.speed;
  const into = vx * nx + vy * ny + vz * nz;
  if (into < 0) {
    const hop = into * (1 + (into < -1.5 ? SPRING : 0));
    vx -= nx * hop;
    vy -= ny * hop;
    vz -= nz * hop;
  }
  b.vx = vx + s * c.speed;
  b.vy = vy;
  b.vz = vz + k * c.speed;
  const out = Math.min(PUSH, t.depth);
  b.x += nx * out;
  b.y += ny * out;
  b.z += nz * out;
  return true;
}

/** Clear air (metres) between a body and a car's metal: 0 or less is touching. */
export function carGap(c: CarSolid, pos: ArrayLike<number>): number {
  const s = Math.sin(c.yaw);
  const k = Math.cos(c.yaw);
  let gap = Infinity;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const dx = pos[i * 3]! - c.x;
    const dz = pos[i * 3 + 2]! - c.z;
    const t = touch(c, dx * k - dz * s, pos[i * 3 + 1]! - c.y, dx * s + dz * k, PARTICLE_RADIUS[i]!);
    gap = Math.min(gap, -t.depth);
  }
  return gap;
}

const H = TICK / SUBSTEPS;
/** Bounce off sheet metal, and how much of the sliding it takes away each substep. */
const SPRING = 0.28;
const PAINT = 0.03;
/** The most a part is moved out of the metal in a substep. */
const PUSH = 0.16;
/** The trunk of a body: what makes the thump. */
const HEAVY: readonly number[] = [P.head, P.neck, P.pelvis];

/**
 * One substep of a limp body against the cars. `sub` counts from 0: the cars have already moved this tick, so
 * they are wound back to where they were at that moment.
 */
export function meetCars(rd: Ragdoll, cars: readonly CarSolid[], sub: number): void {
  const { pos, prev } = rd;
  for (const c of cars) {
    const s = Math.sin(c.yaw);
    const k = Math.cos(c.yaw);
    const back = (SUBSTEPS - 1 - sub) * H * c.speed;
    const cx = c.x - s * back;
    const cz = c.z - k * back;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const o = i * 3;
      const dx = pos[o]! - cx;
      const dz = pos[o + 2]! - cz;
      const t = touch(c, dx * k - dz * s, pos[o + 1]! - c.y, dx * s + dz * k, PARTICLE_RADIUS[i]!);
      if (t.depth <= 0) continue;
      const nx = t.nx * k + t.nz * s;
      const nz = t.nz * k - t.nx * s;
      const ny = t.ny;
      // Speed against the metal, not against the road.
      let vx = (pos[o]! - prev[o]!) / H - s * c.speed;
      let vy = (pos[o + 1]! - prev[o + 1]!) / H;
      let vz = (pos[o + 2]! - prev[o + 2]!) / H - k * c.speed;
      const into = vx * nx + vy * ny + vz * nz;
      if (into < 0) {
        if (HEAVY.includes(i)) rd.thump = Math.max(rd.thump ?? 0, -into);
        const hop = into * (1 + (into < -1.5 ? SPRING : 0));
        vx -= nx * hop;
        vy -= ny * hop;
        vz -= nz * hop;
      }
      const slip = vx * nx + vy * ny + vz * nz;
      vx -= (vx - nx * slip) * PAINT;
      vy -= (vy - ny * slip) * PAINT;
      vz -= (vz - nz * slip) * PAINT;
      const out = Math.min(PUSH, t.depth);
      pos[o] = pos[o]! + nx * out;
      pos[o + 1] = pos[o + 1]! + ny * out;
      pos[o + 2] = pos[o + 2]! + nz * out;
      prev[o] = pos[o]! - (vx + s * c.speed) * H;
      prev[o + 1] = pos[o + 1]! - vy * H;
      prev[o + 2] = pos[o + 2]! - (vz + k * c.speed) * H;
      rd.sleeping = false;
      rd.calmTime = 0;
      // Lying against its wheel is not being on it.
      if (pos[P.pelvis * 3 + 1]! - c.y > 0.6) rd.onCar = 0;
    }
  }
}
