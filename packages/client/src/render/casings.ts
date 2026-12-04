import * as THREE from 'three';
import { toon } from './style';

export type Casings = {
  /** A spent case flips out of the ejection port (a world position) and lands at `groundY`. */
  eject(port: THREE.Vector3, groundY: number): void;
  update(dt: number): void;
  /** Cases in the air or on the ground. */
  count(): number;
  /** How many cases have hit the ground so far (each counts once, on its first bounce). */
  landed(): number;
};

/** Spent cases: a small pool, thrown up and to the right of the camera, bouncing once or twice where they land. */
export function createCasings(camera: THREE.Camera): Casings {
  type Casing = {
    mesh: THREE.Mesh;
    vel: THREE.Vector3;
    spin: THREE.Vector3;
    ground: number;
    age: number;
    hops: number;
  };
  const casings: Casing[] = [];
  let landed = 0;
  const casingGeo = new THREE.CapsuleGeometry(0.0055, 0.016, 2, 6);
  const casingMat = toon(0xc9a23a, { raw: true, emissive: 0xc9a23a, emissiveIntensity: 0.4 });
  const CASING_LIFE = 4;
  const root = (): THREE.Object3D => {
    let o: THREE.Object3D = camera;
    while (o.parent) o = o.parent;
    return o;
  };
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const camBack = new THREE.Vector3();
  const eject = (port: THREE.Vector3, groundY: number): void => {
    let c = casings.find((k) => !k.mesh.visible);
    if (!c) {
      if (casings.length < 8) {
        const mesh = new THREE.Mesh(casingGeo, casingMat);
        mesh.visible = false;
        c = { mesh, vel: new THREE.Vector3(), spin: new THREE.Vector3(), ground: 0, age: 0, hops: 0 };
        casings.push(c);
      } else c = casings.reduce((a, k) => (k.age > a.age ? k : a));
    }
    const scene = root();
    if (c.mesh.parent !== scene) scene.add(c.mesh);
    c.mesh.position.copy(port);
    camera.matrixWorld.extractBasis(camRight, camUp, camBack);
    const r = (n: number) => 1 + (Math.random() - 0.5) * n;
    c.vel
      .copy(camRight)
      .multiplyScalar(1.5 * r(0.5))
      .addScaledVector(camUp, 1.7 * r(0.4))
      .addScaledVector(camBack, 0.5 * r(1));
    c.spin.set(14 * r(1), 9 * r(1), 20 * r(1));
    c.ground = groundY + 0.006;
    c.age = 0;
    c.hops = 0;
    c.mesh.visible = true;
  };
  const update = (dt: number): void => {
    for (const c of casings) {
      if (!c.mesh.visible) continue;
      c.age += dt;
      if (c.age > CASING_LIFE) {
        c.mesh.visible = false;
        continue;
      }
      if (c.hops > 2) continue;
      c.vel.y -= 9.8 * dt;
      c.mesh.position.addScaledVector(c.vel, dt);
      c.mesh.rotation.x += c.spin.x * dt;
      c.mesh.rotation.y += c.spin.y * dt;
      c.mesh.rotation.z += c.spin.z * dt;
      if (c.mesh.position.y < c.ground && c.vel.y < 0) {
        c.mesh.position.y = c.ground;
        c.hops++;
        if (c.hops === 1) landed++;
        c.vel.y *= -0.38;
        c.vel.x *= 0.55;
        c.vel.z *= 0.55;
        c.spin.multiplyScalar(0.5);
        // At rest it lies flat.
        if (c.hops > 2) c.mesh.rotation.set(Math.PI / 2, 0, c.mesh.rotation.z);
      }
    }
  };
  return { eject, update, count: () => casings.filter((c) => c.mesh.visible).length, landed: () => landed };
}
