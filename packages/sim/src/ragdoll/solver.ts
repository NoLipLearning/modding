import type { Aabb2, Box } from '@ci/shared';
import { BODY_SCALE } from '../skeleton';
import type { Rng } from '../rng';
import { meetCars, type CarSolid } from './carSolid';
import {
  CONSTRAINTS,
  ITERATIONS,
  P,
  PARTICLE_COUNT,
  PARTICLE_RADIUS,
  SUBSTEPS,
  type Ragdoll,
  TUCK_PULL,
} from './body';

const GRAVITY = 9.8;
const GROUND_FRICTION = 0.35;
const BOX_FRICTION = 0.25;
/** Max push-out per substep, so deep overlaps ease out instead of exploding. */
const MAX_PUSH = 0.03;
/** A tased body is on the ground by now (s): it needs less work to stay rigid. */
const LANDED = 1.8;
const SLEEP_MOVE = 0.002;
const SLEEP_TIME = 0.5;
/**
 * Slower than this (m a tick) is not a fall or a roll any more. The joints can keep pushing a body along the
 * ground at a crawl for good (a cuffed man on his side slid 12 cm a second), so that counts as rest, only slower.
 */
const CREEP = 0.006;
const NEARBY = 4;
/** Muscle drive: how quickly a particle heads for its target (s), its top speed (m/s), and pull per substep. */
const DRIVE_TAU = 0.18;
const DRIVE_MAX = 2.4;
const DRIVE_GAIN = 0.3;

/** Height of the ground at a point, for a level with hills. Left out: flat at 0. */
export type GroundHeight = (x: number, z: number) => number;

/** Moves a and b toward `target` apart; `wa`/`wb` are inverse masses (grounded particles move less). */
function solveDistance(pos: Float64Array, a: number, b: number, target: number, wa = 1, wb = 1): void {
  const dx = pos[b * 3]! - pos[a * 3]!;
  const dy = pos[b * 3 + 1]! - pos[a * 3 + 1]!;
  const dz = pos[b * 3 + 2]! - pos[a * 3 + 2]!;
  const d = Math.hypot(dx, dy, dz);
  const w = wa + wb;
  if (d < 1e-9 || w <= 0) return;
  const k = (d - target) / d / w;
  pos[a * 3]! += dx * k * wa;
  pos[a * 3 + 1]! += dy * k * wa;
  pos[a * 3 + 2]! += dz * k * wa;
  pos[b * 3]! -= dx * k * wb;
  pos[b * 3 + 1]! -= dy * k * wb;
  pos[b * 3 + 2]! -= dz * k * wb;
}

/** Inverse mass for a particle: ones resting on the ground are 5× heavier so bones and floor agree. */
const GROUNDED_WEIGHT = 0.2;

const particleGap = (pos: Float64Array, a: number, b: number): number =>
  Math.hypot(pos[b * 3]! - pos[a * 3]!, pos[b * 3 + 1]! - pos[a * 3 + 1]!, pos[b * 3 + 2]! - pos[a * 3 + 2]!);

function solveConstraints(rd: Ragdoll, stiff: boolean, contact: Uint8Array): void {
  const pos = rd.pos;
  const loose = rd.style.limitLoose;
  const driven = !!rd.drive && rd.drive.strength > 0;
  const w = (i: number) => (contact[i]! & 1 ? GROUNDED_WEIGHT : 1);
  for (let i = 0; i < CONSTRAINTS.length; i++) {
    const c = CONSTRAINTS[i]!;
    if (c.kind === 'tuck') {
      // A body locked rigid (tased) keeps whatever shape it had.
      if (stiff) continue;
      const far = particleGap(pos, c.a, c.b);
      const most = c.max * rd.ref[i]!;
      if (far > most) solveDistance(pos, c.a, c.b, far - (far - most) * TUCK_PULL, w(c.a), w(c.b));
      continue;
    }
    if (c.kind !== 'limit' || stiff) {
      solveDistance(pos, c.a, c.b, rd.rest[i]!, w(c.a), w(c.b));
      continue;
    }
    const d = Math.hypot(
      pos[c.b * 3]! - pos[c.a * 3]!,
      pos[c.b * 3 + 1]! - pos[c.a * 3 + 1]!,
      pos[c.b * 3 + 2]! - pos[c.a * 3 + 2]!,
    );
    const l = c.loosen === false ? 0 : loose;
    // A wounded limb hangs loose, but a leg still never folds past what a leg can do.
    const hurt = c.loosen !== false && (rd.limp[c.a] || rd.limp[c.b]);
    const min = driven && c.driveMin !== undefined ? c.driveMin : c.min;
    const lo = (hurt ? 0.08 : min * (1 - l)) * rd.ref[i]!;
    const hi = c.max * (driven && c.driveMin !== undefined ? 1.2 : 1 + l * 0.25) * rd.ref[i]!;
    if (d < lo) solveDistance(pos, c.a, c.b, lo, w(c.a), w(c.b));
    else if (d > hi) solveDistance(pos, c.a, c.b, hi, w(c.a), w(c.b));
  }
  if (!stiff) legHinges(rd, driven, w);
}

