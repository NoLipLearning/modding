import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { toon } from './style';

/** A smashed front in a frame: where the car went in, the way it faced, and how long ago (s). */
type Crash = { x: number; z: number; yaw: number; age: number };

/** Smashed fronts a scene can show at once (one pursuit a shift, and a spare). */
const MAX = 2;
const RUBBLE = 16;
const GLASS = 22;
const DUST = 8;
const STEAM = 5;
const SMOKE = 7;

/** The same "random" number for the same slot every time, so both players see the same mess. */
const rnd = (i: number, salt: number): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const ease = (k: number) => 1 - (1 - k) * (1 - k);

/**
 * What a car leaves when it goes into a building (trunk and spikes plan, K4): rubble and glass
 * round its nose, a burst of dust, steam from the bonnet, a hubcap rolling off, and a column of
 * smoke you can see from blocks away. Everything is a function of the crash's age, so it looks the
 * same for both co-op players and in the incident video. No lights are added.
 */
export function createCrashFx(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'crashFx';
  scene.add(root);
  // In Unity these clouds are C#'s, like all other smoke: solid, and they stop at the wall. Those here are then never shown.
  const haze = elsewhere.haze?.();
  if (haze) root.add(haze.mesh);
  const chunk = new THREE.BoxGeometry(1, 1, 1);
  const shard = new THREE.BufferGeometry();
  shard.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, 0.12, 0.1, 0, -0.06, -0.09, 0, -0.05], 3),
  );
  shard.computeVertexNormals();
  const puff = new THREE.IcosahedronGeometry(1, 0);
  const cap = new THREE.CylinderGeometry(0.19, 0.19, 0.03, 10);
  const brick = [toon(0x8a5a44), toon(0x9b9488), toon(0x5c5750)];
  const glassMat = new THREE.MeshBasicMaterial({
    color: 0xcfe9f2,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
  });
  const steel = toon(0xb9bec6);
  const cloud = (color: number) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false });

  const slots = Array.from({ length: MAX }, () => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    const rubble = Array.from({ length: RUBBLE }, (_x, i) => {
      const m = new THREE.Mesh(chunk, brick[i % brick.length]!);
      m.scale.set(0.18 + rnd(i, 1) * 0.42, 0.12 + rnd(i, 2) * 0.3, 0.16 + rnd(i, 3) * 0.4);
      m.rotation.set(rnd(i, 4) * 0.6, rnd(i, 5) * 6.28, rnd(i, 6) * 0.6);
      g.add(m);
      return m;
    });
    const glass = Array.from({ length: GLASS }, (_x, i) => {
      const m = new THREE.Mesh(shard, glassMat);
      m.rotation.y = rnd(i, 7) * 6.28;
      m.scale.setScalar(0.7 + rnd(i, 8) * 1.6);
      g.add(m);
      return m;
    });
    const clouds = (n: number, color: number) =>
      Array.from({ length: n }, () => {
        const m = new THREE.Mesh(puff, cloud(color));
        m.renderOrder = 3;
        g.add(m);
        return m;
      });
    const dust = clouds(DUST, 0xb9a78c);
    const steam = clouds(STEAM, 0xf2f4f5);
    const smoke = clouds(SMOKE, 0x2a2a2c);
    const hubcap = new THREE.Mesh(cap, steel);
    g.add(hubcap);
    return { g, rubble, glass, dust, steam, smoke, hubcap };
  });

  const mat = (m: THREE.Mesh) => m.material as THREE.MeshBasicMaterial;
  const from = new THREE.Vector3();
  const at = new THREE.Vector3();

  return {
    /** Draws the smashed fronts in this frame. */
    apply(crashes: readonly Crash[] | undefined): void {
      haze?.start();
      slots.forEach((s, n) => {
        const c = crashes?.[n];
        s.g.visible = !!c;
        if (!c) return;
        // Local +z is the way the car was going (into the wall); the wall is at z = 0.
        s.g.position.set(c.x, 0, c.z);
        s.g.rotation.y = c.yaw;
        const age = Math.max(0, c.age);
        if (haze) s.g.updateMatrixWorld();
        /** A cloud `m` as it was worked out, `k` of its life gone: C# has no half see-through ones, so they shrink away instead. */
        const lump = (m: THREE.Mesh, k: number, r: number, color: number, turn: number) => {
          m.visible = false;
          const big = m.scale.x * r * Math.min(1, (1 - k) * 3.2) * Math.min(1, k * 14);
          // It all comes out from in front of the wall.
          haze!.put(s.g.localToWorld(from.set(0, 1, -1.1)), s.g.localToWorld(at.copy(m.position)), big, color, false, turn, age); // prettier-ignore
        };
        const out = ease(Math.min(1, age / 0.45));
        s.rubble.forEach((m, i) => {
          // Thrown back out of the hole and to both sides, thickest by the nose.
          const x = (rnd(i, 9) - 0.5) * 4.6;
          const z = 0.5 - rnd(i, 10) * 3.4;
          const hop = Math.sin(Math.min(1, age / 0.45) * Math.PI) * (0.4 + rnd(i, 11) * 0.9);
          m.position.set(x * out, m.scale.y / 2 + hop, 0.4 + (z - 0.4) * out);
        });
        s.glass.forEach((m, i) => {
          const x = (rnd(i, 12) - 0.5) * 6;
          const z = 0.2 - rnd(i, 13) * 5;
          m.position.set(x * out, 0.02, z * out);
        });
        s.dust.forEach((m, i) => {
          const k = Math.min(1, age / (2.6 + rnd(i, 14) * 1.6));
          const r = 0.5 + ease(k) * (2 + rnd(i, 15) * 1.8);
          m.scale.setScalar(r);
          m.position.set(
            (rnd(i, 16) - 0.5) * 3.4,
            0.6 + ease(k) * (1 + rnd(i, 17) * 1.6),
            -0.6 - rnd(i, 18) * 1.6,
          );
          mat(m).opacity = 0.6 * (1 - k);
          m.visible = k < 1;
          if (haze && k < 1) lump(m, k, 0.42, 0xb9a78c, i * 2.4);
        });
        s.steam.forEach((m, i) => {
          const k = (((age * 0.42 + i / STEAM) % 1) + 1) % 1;
          m.scale.setScalar(0.25 + k * 0.9);
          m.position.set((rnd(i, 19) - 0.5) * 0.5 + k * 0.4, 1 + k * 2.8, -1.1);
          mat(m).opacity = age < 0.4 ? 0 : 0.5 * (1 - k);
          if (haze) lump(m, k, age < 0.4 ? 0 : 0.6, 0xf2f4f5, i * 1.9);
        });
        s.smoke.forEach((m, i) => {
          const k = (((age * 0.14 + i / SMOKE) % 1) + 1) % 1;
          m.scale.setScalar(0.8 + k * 3);
          m.position.set(k * 2.2 + (rnd(i, 20) - 0.5) * 0.6, 1.6 + k * 15, -0.4 + (rnd(i, 21) - 0.5) * 0.6);
          // It builds over the first few seconds, then keeps going until the shift ends.
          mat(m).opacity = Math.min(1, Math.max(0, (age - 1.2) / 3)) * 0.55 * (1 - k) * Math.min(1, k * 6);
          if (haze) lump(m, k, 0.62 * Math.min(1, Math.max(0, (age - 1.2) / 3)), 0x2a2a2c, i * 1.7);
        });
        // The hubcap: off down the road on its edge, wobbling, then flat on its side.
        const roll = 7 * (1 - Math.exp(-age * 0.9));
        const flat = Math.min(1, Math.max(0, (age - 3.2) / 0.5));
        s.hubcap.position.set(-1.3 - roll * 0.45, 0.19 * (1 - flat) + 0.015, -2 - roll);
        s.hubcap.rotation.set(0, 0.4, (Math.PI / 2) * (1 - flat) + Math.sin(age * 9) * 0.08 * (1 - flat));
      });
    },
    /** Smashed fronts showing (tests). */
    shown: () => slots.filter((s) => s.g.visible).length,
  };
}
export type CrashFx = ReturnType<typeof createCrashFx>;
