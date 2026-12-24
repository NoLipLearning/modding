import * as THREE from 'three';

/**
 * Worn things that lie on the body (straps, a cord, a badge, headphones round a neck) are fitted to the
 * body they are on, not made for one build: `depth` says how far any spot is outside this very body, and
 * whatever would sink into a belly or a chest is moved out until it lies on top. Strips bend with the
 * surface; stiff things move as one piece. New worn things should use these instead of numbers that
 * happen to clear one person. Checked by test/hatFit.test.ts.
 */
export type BodyFit = {
  /** How far outside the body a spot of the joint's own space is (negative: inside). */
  depth(p: THREE.Vector3Like): number;
};
type Vec3 = readonly [number, number, number];
/** Nobody there: everything stays as it was made. */
export const NO_BODY: BodyFit = { depth: () => 1 };

/** The body only knows how far off a spot is when it is this near; further off is just "clear". */
const NEAR = 0.015;
const E = 0.006;
const _g = new THREE.Vector3();
/** Moves `p` out of the body until it is `clear` of it: along `way`, or else the shortest way. */
function out(fit: BodyFit, p: THREE.Vector3, clear: number, way?: THREE.Vector3): THREE.Vector3 {
  const near = Math.min(clear, NEAR);
  for (let n = 0; n < 48; n++) {
    const d = fit.depth(p);
    if (d >= near) break;
    if (way) {
      p.addScaledVector(way, Math.max(0.003, (near - d) * 0.8));
      continue;
    }
    const { x, y, z } = p;
    _g.set(
      fit.depth({ x: x + E, y, z }) - fit.depth({ x: x - E, y, z }),
      fit.depth({ x, y: y + E, z }) - fit.depth({ x, y: y - E, z }),
      fit.depth({ x, y, z: z + E }) - fit.depth({ x, y, z: z - E }),
    );
    if (_g.lengthSq() < 1e-9) _g.set(0, 0, Math.sign(z) || 1); // deep inside, where all ways are alike
    p.addScaledVector(_g.normalize(), Math.max(0.002, near - d));
  }
  // The rest of the way, for something thick.
  if (clear > near) p.addScaledVector(way ?? _g.set(p.x, 0, p.z).normalize(), clear - near);
  return p;
}

/** Lays a shape over the body: `middle` is the line a corner belongs to, which moves and takes it along. */
export function lay(
  fit: BodyFit,
  geo: THREE.BufferGeometry,
  clear: number,
  middle: (p: THREE.Vector3) => THREE.Vector3,
  way?: THREE.Vector3,
): THREE.BufferGeometry {
  const p = geo.attributes.position!;
  const at = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i);
    const from = middle(at.clone());
    at.add(out(fit, from.clone(), clear, way).sub(from));
    p.setXYZ(i, at.x, at.y, at.z);
  }
  geo.computeVertexNormals();
  return geo;
}

/** A strap, cord or piece of cloth: a thin box that follows the body, its thinnest side lying on it. */
export function strap(
  fit: BodyFit,
  size: Vec3,
  [x, y, z]: Vec3,
  [rx, ry, rz]: Vec3 = [0, 0, 0],
): THREE.BufferGeometry {
  const cuts = size.map((s) => Math.max(1, Math.ceil(s / 0.03))) as [number, number, number];
  const thin = size.indexOf(Math.min(...size));
  const to = new THREE.Matrix4()
    .makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))
    .setPosition(x, y, z);
  const back = to.clone().invert();
  const geo = new THREE.BoxGeometry(...size, ...cuts).applyMatrix4(to);
  // Out the way the strip faces (away from the backbone), so its lines stay straight seen from there.
  const way = new THREE.Vector3().setComponent(thin, 1).transformDirection(to);
  if (way.dot(new THREE.Vector3(x, y - 0.25, z)) < 0) way.negate();
  return lay(
    fit,
    geo,
    size[thin]! / 2 + 0.005,
    (p) => p.applyMatrix4(back).setComponent(thin, 0).applyMatrix4(to),
    // Over a shoulder up is towards the head: there the shortest way out is the right one.
    Math.abs(way.y) < 0.5 ? way : undefined,
  );
}

/** How far a stiff thing must move along `dir` for all of these spots to be clear of the body. */
export function shove(fit: BodyFit, spots: readonly Vec3[], dir: Vec3, clear = 0.004): number {
  const way = new THREE.Vector3(...dir).normalize();
  const near = Math.min(clear, NEAR);
  let k = 0;
  for (let n = 0; n < 60; n++) {
    let worst = near;
    for (const s of spots)
      worst = Math.min(worst, fit.depth(new THREE.Vector3(...s).addScaledVector(way, k)));
    if (worst >= near) break;
    k += Math.max(0.004, near - worst);
  }
  return k + clear - near;
}
/** A loose thing hanging round the body (a gown): it bulges straight out wherever the body does, by `most` at the sides (past that it would stand out over the arms) and twice that in front. */
export const swellBy = (fit: BodyFit, [x, y, z]: Vec3, clear: number, most: number): number =>
  Math.min(most * (1 + Math.abs(z) / Math.hypot(x, z)), shove(fit, [[x, y, z]], [x, 0, z], clear));
export function swell(fit: BodyFit, geo: THREE.BufferGeometry, clear: number, most: number) {
  const p = geo.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const r = Math.hypot(x, z);
    if (r < 0.05) continue;
    const k = 1 + swellBy(fit, [x, y, z], clear, most) / r;
    p.setXYZ(i, x * k, y, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}
/** The corners, edges and middles of a flat patch facing z, to `shove` a stiff thing by. */
export const patch = (x: number, y: number, z: number, w: number, h: number): Vec3[] => {
  const spots: Vec3[] = [];
  for (let i = 0; i <= 4; i++)
    for (let j = 0; j <= 4; j++) spots.push([x + w * (i / 4 - 0.5), y + h * (j / 4 - 0.5), z]);
  return spots;
};
