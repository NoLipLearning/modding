import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon } from './style';

/**
 * Handcuffs on somebody's own wrists: a bracelet round each and the chain between them. (Their hands only went
 * behind their back before, with nothing on them.) The bracelets ride on the forearms and the chain is laid
 * between them every frame, so they fit any pose.
 */
export type WornCuffs = {
  /** `half`: they are still going on: which wrist has the first one, and whether the second is on too. */
  set(on: boolean, half?: HalfOn): void;
  update(): void;
};
export type HalfOn = { first: 'L' | 'R'; both: boolean };

const STEEL = 0x8d95a3;
let ring: THREE.BufferGeometry | null = null;
let link: THREE.BufferGeometry | null = null;
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const c = new THREE.Vector3();
const d = new THREE.Vector3();
const q = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);
const FRONT = new THREE.Vector3(0, 0, 1);
/** Round the wrist, to the middle of the steel (rig units); how far a loose one hangs askew; the chain. */
const R = 0.094;
const ASKEW = 0.34;
const LINKS = 4;
const DROP = 0.1;

/** One bracelet, its hole along y: two bars side by side round the back, one arm between them in front, and the lock. */
function bracelet(): THREE.BufferGeometry {
  const bar = (y: number, r: number, from: number, arc: number) =>
    new THREE.TorusGeometry(R, r, 6, 16, arc)
      .rotateZ(from)
      .rotateX(Math.PI / 2)
      .translate(0, y, 0);
  return mergeGeometries(
    [
      bar(0.015, 0.0115, 0, Math.PI),
      bar(-0.015, 0.0115, 0, Math.PI),
      bar(0, 0.0125, Math.PI, Math.PI),
      new THREE.BoxGeometry(0.05, 0.05, 0.07).translate(R + 0.004, 0, 0),
    ].map((g) => g.toNonIndexed()),
  )!;
}

/** `wrists`: the joints the forearms hang from, and how far down each the wrist is (rig units). */
export function wornCuffs(root: THREE.Object3D, elbows: readonly THREE.Object3D[], down: number): WornCuffs {
  let rings: THREE.Mesh[] = [];
  let chain: THREE.Mesh[] = [];
  /** The bracelet that is not on yet: it dangles from the other. */
  let spare: THREE.Mesh | null = null;
  let on = false;
  let half: HalfOn | undefined;
  const make = () => {
    ring ??= bracelet();
    link ??= new THREE.TorusGeometry(0.5, 0.17, 5, 10).scale(0.62, 1, 1);
    const steel = toon(STEEL);
    rings = elbows.map((e, i) => {
      const m = new THREE.Mesh(ring!, steel);
      m.position.y = -down;
      m.rotation.order = 'YXZ';
      m.rotation.x = i ? ASKEW : -ASKEW;
      e.add(m);
      return m;
    });
    chain = Array.from({ length: LINKS }, () => new THREE.Mesh(link!, steel));
    root.add(...chain, (spare = new THREE.Mesh(ring, steel)));
  };
  return {
    set(want, part) {
      if (want === on && !part && !half) return;
      on = want;
      half = part;
      if (on && !spare) make();
      rings.forEach((m, i) => (m.visible = on && (!half || half.both || i === (half.first === 'L' ? 0 : 1))));
      for (const m of chain) m.visible = on;
      if (spare) spare.visible = on && !!half && !half.both;
    },
    update() {
      if (!on || !spare) return;
      const one = half?.first === 'R' ? 1 : 0;
      const [x, y] = [rings[one]!, rings[1 - one]!];
      // The lock is on the side the chain is on.
      const loose = !!half && !half.both;
      root.updateWorldMatrix(true, true);
      const towards = (m: THREE.Mesh, at: THREE.Vector3) => {
        m.parent!.worldToLocal(d.copy(at)).sub(m.position);
        m.rotation.y = Math.atan2(-d.z, d.x);
        m.updateMatrixWorld();
        return m.localToWorld(d.set(R + 0.03, 0, 0));
      };
      x.getWorldPosition(a);
      if (loose) b.copy(a).setY(a.y - 1);
      else y.getWorldPosition(b);
      c.copy(towards(x, b));
      if (loose) b.copy(c).setY(c.y - DROP * root.scale.x);
      else b.copy(towards(y, a));
      root.worldToLocal(a.copy(c));
      root.worldToLocal(b);
      const far = a.distanceTo(b);
      // Wrists far apart (thrown about by a car): the chain has snapped.
      const whole = far < 0.5;
      d.copy(b).sub(a);
      if (far > 1e-4) d.divideScalar(far);
      else d.set(0, -1, 0);
      q.setFromUnitVectors(UP, d);
      chain.forEach((m, i) => {
        m.visible = whole;
        m.position.copy(a).lerp(b, (i + 0.5) / LINKS);
        const long = Math.max(0.03, (far / LINKS) * 1.25);
        m.scale.set(0.034, long, 0.034);
        m.quaternion.copy(q);
        if (i % 2) m.rotateY(Math.PI / 2);
      });
      if (!loose) return;
      // Its lock up, at the end of the chain, flat to whoever looks at his back.
      spare.position.copy(b).addScaledVector(d, R + 0.03);
      spare.quaternion.setFromRotationMatrix(LOCK_UP);
    },
  };
}
/** The lock (x) up, the hole (y) forward. */
const LOCK_UP = new THREE.Matrix4().makeBasis(UP, FRONT, new THREE.Vector3(1, 0, 0));
