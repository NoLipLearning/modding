/** The scenes of check.mjs. Whatever can be seen of them goes into one list of numbers for each. */
import './page';
import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import { WaterGrid } from '../../../packages/client/src/render/water/waterGrid';
import { createWaterSurface } from '../../../packages/client/src/render/water/waterSurface';
import { createLensDrops } from '../../../packages/client/src/render/lensDrops';
import { createPelletStreaks } from '../../../packages/client/src/render/pelletStreaks';
import { createHitStars } from '../../../packages/client/src/render/hitStars';
import { asCloth, copyHoles, pierce } from '../../../packages/client/src/render/clothHoles';
import { bend } from '../../../packages/client/src/render/dents';
import { impactHits } from '../../../packages/client/src/render/impactBounds';
import { createDyeSmoke } from '../../../packages/client/src/render/dyeSmoke';
import { smokeSeen } from '../../../packages/client/src/render/smokeEye';
import { cutsOf, type Cut } from '../../../packages/client/src/render/waterCuts';
import { elsewhere } from '../../../packages/client/src/render/elsewhere';
import { createFireTrail } from '../../../packages/client/src/render/fireTrail';
import { createWaysView } from '../../../packages/client/src/render/fireWaysView';

const world = globalThis as unknown as {
  clock: { Now(): number };
  hosts: {
    water?: { Look(pool: number, at: Float32Array, normal: Float32Array): void };
    flames?: {
      Draw(kind: number, t: number, bits: Float32Array, cuts: Float32Array, into: Float32Array): number;
    };
  };
};
const { clock, hosts } = world;
let seed = 1;
/** The same dice on both sides. */
const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const some = (from: number, to: number) => from + dice() * (to - from);

const numbers: Record<string, Float64Array> = {};
const ms: Record<string, number> = {};
type Say = (...v: (number | ArrayLike<number>)[]) => void;
/** `run` hands out what can be seen (`say`) and times only what it wraps in `time`. */
function scene(name: string, run: (say: Say, time: <T>(f: () => T) => T) => void): void {
  seed = 7;
  const all: number[] = [];
  ms[name] = 0;
  run(
    (...v) => {
      for (const x of v)
        if (typeof x === 'number') all.push(x);
        else for (let i = 0; i < x.length; i++) all.push(x[i]!);
    },
    (f) => {
      const from = clock.Now();
      const got = f();
      ms[name]! += clock.Now() - from;
      return got;
    },
  );
  numbers[name] = Float64Array.from(all);
}

// In the game C# draws these itself. Here they come back as the matrices three.js would have had.
const flame = new Float32Array(1100 * 15);
let flames = 0;
if (hosts.flames) {
  const said = (kind: number) => {
    let [bits, t, cuts] = [[] as number[], 0, [] as readonly Cut[]];
    return {
      mesh: new THREE.Object3D(),
      start(now: number, c: readonly Cut[] = []) {
        [bits, t, cuts] = [[], now, c];
      },
      bit: (...v: number[]) => void bits.push(...v),
      lick: (...v: number[]) => void bits.push(...v),
      done() {
        const wet = new Float32Array(cuts.flatMap((c) => [c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.r]));
        flames = hosts.flames!.Draw(kind, t, new Float32Array(bits), wet, flame);
      },
    };
  };
  const [running, licks] = [said(8), said(9)];
  elsewhere.running = () => running;
  elsewhere.licks = () => licks;
  Object.assign(elsewhere, { done: [running.done, licks.done] });
}
/** What there is of flames in `mesh`, or in C#; those too small to see are left out by C#. */
function flamesOf(which: 0 | 1, mesh: THREE.InstancedMesh, say: Say): void {
  const done = (elsewhere as unknown as { done?: (() => void)[] }).done;
  const rows: number[][] = [];
  if (done) {
    done[which]!();
    for (let i = 0; i < flames; i++) rows.push([...flame.subarray(i * 15, i * 15 + 15)]);
  } else
    for (let i = 0; i < mesh.count; i++) {
      const m = mesh.instanceMatrix.array.subarray(i * 16, i * 16 + 16);
      const c = mesh.instanceColor!.array.subarray(i * 3, i * 3 + 3);
      rows.push([
        m[0]!,
        m[1]!,
        m[2]!,
        m[4]!,
        m[5]!,
        m[6]!,
        m[8]!,
        m[9]!,
        m[10]!,
        m[12]!,
        m[13]!,
        m[14]!,
        ...c,
      ]);
    }
  for (const r of rows) if (Math.hypot(r[0]!, r[1]!, r[2]!) > 0.0021) say(r);
}

