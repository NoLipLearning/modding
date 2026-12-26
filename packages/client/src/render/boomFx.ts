import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import { cloud } from './smokePuffs';
import { toonUnique } from './style';

type Car = NonNullable<Frame['cars']>[number];

/** Ambulances blown up that a scene can show at once (one, and one more that came for the first). */
const MAX = 2;
const FIRE = 16;
const RED = 9;
const HEART = 8;
const SMOKE = 20;
const SCRAP = 54;
const G = 9.8;
/** When its column of smoke has thinned out (s). */
const SMOKES_S = 75;

/** The same "random" number for the same piece every time, so both players and the video see the same bang. */
const rnd = (i: number, salt: number): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const spread = (i: number, salt: number) => rnd(i, salt) * 2 - 1;
const clamp = (k: number) => Math.min(1, Math.max(0, k));

/** What the van itself does: up off the road, down on its rims with a bounce, and a list to one side. */
export function wreckPose(age: number): { up: number; nose: number; lean: number } {
  const hop = (from: number, long: number, high: number) => {
    const k = (age - from) / long;
    return k <= 0 || k >= 1 ? 0 : 4 * high * k * (1 - k);
  };
  const down = clamp(age / 0.7);
  return {
    up: hop(0, 0.7, 1.15) + hop(0.7, 0.32, 0.16) - 0.16 * down,
    nose: -hop(0, 0.7, 0.24) + 0.03 * down,
    lean: hop(0.05, 0.65, 0.16) + 0.06 * down,
  };
}

/** Thrown at `v` from `p`: where it is by now, and what it has turned by (it stops when it lands). */
function thrown(
  p: THREE.Vector3,
  v: readonly [number, number, number],
  from: readonly [number, number, number],
  floor: number,
  age: number,
): number {
  // prettier-ignore
  const lands = (v[1] + Math.sqrt(v[1] * v[1] + 2 * G * Math.max(0, from[1] - floor))) / G;
  const t = Math.min(age, lands);
  // A little further along the road after that.
  const slid = age > lands ? 0.16 * (1 - Math.exp(-(age - lands) * 4)) : 0;
  p.set(
    from[0] + v[0] * (t + slid),
    Math.max(floor, from[1] + v[1] * t - (G / 2) * t * t),
    from[2] + v[2] * (t + slid),
  );
  return t + slid;
}

/**
 * An ambulance blowing up: a ball of fire, its doors and scraps of it all over the road, a wheel that carries on
 * without it, the stretcher out of the back on its own, and smoke you can see from blocks away. All of it is
 * worked out from how long ago it was, so co-op players, the replay and the incident video see the same one. It
 * is there from the start with nothing in it, and it adds no lights: one joining the scene is a freeze.
 */
