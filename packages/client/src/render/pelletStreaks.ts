import * as THREE from 'three';
import type { SimEvent } from '@ci/shared';
import { hitPass } from './hitPass';

/**
 * A shotgun's pellets on their way (Eric, Dec 26: "is there spread on the shotgun"). There always was; nothing
 * showed it unless a wall was near. Each pellet is a short glowing streak along the ray the rules gave it, so
 * what is seen is where they really go. One pool, no lights, nothing made while playing.
 */
export type PelletStreaks = {
  shot(e: SimEvent): void;
  update(dt: number): void;
  reset(): void;
  /** Streaks in the air. */
  count(): number;
};
/** Slower than the real thing, so the eye catches the pattern opening up (m/s). */
const SPEED = 130;
/** How far one goes that meets nothing (m), and how long a streak is. */
const REACH = 48;
const LONG = 5;
/** Clear of the lens before it shows (m). */
const START = 1;
/** They leave the barrel, which is beside the lens and under it: seen from straight behind they are only dots (m). */
const BARREL = { right: 0.16, down: 0.2 };
/** Four pulls' worth at once, two officers firing as fast as it goes. */
const CAP = 32;
/** Thickness: a little, and more the further off, so it still reads against the sky. */
const thick = (d: number): number => 0.014 + d * 0.0075;

const NONE = new THREE.Matrix4().makeScale(0, 0, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);

export function createPelletStreaks(scene: THREE.Scene): PelletStreaks {
  const mat = new THREE.MeshBasicMaterial({ color: 0xffa52e, fog: false, toneMapped: false });
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, CAP);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  for (let i = 0; i < CAP; i++) mesh.setMatrixAt(i, NONE);
  scene.add(mesh);
  if (hitPass) return inUnity(hitPass, mesh);
  type Streak = { from: THREE.Vector3; dir: THREE.Vector3; end: number; at: number; on: boolean };
  const pool: Streak[] = Array.from({ length: CAP }, () => ({
    from: new THREE.Vector3(),
    dir: new THREE.Vector3(),
    end: 0,
    at: 0,
    on: false,
  }));
  let next = 0;
  const [m, q, p, s] = [
    new THREE.Matrix4(),
    new THREE.Quaternion(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ];
  const draw = (i: number): void => {
    const k = pool[i]!;
    const head = Math.min(k.end, k.at);
    const tail = Math.max(START, k.at - LONG);
    if (!k.on || head <= tail) return void mesh.setMatrixAt(i, NONE);
    const mid = (head + tail) / 2;
    p.copy(k.from).addScaledVector(k.dir, mid);
    m.compose(p, q.setFromUnitVectors(AHEAD, k.dir), s.set(thick(mid), thick(mid), head - tail));
    mesh.setMatrixAt(i, m);
  };
  return {
    shot(e) {
      if (e.type !== 'shot' || !e.pellets?.length) return;
      for (const one of [{ dir: e.dir, hit: e.hit }, ...e.pellets]) {
        const k = pool[next]!;
        k.dir.set(one.dir.x, one.dir.y, one.dir.z).normalize();
        const to = one.hit && 'p' in one.hit ? one.hit.p : null;
        k.from.set(e.from.x, e.from.y, e.from.z);
        if (to) p.set(to.x, to.y, to.z);
        else p.copy(k.from).addScaledVector(k.dir, REACH);
        const flat = Math.hypot(e.dir.x, e.dir.z) || 1;
        k.from.x -= (e.dir.z / flat) * BARREL.right;
        k.from.z += (e.dir.x / flat) * BARREL.right;
        k.from.y -= BARREL.down;
        k.dir.copy(p).sub(k.from);
        k.end = k.dir.length();
        k.dir.normalize();
        k.at = START + LONG;
        k.on = true;
        draw(next);
        next = (next + 1) % CAP;
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    update(dt) {
      if (!pool.some((k) => k.on)) return;
      pool.forEach((k, i) => {
        if (!k.on) return;
        k.at += SPEED * dt;
        if (k.at - LONG >= k.end) k.on = false;
        draw(i);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    reset() {
      pool.forEach((k, i) => {
        k.on = false;
        draw(i);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    count: () => pool.filter((k) => k.on).length,
  };
}

/** The Unity version works them out in C# (PelletTrails.cs), into the same matrices. */
function inUnity(pass: NonNullable<typeof hitPass>, mesh: THREE.InstancedMesh): PelletStreaks {
  const a = pass.data;
  const to = mesh.instanceMatrix.array;
  const mine = pass.run(4, 0, 1)[0]!;
  let up = 0;
  const ask = (op: number, given: number) => {
    a[0] = mine;
    pass.run(op, given, 1 + CAP * 16);
    up = a[0]!;
    for (let i = 0; i < to.length; i++) to[i] = a[i + 1]!;
    mesh.instanceMatrix.needsUpdate = true;
  };
  return {
    shot(e) {
      if (e.type !== 'shot' || !e.pellets?.length) return;
      a.set([e.from.x, e.from.y, e.from.z, 1 + e.pellets.length], 1);
      let n = 5;
      for (const { dir, hit } of [{ dir: e.dir, hit: e.hit }, ...e.pellets]) {
        const p = hit && 'p' in hit ? hit.p : null;
        for (const v of [dir.x, dir.y, dir.z, p ? 1 : 0, p?.x ?? 0, p?.y ?? 0, p?.z ?? 0]) a[n++] = v;
      }
      ask(5, n);
    },
    update(dt) {
      if (!up) return;
      a[1] = dt;
      ask(6, 2);
    },
    reset: () => ask(7, 1),
    count: () => up,
  };
}
