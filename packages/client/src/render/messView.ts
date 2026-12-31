import { viewPass } from './viewPass';
const breakables = viewPass('breakables', 2048);
import * as THREE from 'three';
import type { Level } from '@ci/shared';
import { kerbsides, MESS, STAND_HALF, type Frame, type Kerbside } from '@ci/sim';
import { Batch } from './batch';
import { liquidMaterial, LIQUID } from './liquid';
import { addHydrant } from './streetKit';
import { toon, toonUnique } from './style';
import { groundY } from './terrain';
import { signTexture } from './signKit';
import { createDrops } from './water/waterDrops';
import { WaterGrid } from './water/waterGrid';
import { createWaterSurface } from './water/waterSurface';

/**
 * Every hydrant and fruit stand in town, and what is left of the ones somebody drove into (`sim/src/mess.ts`):
 * a hydrant goes up on its own water and comes down again, the water runs over the road, and a stand
 * comes apart with all its fruit off down the street. Where each thing flies is worked out from how long
 * ago it was, so it is the same for both co-op players and in the video; only the water is just for show.
 */
type Down = NonNullable<Frame['mess']>[number];

const rnd = (i: number, salt: number): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const G = 9.8;
/** Litres a second out of a broken main while it is filling the road, and once it has. */
const POURS = [46, 26] as const;
/** Further off than this there is only the hydrant to see, not the water (m). */
const WATER_FAR = 75;
/** And further off than this not even that: a hydrant is a few pixels (m). */
const HYDRANT_FAR = 80;

/** Something thrown at `v` from height `y0`: where it is after `t`, bouncing low, then rolling to a stop. */
function tumble(v: { x: number; y: number; z: number }, y0: number, r: number, t: number, grip: number) {
  const land = (v.y + Math.sqrt(v.y * v.y + 2 * G * Math.max(0, y0 - r))) / G;
  if (t < land) return { x: v.x * t, y: y0 + v.y * t - (G / 2) * t * t, z: v.z * t, land, still: 0 };
  const u = t - land;
  const k = land + (0.75 * (1 - Math.exp(-grip * u))) / grip;
  // One small hop, then along the ground.
  const hop = u < 0.36 ? Math.sin((u / 0.36) * Math.PI) * 0.16 : 0;
  return { x: v.x * k, y: r + hop, z: v.z * k, land, still: 1 - Math.exp(-grip * u) };
}

/** What a stand sells: how big, how many, and in which colours. */
const GOODS = [
  { r: 0.085, tall: 1, n: 84, colors: [0xf08a24, 0xd23a2c, 0x86c440, 0xf2d230] },
  { r: 0.17, tall: 0.82, n: 30, colors: [0xe8781e, 0xf09030, 0xd96a18] },
] as const;
const MAX_FRUIT = 200;

type Piece = { obj: THREE.Object3D; x: number; y: number; z: number; flat: THREE.Euler; low: number };

