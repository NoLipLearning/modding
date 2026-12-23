import * as THREE from 'three';
import type { SetParams, SetView } from './setKit';
import { paint, PartKit } from './partKit';

/**
 * Fire, for anyone and anything in a call. `flames` and `smoulder` are worn (somebody is alight, or
 * has just been put out); `groundFire` is a piece: burning petrol on the ground. Drawn flames: flat
 * bright tongues, dark orange outside and pale yellow inside, that always point up whichever way the
 * body lies. All of it is a function of the time, so co-op players and the incident video see the
 * same fire. No lights are added.
 */
const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 233.1) * 43758.5453;
  return v - Math.floor(v);
};
const cycle = (v: number) => ((v % 1) + 1) % 1;

let mats: { layers: THREE.Material[]; smoke: THREE.Material } | null = null;
function materials() {
  if (!mats) {
    const flame = (color: number) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
    mats = {
      layers: [flame(0xff5a0a), flame(0xffa51c), flame(0xfff0a0)],
      smoke: new THREE.MeshBasicMaterial({
        color: 0x2c2a2a,
        transparent: true,
        opacity: 0.3,
        depthWrite: false,
      }),
    };
  }
  return mats;
}

/** A tongue of flame one metre tall, standing on the origin: fat low down, drawn to a bent point. */
function tongue(): THREE.BufferGeometry {
  const g = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.17, 0.06],
      [0.24, 0.2],
      [0.2, 0.42],
      [0.11, 0.68],
      [0.0, 1],
    ].map(([x, y]) => new THREE.Vector2(x, y)),
    7,
  );
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.13 * p.getY(i) ** 2);
  return g;
}

export type Seat = { x: number; y: number; z: number; h: number };
export type FireDraw = { group: THREE.Group; draw(t: number, size: number, smoke: number): void };

/** Tongues burning on these seats, with smoke going up from the middle to `top`. */
export function fire(name: string, seats: Seat[], top: number, puffs: number): FireDraw {
  const { layers, smoke } = materials();
  const group = new THREE.Group();
  group.name = name;
  const shape = tongue();
  const tongues = layers.map((mat) => {
    const m = new THREE.InstancedMesh(shape, mat, seats.length);
    m.frustumCulled = false;
    group.add(m);
    return m;
  });
  const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), smoke, puffs);
  clouds.frustumCulled = false;
  clouds.renderOrder = 3;
  group.add(clouds);
  const at = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  // Each layer inside the last: narrower, lower, and pushed out a little so it shows from every side.
  const IN = [1, 0.7, 0.4];
  const draw = (t: number, size: number, thick: number) => {
    group.visible = size > 0.01 || thick > 0.01;
    seats.forEach((p, i) => {
      // It licks up and snaps back, each at its own pace.
      const k = cycle(t * (1.5 + rnd(i, 1) * 1.3) + rnd(i, 2));
      const h =
        p.h * size * (0.55 + 0.75 * Math.sin(Math.min(1, k * 1.25) * Math.PI) + 0.12 * Math.sin(t * 23 + i));
      const w = p.h * size * (1.05 - 0.4 * k) * 0.95;
      e.set(0.2 * Math.sin(t * 5.1 + i * 2), t * 1.1 + i * 2.4, 0.2 * Math.sin(t * 4.3 + i));
      q.setFromEuler(e);
      tongues.forEach((m, n) => {
        const f = IN[n]!;
        const out = 0.06 * n * p.h;
        const r = Math.hypot(p.x, p.z) || 1;
        at.set(p.x + (p.x / r) * out, p.y + 0.02 * n + k * 0.1 * p.h, p.z + (p.z / r) * out);
        s.set(Math.max(1e-4, w * f), Math.max(1e-4, h * (f * 0.9 + 0.1)), Math.max(1e-4, w * f));
        m.setMatrixAt(i, mat4.compose(at, q, s));
      });
    });
    for (const m of tongues) {
      m.visible = size > 0.01;
      m.instanceMatrix.needsUpdate = true;
    }
    clouds.visible = thick > 0.01;
    for (let i = 0; i < puffs; i++) {
      // Each puff swells as it goes up, then thins out to nothing.
      const k = cycle(t * 0.42 + i / puffs);
      const r = (0.1 + k * 0.42) * Math.min(1, (1 - k) * 2.6) * Math.min(1, k * 8) * (0.4 + 0.6 * thick);
      at.set(
        (rnd(i, 5) - 0.5) * 0.3 + k * 0.5 + 0.08 * Math.sin(t * 2 + i),
        top * (0.35 + k * 1.9),
        (rnd(i, 6) - 0.5) * 0.3,
      );
      clouds.setMatrixAt(i, mat4.compose(at, q.identity(), s.setScalar(Math.max(1e-4, r))));
    }
    clouds.instanceMatrix.needsUpdate = true;
  };
  draw(0, 1, 1);
  return { group, draw };
}

