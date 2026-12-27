import { landed } from './tase';
import type { Aabb2, Box } from '@ci/shared';
import { BODY_SCALE, RIG } from '../skeleton';
import type { Rng } from '../rng';
import { meetCars, type CarSolid } from './carSolid';
import {
  CONSTRAINTS,
  FINGERS,
  FLESH,
  FOOT_LYING,
  ITERATIONS,
  P,
  PALM,
  PARTICLE_COUNT,
  PARTICLE_RADIUS,
  SUBSTEPS,
  type Flesh,
  type Ragdoll,
  TUCK_PULL,
} from './body';

const GRAVITY = 9.8;
const GROUND_FRICTION = 0.35;
const BOX_FRICTION = 0.25;
/** Max push-out per substep, so deep overlaps ease out instead of exploding. */
const MAX_PUSH = 0.03;
const SLEEP_MOVE = 0.002;
/** In cuffs: the arms keep pulling a little, so he counts as still sooner. */
const SLEEP_MOVE_CUFFED = 0.006;
/** And after a few seconds sooner still: one sat folded up and turned on the spot, once round in 12 s, for good. */
const SLEEP_MOVE_CUFFED_LONG = 0.01;
/**
 * Lying on somebody: the two keep giving a little under each other, so they count as still sooner, and sooner
 * again for every second it goes on (`PILE_TIRED`): a heap in the horde may not keep the solver busy for good.
 */
const SLEEP_MOVE_PILED = 0.006;
const PILE_TIRED = 0.002;
const SLEEP_TIME = 0.5;
/**
 * Slower than this (m a tick) is not a fall or a roll any more. The joints can keep pushing a body along the
 * ground at a crawl for good (a cuffed man on his side slid 12 cm a second), so that counts as rest, only slower.
 */
const CREEP = 0.006;
/** Muscle drive: how quickly a particle heads for its target (s), its top speed (m/s), and pull per substep. */
const DRIVE_TAU = 0.18;
const DRIVE_MAX = 2.4;
const DRIVE_GAIN = 0.3;

/** The parts of a stiff body that keep their shape; the arms only have their own joints locked. */
export const RIGID = [
  P.head,
  P.neck,
  P.pelvis,
  P.shoulderL,
  P.shoulderR,
  P.kneeL,
  P.kneeR,
  P.footL,
  P.footR,
] as const;
/** How much of the way back to its shape a stiff body goes each time: the rest is the shaking. */
const HOLD = 0.3;

/**
 * Keeps a locked body in the shape it locked in (`shape`: where each of `RIGID` was, from their middle), turned
 * whichever way it has fallen by now (`turn`, a quaternion, kept from one step to the next). Distances alone
 * don't do it: a straight leg folds at the knee without any of them changing much. Shape matching after
 * Müller et al.: it adds no push and no spin of its own, so it can't throw anybody anywhere.
 */
function holdShape(pos: Float64Array, shape: readonly number[], turn: number[]): void {
  const mid = [0, 0, 0];
  for (const i of RIGID) for (let x = 0; x < 3; x++) mid[x]! += pos[i * 3 + x]! / RIGID.length;
  // Column k of `a`: the sum of where each part is times how far along axis k it started.
  const a = [0, 1, 2].map((k) =>
    [0, 1, 2].map((x) =>
      RIGID.reduce<number>((sum, i, n) => sum + (pos[i * 3 + x]! - mid[x]!) * shape[n * 3 + k]!, 0),
    ),
  );
  let r = axes(turn);
  for (let n = 0; n < 3; n++) {
    const w = [0, 0, 0];
    let along = 0;
    for (let k = 0; k < 3; k++) {
      const [u, v] = [r[k]!, a[k]!];
      w[0]! += u[1]! * v[2]! - u[2]! * v[1]!;
      w[1]! += u[2]! * v[0]! - u[0]! * v[2]!;
      w[2]! += u[0]! * v[1]! - u[1]! * v[0]!;
      along += u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!;
    }
    // A small turn by half of w: (w / 2, 1) times the old one, made one long again.
    const [x, y, z] = w.map((v) => v / (Math.abs(along) + 1e-9) / 2) as [number, number, number];
    const [qx, qy, qz, qw] = turn as [number, number, number, number];
    const q = [
      qx + x * qw + y * qz - z * qy,
      qy + y * qw + z * qx - x * qz,
      qz + z * qw + x * qy - y * qx,
      qw - x * qx - y * qy - z * qz,
    ];
    const l = Math.hypot(...q);
    for (let j = 0; j < 4; j++) turn[j] = q[j]! / l;
    r = axes(turn);
  }
  RIGID.forEach((i, n) => {
    for (let x = 0; x < 3; x++) {
      const want =
        mid[x]! + r[0]![x]! * shape[n * 3]! + r[1]![x]! * shape[n * 3 + 1]! + r[2]![x]! * shape[n * 3 + 2]!;
      pos[i * 3 + x]! += (want - pos[i * 3 + x]!) * HOLD;
    }
  });
}

