import * as THREE from 'three';
import { toon, toonUnique } from './style';

/**
 * What "Render aid" looks like: a med bag lands beside the patient, the officer's gloved hands
 * press a pad onto the wound, and a taped dressing stays on the body afterwards. Picture only: the
 * rules mark the patient as helped the moment the key is pressed, exactly as before.
 */
export type AidSpot = { pivot: THREE.Object3D; local: THREE.Vector3; normal: THREE.Vector3 };
export type AidScene = {
  /** `spot` is the wound to dress (or null: chest of `body`). With `animate` false it jumps to the end. */
  start(spot: AidSpot | null, body: THREE.Object3D, eye: THREE.Vector3 | null, animate: boolean): void;
  update(dt: number, eye: THREE.Vector3 | null): void;
  reset(): void;
  /** Things left on show (the bag and the dressing). */
  count(): number;
  /** 0 when idle, otherwise seconds into the animation (for tests). */
  time(): number;
};

/** Seconds: bag lands, pad goes on, hands press, hands leave. */
const T_BAG = 0.45;
const T_PAD = 1.1;
const T_DONE = 4.4;
const AID_SECONDS = 5;

export function createAidScene(scene: THREE.Scene): AidScene {
  const red = toon(0xc41a1a);
  const white = toon(0xf2f0ea);
  const dark = toon(0x16181c);
  const glove = toonUnique({ color: 0x3f74d6, raw: true });
  const sleeve = toonUnique({ color: 0x27375f, raw: true });
  const stain = new THREE.MeshBasicMaterial({ color: 0x8a0606 });

  // The med bag: a red duffel with a white cross, a carry strap and a lid that flips open.
  const bag = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.22), red);
  shell.position.y = 0.1;
  const lid = new THREE.Group();
  lid.position.set(0, 0.2, -0.11);
  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.22), red);
  lidTop.position.set(0, 0.012, 0.11);
  const crossA = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.006, 0.04), white);
  const crossB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.006, 0.13), white);
  crossA.position.set(0, 0.028, 0.11);
  crossB.position.set(0, 0.028, 0.11);
  lid.add(lidTop, crossA, crossB);
  const sideA = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.006), white);
  const sideB = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.11, 0.006), white);
  sideA.position.set(0, 0.1, 0.113);
  sideB.position.set(0, 0.1, 0.113);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.012, 5, 10, Math.PI), dark);
  strap.position.set(0, 0.2, 0);
  const rolls = [-0.09, 0, 0.09].map((x) => {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), white);
    r.position.set(x, 0.2, 0.02);
    return r;
  });
  bag.add(shell, lid, sideA, sideB, strap, ...rolls);
  bag.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  bag.visible = false;
  scene.add(bag);

  // The dressing: a pad that soaks through a little, with two strips of tape once it is on.
  const pad = new THREE.Group();
  const gauze = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.03), white);
  const soak = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), stain);
  soak.position.z = 0.016;
  const tapes = [0.5, -0.5].map((a) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.035, 0.008), white);
    t.rotation.z = a;
    t.position.z = 0.016;
    return t;
  });
  pad.add(gauze, soak, ...tapes);
  pad.visible = false;
  scene.add(pad);

  // The officer's arms: sleeves from under the camera to two gloved hands on the pad.
  const arms = [0, 1].map(() => {
    const g = new THREE.Group();
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 1, 8), sleeve);
    fore.rotation.x = Math.PI / 2;
    fore.position.z = 0.5;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), glove);
    hand.scale.set(1.15, 0.7, 1.5);
    g.add(fore, hand);
    g.visible = false;
    scene.add(g);
    return { g, fore, hand };
  });

  let t = 0;
  let live = false;
  let spot: AidSpot | null = null;
  let home: THREE.Object3D | null = null;
  const bagAt = new THREE.Vector3();
  const wound = new THREE.Vector3();
  const out = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const FORWARD = new THREE.Vector3(0, 0, 1);

  /** Where the wound is right now and which way it faces, in the world. */
  const locate = () => {
    if (!spot || !home) return;
    spot.pivot.updateWorldMatrix(true, false);
    wound.copy(spot.local);
    spot.pivot.localToWorld(wound);
    out.copy(spot.normal).transformDirection(spot.pivot.matrixWorld);
    // A wound facing the floor cannot be reached: dress the side that faces up instead.
    if (out.y < -0.2) out.set(0, 1, 0);
  };
  const stick = () => {
    if (!spot) return;
    // Taped on: from here it rides the limb it is on.
    locate();
    pad.position.copy(wound).addScaledVector(out, 0.03);
    pad.quaternion.setFromUnitVectors(FORWARD, out);
    spot.pivot.attach(pad);
    tapes.forEach((x) => (x.visible = true));
    soak.scale.setScalar(1);
  };
  const finish = () => {
    live = false;
    t = 0;
    arms.forEach((a) => (a.g.visible = false));
    lid.rotation.x = -1.9;
    bag.position.copy(bagAt);
    stick();
  };

  return {
    start(s, body, eye, animate) {
      this.reset();
      body.updateWorldMatrix(true, true);
      spot = s ?? { pivot: body, local: new THREE.Vector3(0, 0.3, 0.12), normal: new THREE.Vector3(0, 0, 1) };
      home = body;
      locate();
      // The bag sits on the ground beside the patient, on the officer's side.
      tmp
        .copy(eye ?? wound)
        .sub(wound)
        .setY(0);
      if (tmp.lengthSq() < 0.01) tmp.set(0, 0, 1);
      tmp.normalize();
      bagAt.set(wound.x + tmp.x * 0.35 - tmp.z * 0.45, 0, wound.z + tmp.z * 0.35 + tmp.x * 0.45);
      bag.rotation.y = Math.atan2(tmp.x, tmp.z) + 0.5;
      bag.visible = true;
      pad.visible = true;
      scene.add(pad);
      tapes.forEach((x) => (x.visible = false));
      soak.scale.setScalar(0.01);
      live = true;
      t = 0;
      if (!animate) finish();
    },
    update(dt, eye) {
      if (!live) return;
      t += dt;
      locate();
      // Walked off mid-dressing: it is finished without the hands.
      if (t >= T_DONE || (eye && eye.distanceTo(wound) > 3.2)) return finish();
      // 1. The bag drops in, bounces once, and the lid flips open.
      const k = Math.min(1, t / T_BAG);
      bag.position.set(
        bagAt.x,
        (1 - k) * (1 - k) * 0.7 + Math.abs(Math.sin(k * 6.3)) * 0.05 * (1 - k),
        bagAt.z,
      );
      lid.rotation.x = -1.9 * THREE.MathUtils.smoothstep(t, T_BAG, T_BAG + 0.3);
      // 2. The pad comes out of the bag and onto the wound.
      const p = THREE.MathUtils.smoothstep(t, T_BAG + 0.2, T_PAD);
      const press = t > T_PAD ? Math.max(0, Math.sin((t - T_PAD) * 7)) * 0.012 : 0;
      tmp.copy(wound).addScaledVector(out, 0.03 - press);
      pad.position.set(bagAt.x, 0.25, bagAt.z).lerp(tmp, p);
      pad.position.y += Math.sin(p * Math.PI) * 0.18;
      pad.quaternion.setFromUnitVectors(FORWARD, out);
      pad.visible = t > T_BAG + 0.2;
      soak.scale.setScalar(Math.max(0.01, THREE.MathUtils.smoothstep(t, T_PAD + 0.4, T_DONE)));
      // 3. Both hands on it, pushing down, then away.
      const leave = THREE.MathUtils.smoothstep(t, T_DONE - 0.5, T_DONE);
      arms.forEach((a, i) => {
        a.g.visible = !!eye && t > T_BAG + 0.1;
        if (!eye) return;
        const sideways = tmp
          .copy(out)
          .cross(new THREE.Vector3(0, 1, 0.01))
          .normalize();
        const from = new THREE.Vector3(eye.x, eye.y - 0.5, eye.z).addScaledVector(sideways, i ? 0.3 : -0.3);
        const to = pad.position
          .clone()
          .addScaledVector(out, 0.04)
          .addScaledVector(sideways, i ? 0.07 : -0.07)
          .lerp(from, leave * 0.7);
        const len = Math.max(0.05, from.distanceTo(to));
        a.g.position.copy(to);
        a.g.quaternion.copy(q.setFromUnitVectors(FORWARD, from.sub(to).normalize()));
        a.fore.scale.set(1, len, 1);
        a.fore.position.z = len / 2;
      });
    },
    reset() {
      live = false;
      t = 0;
      spot = null;
      home = null;
      bag.visible = false;
      pad.visible = false;
      scene.add(pad);
      arms.forEach((a) => (a.g.visible = false));
    },
    count: () => (bag.visible ? 1 : 0) + (pad.visible ? 1 : 0),
    time: () => (live ? t : 0),
  };
}

export { AID_SECONDS };
