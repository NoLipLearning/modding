import { createBloodTrail, startPool, type Pool, type WoundSpot } from './bloodTrail';
import * as THREE from 'three';
import { toonUnique } from './style';
import { BODY_SCALE, HIT_PARTS } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import type { HumanView } from './humanView';
import { createLumps, type LumpBox } from './lumps';
import { createImpacts } from './impacts';
import { createLensDrops } from './lensDrops';
import { hash32 } from './sculpt/sdf';
import { HEAD_EYE_Y } from './sculpt/anatomy';

export type Gore = {
  reset(): void;
  /** Visuals for one sim event. `particles` false when seeking (decals only). */
  applyEvent(e: SimEvent, driver: HumanView, particles?: boolean): void;
  update(dt: number): void;
  /** Visible persistent marks: splats, pools, wounds, carved craters, torn lumps and chipped walls, cars and glass. */
  count(): number;
  /** Blood on the bodycam lens, for the bodycam pass. */
  lens: Float32Array;
};

const MAXP = 1200;
const FORWARD = new THREE.Vector3(0, 0, 1);

/**
 * Where a round that went in at `p` (pivot space, unscaled) heading `d` comes out of the limb: the
 * far side of the capsule it hit, around the nearest point on its bone.
 */
function exitPoint(
  p: THREE.Vector3,
  d: THREE.Vector3,
  part: { a: THREE.Vector3Like; b: THREE.Vector3Like; r: number },
): THREE.Vector3 {
  const a = new THREE.Vector3(part.a.x, part.a.y, part.a.z);
  const ab = new THREE.Vector3(part.b.x, part.b.y, part.b.z).sub(a);
  const k = THREE.MathUtils.clamp(p.clone().sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
  const c = a.addScaledVector(ab, k);
  const pc = p.clone().sub(c);
  const b = d.dot(pc);
  const disc = b * b - (pc.lengthSq() - part.r * part.r);
  const t = disc > 0 ? -b + Math.sqrt(disc) : part.r * 2;
  return p.clone().addScaledVector(d, Math.max(part.r * 0.6, t));
}

/**
 * A round that lands on the eyes would carve them out and look wrong; slide it to the brow, the
 * forehead or the cheek instead (above or below the eye line, the way it was aimed). Deterministic.
 * `p` is in the neck pivot's space, `dir` the shot's heading there.
 */
function spareEyes(p: THREE.Vector3, dir: THREE.Vector3, seed: number): void {
  const ey = p.y - HEAD_EYE_Y;
  const front = p.z > 0.04 && dir.z < 0.3;
  if (!front || Math.abs(ey) > 0.052 || Math.abs(p.x) < 0.012 || Math.abs(p.x) > 0.09) return;
  // Mostly toward the temple and cheekbone so the eyes stay whole.
  p.y = HEAD_EYE_Y + (ey >= 0 ? 0.075 : -0.075);
  p.x += Math.sign(p.x || 1) * 0.015 * ((seed & 3) / 3);
}

export function createGore(
  scene: THREE.Scene,
  amount: () => number,
  /** The level on show, for bullet impacts to find what they hit. */
  levelRoot: () => THREE.Object3D | null = () => null,
  /** The level's solid boxes (walls, cars), for torn lumps to land on and slide down. */
  boxes: () => readonly LumpBox[] = () => [],
  eye: () => THREE.Vector3 | null = () => null,
): Gore {
  const lens = createLensDrops(amount);
  const pos = new Float32Array(MAXP * 3);
  const vel = new Float32Array(MAXP * 3);
  const life = new Float32Array(MAXP);
  for (let i = 0; i < MAXP; i++) pos[i * 3 + 1] = -200;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x6a0202, size: 0.05 }));
  points.frustumCulled = false;
  scene.add(points);
  let head = 0;
  const blood = toonUnique({
    color: 0x3a0000,
    raw: true,
    roughness: 0.18,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const holeMat = new THREE.MeshBasicMaterial({
    color: 0x050505,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const circle = new THREE.CircleGeometry(1, 20);
  /** Splashes: blobs with a lumpy rim (perfect circles read as red dots, not blood). */
  const blobs = [0, 1, 2, 3].map((v) => {
    const g = new THREE.CircleGeometry(1, 22);
    const a = g.attributes.position!;
    for (let i = 1; i < a.count; i++) {
      const k = 0.62 + ((hash32(v, i) % 1000) / 1000) * 0.55;
      a.setXY(i, a.getX(i) * k, a.getY(i) * k);
    }
    // Close the rim on itself.
    a.setXY(a.count - 1, a.getX(1), a.getY(1));
    return g;
  });
  const disc = new THREE.CircleGeometry(1, 12);
  /** An exit wound's torn edge: a circle with every other rim point pulled in. */
  const jagged = new THREE.CircleGeometry(1, 14);
  const jp = jagged.attributes.position!;
  for (let i = 1; i < jp.count; i += 2) jp.setXY(i, jp.getX(i) * 0.62, jp.getY(i) * 0.62);
  const rimMat = toonUnique({
    color: 0x4a0a08,
    raw: true,
    roughness: 0.55,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const splats: THREE.Mesh[] = [];
  let splatHead = 0;
  const pools: Pool[] = [];
  const trail = createBloodTrail(scene, blobs[0]!, blood, amount);
  /** Where the bodies were wounded (the exit side), to start a pool under the lowest one. */
  const woundSpots: WoundSpot[] = [];
  const wounds: THREE.Mesh[] = [];
  const wires: { l: THREE.Line; life: number }[] = [];

  const lumps = createLumps(scene, boxes);
  const impacts = createImpacts(scene, levelRoot);
  /** Wounds dug into sculpted bodies and the bodies to mend again on reset. */
  let carves = 0;
  const carved = new Set<HumanView>();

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
    m.geometry = blobs[Math.floor(Math.random() * blobs.length)]!;
    m.position.set(x, 0.008 + Math.random() * 0.003, z);
    m.rotation.z = Math.random() * Math.PI * 2;
    m.scale.set(s * (1 + Math.random() * 0.6), s, 1);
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
  let pendingBleed = 1;
  const pool = (x: number, z: number, max: number, bleed = 1) => {
    if (amount() > 0)
      pools.push(startPool(scene, circle, blood, woundSpots, pools.length, x, z, max, bleed, amount()));
  };
  /**
   * A bullet hole on a body, stuck to the limb it hit: a dark core in a bruised rim, like a dent in
   * the cloth and skin. Ragged for an exit wound. With gore off, just the hole in the clothes.
   */
  const bodyHole = (
    pivot: THREE.Object3D,
    at: THREE.Vector3,
    n: THREE.Vector3,
    r: number,
    ragged: boolean,
  ): THREE.Mesh[] => {
    const face = new THREE.Quaternion().setFromUnitVectors(FORWARD, n);
    const lift = n.clone().multiplyScalar(0.003);
    const layers: [THREE.Material, number][] =
      amount() > 0
        ? [
            [rimMat, ragged ? 2.6 : 2.1],
            [holeMat, 1],
          ]
        : [[holeMat, 1]];
    return layers.map(([mat, k], i) => {
      const m = new THREE.Mesh(ragged && i === 0 ? jagged : disc, mat);
      m.quaternion.copy(face);
      if (ragged) m.rotateZ(Math.random() * Math.PI * 2);
      m.position
        .copy(at)
        .add(lift)
        .addScaledVector(n, i * 0.001);
      m.scale.setScalar((r * k) / BODY_SCALE);
      pivot.add(m);
      return m;
    });
  };
  return {
    lens: lens.data,
    reset() {
      for (let i = 0; i < MAXP; i++) {
        life[i] = 0;
        pos[i * 3 + 1] = -200;
      }
      geo.attributes.position!.needsUpdate = true;
      splats.forEach((s) => (s.visible = false));
      pools.forEach((p) => scene.remove(p.m));
      pools.length = 0;
      trail.reset();
      lens.reset();
      woundSpots.length = 0;
      wounds.forEach((w) => w.removeFromParent());
      wounds.length = 0;
      wires.forEach((w) => scene.remove(w.l));
      wires.length = 0;
      pendingPool = 0;
      for (const h of carved) h.heal();
      carved.clear();
      carves = 0;
      lumps.reset();
      impacts.reset();
    },
    applyEvent(e, driver, particles = true) {
      // The suspects, and since the playtest bystanders and passers-by too (older recordings have no
      // `part` on a civilian hit: those get the old blood-only treatment).
      const flesh =
        e.type === 'shot' && (e.hit?.kind === 'driver' || e.hit?.kind === 'civilian') ? e.hit : null;
      if (flesh && particles)
        lens.hit(eye()?.distanceTo(flesh.p as THREE.Vector3) ?? 99, Math.round(e.t * 30));
      if (e.type === 'shot' && flesh && flesh.part !== undefined && flesh.local !== undefined) {
        const part = flesh.part;
        const spec = HIT_PARTS[part];
        const local = flesh.local;
        const pivot = driver.pivots[spec?.pivot ?? 'spine'];
        // hit.local is in world metres; pivots sit under the BODY_SCALE root.
        const entry = new THREE.Vector3(local.x, local.y, local.z).divideScalar(BODY_SCALE);
        let exitWorld: THREE.Vector3 | null = null;
        if (pivot && spec) {
          pivot.updateWorldMatrix(true, false);
          const toLocal = pivot.getWorldQuaternion(new THREE.Quaternion()).invert();
          const n = new THREE.Vector3(flesh.n.x, flesh.n.y, flesh.n.z).applyQuaternion(toLocal).normalize();
          const dir = new THREE.Vector3(e.dir.x, e.dir.y, e.dir.z).applyQuaternion(toLocal).normalize();
          const head = flesh.zone === 'head';
          const r = head ? 0.011 : 0.009;
          const exit = exitPoint(entry, dir, spec);
          if (amount() > 0 && driver.sculptShown()) {
            // Dig the wound into the body itself: a crater where the round goes in and a bigger one
            // where it comes out. The capsule that was hit is rougher than the sculpt, so find the
            // real skin along the shot and dig there.
            const seed = hash32(e.t, part);
            if (head) spareEyes(entry, dir, seed);
            const hit = driver.probe(spec.pivot, entry.clone().addScaledVector(dir, -0.08), dir, 0.8);
            // Chunky (playtest: the neat little holes weren't what Eric wanted): the exit tears out a
            // crater sized to the limb, ringed by a few smaller bites, and the entry is a real hole.
            // Arms and legs keep a bone core that cannot be dug out, so their craters can be as bold as
            // the torso's: nearly the width of the limb.
            const limb = spec.zone === 'arm' || spec.zone === 'leg';
            const rout = THREE.MathUtils.clamp(spec.r * BODY_SCALE * (limb ? 0.95 : 0.75), 0.04, 0.085);
            const rin = rout * 0.6;
            const inP = (hit.enter ?? entry).clone().addScaledVector(dir, (rin * 0.35) / BODY_SCALE);
            driver.carve(spec.pivot, inP, rin, seed, true);
            const outP = (hit.exit ?? exit).clone().addScaledVector(dir, (-rout * 0.2) / BODY_SCALE);
            driver.carve(spec.pivot, outP, rout, hash32(seed, 3), true);
            const side = new THREE.Vector3(0, 1, 0).cross(dir);
            if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
            side.normalize();
            const up = dir.clone().cross(side).normalize();
            const bites = rout > 0.06 ? 3 : 2;
            for (let b = 0; b < bites; b++) {
              const a = ((hash32(seed, 10 + b) % 1000) / 1000) * Math.PI * 2;
              const off = (rout * 0.8) / BODY_SCALE;
              const at = outP
                .clone()
                .addScaledVector(side, Math.cos(a) * off)
                .addScaledVector(up, Math.sin(a) * off);
              driver.carve(
                spec.pivot,
                at,
                rout * (0.45 + ((hash32(seed, 20 + b) % 100) / 100) * 0.2),
                hash32(seed, 30 + b),
                b < bites - 1, // the last bite rebuilds the mesh once for the whole shot
              );
            }
            carved.add(driver);
            carves += 2 + bites;
            exit.copy(hit.exit ?? exit);
            woundSpots.push({ pivot, local: exit.clone() });
            pivot.updateWorldMatrix(true, false);
            const from = pivot.localToWorld(exit.clone());
            const look = driver.look();
            const area =
              spec.pivot === 'hips' || spec.pivot.startsWith('hip') || spec.pivot.startsWith('knee')
                ? look.bottom
                : spec.zone === 'torso' || spec.pivot.startsWith('shoulder')
                  ? look.top
                  : look.skin;
            lumps.throw(
              from,
              e.dir,
              Math.round((head ? 28 : 20) * Math.min(1, amount() + 0.25)),
              hash32(seed, 5),
              area,
              particles,
            );
          } else {
            wounds.push(...bodyHole(pivot, entry, n, r, false));
            // Through and through: a bigger, ragged hole where the round leaves the body.
            wounds.push(...bodyHole(pivot, exit, dir, r * 1.8, true));
          }
          exitWorld = pivot.localToWorld(exit.clone());
        }
        if (particles) {
          // A burst out the back and a spit from the way in.
          const out = exitWorld ?? flesh.p;
          emit(out, e.dir, flesh.zone === 'head' ? 45 : 24, 3.2);
          emit(flesh.p, flesh.n, 8, 1.2);
        }
        const k = 0.6 + Math.random() * 1.0;
        splat(flesh.p.x + e.dir.x * k, flesh.p.z + e.dir.z * k, (0.05 + Math.random() * 0.07) * amount());
        splat(
          flesh.p.x + e.dir.x * k * 1.7,
          flesh.p.z + e.dir.z * k * 1.7,
          (0.03 + Math.random() * 0.05) * amount(),
        );
      } else if (e.type === 'shot' && e.hit?.kind === 'world') {
        impacts.hit(e, particles);
      } else if (e.type === 'spray') {
        if (particles) impacts.spray(e);
      } else if (e.type === 'down') {
        // A ragdoll is still moving: the pool waits for where the body comes to rest.
        pendingBleed = e.bleed ?? 1;
        if (e.ragdoll) pendingPool = Math.max(pendingPool, e.dead ? 1.1 : 0.8);
        else pool(e.pos.x, e.pos.z, e.dead ? 1.1 : 0.8, pendingBleed);
      } else if (e.type === 'fall' && amount() > 0) {
        if (e.ragdoll) pendingPool = Math.max(pendingPool, 0.45);
        else pool(e.pos.x, e.pos.z, 0.45);
      } else if (e.type === 'settled') {
        if (pendingPool > 0) pool(e.pos.x, e.pos.z, pendingPool, e.bleed ?? pendingBleed);
        pendingPool = 0;
      } else if (e.type === 'drip') {
        trail.drop(e.pos.x, e.pos.z, e.size, e.n);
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
          if (Math.random() < 0.45) splat(pos[i * 3]!, pos[i * 3 + 2]!, 0.025 + Math.random() * 0.06);
          life[i] = 0;
          pos[i * 3 + 1] = -200;
        } else if (life[i]! <= 0) pos[i * 3 + 1] = -200;
      }
      geo.attributes.position!.needsUpdate = true;
      lumps.update(dt);
      lens.update(dt);
      impacts.update(dt);
      for (const p of pools)
        if (p.r < p.max) {
          p.r += dt * p.rate;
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
        pools.length +
        trail.count() +
        wounds.length +
        carves +
        lumps.count() +
        impacts.count()
      );
    },
  };
}