/** Where a turn puts the three axes. */
const axes = (q: readonly number[]): number[][] => {
  const [X, Y, Z, W] = q as [number, number, number, number];
  return [
    [1 - 2 * (Y * Y + Z * Z), 2 * (X * Y + W * Z), 2 * (X * Z - W * Y)],
    [2 * (X * Y - W * Z), 1 - 2 * (X * X + Z * Z), 2 * (Y * Z + W * X)],
    [2 * (X * Z + W * Y), 2 * (Y * Z - W * X), 1 - 2 * (X * X + Y * Y)],
  ];
};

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

function solveConstraints(rd: Ragdoll, stiff: boolean, contact: Uint8Array, arms = true): void {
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
  if (stiff) return;
  legHinges(rd, driven, w);
  if (arms) armsOut(pos, rd.handsBehind, w);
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
  gap: number | ((x: number, y: number, z: number) => number),
  w: (i: number) => number,
  /** How far the first bone reaches, and where the second starts, in their own lengths. */
  far = 1,
  start = 0,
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
  let s = den > 1e-9 ? Math.min(far, Math.max(0, (b * f - c * ee) / den)) : 0;
  let t = (b * s + f) / ee;
  if (t < start) {
    t = start;
    s = Math.min(far, Math.max(0, (b * start - c) / aa));
  } else if (t > 1) {
    t = 1;
    s = Math.min(far, Math.max(0, (b - c) / aa));
  }
  const nx = r[0]! + d1[0]! * s - d2[0]! * t,
    ny = r[1]! + d1[1]! * s - d2[1]! * t,
    nz = r[2]! + d1[2]! * s - d2[2]! * t;
  const dist = Math.hypot(nx, ny, nz);
  if (dist < 1e-6) return;
  const ux = nx / dist,
    uy = ny / dist,
    uz = nz / dist;
  const least = typeof gap === 'number' ? gap : gap(ux, uy, uz);
  if (dist >= least) return;
  solvePlane(
    pos,
    dist - least,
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
const CUFF_REACH = 0.29 * BODY_SCALE;
/** How far behind the hips the hands are held (m). */
const CUFF_BEHIND = 0.19 * BODY_SCALE;
/** Share of the slack taken up per solver pass, so the chain draws the wrists in instead of snapping. */
const CUFF_TAKE = 0.1;
/** An arm is brought round, not yanked: it takes this long (s) till the chain holds in earnest, from this share of it. */
const CUFF_DRAW_S = 0.9;
const CUFF_FIRST = 0.01;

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
  const take = CUFF_TAKE * Math.min(1, CUFF_FIRST + ((rd.behindFor ?? 0) / CUFF_DRAW_S) ** 3);
  const gap = particleGap(p, P.handL, P.handR);
  if (gap > CUFF_GAP) solveDistance(p, P.handL, P.handR, gap - (gap - CUFF_GAP) * take);
  for (const h of [P.handL, P.handR]) {
    const far = particleGap(p, h, P.pelvis);
    if (far > CUFF_REACH) solveDistance(p, h, P.pelvis, far - (far - CUFF_REACH) * take);
    keepBehind(p, h, take);
  }
}

/**
 * A cuffed hand stays on the back side of the body, whichever way he fell. The hips and the neck make a flat
 * sheet, and the push on the hand is shared out over those three at the very spot the hand is over, so it is
 * an equal and opposite pair along one line: it can't move or spin the body as a whole.
 */
function keepBehind(p: Float64Array, hand: number, take: number): void {
  const at = (i: number): number[] => [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
  const [L, R, N, H] = [at(P.hipL), at(P.hipR), at(P.neck), at(hand)];
  const u = [0, 1, 2].map((k) => L[k]! - R[k]!);
  const v = [0, 1, 2].map((k) => N[k]! - R[k]!);
  const d = [0, 1, 2].map((k) => H[k]! - R[k]!);
  // Out of the front of him: across the hips, then up the spine.
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  const l = Math.hypot(n[0]!, n[1]!, n[2]!);
  // On his back the ground holds them in place already, and pushing them into it would never come to rest.
  if (l < 1e-6 || n[1]! / l > -0.2) return;
  const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
  const front = dot(d, n) / l + CUFF_BEHIND;
  if (front <= 0) return;
  const [uu, uv, vv, du, dv] = [dot(u, u), dot(u, v), dot(v, v), dot(d, u), dot(d, v)];
  const wL = (vv * du - uv * dv) / (l * l);
  const wN = (uu * dv - uv * du) / (l * l);
  const wR = 1 - wL - wN;
  const push = (front * take) / (1 + wL * wL + wN * wN + wR * wR) / l;
  for (const [i, w] of [
    [hand, -1],
    [P.hipL, wL],
    [P.hipR, wR],
    [P.neck, wN],
  ] as const)
    // prettier-ignore
    for (let k = 0; k < 3; k++) p[i * 3 + k]! += n[k]! * push * w;
}

/** How much room a part needs to the ground right now: a foot more when the shin above it lies down. */
function thick(pos: Float64Array, i: number): number {
  const r = PARTICLE_RADIUS[i]!;
  if (i !== P.footL && i !== P.footR) return r;
  const up = (pos[(i - 1) * 3 + 1]! - pos[i * 3 + 1]!) / (RIG.shin * BODY_SCALE);
  return r + FOOT_LYING * (1 - Math.min(1, Math.max(0, up)));
}

/**
 * The arms are solid to the head and the trunk, as the legs are to each other: a limp hand used to come to
 * rest inside the skull and a forearm inside the chest. The fingers reach past the wrist, so the bone that is
 * kept out does too. The trunk is wider than it is deep.
 */
const HEAD_GAP = 0.32 * BODY_SCALE;
const TRUNK_WIDE = 0.3 * BODY_SCALE;
const TRUNK_DEEP = 0.22 * BODY_SCALE;
const ARMS = [
  [P.elbowL, P.handL],
  [P.elbowR, P.handR],
] as const;

function armsOut(pos: Float64Array, cuffed: boolean, w: (i: number) => number): void {
  const g = (i: number, k: number) => pos[i * 3 + k]!;
  let across = [0, 1, 2].map((k) => g(P.hipL, k) - g(P.hipR, k));
  const l = Math.hypot(across[0]!, across[1]!, across[2]!) || 1;
  across = across.map((v) => v / l);
  const trunk = (x: number, y: number, z: number) => {
    const side = x * across[0]! + y * across[1]! + z * across[2]!;
    return 1 / Math.sqrt((side / TRUNK_WIDE) ** 2 + (1 - Math.min(1, side * side)) / TRUNK_DEEP ** 2);
  };
  for (const [elbow, hand] of ARMS) {
    segmentsApart(pos, elbow, hand, P.neck, P.head, HEAD_GAP, w, FINGERS, 1);
    // In cuffs the chain has the arms, and hands that were in front must get past him to be behind.
    if (!cuffed) segmentsApart(pos, elbow, hand, P.neck, P.pelvis, trunk, w, FINGERS);
  }
}

/** The fingers lie on the ground, they don't go into it: the whole forearm turns up with them. */
function handsUp(pos: Float64Array, w: (i: number) => number, ground?: GroundHeight): void {
  for (const [elbow, hand] of ARMS) {
    const at = (k: number) => pos[elbow * 3 + k]! * (1 - FINGERS) + pos[hand * 3 + k]! * FINGERS;
    const c = at(1) - (ground ? ground(at(0), at(2)) : 0) - PALM;
    solvePlane(
      pos,
      c,
      [
        [elbow, 0, 1 - FINGERS, 0],
        [hand, 0, FINGERS, 0],
      ],
      w,
    );
  }
}

/** How deep the spot `wayOut` was asked about last is, by the way out it gave. */
let depth = 0;
const out = [0, 0, 0, 0, 0, 0];
/** Further than this (m) is no way out but right through a wall. */
const FAR_OUT = 0.9;

/**
 * The nearest way out of box `b` for a spot `r` thick (0-5: -x +x -y +y -z +z), or -1 if it is not in it.
 * Not into the box next to it: a man felled in his diner booth was pushed out of the sofa into the table and
 * back into the sofa, and stayed in both. He comes out over the top or at the side now.
 */
function wayOut(boxes: readonly Box[], b: Box, r: number, x: number, y: number, z: number): number {
  const { center: c, half: h } = b;
  out[0] = x - (c.x - h.x - r);
  out[1] = c.x + h.x + r - x;
  if (out[0] <= 0 || out[1] <= 0) return -1;
  out[4] = z - (c.z - h.z - r);
  out[5] = c.z + h.z + r - z;
  if (out[4] <= 0 || out[5] <= 0) return -1;
  const under = c.y - h.y - r;
  out[2] = y - under;
  out[3] = c.y + h.y + r - y;
  if (out[2] <= 0 || out[3] <= 0) return -1;
  // Never the downward face of a box resting on the ground.
  if (under <= r + 1e-6) out[2] = Infinity;
  let first = -1;
  let m = -1;
  for (let k = 0; k < 6; k++) if (first < 0 || out[k]! < out[first]!) first = k;
  if (boxes.length > 1 && blocked(boxes, b, first, x, y, z))
    for (let k = 0; k < 6; k++)
      if (out[k]! < (m < 0 ? FAR_OUT : out[m]!) && !blocked(boxes, b, k, x, y, z)) m = k;
  if (m < 0) m = first;
  depth = out[m]!;
  return m;
}

/** Whether way `m` out of `b` ends in the middle of another box. */
function blocked(boxes: readonly Box[], b: Box, m: number, x: number, y: number, z: number): boolean {
  const by = m % 2 ? out[m]! : -out[m]!;
  if (m < 2) x += by;
  else if (m < 4) y += by;
  else z += by;
  for (const o of boxes)
    if (
      o !== b &&
      Math.abs(x - o.center.x) < o.half.x &&
      Math.abs(y - o.center.y) < o.half.y &&
      Math.abs(z - o.center.z) < o.half.z
    )
      return true;
  return false;
}

/** Moves a spot of flesh by `d` along axis `x`, by way of the two joints it hangs between. No speed. */
function shiftFlesh(rd: Ragdoll, f: Flesh, x: number, d: number): void {
  const k = d / (f.wa * f.wa + f.wb * f.wb);
  for (const a of [rd.pos, rd.prev]) {
    a[f.a * 3 + x]! += k * f.wa;
    a[f.b * 3 + x]! += k * f.wb;
  }
}

/**
 * The flesh between the joints is kept out of the boxes just as the joints are. It is paid out of the joints' own
 * budgets, so together they never move faster than a joint alone.
 */
function fleshOut(rd: Ragdoll, boxes: readonly Box[], budget: Float64Array, contact: Uint8Array): void {
  const { pos } = rd;
  for (const f of FLESH) {
    const [a, b] = [f.a * 3, f.b * 3];
    for (const box of boxes) {
      // Half under a parked car, a thigh against its box walked the whole body in underneath, bit by bit.
      if (box.tag === 'car') continue;
      const left = Math.min(budget[f.a]!, budget[f.b]!);
      if (left <= 0) break;
      const m = wayOut(
        boxes,
        box,
        f.r,
        pos[a]! * f.wa + pos[b]! * f.wb,
        pos[a + 1]! * f.wa + pos[b + 1]! * f.wb,
        pos[a + 2]! * f.wa + pos[b + 2]! * f.wb,
      );
      if (m < 0) continue;
      const amount = Math.min(depth, left);
      budget[f.a]! -= amount;
      budget[f.b]! -= amount;
      shiftFlesh(rd, f, m >> 1, m % 2 === 0 ? -amount : amount);
      contact[f.a]! |= 2;
      contact[f.b]! |= 2;
    }
  }
}

/** Where a body is solid to another one: x, y, z and how thick, for every joint and the flesh between them. */
function lumps(rd: Ragdoll, out: Float64Array): Float64Array {
  const { pos } = rd;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    for (let x = 0; x < 3; x++) out[i * 4 + x] = pos[i * 3 + x]!;
    out[i * 4 + 3] = PARTICLE_RADIUS[i]! * SQUASH;
  }
  FLESH.forEach((f, n) => {
    const o = (PARTICLE_COUNT + n) * 4;
    for (let x = 0; x < 3; x++) out[o + x] = pos[f.a * 3 + x]! * f.wa + pos[f.b * 3 + x]! * f.wb;
    out[o + 3] = f.r * SQUASH;
  });
  return out;
}
const LUMPS = PARTICLE_COUNT + FLESH.length;
/** Two people press into each other a little. */
const SQUASH = 0.9;
/** The most one lump is moved off somebody in a substep (m): they roll off each other, nobody is shot out. */
const ROLL_OFF = 0.02;
/** This deep in each other (m) they lie still: without it a pile never came to rest. */
const SETTLED = 0.015;
/** Two on the very same spot: the push leans up, so the one who is still falling comes to lie on top. */
const LEAN_UP = 0.03;
const mine = new Float64Array(LUMPS * 4);

/** People lying on somebody lie on them, not in them. `others` stay put here: each moves on its own turn. */
function offOthers(rd: Ragdoll, others: readonly Float64Array[], contact: Uint8Array): boolean {
  const { pos, prev } = rd;
  let touching = false;
  for (const o of others) {
    lumps(rd, mine);
    for (let i = 0; i < LUMPS; i++) {
      const x = mine[i * 4]!,
        y = mine[i * 4 + 1]!,
        z = mine[i * 4 + 2]!,
        r = mine[i * 4 + 3]!;
      let deep = 0;
      let nx = 0,
        ny = 0,
        nz = 0;
      for (let k = 0; k < o.length; k += 4) {
        const dx = x - o[k]!;
        const dz = z - o[k + 2]!;
        const least = r + o[k + 3]!;
        if (dx > least || dx < -least || dz > least || dz < -least) continue;
        const dy = y - o[k + 1]!;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (least - d <= deep) continue;
        deep = least - d;
        const up = dy + LEAN_UP;
        const l = Math.sqrt(dx * dx + up * up + dz * dz) || 1;
        nx = dx / l;
        ny = up / l;
        nz = dz / l;
      }
      if (deep <= 0) continue;
      touching = true;
      if (deep <= SETTLED) continue;
      const by = Math.min(deep - SETTLED, ROLL_OFF);
      if (i < PARTICLE_COUNT) {
        for (const a of [pos, prev]) {
          a[i * 3]! += nx * by;
          a[i * 3 + 1]! += ny * by;
          a[i * 3 + 2]! += nz * by;
        }
        contact[i] = contact[i]! | 2;
      } else {
        const f = FLESH[i - PARTICLE_COUNT]!;
        shiftFlesh(rd, f, 0, nx * by);
        shiftFlesh(rd, f, 1, ny * by);
        shiftFlesh(rd, f, 2, nz * by);
        contact[f.a] = contact[f.a]! | 2;
        contact[f.b] = contact[f.b]! | 2;
      }
    }
  }
  return touching;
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
    const r = thick(pos, i);
    const o = i * 3;
    for (const b of boxes) {
      if (budget[i]! <= 0) break;
      const m = wayOut(boxes, b, r, pos[o]!, pos[o + 1]!, pos[o + 2]!);
      if (m < 0) continue;
      const amount = Math.min(depth, budget[i]!);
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
    const floor = (ground ? ground(pos[o]!, pos[o + 2]!) : 0) + thick(pos, i);
    sunk = Math.max(sunk, floor - pos[o + 1]!);
  }
  for (const a of [pos, prev, lastTick]) for (let o = 1; o < a.length; o += 3) a[o] = a[o]! + sunk;
}

/** The middle of the body, seen from above. */
function middle(rd: Ragdoll): [number, number] {
  let [x, z] = [0, 0];
  const n = rd.pos.length / 3;
  for (let o = 0; o < rd.pos.length; o += 3) {
    x += rd.pos[o]! / n;
    z += rd.pos[o + 2]! / n;
  }
  return [x, z];
}

/** Faster than this (m a tick) is no creeping: a car or a boot has him, and he goes where it sends him. */
const SHOVED = 0.03;

/** Nobody can creep along the ground on the pull of his own cuffed arms: his middle stays where it was. */
function holdPlace(rd: Ragdoll, from: [number, number]): void {
  const now = middle(rd);
  if (Math.hypot(now[0] - from[0], now[1] - from[1]) > SHOVED) return;
  for (let o = 0; o < rd.pos.length; o += 3)
    for (const [k, i] of [
      [0, 0],
      [2, 1],
    ] as const) {
      // prettier-ignore
      rd.pos[o + k]! -= now[i] - from[i];
      rd.prev[o + k]! -= now[i] - from[i];
    }
}

/** The boxes some part of the body could touch this tick: nothing goes further than `REACH` in one. */
const REACH = 1;
function boxesNear(pos: Float64Array, boxes: readonly Box[]): readonly Box[] {
  if (!boxes.length) return boxes;
  let [x0, x1, y0, z0, z1] = [Infinity, -Infinity, Infinity, Infinity, -Infinity];
  for (let o = 0; o < pos.length; o += 3) {
    x0 = Math.min(x0, pos[o]!);
    x1 = Math.max(x1, pos[o]!);
    y0 = Math.min(y0, pos[o + 1]!);
    z0 = Math.min(z0, pos[o + 2]!);
    z1 = Math.max(z1, pos[o + 2]!);
  }
  return boxes.filter(
    ({ center: c, half: h }) =>
      c.x - h.x < x1 + REACH &&
      c.x + h.x > x0 - REACH &&
      c.z - h.z < z1 + REACH &&
      c.z + h.z > z0 - REACH &&
      c.y + h.y > y0 - REACH,
  );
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
  inPlace = false,
  /** Other limp bodies close by. */
  others: readonly Ragdoll[] = [],
): void {
  if (rd.sleeping) return;
  if (!rd.stood) standOn(rd, ground);
  if (rd.onCar !== undefined) rd.onCar++;
  const from = inPlace ? middle(rd) : null;
  const { pos, prev, style } = rd;
  const h = dt / SUBSTEPS;
  const boxes = boxesNear(pos, colliders);
  const stiff = t < rd.stiffUntil;
  const maxStep = style.maxSpeed * h;
  const drive = rd.drive && rd.drive.strength > 0 ? rd.drive : null;
  const pull = drive ? Math.min(1, drive.strength) * DRIVE_GAIN : 0;
  const budget = new Float64Array(PARTICLE_COUNT);
  // Somebody pushing himself up isn't held down by who lies on him, and in cuffs he stays where he is.
  const beside = drive || inPlace ? [] : others.map((o) => lumps(o, new Float64Array(LUMPS * 4)));
  const contact = new Uint8Array(PARTICLE_COUNT);
  let piled = false;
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
    const iterations = stiff ? ITERATIONS * (rd.tased && landed(rd.tased, t) ? 2 : 4) : ITERATIONS;
    for (let it = 0; it < iterations; it++) {
      solveConstraints(rd, stiff, contact, it % 2 > 0);
      if (stiff && rd.tased?.shape && it % 2 === 0) holdShape(pos, rd.tased.shape, rd.tased.turn);
      if (rd.handsBehind) handsBehind(rd);
      if (beside.length && it === 0 && s % 2 === 0) piled = offOthers(rd, beside, contact) || piled;
      collide(rd, boxes, bounds, budget, contact, ground);
      if (boxes.length) fleshOut(rd, boxes, budget, contact);
      if (!stiff) handsUp(pos, (i) => (contact[i]! & 1 ? GROUNDED_WEIGHT : 1), ground);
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
  if (from) holdPlace(rd, from);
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
  rd.behindFor = rd.handsBehind ? (rd.behindFor ?? 0) + dt : 0;
  rd.pileTime = piled || rd.handsBehind ? (rd.pileTime ?? 0) + dt : 0;
  const still = piled
    ? SLEEP_MOVE_PILED + PILE_TIRED * rd.pileTime
    : rd.handsBehind
      ? Math.min(SLEEP_MOVE_CUFFED + PILE_TIRED * rd.pileTime, SLEEP_MOVE_CUFFED_LONG)
      : SLEEP_MOVE;
  rd.calmTime =
    moved < Math.max(still, CREEP) && !stiff && !drive && !(rd.behindFor > 0 && rd.behindFor < CUFF_DRAW_S)
      ? rd.calmTime + (moved < still ? dt : dt / 3)
      : 0;
  if (rd.calmTime >= SLEEP_TIME) {
    rd.sleeping = true;
    rd.settledOnce = true;
    if (piled) rd.piled = others.length;
    else delete rd.piled;
    prev.set(pos);
  }
}