const jet = (man: number) => ({ man, x: some(-3, 3), y: some(1, 2), z: some(-3, 3), vx: some(-6, 6), vy: some(2, 6), vz: some(-6, 6), t: some(0.5, 1.2) }); // prettier-ignore

export function play() {
  scene('water', (say, time) => {
    const g = new WaterGrid({ n: 64 });
    const surf = createWaterSurface(g);
    const [at, normal] = [new Float32Array(64 * 64 * 3), new Float32Array(64 * 64 * 3)];
    g.place(2, -3, (x, z) => x * 0.03 + z * 0.01, (x) => x > 4 && x < 4.4); // prettier-ignore
    for (let i = 0; i < 400; i++) {
      time(() => {
        if (i < 120) g.add(2, -3, 14, 0.4);
        if (i % 40 === 20) g.push(some(1, 3), some(-4, -2), 2);
        if (g.update(i === 60 ? 0.5 : 1 / 60)) surf.draw();
      });
      if (i % 25) continue;
      say(g.depth);
      const a = surf.mesh.geometry.attributes;
      if (hosts.water) hosts.water.Look(g.pool, at, normal);
      say(hosts.water ? at : a.position!.array, hosts.water ? normal : a.normal!.array);
    }
  });

  scene('lens', (say, time) => {
    // The game's and the video's at once.
    const two = [createLensDrops(() => 1), createLensDrops(() => 0.4)];
    for (let i = 0; i < 600; i++) {
      time(() => {
        if (i % 90 === 10) say(two[i % 4 ? 0 : 1]!.hit(some(0, 3.2), Math.floor(dice() * 4e9)));
        for (const l of two) l.update(1 / 60);
      });
      if (i === 500) two[0]!.reset();
      for (const l of two) say(l.data, l.count());
    }
  });

  scene('pellets', (say, time) => {
    const all = new THREE.Scene();
    const s = createPelletStreaks(all);
    const mesh = all.children[0] as THREE.InstancedMesh;
    for (let i = 0; i < 200; i++) {
      const way = () => new THREE.Vector3(some(-0.2, 0.2), some(-0.1, 0.1), -1).normalize();
      const met = (far: number) =>
        dice() < 0.8 ? { p: { x: some(-1, 1), y: 1, z: -far }, kind: 'solid' } : null;
      time(() => {
        if (i % 13 === 3)
          s.shot({
            type: 'shot',
            from: { x: 0, y: 1.6, z: 0 },
            dir: way(),
            hit: met(some(2, 30)),
            pellets: Array.from({ length: 7 }, () => ({ dir: way(), hit: met(some(2, 30)) })),
          } as unknown as SimEvent);
        s.update(1 / 60);
      });
      if (i === 170) s.reset();
      say(s.count(), mesh.instanceMatrix.array);
    }
  });

  scene('stars', (say, time) => {
    const all = new THREE.Scene();
    const s = createHitStars(all);
    const eye = new THREE.PerspectiveCamera();
    for (let i = 0; i < 300; i++) {
      // It jumps back once, as the video may.
      const t = i < 200 ? i / 60 : (i - 150) / 60;
      time(() => {
        if (i % 7 === 0) s.add(t, new THREE.Vector3(some(-1, 1), 1, 0));
        eye.rotation.set(0, i * 0.02, 0);
        s.update(t, eye);
      });
      for (const c of all.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[])
        say(c.visible ? [1, ...c.scale.toArray(), ...c.quaternion.toArray(), c.material.opacity] : 0);
    }
  });

  scene('cloth', (say, time) => {
    for (const kind of ['plain', 'rest', 'loose']) {
      const geo = new THREE.CylinderGeometry(0.22, 0.4, 0.9, 40, 24, true);
      if (kind === 'rest') {
        const p = geo.attributes.position!;
        geo.setAttribute('rest', p.clone());
        for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 1.2, p.getY(i) * 0.8, p.getZ(i) + 0.1);
      }
      const skirt = new THREE.Mesh(
        kind === 'loose' ? geo.toNonIndexed() : geo,
        new THREE.MeshBasicMaterial(),
      );
      const hem = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial());
      asCloth(skirt, [hem]);
      skirt.position.set(1, 0.8, -2);
      skirt.rotation.set(0.1, 0.7, 0.05);
      skirt.scale.set(1.1, 0.95, 1.05);
      const again = new THREE.Mesh(hem.geometry, new THREE.MeshBasicMaterial());
      for (let i = 0; i < 14; i++) {
        const w = some(0, 6.28);
        const way = new THREE.Vector3(Math.cos(w), some(-0.2, 0.2), Math.sin(w)).normalize();
        const at = new THREE.Vector3(1, 0.8 + some(-0.3, 0.3), -2).addScaledVector(way, -0.3);
        time(() => pierce(skirt, at, way, 0.012, 0.03));
        copyHoles(skirt, again);
        for (const m of [skirt, hem, again]) {
          const h = m.userData.holes as { count: { value: number }; at: THREE.Vector4[] } | undefined;
          say(h?.count.value ?? 0);
          h?.at.forEach((v, k) => say(k < h.count.value ? v.toArray() : 0));
        }
      }
    }
  });

  scene('dents', (say, time) => {
    for (let i = 0; i < 12; i++) {
      const box: THREE.BufferGeometry = new THREE.BoxGeometry(1.8, 1.1, 4.6, 10, 8, 24);
      box.translate(0, 0.8, 0);
      const g = i % 3 ? box : box.toNonIndexed();
      const to = new THREE.Matrix4()
        .makeRotationY(some(-0.3, 0.3))
        .setPosition(some(-0.2, 0.2), 0, some(-0.2, 0.2));
      const all = Array.from({ length: 1 + (i % 4) }, () => ({
        x: some(-0.9, 0.9),
        z: some(-2.3, 2.3),
        deep: some(0.2, 1),
      }));
      if (i === 11) all.forEach((d) => (d.x = d.z = 40));
      const bent = time(() => bend(g, to, all));
      say(bent ? 1 : 0);
      if (bent) say(bent.attributes.position!.array, bent.attributes.normal!.array);
    }
  });

  scene('walls', (say, time) => {
    const wall = new THREE.Mesh(new THREE.SphereGeometry(4, 160, 120), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); // prettier-ignore
    const loose = new THREE.Mesh(new THREE.BoxGeometry(5, 3, 5, 40, 40, 40).toNonIndexed(), wall.material);
    loose.rotation.y = 0.4;
    const ray = new THREE.Raycaster();
    for (const m of [wall, loose]) m.updateMatrixWorld();
    for (let i = 0; i < 300; i++) {
      const way = new THREE.Vector3(some(-1, 1), some(-1, 1), some(-1, 1)).normalize();
      ray.set(way.clone().multiplyScalar(some(1, 3.9)), way);
      ray.far = some(0.2, 3);
      for (const h of time(() => impactHits([wall, loose], ray)))
        say(h.distance, h.faceIndex!, h.point.toArray());
    }
  });

  scene('dye', (say, time) => {
    const d = createDyeSmoke();
    for (let i = 0; i < 420; i++) {
      time(() => d.update(i / 60));
      if (i % 10) continue;
      const a = d.points.geometry.attributes;
      say(d.points.visible ? 1 : 0);
      if (d.points.visible) say(a.position!.array, a.look!.array);
    }
  });

  scene('smoke', (say, time) => {
    const cam = new THREE.PerspectiveCamera();
    for (let i = 0; i < 200; i++) {
      const fires = Array.from({ length: i % 8 }, () => ({ x: some(-9, 9), z: some(-9, 9), size: some(0.2, 3), age: some(0, 60), out: dice() < 0.3 ? some(0, 9) : undefined, steam: some(0, 2) })); // prettier-ignore
      const f = { fires, fireCrew: { jets: [1, 2, 3, 5, 21].slice(0, i % 6).map(jet) } } as unknown as Frame;
      const look = time(() => smokeSeen(f, cam));
      say(look ? 1 : 0);
      if (look) for (const v of [...look.banks, ...look.from, ...look.to]) say(v.toArray());
      for (const c of cutsOf(f)) say(c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.r);
    }
  });

  scene('trail', (say, time) => {
    const all = new THREE.Scene();
    const trail = createFireTrail(all);
    const mesh = all.getObjectByName('fireTrail') as THREE.InstancedMesh;
    const line = Array.from({ length: 150 }, (_, i) => [
      i * 0.3 - 20,
      Math.sin(i * 0.2) * 3,
      some(0.2, 0.9),
    ]).flat();
    for (let i = 0; i < 60; i++) {
      const cuts = i % 2 ? cutsOf({ fireCrew: { jets: [1, 3].map(jet) } } as unknown as Frame) : [];
      time(() => trail.draw(line.slice(0, i * 9), i / 20, cuts));
      if (i) flamesOf(0, mesh, say);
    }
  });

  scene('ways', (say, time) => {
    const all = new THREE.Scene();
    const view = createWaysView(all);
    const balls = all.children.filter(
      (c) => (c as THREE.InstancedMesh).isInstancedMesh,
    ) as THREE.InstancedMesh[];
    const foam = balls.find((m) => m.instanceMatrix.count === 700)!;
    const ember = balls.find((m) => m.instanceMatrix.count === 160)!;
    const heaps = Array.from({ length: 90 * 3 }, (_, i) => (i % 3 < 2 ? some(-8, 8) : some(0.2, 0.8)));
    for (let i = 0; i < 120; i++) {
      const f = {
        t: i / 20,
        fires: i % 3 ? [{ x: 1, z: 1, size: 1, age: 3, steam: 0 }] : [],
        fireCrew: { jets: [1, 2, 21].map(jet) },
        fireWays: {
          foam: heaps.slice(0, i * 3),
          foamy: i % 4 > 0,
          embers: Array.from({ length: i % 5 }, (_, n) => ({ n, x: some(-5, 5), y: 1, z: some(-5, 5) })),
          hats: [{ x: 3, z: 3 }, { x: 0, z: 0 }], // prettier-ignore
          tyres: Array.from({ length: i % 4 }, () => ({ x: some(-5, 5), z: some(-5, 5), yaw: some(0, 6), roll: some(0, 40), speed: some(0, 5) })), // prettier-ignore
          sheet: i % 2 ? { x: 1, y: 1.4, z: 1, yaw: i / 9, open: dice(), down: dice(), phase: i % 6 === 1 ? 'up' : 'down' } : undefined, // prettier-ignore
        },
      } as unknown as Frame;
      time(() => view.draw(f, { x: 0, z: 0 }));
      say(foam.count, foam.instanceMatrix.array.subarray(0, foam.count * 16));
      flamesOf(1, ember, say);
      for (const c of all.children) {
        if (!c.visible) continue;
        if ((c as THREE.Group).isGroup) say(c.position.toArray(), c.rotation.x, c.rotation.y, c.rotation.z);
        const g = (c as THREE.Mesh).geometry;
        if (g?.type === 'PlaneGeometry') say(g.attributes.position!.array, g.attributes.normal!.array);
      }
    }
  });
  return { numbers, ms };
}
