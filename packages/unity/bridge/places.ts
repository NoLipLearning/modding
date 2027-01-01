/**
 * Works out where everything is, but only for what moved. The browser's library does it again for every piece of the town
 * in every picture; most of the town never moves. The answer is the same to the last digit: the same sums, or the ones
 * already done from the same numbers.
 */
import * as THREE from 'three';

type Placed = THREE.Object3D & {
  pivot?: THREE.Vector3 | null;
  /** Position, turn and size its own matrix was made from. */
  _from?: Float64Array;
  /** Which working-out its place in the world is from, and which one of its parent's that used. */
  _rev?: number;
  _over?: number;
};
let revs = 0;
const proto = THREE.Object3D.prototype;
const compose = proto.updateMatrix;

proto.updateMatrix = function (this: Placed): void {
  const { position: p, quaternion: q, scale: s } = this;
  const w = this._from;
  const e = this.matrix.elements;
  if (
    w && !this.pivot &&
    w[0] === p.x && w[1] === p.y && w[2] === p.z &&
    w[3] === q.x && w[4] === q.y && w[5] === q.z && w[6] === q.w &&
    w[7] === s.x && w[8] === s.y && w[9] === s.z &&
    // Somebody may have put a matrix there by hand.
    e[12] === p.x && e[13] === p.y && e[14] === p.z && e[0] === w[10] && e[5] === w[11] && e[10] === w[12]
  ) return; // prettier-ignore
  compose.call(this);
  const to = w ?? (this._from = new Float64Array(13));
  to[0] = p.x; to[1] = p.y; to[2] = p.z; // prettier-ignore
  to[3] = q.x; to[4] = q.y; to[5] = q.z; to[6] = q.w; // prettier-ignore
  to[7] = s.x; to[8] = s.y; to[9] = s.z; // prettier-ignore
  to[10] = e[0]!; to[11] = e[5]!; to[12] = e[10]!; // prettier-ignore
};

function place(o: Placed, force: boolean | undefined): void {
  if (o.matrixAutoUpdate) o.updateMatrix();
  const over = (o.parent as Placed | null)?._rev ?? 0;
  if (!force && o.matrixAutoUpdate && !o.matrixWorldNeedsUpdate && o._rev && o._over === over) return;
  if (o.matrixWorldAutoUpdate) {
    if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix);
    else o.matrixWorld.copy(o.matrix);
  }
  o.matrixWorldNeedsUpdate = false;
  o._rev = ++revs;
  o._over = over;
}
/** Only for the picture that is about to be drawn: whatever is hidden waits, and is worked out in the picture it appears in. */
let shownOnly = false;
export function placeShown(scene: THREE.Object3D): void {
  shownOnly = !(globalThis as { placeAll?: boolean }).placeAll;
  try {
    scene.updateMatrixWorld();
  } finally {
    shownOnly = false;
  }
}
proto.updateMatrixWorld = function (this: Placed, force?: boolean): void {
  if (shownOnly && !this.visible) return;
  place(this, force);
  const c = this.children;
  for (let i = 0, n = c.length; i < n; i++) c[i]!.updateMatrixWorld(force);
};
proto.updateWorldMatrix = function (this: Placed, parents: boolean, children: boolean, force = false): void {
  if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
  place(this, force);
  if (children) for (const c of this.children) c.updateWorldMatrix(false, true, force);
};