/**
 * Hip limits in degrees from straight down along the body: how far a thigh may swing back, and
 * forward while limp or while muscles drive it (getting up needs a deep bend).
 */
const HIP_BACK = (25 * Math.PI) / 180;
const HIP_FORWARD = (110 * Math.PI) / 180;
const HIP_FORWARD_DRIVEN = (130 * Math.PI) / 180;

/** `C >= 0` for a value `C` that is linear in the particles: moves them by its gradients (PBD). */
function solvePlane(
  pos: Float64Array,
  c: number,
  grads: readonly (readonly [number, number, number, number])[],
  w: (i: number) => number,
): void {
  if (c >= 0) return;
  let sum = 0;
  for (const [i, gx, gy, gz] of grads) sum += w(i) * (gx * gx + gy * gy + gz * gz);
  if (sum < 1e-12) return;
  const l = -c / sum;
  for (const [i, gx, gy, gz] of grads) {
    const k = l * w(i);
    pos[i * 3]! += gx * k;
    pos[i * 3 + 1]! += gy * k;
    pos[i * 3 + 2]! += gz * k;
  }
}

/**
 * Knees are hinges and hips have a front and a back. The distance limits above cannot tell which
 * way a joint bends, so a falling leg used to bend its knee backwards and swing the thigh up behind
 * the back: the legs folded over themselves (Eric, Dec 18). Here a knee may only bend forward and a
 * thigh stays between HIP_BACK behind the body and HIP_FORWARD in front of it.
 */