export function createBoomFx(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'boomFx';
  scene.add(root);
  const glow = (color: number, k: number) =>
    toonUnique({ color: 0x111111, raw: true, emissive: color, emissiveIntensity: k });
  const slots = Array.from({ length: MAX }, () => {
    const g = new THREE.Group();
    g.visible = false;
    root.add(g);
    const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = false) => {
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.frustumCulled = false;
      m.castShadow = shadow;
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      g.add(m);
      return m;
    };
    const fire = many(cloud(), glow(0xff5208, 1), FIRE);
    const red = many(cloud(), glow(0xd92405, 0.75), RED);
    const heart = many(cloud(), glow(0xffc740, 1.25), HEART);
    const smoke = many(cloud(), toonUnique({ color: 0xffffff, raw: true, smooth: true }), SMOKE);
    const tint = new THREE.Color();
    for (let i = 0; i < SMOKE; i++) smoke.setColorAt(i, tint.set([0x26241f, 0x33302b, 0x45413b][i % 3]!));
    const scrap = many(new THREE.BoxGeometry(1, 1, 1), toonUnique({ color: 0xffffff, raw: true }), SCRAP, true); // prettier-ignore
    for (let i = 0; i < SCRAP; i++)
      scrap.setColorAt(i, tint.set([0xeeeee8, 0x2b2926, 0xc4231a, 0x858c96, 0x2f5fa8][i % 5]!));
    const box = (parent: THREE.Object3D, color: number, s: readonly number[], at: readonly number[]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), toonUnique({ color, raw: true }));
      m.position.set(at[0]!, at[1]!, at[2]!);
      m.castShadow = true;
      parent.add(m);
    };
    // Both back doors and one from the cab.
    const doors = [0, 1, 2].map((i) => {
      const d = new THREE.Group();
      const tall = i < 2 ? 1.62 : 1.3;
      box(d, 0xe4e3dc, [0.92, 0.06, tall], [0, 0, 0]);
      if (i < 2) for (const z of [-0.5, -0.2, 0.1]) box(d, 0xc4231a, [0.86, 0.07, 0.12], [0, 0, z]);
      box(d, 0x25282c, [0.6, 0.075, 0.42], [0, 0, tall * 0.28]);
      g.add(d);
      return d;
    });
    const wheel = new THREE.Group();
    const tyre = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.38, 0.24, 18).rotateZ(Math.PI / 2),
      toonUnique({ color: 0x17171a, raw: true }),
    );
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10).rotateZ(Math.PI / 2),
      toonUnique({ color: 0xb4bac4, raw: true }),
    );
    tyre.castShadow = true;
    wheel.add(tyre, rim);
    g.add(wheel);
    const cot = new THREE.Group();
    box(cot, 0x2f5fa8, [0.56, 0.1, 1.86], [0, 0.72, 0]);
    box(cot, 0xeeeee8, [0.58, 0.05, 1.1], [0, 0.76, -0.2]);
    box(cot, 0xeeeee8, [0.4, 0.09, 0.26], [0, 0.8, 0.76]);
    for (const x of [-0.24, 0.24]) {
      box(cot, 0xe6b422, [0.04, 0.04, 1.8], [x * 1.18, 0.66, 0]);
      for (const z of [-0.66, 0.66]) {
        box(cot, 0xb4bac4, [0.035, 0.6, 0.035], [x, 0.38, z]);
        box(cot, 0x17171a, [0.05, 0.14, 0.14], [x, 0.07, z]);
      }
    }
    g.add(cot);
    return { g, fire, red, heart, smoke, scrap, doors, wheel, cot };
  });

  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const eu = new THREE.Euler();
  const NONE = new THREE.Vector3(0, 0, 0);
  const put = (m: THREE.InstancedMesh, i: number, on: boolean) =>
    m.setMatrixAt(i, m4.compose(p, q, on ? s : NONE));

  return {
    /** Draws every wreck in this frame, `t` seconds into the call. */
    apply(cars: readonly Car[] | undefined, t: number): void {
      const wrecks = cars?.filter((c) => c.wreck !== undefined) ?? [];
      slots.forEach((slot, n) => {
        const c = wrecks[n];
        slot.g.visible = !!c;
        if (!c) return;
        const age = Math.max(0, t - c.wreck!);
        // In the van's own frame: its left is +x, its nose +z.
        slot.g.position.set(c.pos.x, c.pos.y, c.pos.z);
        slot.g.rotation.y = c.yaw;
        const burst = (m: THREE.InstancedMesh, count: number, salt: number, size: number, life: number) => {
          m.visible = age < life + 0.3;
          if (!m.visible) return;
          for (let i = 0; i < count; i++) {
            // (Already big in the first picture of it: the van behind it is black from that moment.)
            const k = (age + 0.09 - rnd(i, salt) * 0.12) / (life * (0.7 + rnd(i, salt + 1) * 0.5));
            const out = 1 - (1 - clamp(k)) ** 3;
            p.set(
              spread(i, salt + 2) * 3.1 * out,
              1.3 + (0.3 + rnd(i, salt + 3) * 3.4) * out,
              spread(i, salt + 4) * 3.9 * out,
            );
            q.setFromEuler(eu.set(i, i * 2.1 + age, 0));
            s.setScalar(size * (0.6 + rnd(i, salt + 5) * 0.7) * Math.min(1, k * 6) * (1 - clamp(k) ** 3));
            put(m, i, k > 0 && k < 1);
          }
          m.instanceMatrix.needsUpdate = true;
        };
        burst(slot.fire, FIRE, 1, 2.1, 0.75);
        burst(slot.red, RED, 41, 2, 0.95);
        burst(slot.heart, HEART, 11, 2.1, 0.5);
        slot.smoke.visible = age > 0.15 && age < SMOKES_S;
        if (slot.smoke.visible) {
          // One big mushroom of it to begin with, then a column that goes on and thins out.
          const thin = clamp((SMOKES_S - age) / 25);
          for (let i = 0; i < SMOKE; i++) {
            const round = age * 0.16 - 0.03 - (i < 9 ? 0 : (i - 9) / 11);
            const k = round <= 0 ? -1 : round % 1;
            const first = i < 9 && round < 1;
            const rise = first ? 1 - (1 - clamp(k * 2.4)) ** 2 : clamp(k);
            const wide = first ? 2.6 : 0.5;
            p.set(
              spread(i, 21) * wide * Math.min(1, rise * 2) + k * 2.6,
              (first ? 2 : 2.4) + rise * (first ? 5 + rnd(i, 22) * 2.5 : 13),
              spread(i, 23) * wide * Math.min(1, rise * 2),
            );
            q.setFromEuler(eu.set(0, i * 1.7 + age * 0.25, 0));
            const fat = first ? 1.5 + rnd(i, 24) : 0.7 + k * 2.1;
            s.setScalar(fat * thin * Math.min(1, k * 14) * (1 - clamp(k) ** 4));
            // (After the first round the nine of the mushroom join the column, spaced out in it.)
            put(slot.smoke, i, k > 0 && (first || i >= 9));
          }
          slot.smoke.instanceMatrix.needsUpdate = true;
        }
        for (let i = 0; i < SCRAP; i++) {
          const a = rnd(i, 31) * Math.PI * 2;
          const go = 2.5 + rnd(i, 32) * 8.5;
          const size = 0.09 + rnd(i, 33) * 0.26;
          const v = [Math.cos(a) * go, 3 + rnd(i, 34) * 7.5, Math.sin(a) * go] as const;
          const turned = thrown(p, v, [spread(i, 35) * 0.8, 1.2, spread(i, 36) * 2], 0.03, age);
          const spin = turned * (4 + rnd(i, 37) * 9);
          const lying = p.y <= 0.031 && age > 0.3;
          q.setFromEuler(eu.set(lying ? 0 : spin, spin * 0.7 + i, lying ? 0 : spin * 0.4));
          s.set(size, size * 0.16, size * (0.4 + rnd(i, 38) * 0.8));
          put(slot.scrap, i, true);
        }
        slot.scrap.instanceMatrix.needsUpdate = true;
        slot.doors.forEach((d, i) => {
          const from = [[0.5, 1.4, -3], [-0.5, 1.4, -3], [-1.1, 1.3, 1.2]][i] as [number, number, number]; // prettier-ignore
          const v = [[2.6, 7.4, -5.2], [-2.2, 5.6, -7], [-5.4, 8.8, 1.6]][i] as [number, number, number]; // prettier-ignore
          const turned = thrown(d.position, v, from, 0.04, age);
          const land = d.position.y <= 0.041 && age > 0.3;
          d.rotation.set(land ? 0 : turned * 7.3 + 1.5, turned * 2.2 + i, land ? 0 : turned * 3.1);
        });
        // The wheel: up, down, and off along the road on its own until it falls over.
        const wt = Math.max(0, age - 1.1);
        const roll = 9 * (1 - Math.exp(-wt * 0.55));
        const flat = clamp((age - 5.2) / 0.5);
        const air = clamp(age / 1.1);
        slot.wheel.position.set(
          1.2 + air * 1.3,
          0.38 * (1 - flat) + 0.12 * flat + 4 * 2.6 * air * (1 - air) + Math.abs(Math.sin(wt * 7)) * 0.3 * Math.exp(-wt * 2.4), // prettier-ignore
          1.6 + air * 3 + roll,
        );
        const wob = Math.sin(age * 8) * 0.12 * clamp((age - 3) / 2) * (1 - flat);
        slot.wheel.rotation.set((air * 3 + roll) / 0.38, 0, 0);
        slot.wheel.rotation.order = 'ZXY';
        slot.wheel.rotation.z = (Math.PI / 2) * flat + wob;
        // The stretcher: straight out of the back, and away down the road as if nothing had happened.
        const out = 7.5 * (1 - Math.exp(-age * 0.8));
        const drop = clamp(age / 0.45);
        slot.cot.position.set(0.1 + out * 0.09, 0.56 * (1 - drop * drop) + Math.abs(Math.sin(age * 9)) * 0.07 * Math.exp(-age * 1.6), -1.4 - out); // prettier-ignore
        slot.cot.rotation.y = Math.PI + out * 0.05;
      });
    },
    /** Wrecks showing (tests). */
    shown: () => slots.filter((x) => x.g.visible).length,
  };
}
export type BoomFx = ReturnType<typeof createBoomFx>;

