import * as THREE from 'three';
import { BODY_SCALE, HIT_PARTS } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import type { HumanView } from './humanView';

export type Gore = {
  reset(): void;
  /** Visuals for one sim event. `particles` false when seeking (decals only). */
  applyEvent(e: SimEvent, driver: HumanView, particles?: boolean): void;
  update(dt: number): void;
  /** Visible persistent marks: splats, pools, wounds and bullet holes. */
  count(): number;
};

const MAXP = 700;

export function createGore(scene: THREE.Scene, amount: () => number): Gore {
  const pos = new Float32Array(MAXP * 3);
  const vel = new Float32Array(MAXP * 3);
  const life = new Float32Array(MAXP);
  for (let i = 0; i < MAXP; i++) pos[i * 3 + 1] = -200;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x6a0202, size: 0.032 }));
  points.frustumCulled = false;
  scene.add(points);
  let head = 0;
  const blood = new THREE.MeshStandardMaterial({
    color: 0x3a0000,
    roughness: 0.18,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const wound = new THREE.MeshStandardMaterial({ color: 0x2a0000, roughness: 0.25 });
  const holeMat = new THREE.MeshBasicMaterial({
    color: 0x050505,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const circle = new THREE.CircleGeometry(1, 20);
  const sphere = new THREE.SphereGeometry(1, 8, 6);
  const holeGeo = new THREE.CircleGeometry(0.018, 8);
  const splats: THREE.Mesh[] = [];
  let splatHead = 0;
  const holes: THREE.Mesh[] = [];
  let holeHead = 0;
  const pools: { m: THREE.Mesh; r: number; max: number }[] = [];
  const wounds: THREE.Mesh[] = [];
  const wires: { l: THREE.Line; life: number }[] = [];

  const splat = (x: number, z: number, s: number) => {
    if (amount() === 0) return;
    let m = splats.length < 240 ? undefined : splats[splatHead++ % splats.length];
    if (!m) {
      m = new THREE.Mesh(circle, blood);
      m.rotation.x = -Math.PI / 2;
      m.receiveShadow = true;
      scene.add(m);
      splats.push(m);
    }
    m.visible = true;
    m.position.set(x, 0.008 + Math.random() * 0.003, z);
    m.scale.setScalar(s);
  };
  const emit = (p: THREE.Vector3Like, d: THREE.Vector3Like, n: number, speed: number) => {
    const count = Math.round(n * amount());
    for (let i = 0; i < count; i++) {
      const k = head++ % MAXP;
      pos[k * 3] = p.x + (Math.random() - 0.5) * 0.04;
      pos[k * 3 + 1] = p.y + (Math.random() - 0.5) * 0.04;
      pos[k * 3 + 2] = p.z + (Math.random() - 0.5) * 0.04;
      const s = speed * (0.3 + Math.random() * 0.7);
      vel[k * 3] = d.x * s + (Math.random() * 2 - 1);
      vel[k * 3 + 1] = d.y * s + (Math.random() * 1.7 - 0.3);
      vel[k * 3 + 2] = d.z * s + (Math.random() * 2 - 1);
      life[k] = 0.5 + Math.random() * 0.8;
    }
  };
  /** Pool size owed by a wounded ragdoll that hasn't come to rest yet (0 = none; tased bodies never bleed). */
  let pendingPool = 0;
  const pool = (x: number, z: number, max: number) => {
    if (amount() === 0) return;
    const m = new THREE.Mesh(circle, blood);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.011 + pools.length * 0.001, z);
    m.scale.setScalar(0.05);
    scene.add(m);
    pools.push({ m, r: 0.05, max: max * (amount() > 0.5 ? 1 : 0.5) });
  };
  const hole = (p: THREE.Vector3Like, n: THREE.Vector3Like) => {
    let m = holes.length < 80 ? undefined : holes[holeHead++ % holes.length];
    if (!m) {
      m = new THREE.Mesh(holeGeo, holeMat);
      scene.add(m);
      holes.push(m);
    }
    m.visible = true;
    m.position.set(p.x + n.x * 0.004, p.y + n.y * 0.004, p.z + n.z * 0.004);
    m.lookAt(p.x + n.x, p.y + n.y, p.z + n.z);
  };

  return {
    reset() {
      for (let i = 0; i < MAXP; i++) {
        life[i] = 0;
        pos[i * 3 + 1] = -200;
      }
      geo.attributes.position!.needsUpdate = true;
      splats.forEach((s) => (s.visible = false));
      holes.forEach((h) => (h.visible = false));
      pools.forEach((p) => scene.remove(p.m));
      pools.length = 0;
      wounds.forEach((w) => w.removeFromParent());
      wounds.length = 0;
      wires.forEach((w) => scene.remove(w.l));
      wires.length = 0;
      pendingPool = 0;
    },
    applyEvent(e, driver, particles = true) {
      if (e.type === 'shot' && e.hit?.kind === 'driver') {
        const pivot = driver.pivots[HIT_PARTS[e.hit.part]?.pivot ?? 'spine'];
        if (pivot && amount() > 0) {
          const s = e.hit.zone === 'head' ? 0.03 : 0.022;
          const w = new THREE.Mesh(sphere, wound);
          w.scale.set(s, s, s * 0.5);
          // hit.local is in world metres; pivots sit under the BODY_SCALE root.
          w.position.set(e.hit.local.x / BODY_SCALE, e.hit.local.y / BODY_SCALE, e.hit.local.z / BODY_SCALE);
          pivot.add(w);
          const ss = s * (amount() > 0.5 ? 2.6 : 1.6);
          const st = new THREE.Mesh(sphere, blood);
          st.scale.set(ss, ss * 1.4, ss * 0.3);
          st.position.set(
            e.hit.local.x / BODY_SCALE,
            e.hit.local.y / BODY_SCALE - ss * 0.6,
            e.hit.local.z / BODY_SCALE,
          );
          pivot.add(st);
          wounds.push(w, st);
        }
        if (particles) {
          emit(e.hit.p, e.dir, e.hit.zone === 'head' ? 55 : 28, e.hit.zone === 'head' ? 3.2 : 2.2);
          emit(e.hit.p, e.hit.n, 12, 1.2);
        }
        for (let i = 0; i < 3; i++) {
          const k = 0.4 + Math.random() * 1.2;
          splat(e.hit.p.x + e.dir.x * k, e.hit.p.z + e.dir.z * k, (0.04 + Math.random() * 0.08) * amount());
        }
      } else if (e.type === 'shot' && e.hit?.kind === 'world') {
        hole(e.hit.p, e.hit.n);
      } else if (e.type === 'down') {
        // A ragdoll is still moving: the pool waits for where the body comes to rest.
        if (e.ragdoll) pendingPool = Math.max(pendingPool, e.dead ? 1.1 : 0.8);
        else pool(e.pos.x, e.pos.z, e.dead ? 1.1 : 0.8);
      } else if (e.type === 'fall' && amount() > 0) {
        if (e.ragdoll) pendingPool = Math.max(pendingPool, 0.45);
        else pool(e.pos.x, e.pos.z, 0.45);
      } else if (e.type === 'settled') {
        if (pendingPool > 0) pool(e.pos.x, e.pos.z, pendingPool);
        pendingPool = 0;
      } else if (e.type === 'taser' && particles) {
        for (const o of [-0.012, 0.012]) {
          const g = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(e.a.x + o, e.a.y - 0.15, e.a.z),
            new THREE.Vector3(e.b.x + o, e.b.y, e.b.z),
          ]);
          const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xd8d8c0 }));
          scene.add(l);
          wires.push({ l, life: 3 });
        }
      }
    },
    update(dt) {
      for (let i = 0; i < MAXP; i++) {
        if (life[i]! <= 0) continue;
        life[i]! -= dt;
        vel[i * 3 + 1]! -= 9.8 * dt;
        pos[i * 3]! += vel[i * 3]! * dt;
        pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt;
        pos[i * 3 + 2]! += vel[i * 3 + 2]! * dt;
        if (pos[i * 3 + 1]! < 0.01) {
          if (Math.random() < 0.35) splat(pos[i * 3]!, pos[i * 3 + 2]!, 0.015 + Math.random() * 0.045);
          life[i] = 0;
          pos[i * 3 + 1] = -200;
        } else if (life[i]! <= 0) pos[i * 3 + 1] = -200;
      }
      geo.attributes.position!.needsUpdate = true;
      for (const p of pools)
        if (p.r < p.max) {
          p.r += dt * 0.05;
          p.m.scale.setScalar(p.r);
        }
      for (let i = wires.length - 1; i >= 0; i--) {
        wires[i]!.life -= dt;
        if (wires[i]!.life <= 0) {
          scene.remove(wires[i]!.l);
          wires.splice(i, 1);
        }
      }
    },
    count() {
      return (
        splats.filter((s) => s.visible).length +
        holes.filter((h) => h.visible).length +
        pools.length +
        wounds.length
      );
    },
  };
}
