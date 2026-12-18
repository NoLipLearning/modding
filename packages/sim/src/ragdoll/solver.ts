import type { Aabb2, Box } from '@ci/shared';
import { BODY_SCALE } from '../skeleton';
import type { Rng } from '../rng';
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
const SLEEP_MOVE = 0.002;
const SLEEP_TIME = 0.5;
const NEARBY = 4;
/** Muscle drive: how quickly a particle heads for its target (s), its top speed (m/s), and pull per substep. */
const DRIVE_TAU = 0.18;
const DRIVE_MAX = 2.4;
const DRIVE_GAIN = 0.3;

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
}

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
    if (pos[o + 1]! < r) {
      pos[o + 1] = r;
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

/** Advances the ragdoll by one tick `dt` at sim time `t` (substeps, constraints, collisions, sleep). */
export function stepRagdoll(
  rd: Ragdoll,
  dt: number,
  t: number,
  colliders: readonly Box[],
  bounds: Aabb2,
  _rng: Rng,
): void {
  if (rd.sleeping) return;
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
    // A rigid (tased) body needs more solver passes to hold its shape exactly.
    const iterations = stiff ? ITERATIONS * 4 : ITERATIONS;
    for (let it = 0; it < iterations; it++) {
      solveConstraints(rd, stiff, contact);
      if (rd.handsBehind) handsBehind(rd);
      collide(rd, boxes, bounds, budget, contact);
    }
    contactResponse(rd, contact);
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
  rd.calmTime = moved < SLEEP_MOVE && !stiff && !drive ? rd.calmTime + dt : 0;
  if (rd.calmTime >= SLEEP_TIME) {
    rd.sleeping = true;
    rd.settledOnce = true;
    prev.set(pos);
  }
}
