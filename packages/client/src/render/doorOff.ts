import { viewPass } from './viewPass';
const native = viewPass('doors', 8);
import type * as THREE from 'three';

type Def = { hinge: { x: number; z: number }; rotY: number; width: number };
type Off = { k: number; side: number };

const ease = (k: number, from: number, to: number) => {
  const t = Math.max(0, Math.min(1, (k - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Applies the simulation's swing and lift samples without integrating frame time. */
export function nativeDoor(g: THREE.Object3D, def: Def, angle: number, off?: Off, initial = false): boolean {
  if (!native) return false;
  const b = native.data;
  b[0] = def.hinge.x;
  b[1] = def.hinge.z;
  b[2] = def.rotY;
  b[3] = def.width;
  b[4] = angle;
  b[5] = +!!off;
  b[6] = off?.k ?? 0;
  b[7] = off?.side ?? 0;
  native.run(0, 8, 5);
  g.position.set(b[0], b[1], b[2]);
  if (initial) g.rotation.y = b[4]!;
  else g.rotation.set(b[3], b[4], 0, 'YXZ');
  return true;
}

/**
 * A door as it stands: swung to `angle`, or lifted off (sim `liftDoor`). Then it comes up with a jerk, out of its
 * frame, along the wall and down again, and is left leaning there beside the doorway.
 */
export function placeDoor(g: THREE.Object3D, def: Def, angle: number, off?: Off): void {
  if (nativeDoor(g, def, angle, off)) return;
  g.rotation.set(0, def.rotY + angle, 0, 'YXZ');
  g.position.set(def.hinge.x, 0, def.hinge.z);
  if (!off) return;
  const up = ease(off.k, 0, 0.12) - ease(off.k, 0.86, 1);
  const out = ease(off.k, 0.1, 0.35) * off.side;
  const along = ease(off.k, 0.3, 0.85) * (def.width + 0.08);
  const [s, c] = [Math.sin(def.rotY), Math.cos(def.rotY)];
  // Leaning: its foot stands further out than its top.
  const lean = ease(off.k, 0.7, 1) * 0.07;
  g.position.x += c * along + s * out * (0.12 + lean * 2);
  g.position.z += -s * along + c * out * (0.12 + lean * 2);
  g.position.y += up * 0.13;
  g.rotation.x = -off.side * lean + Math.sin(off.k * 40) * 0.03 * up;
}
