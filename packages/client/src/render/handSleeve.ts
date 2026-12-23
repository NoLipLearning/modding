import * as THREE from 'three';
import { BODY_SCALE, hipHeight, RIG } from '@ci/sim';
import type { Vec } from './handSculpt';
import { mats } from './weaponModels';

/** The officer's arms in first person: where the shoulder and elbow are, and the sleeve over them. */

/**
 * The arms are the officer's real ones: the same shoulders, bones and sleeves the people of the game
 * have (sim skeleton.ts), under a camera at the height the sim puts it. Moves are keyed in arm's
 * lengths of a bigger person; `ARMS_SCALE` brings the lot, hand and all, down to the officer's size.
 * Scaled about the lens, so a hand stays where it was keyed on the screen.
 */
export const ARMS_SCALE = 0.62;
const real = (m: number) => (m * BODY_SCALE) / ARMS_SCALE;
/** Middle of the lens above the ground, standing (player.ts eyeOf), and how far ahead of the body it is. */
const LENS_Y = 1.35;
const LENS_AHEAD = 0.1;
/** The right shoulder in camera space, camera level. */
export const SHOULDER: Vec = [
  real(RIG.shoulderX),
  real(hipHeight(0.97) + RIG.spineY + RIG.shoulderY) - LENS_Y / ARMS_SCALE,
  LENS_AHEAD / ARMS_SCALE,
];
export const UPPER = real(RIG.upperArm);
export const FORE = real(RIG.foreArm);
/** Reaching out leans him into it: the shoulder comes forward by up to this much. */
const SHRUG = 0.12 / ARMS_SCALE;
/** How much of a look down (or up) is the neck, not the chest: the shoulders stay with the chest. */
const NECK = 0.6;
const X_AXIS = new THREE.Vector3(1, 0, 0);
const UP = new THREE.Vector3(0, 1, 0);
const reach = new THREE.Vector3();
const pole = new THREE.Vector3();
const hang = new THREE.Vector3();
/**
 * Where the elbow and shoulder are (camera space, before `ARMS_SCALE`) for a wrist at `W`. `back` is
 * the way the hand points back up its own arm; `pitch` how far the camera looks up. A hand on a
 * tool points straight along its arm, which says nothing about the elbow: null, down and out.
 */
export function solveArm(
  flip: 1 | -1,
  W: THREE.Vector3,
  back: THREE.Vector3 | null,
  pitch: number,
  S: THREE.Vector3,
  E: THREE.Vector3,
): void {
  S.set(SHOULDER[0] * flip, SHOULDER[1], SHOULDER[2]).applyAxisAngle(X_AXIS, -pitch * NECK);
  reach.subVectors(W, S);
  let d = reach.length();
  reach.divideScalar(d || 1);
  const roll = Math.min(SHRUG, Math.max(0, d - (UPPER + FORE) * 0.9));
  S.addScaledVector(reach, roll);
  d -= roll;
  const grow = Math.max(1, (d * 1.04) / (UPPER + FORE));
  const a = UPPER * grow;
  const b = FORE * grow;
  const along = (a * a - b * b + d * d) / (2 * d || 1);
  const off = Math.sqrt(Math.max(0, a * a - along * along));
  // The elbow hangs out and down, and behind the hand where it can, so the wrist never folds back on
  // itself. Never up above it, though: an elbow in the air looks broken.
  if (back) {
    hang.copy(back).setY(Math.min(back.y, -0.1));
    pole.set(0.55 * flip, -1, 0.25).addScaledVector(hang, 0.9);
  } else pole.set(flip, -1, 0);
  pole.addScaledVector(reach, -pole.dot(reach)).normalize();
  E.copy(S).addScaledVector(reach, along).addScaledVector(pole, off);
}