let soot: { shell: THREE.Material; dark: THREE.Material; gone: THREE.Material } | null = null;
const signs = new WeakMap<THREE.Texture, THREE.Material>();
/** Burnt out: everything on it black, its glass and lamps gone, and what it said on the side still just about legible. */
export function char(van: THREE.Object3D): void {
  soot ??= {
    shell: toonUnique({ color: 0x3a3531, raw: true }),
    dark: toonUnique({ color: 0x1b1918, raw: true }),
    gone: toonUnique({ color: 0x100f0f, raw: true }),
  };
  const s = soot;
  van.traverse((o) => {
    if (o.name === 'ambulanceDoor') o.visible = false;
    if (o.name === 'ambulanceCabDoor') {
      // One is lying in the road; the other hangs by a hinge.
      if (o.position.x < 0) o.visible = false;
      else o.rotation.set(0.1, -1.5, 0.12);
    }
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const was = m.material as THREE.MeshToonMaterial;
    if (o.userData.part) m.visible = false;
    else if (was.map && was.alphaTest) {
      let sign = signs.get(was.map);
      if (!sign)
        signs.set(was.map, (sign = toonUnique({ map: was.map, color: 0x5d544c, transparent: true, alphaTest: 0.3 }))); // prettier-ignore
      m.material = sign;
    } else if (was.map) return;
    else if (o.name === 'ambulanceBox' || /:(white|counter|chrome|plate|stripe|pad)$/.test(o.name))
      m.material = s.shell; // prettier-ignore
    else if (/:(red|white2|amber|clear|lamp|head|tail|screen|trace)$/.test(o.name)) m.material = s.gone;
    else m.material = s.dark;
  });
}