/** The stand itself, in pieces, with its long side along x and its front at +z. */
function buildStand(n: number): { group: THREE.Group; pieces: Piece[] } {
  const group = new THREE.Group();
  const pieces: Piece[] = [];
  const wood = toon(0x9a6a3c);
  const dark = toon(0x6e4526);
  const cloth = [toon(n ? 0x2f7a4a : 0xc9402f), toon(0xf4efe0)];
  const add = (x: number, y: number, z: number, low: number, flat: THREE.Euler, make: (b: Batch) => void) => {
    const obj = new THREE.Group();
    const b = new Batch();
    make(b);
    b.flush(obj, true);
    obj.position.set(x, y, z);
    group.add(obj);
    pieces.push({ obj, x, y, z, flat, low });
  };
  const { x: hx, z: hz } = STAND_HALF;
  // The table, tipped toward the road so you can see what there is.
  add(0, 0.78, 0, 0.06, new THREE.Euler(Math.PI, 0.7, 0), (b) => {
    b.box(wood, hx * 2, 0.06, hz * 2, 0, 0, 0);
    b.box(dark, hx * 2 + 0.04, 0.16, 0.05, 0, 0.04, hz);
    b.box(dark, hx * 2 + 0.04, 0.2, 0.05, 0, 0.06, -hz);
    for (const s of [-1, 1]) b.box(dark, 0.05, 0.18, hz * 2, s * hx, 0.05, 0);
    for (const s of [-0.32, 0.32]) b.box(dark, 0.04, 0.14, hz * 2 - 0.06, s, 0.06, 0);
  });
  // Four posts, each its own way.
  [-1, 1].forEach((sx, i) =>
    [-1, 1].forEach((sz, j) =>
      add(
        sx * (hx - 0.03),
        1.02,
        sz * (hz - 0.03),
        0.05,
        new THREE.Euler(Math.PI / 2, i * 1.3 + j * 0.8, 0),
        (b) => b.box(dark, 0.07, 2.04, 0.07, 0, 0, 0),
      ),
    ),
  );
  // The awning.
  add(0, 2.06, 0.08, 0.1, new THREE.Euler(0.12, -0.5, 0.1), (b) => {
    for (let i = 0; i < 6; i++) {
      const w = (hx * 2 + 0.3) / 6;
      const x = (i - 2.5) * w;
      b.add(cloth[i % 2]!, new THREE.BoxGeometry(w, 0.05, 1.25), x, 0, 0, { rx: 0.16 });
      b.box(cloth[i % 2]!, w, 0.17, 0.04, x, -0.17, 0.62);
    }
  });
  // Its sign: nobody minds the stand, there is a box for the money.
  const sign = toonUnique({ map: signTexture('PAY THE BOX', 0xf4efe0, 3.2), raw: true });
  add(0, 0.5, hz + 0.05, 0.03, new THREE.Euler(-Math.PI / 2, 0, 0.4), (b) => {
    b.box(dark, 1.24, 0.42, 0.03, 0, 0, 0);
    b.add(sign, new THREE.PlaneGeometry(1.16, 0.36), 0, 0, 0.02);
  });
  add(hx - 0.2, 1.0, hz - 0.12, 0.08, new THREE.Euler(0, 1.1, Math.PI / 2), (b) => {
    b.box(toon(0x3d4f66), 0.2, 0.16, 0.15, 0, 0, 0);
    b.box(toon(0x15181d), 0.1, 0.012, 0.02, 0, 0.082, 0);
  });
  // Spare crates underneath.
  for (const s of [-0.5, 0.45])
    add(s, 0.17, -0.02, 0.17, new THREE.Euler(0, s * 3, Math.PI / 2), (b) => {
      b.box(wood, 0.62, 0.05, 0.44, 0, -0.14, 0);
      for (const k of [-1, 1]) {
        b.box(wood, 0.62, 0.3, 0.03, 0, 0, k * 0.21);
        b.box(wood, 0.03, 0.3, 0.44, k * 0.3, 0, 0);
      }
    });
  return { group, pieces };
}