/** Flames round a chest and up the back, in the body's own space; `up` keeps them pointing at the sky. */
function onBody(name: string, size: number, smoke: number, puffs: number) {
  const seats = Array.from({ length: 24 }, (_, i): Seat => {
    const a = i * 2.4;
    const r = 0.27 + 0.07 * rnd(i, 3);
    // From the thighs to the shoulders, taller towards the top.
    return {
      x: Math.cos(a) * r,
      y: -0.42 + 0.72 * (i / 24),
      z: Math.sin(a) * r,
      h: 0.42 + 0.2 * rnd(i, 4) + 0.2 * (i / 24),
    };
  });
  const f = fire(name, seats, 0.45, puffs);
  const root = new THREE.Group();
  root.name = name;
  root.add(f.group);
  root.userData.fire = (t: number) => {
    // The body may be on its side or face down: turn the fire back upright round its middle.
    root.parent?.getWorldQuaternion(f.group.quaternion).invert();
    f.draw(t, size, smoke);
  };
  return root;
}
const burn = (g: THREE.Group, t: number) => (g.userData.fire as (t: number) => void)(t);

export const FIRE_WEARS = {
  /** Alight. */
  flames: { on: 'spine' as const, make: () => onBody('wear:flames', 1, 1, 6), update: burn },
  /** Nearly out: a few small tongues and a lot of smoke. */
  flamesLow: { on: 'spine' as const, make: () => onBody('wear:flamesLow', 0.45, 1, 7), update: burn },
  /** Just been put out. */
  smoulder: { on: 'spine' as const, make: () => onBody('wear:smoulder', 0, 0.55, 5), update: burn },
};

/** How long a ground fire takes to catch, and to die down once it is `out` (seconds). */
const CATCH_S = 0.35;
export const DIE_S = 2.5;

export const FIRE_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** Burning petrol on the ground, `w` by `d` metres. Set to `out` it dies down and leaves a scorch mark. */
  groundFire: (p) => {
    const w = typeof p.w === 'number' ? p.w : 1.6;
    const d = typeof p.d === 'number' ? p.d : 1.2;
    const n = Math.min(34, Math.max(8, Math.round(w * d * 9)));
    const seats = Array.from({ length: n }, (_, i): Seat => {
      const a = i * 2.4;
      const r = Math.sqrt((i + 0.5) / n);
      return {
        x: Math.cos(a) * r * (w / 2),
        y: 0,
        z: Math.sin(a) * r * (d / 2),
        h: (0.35 + 0.45 * rnd(i, 4)) * (1.15 - r * 0.6),
      };
    });
    const f = fire('set:groundFire:flames', seats, 0.7, 7);
    const k = new PartKit();
    k.add(
      paint(0x17120f, 0.02),
      new THREE.CircleGeometry(0.5, 18).scale(w * 1.15, d * 1.15, 1),
      [0, 0.012, 0],
      [-Math.PI / 2, 0, 0],
    );
    const group = k.build('set:groundFire', false);
    group.add(f.group);
    return {
      group,
      update: (set, since, t) => {
        if (set === 'out') {
          const left = Math.max(0, 1 - since / DIE_S);
          return f.draw(t, left, Math.max(0, 1 - since / (DIE_S * 3)));
        }
        // It goes up with a whoomp: higher than it then burns.
        const lit = set === undefined ? 1 : Math.min(1, since / CATCH_S);
        const whoomp = set === undefined ? 0 : 0.9 * Math.max(0, 1 - Math.abs(since - 0.3) / 0.5);
        f.draw(t, lit + whoomp, lit);
      },
    };
  },
};