function legHinges(rd: Ragdoll, driven: boolean, w: (i: number) => number): void {
  const pos = rd.pos;
  const g = (i: number, k: number) => pos[i * 3 + k]!;
  // Body axes: X across the hips (right to left), Y up the spine, F out of the belly.
  let xx = g(P.hipL, 0) - g(P.hipR, 0),
    xy = g(P.hipL, 1) - g(P.hipR, 1),
    xz = g(P.hipL, 2) - g(P.hipR, 2);
  let yx = g(P.neck, 0) - g(P.pelvis, 0),
    yy = g(P.neck, 1) - g(P.pelvis, 1),
    yz = g(P.neck, 2) - g(P.pelvis, 2);
  const xl = Math.hypot(xx, xy, xz),
    yl = Math.hypot(yx, yy, yz);
  if (xl < 1e-6 || yl < 1e-6) return;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  yx /= yl;
  yy /= yl;
  yz /= yl;
  let fx = xy * yz - xz * yy,
    fy = xz * yx - xx * yz,
    fz = xx * yy - xy * yx;
  const fl = Math.hypot(fx, fy, fz);
  if (fl < 1e-6) return;
  fx /= fl;
  fy /= fl;
  fz /= fl;
  const forward = driven ? HIP_FORWARD_DRIVEN : HIP_FORWARD;
  // Plane normals through the hip: the thigh must have a non-negative part along each.
  // Back limit: n = F cos(b) - Y sin(b). Front limit: n = -(F cos(f) + Y sin(f)).
  const cb = Math.cos(HIP_BACK),
    sb = Math.sin(HIP_BACK),
    cf = Math.cos(forward),
    sf = Math.sin(forward);
  const nb = [fx * cb - yx * sb, fy * cb - yy * sb, fz * cb - yz * sb] as const;
  const nf = [-(fx * cf + yx * sf), -(fy * cf + yy * sf), -(fz * cf + yz * sf)] as const;
  for (const [hip, knee, foot] of [
    [P.hipL, P.kneeL, P.footL],
    [P.hipR, P.kneeR, P.footR],
  ] as const) {
    for (const n of [nb, nf]) {
      const c =
        (g(knee, 0) - g(hip, 0)) * n[0] + (g(knee, 1) - g(hip, 1)) * n[1] + (g(knee, 2) - g(hip, 2)) * n[2];
      solvePlane(
        pos,
        c,
        [
          [knee, n[0], n[1], n[2]],
          [hip, -n[0], -n[1], -n[2]],
        ],
        w,
      );
    }
    // Knee hinge: the knee sits on the front side of the hip-foot line. The side is d x X, with d
    // the hip-to-foot direction; the knee's offset from that line must not point the other way.
    const dx = g(foot, 0) - g(hip, 0),
      dy = g(foot, 1) - g(hip, 1),
      dz = g(foot, 2) - g(hip, 2);
    const dl = Math.hypot(dx, dy, dz);
    if (dl < 1e-6) continue;
    let sx = dy * xz - dz * xy,
      sy = dz * xx - dx * xz,
      sz = dx * xy - dy * xx;
    const sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-6) continue;
    sx /= sl;
    sy /= sl;
    sz /= sl;
    const kx = g(knee, 0) - g(hip, 0),
      ky = g(knee, 1) - g(hip, 1),
      kz = g(knee, 2) - g(hip, 2);
    const t = Math.min(1, Math.max(0, (kx * dx + ky * dy + kz * dz) / (dl * dl)));
    const c = kx * sx + ky * sy + kz * sz;
    solvePlane(
      pos,
      c,
      [
        [knee, sx, sy, sz],
        [hip, -sx * (1 - t), -sy * (1 - t), -sz * (1 - t)],
        [foot, -sx * t, -sy * t, -sz * t],
      ],
      w,
    );
    // Knee twist (Dec 19): a bent knee points forward, give or take what a hip can turn
    // (KNEE_TWIST each way), never straight out to the side or in towards the other leg.
    // e is the sideways direction across the hip-foot line; |offset along e| <= tan * offset along c.
    const ux = dx / dl,
      uy = dy / dl,
      uz = dz / dl;
    const ex = uy * sz - uz * sy,
      ey = uz * sx - ux * sz,
      ez = ux * sy - uy * sx;
    const k2x = g(knee, 0) - g(hip, 0),
      k2y = g(knee, 1) - g(hip, 1),
      k2z = g(knee, 2) - g(hip, 2);
    const oe = k2x * ex + k2y * ey + k2z * ez;
    const oc = k2x * sx + k2y * sy + k2z * sz;
    const sg = oe >= 0 ? 1 : -1;
    const gx = KNEE_TWIST_TAN * sx - sg * ex,
      gy = KNEE_TWIST_TAN * sy - sg * ey,
      gz = KNEE_TWIST_TAN * sz - sg * ez;
    solvePlane(
      pos,
      KNEE_TWIST_TAN * oc - sg * oe,
      [
        [knee, gx, gy, gz],
        [hip, -gx * (1 - t), -gy * (1 - t), -gz * (1 - t)],
        [foot, -gx * t, -gy * t, -gz * t],
      ],
      w,
    );
  }
  // The legs are solid to each other: a thigh or a shin never passes through the other leg's.
  for (const [a0, a1, b0, b1] of LEG_SEGMENTS) segmentsApart(pos, a0, a1, b0, b1, LEG_GAP, w);
}

/** How close (m) the middle lines of the two legs may come: about two thick legs side by side, squeezed. */
const LEG_GAP = 0.13 * BODY_SCALE;
const LEG_SEGMENTS = [
  [P.hipL, P.kneeL, P.hipR, P.kneeR],
  [P.kneeL, P.footL, P.kneeR, P.footR],
  [P.hipL, P.kneeL, P.kneeR, P.footR],
  [P.kneeL, P.footL, P.hipR, P.kneeR],
] as const;

