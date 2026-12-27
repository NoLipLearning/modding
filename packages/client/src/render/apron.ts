import * as THREE from 'three';

/** The skirt of an apron: how long it is, and how far under the hips its middle hangs. */
export const FLAP = { long: 0.42, y: -0.16 } as const;
/** How far the cloth keeps from the knee joint and from the bone of the shin: a trouser leg and a bit. */
const KNEE_OUT = 0.2;
const SHIN = { out: 0.18, down: 0.2 } as const;
const FORWARD = new THREE.Vector3(0, 0, 1);
const joint = new THREE.Vector3();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();
/** An apron of one's own: every other person's keeps its shape. `rest` is how it hangs on somebody standing. */
export function ownFlap(panel: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = panel.clone();
  g.setAttribute('rest', panel.getAttribute('position').clone());
  return g;
}
/**
 * Lays the apron over the legs: down from the waist, over a knee or a shin that is out in front of it, and
 * straight down from there (they used to come through the cloth). Each half follows its own leg.
 */
export function drapeFlap(flap: THREE.Mesh, legs: readonly { hip: THREE.Object3D; knee: THREE.Object3D }[]) {
  const top = FLAP.y + FLAP.long / 2;
  // For each leg the corners the cloth goes over: how far out, how far down.
  const lay = legs.flatMap(({ hip, knee }) => {
    joint.copy(knee.position).applyQuaternion(hip.quaternion).add(hip.position);
    // A bent knee points between where the thigh faces and where the shin does.
    spot.copy(FORWARD).applyQuaternion(knee.quaternion).add(FORWARD).applyQuaternion(hip.quaternion);
    spot.setLength(KNEE_OUT).add(joint);
    const out = Math.max(0, spot.z - flap.position.z);
    const down = out ? top - spot.y : 0;
    turn.multiplyQuaternions(hip.quaternion, knee.quaternion);
    spot.set(0, -SHIN.down, SHIN.out).applyQuaternion(turn).add(joint);
    const low = spot.z - flap.position.z;
    return low > out ? [out, down, low, top - spot.y] : [out, down, out, down];
  });
  const was = flap.userData.lay as number[] | undefined;
  if (lay.every((v, i) => Math.abs(v - (was?.[i] ?? 0)) < 0.002)) return;
  flap.userData.lay = lay;
  const g = flap.geometry;
  const [p, rest] = [g.getAttribute('position'), g.getAttribute('rest')];
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [rest.getX(i), rest.getY(i)];
    const left = THREE.MathUtils.smoothstep(x, -0.05, 0.05);
    let [dz, down] = [0, 0];
    for (const [leg, share] of [
      [0, left],
      [4, 1 - left],
    ] as const) {
      // prettier-ignore
      // This much cloth hangs between the waist and here: it is used up from corner to corner.
      let cloth = FLAP.long / 2 - y;
      let [z, d] = [0, 0];
      for (const c of [leg, leg + 2]) {
        const [sz, sd] = [lay[c]! - z, lay[c + 1]! - d];
        const far = Math.hypot(sz, sd);
        if (far < 1e-3) continue;
        const k = Math.min(1, cloth / far);
        z += sz * k;
        d += sd * k;
        cloth -= far * k;
      }
      dz += share * z;
      down += share * (d + cloth);
    }
    // Laid flat over a lap it was a stiff board: it falls at both sides of the thighs and sinks between them.
    const flat = Math.min(1, dz / 0.3);
    const side = Math.max(0, Math.abs(x) - 0.11);
    const gap = Math.max(0, 1 - Math.abs(x) / 0.09);
    const sag = flat * (side * 1.1 + 0.022 * gap * gap * (3 - 2 * gap));
    p.setXYZ(i, x * (1 - 0.6 * flat * (side / 0.17)), FLAP.long / 2 - down - sag, rest.getZ(i) + dz);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}