export function createMessView(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'mess';
  scene.add(root);
  let all: readonly Kerbside[] = [];
  let level: Level | null = null;

  const hydrants: THREE.InstancedMesh[] = [];
  let stub: THREE.InstancedMesh | null = null;
  let stands: { it: Kerbside; goods: number; from: number; view: ReturnType<typeof buildStand> }[] = [];
  const fruit = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    toonUnique({ color: 0xffffff, raw: true, smooth: true }),
    MAX_FRUIT,
  );
  fruit.castShadow = true;
  fruit.receiveShadow = true;
  fruit.frustumCulled = false;
  fruit.count = 0;
  root.add(fruit);

  // The water of the nearest one, which is the only one anybody looks at.
  const grid = new WaterGrid({ n: 60, cell: 0.32, drain: 0.0002 });
  const surface = createWaterSurface(grid);
  const drops = createDrops(640, (x, y, z, r) => {
    grid.add(x, z, 0.08, 0.2);
    if (r > 0.05 && y < 0.2 && rand() < 0.4) drops.burst(x, 0.05, z, 2, 1.6, 0.024);
  });
  // The thick of it, at the bottom, is one solid lump of water.
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.085, 1, 10, 5).translate(0, 0.5, 0),
    liquidMaterial(LIQUID.water.air, true),
  );
  core.visible = false;
  root.add(surface.mesh, drops.mesh, core);
  let laid = '';
  let last = -1;
  let seed = 11;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  let owed = 0;
  let shown = '';
  let moved = '';

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const at = new THREE.Vector3();
  const size = new THREE.Vector3(1, 1, 1);
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  const goodsOf = (d: Down | undefined, s: (typeof stands)[number]) => {
    const g = GOODS[s.goods]!;
    const [sin, cos] = [Math.sin(s.it.yaw), Math.cos(s.it.yaw)];
    const across = g.r > 0.1 ? 10 : 21;
    if (d && breakables) {
      breakables.data.set([g.n, d.age, d.vx, d.vz, sin, cos, g.r * g.tall, across, g.r > 0.1 ? 3 : 4, G]);
      breakables.run(0, 10, 8 * g.n);
    }
    for (let i = 0; i < g.n; i++) {
      const row = Math.floor(i / across) % (g.r > 0.1 ? 3 : 4);
      const lx = ((i % across) + 0.5) * ((STAND_HALF.x * 2 - 0.12) / across) - STAND_HALF.x + 0.06;
      const lz = (row - (g.r > 0.1 ? 1 : 1.5)) * (g.r > 0.1 ? 0.27 : 0.19) + (rnd(i, 1) - 0.5) * 0.03;
      const y0 = 0.82 + g.r * g.tall + (row % 2 ? 0.03 : 0);
      const x0 = s.it.x + lx * cos + lz * sin;
      const z0 = s.it.z - lx * sin + lz * cos;
      if (!d) {
        at.set(x0, y0 + groundY(x0, z0), z0);
        q.setFromEuler(e.set(rnd(i, 2) * 6, rnd(i, 3) * 6, 0));
        size.set(g.r, g.r * g.tall, g.r);
      } else if (breakables) {
        const a = breakables.data,
          j = i * 8;
        at.set(x0 + a[j]!, a[j + 1]!, z0 + a[j + 2]!);
        at.y += groundY(at.x, at.z);
        q.setFromAxisAngle(at2.set(a[j + 3]!, 0, a[j + 4]!), a[j + 5]!);
        size.set(g.r, g.r * g.tall, g.r);
        if (a[j + 6]) {
          at.y += g.r * 0.24;
          size.set(g.r * 1.7, g.r * 0.24, g.r * 1.5);
        }
      } else {
        // With the car, and out over the road.
        const k = 0.35 + rnd(i, 4) * 0.95;
        const out = 0.9 + rnd(i, 5) * 3.4;
        const v = {
          x: d.vx * k + sin * out + (rnd(i, 6) - 0.5) * 2.2,
          y: 1 + rnd(i, 7) * 3.6,
          z: d.vz * k + cos * out + (rnd(i, 8) - 0.5) * 2.2,
        };
        const p = tumble(v, y0, g.r * g.tall, d.age, 0.9 + rnd(i, 9) * 0.8);
        // Some don't survive the landing: those stay where they came down.
        const flat = p.still > 0 && rnd(i, 10) < 0.16;
        if (flat) [p.x, p.z] = [v.x * p.land, v.z * p.land];
        at.set(x0 + p.x, p.y, z0 + p.z);
        if (flat) at.y = g.r * 0.24;
        at.y += groundY(at.x, at.z);
        const speed = Math.hypot(v.x, v.z) || 1;
        // Rolls the way it goes, as far round as it has gone.
        q.setFromAxisAngle(at2.set(v.z / speed, 0, -v.x / speed), flat ? 0 : Math.hypot(p.x, p.z) / g.r);
        size.set(g.r, g.r * g.tall, g.r);
        if (flat) size.set(g.r * 1.7, g.r * 0.24, g.r * 1.5);
      }
      fruit.setMatrixAt(s.from + i, m4.compose(at, q, size));
    }
  };
  const at2 = new THREE.Vector3();

  const placeStand = (s: (typeof stands)[number], d: Down | undefined) => {
    const { group, pieces } = s.view;
    group.position.set(s.it.x, groundY(s.it.x, s.it.z), s.it.z);
    group.rotation.y = s.it.yaw;
    const [sin, cos] = [Math.sin(s.it.yaw), Math.cos(s.it.yaw)];
    if (d && breakables) {
      const a = breakables.data;
      a.set([pieces.length, d.age, d.vx, d.vz, sin, cos, G]);
      pieces.forEach((p, i) => {
        a[7 + 2 * i] = p.y;
        a[8 + 2 * i] = p.low;
      });
      breakables.run(1, 7 + pieces.length * 2, pieces.length * 4);
    }
    pieces.forEach((p, i) => {
      if (!d) {
        p.obj.position.set(p.x, p.y, p.z);
        p.obj.rotation.set(0, 0, 0);
        return;
      }
      if (breakables) {
        const a = breakables.data,
          j = i * 4,
          over = a[j + 3]!;
        p.obj.position.set(p.x + a[j]!, a[j + 1]!, p.z + a[j + 2]!);
        p.obj.rotation.set((p.flat.x + 1.6 * (1 - over)) * over, p.flat.y * over, p.flat.z * over);
        return;
      }
      const k = 0.25 + rnd(i, 21) * 0.5;
      const w = { x: d.vx * k + (rnd(i, 22) - 0.5) * 1.6, z: d.vz * k + (rnd(i, 23) - 0.5) * 1.6 };
      // Into the stand's own frame.
      const v = { x: w.x * cos - w.z * sin, y: 1.2 + rnd(i, 24) * 2.2, z: w.x * sin + w.z * cos };
      const t = tumble(v, p.y, p.low, d.age, 4);
      p.obj.position.set(p.x + t.x, t.y, p.z + t.z);
      const over = Math.min(1, d.age / (t.land + 0.1));
      const spin = (1 - over) * 4;
      p.obj.rotation.set(p.flat.x * over + spin * (over ? 0.4 : 0) * over, p.flat.y * over, p.flat.z * over);
    });
  };

  const placeHydrants = (mess: readonly Down[], eye?: THREE.Vector3) => {
    let n = 0;
    const of = [0, 0];
    all.forEach((it) => {
      if (it.kind !== 'hydrant') return;
      const d = mess.find((x) => x.x === it.x && x.z === it.z);
      at.set(it.x, groundY(it.x, it.z), it.z);
      q.setFromAxisAngle(up, it.yaw);
      stub!.setMatrixAt(n, m4.compose(at, q, d ? one : size.setScalar(0)));
      if (d) {
        // Up on its own water, over twice, and down on the pavement beyond.
        if (breakables) {
          breakables.data.set([d.age, d.vx, d.vz, G]);
          breakables.run(2, 4, 4);
        }
        const t = breakables
          ? {
              x: breakables.data[0]!,
              y: breakables.data[1]!,
              z: breakables.data[2]!,
              land: breakables.data[3]!,
            }
          : tumble({ x: d.vx * 0.16, y: 8.2, z: d.vz * 0.16 }, 0.1, 0.2, d.age, 1.6);
        const over = Math.min(1, d.age / t.land);
        at.set(it.x + t.x, t.y - 0.02 + groundY(it.x + t.x, it.z + t.z), it.z + t.z);
        q.setFromEuler(e.set(over * Math.PI * 4.5, it.yaw + over * 2.2, 0, 'YXZ'));
        // It lies on its side: its middle is not at its foot.
        at.addScaledVector(at2.set(0, 1, 0).applyQuaternion(q), -0.4 * over);
      }
      const kind = rnd(it.x, it.z) < 0.6 ? 0 : 1;
      n++;
      if (eye && Math.hypot(it.x - eye.x, it.z - eye.z) > HYDRANT_FAR) return;
      m4.compose(at, q, one);
      for (const h of hydrants) if (h.userData.kind === kind) h.setMatrixAt(of[kind]!, m4);
      of[kind]!++;
    });
    // Only as many of each colour as there are: one squashed to nothing still costs all its corners.
    for (const h of hydrants) h.count = of[h.userData.kind as number]!;
    for (const h of [...hydrants, stub!]) h.instanceMatrix.needsUpdate = true;
  };

  const clear = () => {
    for (const h of [...hydrants, ...(stub ? [stub] : [])]) {
      root.remove(h);
      h.geometry.dispose();
      h.dispose();
    }
    hydrants.length = 0;
    stub = null;
    for (const s of stands) {
      root.remove(s.view.group);
      s.view.group.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    }
    stands = [];
    fruit.count = 0;
  };

  /** The water of this one, `dt` seconds on. */
  const spout = (d: Down, dt: number, eye: THREE.Vector3): void => {
    const key = `${d.x}|${d.z}`;
    const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
    const mid = { x: d.x + sin * MESS.out, z: d.z + cos * MESS.out };
    if (laid !== key) {
      laid = key;
      const solid = (level?.colliders ?? []).filter(
        (b) => b.center.y - b.half.y < 0.2 && b.center.y + b.half.y > 0.3 && b.half.x + b.half.z > 0.8,
      );
      grid.place(
        mid.x,
        mid.z,
        // The middle of the road is lowest here, and nowhere is dead flat.
        (x, z) =>
          0.0035 * Math.hypot(x - mid.x, z - mid.z) +
          0.004 * (Math.sin(x * 1.1 + z * 0.4) + Math.sin(z * 1.4 - x * 0.5)),
        (x, z) =>
          solid.some((b) => Math.abs(x - b.center.x) < b.half.x && Math.abs(z - b.center.z) < b.half.z),
      );
      drops.clear();
      // Come upon it later: it has been running all this time.
      if (d.age > 1.5 && d.age < MESS.spouts)
        for (let i = 0; i < 700; i++) {
          const a = i * 2.4;
          const r = Math.sqrt(i / 700) * MESS.wide * Math.min(1, Math.sqrt(d.age / MESS.spreads));
          grid.add(mid.x + Math.cos(a) * r, mid.z + Math.sin(a) * r, 1.4, 0.3);
        }
      surface.draw();
    }
    // They find the valve in the end: it sinks away.
    if (breakables) {
      breakables.data.set([d.age, MESS.spouts]);
      breakables.run(3, 2, 3);
    }
    const on =
      breakables?.data[0] ??
      Math.min(1, Math.max(0, (MESS.spouts - d.age) / 2.5)) * Math.min(1, d.age / 0.15);
    core.visible = on > 0.02;
    if (core.visible) {
      core.position.set(d.x, 0.08 + groundY(d.x, d.z), d.z);
      const w = breakables?.data[1] ?? 1 + Math.sin(d.age * 23) * 0.09 + Math.sin(d.age * 37) * 0.06;
      core.scale.set(w, breakables?.data[2] ?? on * (1.9 + Math.sin(d.age * 17) * 0.14), 2 - w);
      core.rotation.set(0, d.age * 5, 0);
    }
    if (dt > 0 && on > 0.02) {
      grid.add(d.x + sin * 1.4, d.z + cos * 1.4, POURS[d.age < MESS.spreads + 2 ? 0 : 1] * dt * on, 0.7);
      owed += 260 * dt * on;
      for (; owed >= 1; owed--) {
        const a = rand() * Math.PI * 2;
        const v = 0.25 + rand() * 1.25;
        // It leans out over the road, the way it was hit.
        drops.throw(
          d.x + Math.cos(a) * 0.1,
          0.5 + rand() * 1.1,
          d.z + Math.sin(a) * 0.1,
          Math.cos(a) * v + sin * 0.7,
          (6.3 + rand() * 1.6) * (0.4 + on * 0.6),
          Math.sin(a) * v + cos * 0.7,
          0.035 + rand() * 0.06,
        );
      }
    }
    drops.update(dt, eye);
    if (grid.update(dt)) surface.draw();
  };

  return {
    setLevel(next: Level): void {
      if (next === level) return;
      level = next;
      const list = kerbsides(next);
      // A call in the same street has the same ones: nothing to build again.
      const key = JSON.stringify(list);
      if (key === shown) return;
      shown = key;
      clear();
      all = list;
      laid = '';
      const n = list.filter((k) => k.kind === 'hydrant').length;
      if (n) {
        [0xc42a22, 0xd0a42a].forEach((color, kind) => {
          const b = new Batch();
          addHydrant(b, { x: 0, y: 0, z: 0, ry: 0 }, color);
          const g = new THREE.Group();
          b.flush(g, true);
          for (const m of [...g.children] as THREE.Mesh[]) {
            const i = new THREE.InstancedMesh(m.geometry, m.material, n);
            i.castShadow = i.receiveShadow = true;
            i.frustumCulled = false;
            i.userData.kind = kind;
            hydrants.push(i);
            root.add(i);
          }
        });
        stub = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.17, 0.2, 0.12, 10), toon(0x55585f), n);
        stub.frustumCulled = false;
        root.add(stub);
      }
      const tint = new THREE.Color();
      let from = 0;
      list
        .filter((k) => k.kind === 'stand')
        .forEach((it, i) => {
          const goods = i % GOODS.length;
          const { n: many, colors } = GOODS[goods]!;
          if (from + many > MAX_FRUIT) return;
          const view = buildStand(goods);
          root.add(view.group);
          for (let f = 0; f < many; f++)
            fruit.setColorAt(
              from + f,
              tint.set(
                goods
                  ? colors[Math.floor(rnd(f, 30) * colors.length)]!
                  : colors[Math.floor((f % 21) / 5.26)]!,
              ),
            );
          stands.push({ it, goods, from, view });
          from += many;
        });
      fruit.count = from;
      if (fruit.instanceColor) fruit.instanceColor.needsUpdate = true;
      for (const s of stands) {
        placeStand(s, undefined);
        goodsOf(undefined, s);
      }
      fruit.instanceMatrix.needsUpdate = true;
      if (n) placeHydrants([]);
      moved = '';
    },
    /** `t`: the frame's clock. `eye`: where it is seen from. */
    apply(mess: Frame['mess'], t: number, eye: THREE.Vector3): void {
      const dt = last < 0 || t < last || t - last > 0.5 ? 0 : t - last;
      if (t < last - 0.05) laid = '';
      last = t;
      const list = mess ?? [];
      // Nothing has moved since the last picture: everything lies where it is.
      const near = `${Math.round(eye.x / 8)}|${Math.round(eye.z / 8)}`;
      const now = [near, ...list.map((d) => `${d.x}|${d.z}|${Math.min(9, d.age)}`)].join();
      if (now !== moved) {
        moved = now;
        if (stub) placeHydrants(list, eye);
        for (const s of stands) {
          const d = list.find((x) => x.x === s.it.x && x.z === s.it.z);
          placeStand(s, d);
          goodsOf(d, s);
        }
        fruit.instanceMatrix.needsUpdate = true;
      }
      let best: Down | undefined;
      let least = WATER_FAR;
      for (const d of list) {
        const far = Math.hypot(d.x - eye.x, d.z - eye.z);
        if (d.kind !== 'hydrant' || far > least || d.age > MESS.spouts + 60) continue;
        [best, least] = [d, far];
      }
      if (best) spout(best, dt, eye);
      else {
        core.visible = false;
        if (laid) {
          laid = '';
          grid.place(0, 0);
          surface.draw();
          drops.clear();
        }
        drops.update(dt, eye);
      }
    },
    /** Tests: how many stands and fruit there are to see, and whether water is running. */
    shown: () => ({ stands: stands.length, fruit: fruit.count, spouting: core.visible }),
  };
}
export type MessView = ReturnType<typeof createMessView>;