/** Pushes two bones (a0-a1, b0-b1) apart where they come closer than `gap`, spread over their ends. */
function segmentsApart(
  pos: Float64Array,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
  gap: number,
  w: (i: number) => number,
): void {
  const g = (i: number, k: number) => pos[i * 3 + k]!;
  const d1 = [g(a1, 0) - g(a0, 0), g(a1, 1) - g(a0, 1), g(a1, 2) - g(a0, 2)];
  const d2 = [g(b1, 0) - g(b0, 0), g(b1, 1) - g(b0, 1), g(b1, 2) - g(b0, 2)];
  const r = [g(a0, 0) - g(b0, 0), g(a0, 1) - g(b0, 1), g(a0, 2) - g(b0, 2)];
  const dot = (u: number[], v: number[]) => u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
  const aa = dot(d1, d1),
    ee = dot(d2, d2),
    f = dot(d2, r);
  if (aa < 1e-9 || ee < 1e-9) return;
  const c = dot(d1, r),
    b = dot(d1, d2);
  const den = aa * ee - b * b;
  // Closest points on the two segments (clamped), the usual way.
  let s = den > 1e-9 ? Math.min(1, Math.max(0, (b * f - c * ee) / den)) : 0;
  let t = (b * s + f) / ee;
  if (t < 0) {
    t = 0;
    s = Math.min(1, Math.max(0, -c / aa));
  } else if (t > 1) {
    t = 1;
    s = Math.min(1, Math.max(0, (b - c) / aa));
  }
  const nx = r[0]! + d1[0]! * s - d2[0]! * t,
    ny = r[1]! + d1[1]! * s - d2[1]! * t,
    nz = r[2]! + d1[2]! * s - d2[2]! * t;
  const dist = Math.hypot(nx, ny, nz);
  if (dist >= gap || dist < 1e-6) return;
  const ux = nx / dist,
    uy = ny / dist,
    uz = nz / dist;
  solvePlane(
    pos,
    dist - gap,
    [
      [a0, ux * (1 - s), uy * (1 - s), uz * (1 - s)],
      [a1, ux * s, uy * s, uz * s],
      [b0, -ux * (1 - t), -uy * (1 - t), -uz * (1 - t)],
      [b1, -ux * t, -uy * t, -uz * t],
    ],
    w,
  );
}

/** How far (as a tangent) a bent knee may point to the side of straight ahead: about 40 degrees. */
const KNEE_TWIST_TAN = Math.tan((40 * Math.PI) / 180);

/** Wrists chained together, about this far apart (m), and at most this far from the hips. */
const CUFF_GAP = 0.08 * BODY_SCALE;
const CUFF_REACH = 0.23 * BODY_SCALE;
/** Share of the slack taken up per solver pass, so the chain draws the wrists in instead of snapping. */
const CUFF_TAKE = 0.1;

/**
 * Cuffed: the wrists are chained together and held in at the hips.
 *
 * Eric (Dec 18): every cuffed suspect spun without end. The old code dragged both hands toward a spot
 * behind the back on every solver pass. Nothing pushed back, so each pass added speed and turned the body;
 * lying on his back the spot was under the floor and could never be reached, so it never stopped. Now the
 * cuffs only work in pairs, like a real chain (wrist to wrist, wrist to hips). A pair pulls both ends toward
 * each other and can't push the whole body around, so the body comes to rest within a second.
 */
function handsBehind(rd: Ragdoll): void {
  const p = rd.pos;
  const gap = particleGap(p, P.handL, P.handR);
  if (gap > CUFF_GAP) solveDistance(p, P.handL, P.handR, gap - (gap - CUFF_GAP) * CUFF_TAKE);
  for (const h of [P.handL, P.handR]) {
    const far = particleGap(p, h, P.pelvis);
    if (far > CUFF_REACH) solveDistance(p, h, P.pelvis, far - (far - CUFF_REACH) * CUFF_TAKE);
  }
}

/**
 * Pushes particles out of the ground, nearby boxes and the level bounds. Runs inside the
 * constraint loop so bones and collisions settle together. Box push-out is budgeted per
 * substep (`budget`), so deep overlaps ease out instead of exploding. Records contacts so
 * friction and bounce are applied once per substep.
 */
