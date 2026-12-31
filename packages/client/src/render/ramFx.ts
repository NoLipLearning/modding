import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { groundY } from './terrain';
import { toon } from './style';

/**
 * Metal on metal: a runaway backing into a patrol car. A flash of sparks, headlight glass, bits of
 * grille and bumper bouncing off down the road, a puff of dust, and the patrol car's radiator
 * steaming from then on. Worked out from how long ago it was, so a replay shows the same thing.
 */
const SPARKS = 26;
const BITS = 14;
const GLASS = 20;
const DUST = 14;
const STEAM = 12;
const rnd = (i: number, salt: number): number => {
  const s = Math.sin(i * 91.7 + salt * 217.3) * 43758.5453;
  return s - Math.floor(s);
};
const G = 9.8;

/** Where it was, and how long ago (s). */
type Hit = { x: number; z: number; age: number };

export function createRamFx(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'ramFx';
  root.visible = false;
  scene.add(root);
  // In Unity the dust and the steam are C#'s, like all other smoke. Those here are then never shown.
  const haze = elsewhere.haze?.();
  if (haze) root.add(haze.mesh);
  const from = new THREE.Vector3();
  const at = new THREE.Vector3();
  const make = (n: number, geo: THREE.BufferGeometry, mat: (i: number) => THREE.Material) =>
    Array.from({ length: n }, (_x, i) => {
      const m = new THREE.Mesh(geo, mat(i));
      root.add(m);
      return m;
    });
  const box = new THREE.BoxGeometry(1, 1, 1);
  const ball = new THREE.IcosahedronGeometry(1, 1);
  const spark = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  const sparks = make(SPARKS, box, () => spark);
  const paints = [toon(0x15181d), toon(0xc7ccd3), toon(0x33373d)];
  const bits = make(BITS, box, (i) => paints[i % paints.length]!);
  const clear = new THREE.MeshBasicMaterial({ color: 0xe6f4f8, transparent: true, opacity: 0.85 });
  const red = new THREE.MeshBasicMaterial({ color: 0xc92a22 });
  const glass = make(GLASS, box, (i) => (i % 3 ? clear : red));
  const cloud = (color: number) => () =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });
  const dust = make(DUST, ball, cloud(0xb9ae9c));
  const steam = make(STEAM, ball, cloud(0xf4f6f7));
  for (const m of [...dust, ...steam]) m.renderOrder = 3;

  /** A thing thrown at `t = 0` that bounces once and lies where it lands. */
  const thrown = (m: THREE.Mesh, i: number, age: number, up: number, out: number, rest: number) => {
    const a = rnd(i, 1) * Math.PI * 2;
    const v = out * (0.35 + rnd(i, 2));
    const vy = up * (0.5 + rnd(i, 3) * 0.7);
    const air = (vy + Math.sqrt(vy * vy + 2 * G * 0.6)) / G;
    const hop = (vy * 0.3 * 2) / G;
    const t = Math.min(age, air + hop);
    const y = t < air ? 0.6 + vy * t - (G / 2) * t * t : vy * 0.3 * (t - air) - (G / 2) * (t - air) ** 2;
    const go = t < air ? v * t : v * air + v * 0.35 * (t - air);
    m.position.set(Math.cos(a) * go, Math.max(rest, y + rest), Math.sin(a) * go);
    const k = t / (air + hop);
    m.rotation.set(k < 1 ? k * 9 * (rnd(i, 4) - 0.5) : 0, rnd(i, 5) * 6 + k * 5, k < 1 ? k * 7 : 0);
    return t < air;
  };

  return {
    /** Draws it that long after. `car`: the patrol car that was hit, for the steam. */
    apply(hit: Hit | undefined, car?: { pos: { x: number; z: number }; yaw: number }): void {
      const age = hit?.age ?? -1;
      haze?.start();
      root.visible = !!hit && age >= 0;
      if (!hit || age < 0) return;
      const y0 = groundY(hit.x, hit.z);
      root.position.set(hit.x, y0, hit.z);
      const lump = (
        m: THREE.Mesh,
        k: number,
        x: number,
        y: number,
        z: number,
        r: number,
        color: number,
        turn: number,
      ) => {
        m.visible = false;
        const big = m.scale.x * r * Math.min(1, (1 - k) * 3.2) * Math.min(1, k * 14);
        haze!.put(from.set(x, y, z), at.copy(m.position).add(root.position), big, color, false, turn, age);
      };
      sparks.forEach((m, i) => {
        const life = 0.25 + rnd(i, 6) * 0.35;
        m.visible = age < life;
        thrown(m, i, age, 4.5, 6, 0.02);
        const k = 1 - age / life;
        m.scale.set(0.02, 0.02, 0.05 + 0.2 * k);
      });
      bits.forEach((m, i) => {
        m.scale.set(0.08 + rnd(i, 7) * 0.26, 0.03 + rnd(i, 8) * 0.05, 0.05 + rnd(i, 9) * 0.12);
        thrown(m, i + 40, age, 3.6, 3.4, 0.03);
      });
      glass.forEach((m, i) => {
        m.scale.set(0.035 + rnd(i, 7) * 0.05, 0.012, 0.03 + rnd(i, 8) * 0.05);
        thrown(m, i + 80, age, 2.4, 2.6, 0.012);
      });
      dust.forEach((m, i) => {
        const k = Math.min(1, age / (0.8 + rnd(i, 12) * 0.6));
        const a = (i / DUST) * Math.PI * 2 + rnd(i, 13);
        const far = 0.3 + rnd(i, 14) * 0.5 + k * 1.3;
        m.visible = k < 1;
        m.scale.setScalar(0.1 + rnd(i, 15) * 0.12 + k * 0.28);
        m.position.set(Math.cos(a) * far, 0.12 + k * (0.2 + rnd(i, 16) * 0.4), Math.sin(a) * far);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - k);
        if (haze && k < 1) lump(m, k, hit.x, y0 + 0.4, hit.z, 1, 0xb9ae9c, i * 2.4);
      });
      // Out from under the bonnet, wherever the car has got to.
      steam.forEach((m, i) => {
        m.visible = !!car && age > 0.25;
        if (!car) return;
        const k = (age * 0.55 + i / STEAM) % 1;
        const f = 1.75 - k * 0.5;
        const x = car.pos.x + Math.sin(car.yaw) * f + (rnd(i, 10) - 0.5) * 0.7;
        const z = car.pos.z + Math.cos(car.yaw) * f + (rnd(i, 11) - 0.5) * 0.7;
        m.position.set(x - hit.x, 0.92 + k * 1.3 + groundY(x, z) - y0, z - hit.z);
        m.scale.setScalar(0.06 + k * 0.26);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - k) * Math.min(1, k * 8);
        if (haze) lump(m, k, x, 1 + groundY(x, z), z, age > 0.25 ? 0.9 : 0, 0xf4f6f7, i * 1.9);
      });
    },
  };
}
export type RamFx = ReturnType<typeof createRamFx>;