const TAU = Math.PI * 2;
/** Turns a profile (height and width, bottom to top) into a sleeve; `fold` pushes the cloth in and out. */
function cloth(
  profile: readonly (readonly [number, number])[],
  fold: (y: number, a: number) => number,
): THREE.BufferGeometry {
  const N = 20;
  const pos: number[] = [];
  const index: number[] = [];
  profile.forEach(([y, r], i) => {
    for (let j = 0; j <= N; j++) {
      const a = ((j % N) / N) * TAU;
      const k = r * (1 + fold(y, a));
      pos.push(Math.cos(a) * k, y, Math.sin(a) * k);
      if (i === profile.length - 1 || j === N) continue;
      const p = i * (N + 1) + j;
      index.push(p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/**
 * A unit-long piece of sleeve, `a` wide where it starts and `b` where it ends (see `spanLimb`). The
 * cloth bunches up in slanted folds at the ends named in `folds` (0 the start, 1 the end).
 */
export function limbMesh(a: number, b: number, folds: readonly [number, number]): THREE.Mesh {
  const rows = 40;
  const profile = Array.from({ length: rows }, (_, i) => {
    const t = i / (rows - 1);
    return [t, a + (b - a) * t] as const;
  });
  const g = cloth(profile, (t, ang) => {
    const near = folds[0] * Math.exp(-((t / 0.3) ** 2)) + folds[1] * Math.exp(-(((1 - t) / 0.3) ** 2));
    // Slanted ridges with sharp valleys, never quite the same all the way round.
    const w = Math.sin(t * 17 + Math.sin(ang + 0.6) * 0.8);
    return near * (Math.abs(w) - 0.6);
  });
  const mesh = new THREE.Mesh(g, mats().sleeve);
  mesh.frustumCulled = false;
  return mesh;
}

/** The cuff: `r` wide at the hand, along +y toward the elbow; the button, if any, is on the -z side. */
export function cuffMesh(r: number, long: number, buttoned: boolean): THREE.Group {
  const M = mats();
  const out = new THREE.Group();
  // A rolled edge at the hand that turns inward, so the opening has a thickness; a seam at the top.
  const body = cloth(
    [
      [0.1, 0.8],
      [0.0, 0.88],
      [0.0, 0.98],
      [0.06, 1.05],
      [0.14, 1.04],
      [0.18, 1.0],
      [0.82, 1.08],
      [0.86, 1.13],
      [0.96, 1.14],
      [1.0, 1.02],
      [0.98, 0.8],
    ].map(([y, w]) => [y! * long, w! * r] as const),
    () => 0,
  );
  out.add(new THREE.Mesh(body, M.cuff));
  // The bunched cloth in its far end, which also fills the gap when the wrist is bent.
  const bunch = new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 16, 12), M.sleeve);
  bunch.position.y = long * 0.84;
  out.add(bunch);
  const flap = new THREE.BoxGeometry(r * 0.5, long * 0.6, r * 0.12);
  flap.translate(0, long * 0.5, -r * 1.03);
  const button = new THREE.CylinderGeometry(r * 0.13, r * 0.15, r * 0.1, 10);
  button.rotateX(Math.PI / 2);
  button.translate(0, long * 0.5, -r * 1.12);
  if (buttoned) out.add(new THREE.Mesh(flap, M.cuff), new THREE.Mesh(button, M.steel));
  out.traverse((o) => (o.frustumCulled = false));
  return out;
}

/** The elbow of a sleeve. */
export function elbowMesh(r: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), mats().sleeve);
  m.frustumCulled = false;
  return m;
}

const cy = new THREE.Vector3();
const cx = new THREE.Vector3();
const cz = new THREE.Vector3();
const basis = new THREE.Matrix4();
/**
 * Puts the cuff at the wrist `W`: between the way the hand points back (`back`) and the
 * forearm, the way cloth goes round a bent wrist. `side` is the hand's own x axis; `over` how far it
 * comes down over the hand.
 */
export function placeCuff(
  cuff: THREE.Object3D,
  W: THREE.Vector3,
  E: THREE.Vector3,
  back: THREE.Vector3,
  side: THREE.Vector3,
  over: number,
): void {
  cy.subVectors(E, W).normalize().addScaledVector(back, 0.6).normalize();
  // The hand points along its own +y and the cuff runs the other way, so x turns with it.
  cx.copy(side).negate();
  cx.addScaledVector(cy, -cx.dot(cy)).normalize();
  cz.crossVectors(cx, cy);
  cuff.quaternion.setFromRotationMatrix(basis.makeBasis(cx, cy, cz));
  cuff.position.copy(W).addScaledVector(cy, -over);
}

const run = new THREE.Vector3();
/** Stretches a limb from `a` to `b`. */
export function spanLimb(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  run.subVectors(b, a);
  const l = run.length() || 1e-6;
  m.position.copy(a);
  m.scale.set(1, l, 1);
  m.quaternion.setFromUnitVectors(UP, run.divideScalar(l));
}
