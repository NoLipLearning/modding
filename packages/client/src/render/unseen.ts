import * as THREE from 'three';

/**
 * Faces nobody can see are not moved in every picture. Where the picture is taken from is only certain when it is about
 * to be drawn (a replay cuts, a drone turns round), so whoever was left out waits here until then, and whoever is in the
 * picture after all gets their face first. Only for what is drawn: nothing in the rules may ask this.
 */
const eye = new THREE.Vector3();
const to = new THREE.Vector3();
let looking = false;
type Left = { root: THREE.Object3D; neck: THREE.Object3D; move: () => void };
const left: Left[] = [];
/** Whoever is this far (m) behind the lens is not in its picture, whichever way they lie or reach. */
const BEHIND = 4;
/** From here on (m) a face is a dot or two. */
const FAR = 70;

function from(camera: THREE.Camera): void {
  camera.getWorldPosition(eye);
  camera.getWorldDirection(to);
}
const out = (x: number, y: number, z: number): boolean => {
  const [dx, dy, dz] = [x - eye.x, y - eye.y, z - eye.z];
  return dx * to.x + dy * to.y + dz * to.z < -BEHIND || Math.hypot(dx, dy, dz) > FAR;
};

/** A new picture begins, most likely taken from here. */
export function lens(camera: THREE.Camera): void {
  from(camera);
  looking = true;
  left.length = 0;
}
/** Is the picture taken elsewhere? By where they are now, and by where their head was drawn last (a fall leaves the root behind). */
export function unseen(root: THREE.Object3D, neck: THREE.Object3D): boolean {
  if (!looking || !(root.parent instanceof THREE.Scene)) return false;
  const [p, e] = [root.position, neck.matrixWorld.elements];
  return !root.visible || (out(p.x, p.y, p.z) && out(e[12]!, e[13]!, e[14]!));
}
/** Leaves somebody out, unless the picture turns out to show them. */
export const leaveOut = (l: Left): void => void left.push(l);
/** The picture is drawn now, from here: right before everything is put in its place. */
export function drawnFrom(camera: THREE.Camera): void {
  if (!looking) return;
  from(camera);
  for (const { root, neck, move } of left) if (!unseen(root, neck)) move();
  left.length = 0;
  looking = false;
}