function collide(
  rd: Ragdoll,
  boxes: readonly Box[],
  bounds: Aabb2,
  budget: Float64Array,
  contact: Uint8Array,
  ground?: GroundHeight,
): void {
  const pos = rd.pos;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const r = PARTICLE_RADIUS[i]!;
    const o = i * 3;
    for (const b of boxes) {
      if (budget[i]! <= 0) break;
      const lx = b.center.x - b.half.x - r,
        hx = b.center.x + b.half.x + r;
      const ly = b.center.y - b.half.y - r,
        hy = b.center.y + b.half.y + r;
      const lz = b.center.z - b.half.z - r,
        hz = b.center.z + b.half.z + r;
      const x = pos[o]!,
        y = pos[o + 1]!,
        z = pos[o + 2]!;
      if (x <= lx || x >= hx || y <= ly || y >= hy || z <= lz || z >= hz) continue;
      // Least-penetration face, never the downward face of a box resting on the ground.
      let m = 0;
      let best = x - lx;
      const faces = [hx - x, ly <= r + 1e-6 ? Infinity : y - ly, hy - y, z - lz, hz - z];
      for (let k = 0; k < 5; k++)
        if (faces[k]! < best) {
          best = faces[k]!;
          m = k + 1;
        }
      const amount = Math.min(best, budget[i]!);
      budget[i]! -= amount;
      const shift = m % 2 === 0 ? -amount : amount;
      // Move prev too: a push-out relocates the particle without giving it speed.
      pos[o + (m >> 1)]! += shift;
      rd.prev[o + (m >> 1)]! += shift;
      contact[i] = contact[i]! | 2;
    }
    const floor = ground ? ground(pos[o]!, pos[o + 2]!) + r : r;
    if (pos[o + 1]! < floor) {
      pos[o + 1] = floor;
      contact[i] = contact[i]! | 1;
    }
    pos[o] = Math.min(bounds.maxX - r, Math.max(bounds.minX + r, pos[o]!));
    pos[o + 2] = Math.min(bounds.maxZ - r, Math.max(bounds.minZ + r, pos[o + 2]!));
  }
}

/** Friction on contacts; bounce off the ground. Once per substep. */
function contactResponse(rd: Ragdoll, contact: Uint8Array): void {
  const { pos, prev } = rd;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const c = contact[i]!;
    if (!c) continue;
    const o = i * 3;
    const f = c & 1 ? GROUND_FRICTION : BOX_FRICTION;
    prev[o] = pos[o]! - (pos[o]! - prev[o]!) * (1 - f);
    prev[o + 2] = pos[o + 2]! - (pos[o + 2]! - prev[o + 2]!) * (1 - f);
    if (c & 1) {
      const vy = pos[o + 1]! - prev[o + 1]!;
      prev[o + 1] = vy < 0 ? pos[o + 1]! + vy * rd.style.bounce : pos[o + 1]!;
    } else {
      prev[o + 1] = pos[o + 1]! - (pos[o + 1]! - prev[o + 1]!) * (1 - f);
    }
  }
}

/**
 * A pose has its soles on the road, but the joints of a limp body are balls that reach a little below it. Left
 * to `collide`, the road shoves them out in one substep and the whole body hops a foot into the air. So a new
 * body is set down on the road first, all of it at once, without giving it any speed.
 */
function standOn(rd: Ragdoll, ground?: GroundHeight): void {
  rd.stood = true;
  const { pos, prev, lastTick } = rd;
  let sunk = 0;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const o = i * 3;
    const floor = (ground ? ground(pos[o]!, pos[o + 2]!) : 0) + PARTICLE_RADIUS[i]!;
    sunk = Math.max(sunk, floor - pos[o + 1]!);
  }
  for (const a of [pos, prev, lastTick]) for (let o = 1; o < a.length; o += 3) a[o] = a[o]! + sunk;
}

/** Advances the ragdoll by one tick `dt` at sim time `t` (substeps, constraints, collisions, sleep). */
export function stepRagdoll(
  rd: Ragdoll,
  dt: number,
  t: number,
  colliders: readonly Box[],
  bounds: Aabb2,
  _rng: Rng,
  ground?: GroundHeight,
  cars?: readonly CarSolid[],
): void {
  if (rd.sleeping) return;
  if (!rd.stood) standOn(rd, ground);
  if (rd.onCar !== undefined) rd.onCar++;
  const { pos, prev, style } = rd;
  const h = dt / SUBSTEPS;
  const px = pos[P.pelvis * 3]!,
    pz = pos[P.pelvis * 3 + 2]!;
  const boxes = colliders.filter(
    (b) => Math.abs(b.center.x - px) - b.half.x < NEARBY && Math.abs(b.center.z - pz) - b.half.z < NEARBY,
  );
  const stiff = t < rd.stiffUntil;
  const maxStep = style.maxSpeed * h;
  const drive = rd.drive && rd.drive.strength > 0 ? rd.drive : null;
  const pull = drive ? Math.min(1, drive.strength) * DRIVE_GAIN : 0;
  const budget = new Float64Array(PARTICLE_COUNT);
  const contact = new Uint8Array(PARTICLE_COUNT);
  for (let s = 0; s < SUBSTEPS; s++) {
    for (let o = 0; o < pos.length; o += 3) {
      let vx = (pos[o]! - prev[o]!) * style.damping;
      let vy = (pos[o + 1]! - prev[o + 1]!) * style.damping - GRAVITY * style.gravity * h * h;
      let vz = (pos[o + 2]! - prev[o + 2]!) * style.damping;
      if (drive && !rd.limp[o / 3]) {
        // Steer this substep's motion toward the muscles' target (capped, so it reads as effort).
        const tg = drive.target;
        let dx = ((tg[o]! - pos[o]!) * h) / DRIVE_TAU;
        let dy = ((tg[o + 1]! - pos[o + 1]!) * h) / DRIVE_TAU;
        let dz = ((tg[o + 2]! - pos[o + 2]!) * h) / DRIVE_TAU;
        const dl = Math.hypot(dx, dy, dz);
        if (dl > DRIVE_MAX * h) {
          const k = (DRIVE_MAX * h) / dl;
          dx *= k;
          dy *= k;
          dz *= k;
        }
        vx += (dx - vx) * pull;
        vy += (dy - vy) * pull;
        vz += (dz - vz) * pull;
      }
      const v = Math.hypot(vx, vy, vz);
      if (v > maxStep) {
        const k = maxStep / v;
        vx *= k;
        vy *= k;
        vz *= k;
      }
      prev[o] = pos[o]!;
      prev[o + 1] = pos[o + 1]!;
      prev[o + 2] = pos[o + 2]!;
      pos[o]! += vx;
      pos[o + 1]! += vy;
      pos[o + 2]! += vz;
    }
    budget.fill(MAX_PUSH);
    contact.fill(0);
    // A rigid (tased) body needs more solver passes to hold its shape exactly while it falls.
    const iterations = stiff ? ITERATIONS * (rd.tased && t > rd.tased.at + LANDED ? 2 : 4) : ITERATIONS;
    for (let it = 0; it < iterations; it++) {
      solveConstraints(rd, stiff, contact);
      if (rd.handsBehind) handsBehind(rd);
      collide(rd, boxes, bounds, budget, contact, ground);
    }
    contactResponse(rd, contact);
    if (cars?.length) meetCars(rd, cars, s);
    // Constraints and collisions can also add speed; keep every particle under the style's cap.
    for (let o = 0; o < pos.length; o += 3) {
      const vx = pos[o]! - prev[o]!,
        vy = pos[o + 1]! - prev[o + 1]!,
        vz = pos[o + 2]! - prev[o + 2]!;
      const v = Math.hypot(vx, vy, vz);
      if (v > maxStep) {
        const k = maxStep / v;
        prev[o] = pos[o]! - vx * k;
        prev[o + 1] = pos[o + 1]! - vy * k;
        prev[o + 2] = pos[o + 2]! - vz * k;
      }
    }
  }
  let moved = 0;
  for (let o = 0; o < pos.length; o += 3)
    moved = Math.max(
      moved,
      Math.hypot(
        pos[o]! - rd.lastTick[o]!,
        pos[o + 1]! - rd.lastTick[o + 1]!,
        pos[o + 2]! - rd.lastTick[o + 2]!,
      ),
    );
  rd.lastTick.set(pos);
  rd.calmTime = moved < CREEP && !stiff && !drive ? rd.calmTime + (moved < SLEEP_MOVE ? dt : dt / 3) : 0;
  if (rd.calmTime >= SLEEP_TIME) {
    rd.sleeping = true;
    rd.settledOnce = true;
    prev.set(pos);
  }
}
