import { impactHits } from './impactBounds';
import * as THREE from 'three';
import type { SimEvent } from '@ci/shared';
import { toonUnique } from './style';
import { hash32, rng } from './sculpt/sdf';
import { craterTex, dentTex, webTex } from './impactArt';
import { createChips, type Chips } from './chips';
import { elsewhere } from './elsewhere';

/**
 * Bullet damage to the world. A round that lands on a wall, a car, a window or a bin chips it: a
 * dark crater (or a dented hole with a bare-metal ring), a burst of chunky debris in the colour of
 * what was hit, and a puff of dust. Car windows take a bullet hole with cracks, and a few hits in one
 * pane blow it out. Everything is pooled up front (decals and debris are instanced, all materials and
 * textures are built once) and every random choice is seeded from the event, so replays, seeks and
 * the incident video rebuild the same damage.
 */
export type Impacts = {
  /** One `shot` that hit the world. `fly` false (seeking) skips the dust and puts the debris at rest. */
  hit(e: SimEvent, fly: boolean): void;
  /** A car window going (`carGlass`): it comes down in pieces. */
  glass(e: Extract<SimEvent, { type: 'carGlass' }>, fly: boolean): void;
  /** A burst of pepper spray: a trail of orange puffs from the nozzle to where it ends. */
  spray(e: Extract<SimEvent, { type: 'spray' }>): void;
  update(dt: number): void;
  reset(): void;
  /** Marks, debris and shot-out panes on show. */
  count(): number;
  /** The Unity version throws the blood with the chips (see `Chips`). */
  blood?: Chips['blood'];
  landed?: Chips['landed'];
};

const Z = new THREE.Vector3(0, 0, 1);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
/** Glass hits one pane takes before it goes. */
const PANE_HITS = 3;
/** What a broken window comes down as. */
const SHARDS = [0xd6ecf6, 0xa8d0e2, 0xeef8fc];

// ---- Decal pool -----------------------------------------------------------------------------

type DecalPool = {
  /** Puts a decal on a surface; returns its slot. `key` lets a whole group of decals be dropped. */
  add(at: THREE.Vector3, n: THREE.Vector3, size: number, spin: number, key?: string): void;
  drop(key: string): void;
  reset(): void;
  count(): number;
};

function createDecals(scene: THREE.Scene, tex: THREE.Texture, cap: number, emissive = 0): DecalPool {
  const mat = toonUnique({
    map: tex,
    raw: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
    ...(emissive ? { emissive: 0xaebccc, emissiveIntensity: emissive } : {}),
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), mat, cap);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, ZERO);
  scene.add(mesh);
  const keys: (string | undefined)[] = new Array(cap).fill(undefined);
  let head = 0;
  let used = 0;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sp = new THREE.Quaternion();
  return {
    add(at, n, size, spin, key) {
      const i = head++ % cap;
      used = Math.min(cap, used + 1);
      q.setFromUnitVectors(Z, n);
      sp.setFromAxisAngle(Z, spin);
      q.multiply(sp);
      m.compose(at, q, new THREE.Vector3(size, size, size));
      mesh.setMatrixAt(i, m);
      keys[i] = key;
      mesh.instanceMatrix.needsUpdate = true;
    },
    drop(key) {
      for (let i = 0; i < cap; i++)
        if (keys[i] === key) {
          mesh.setMatrixAt(i, ZERO);
          keys[i] = undefined;
        }
      mesh.instanceMatrix.needsUpdate = true;
    },
    reset() {
      for (let i = 0; i < used; i++) mesh.setMatrixAt(i, ZERO);
      keys.fill(undefined);
      mesh.instanceMatrix.needsUpdate = true;
      head = 0;
      used = 0;
    },
    count: () => used,
  };
}

// ---- What was hit ---------------------------------------------------------------------------

type Surface = 'wall' | 'wood' | 'prop' | 'plant' | 'ground' | 'paint' | 'metal' | 'tyre' | 'glass';

/** Colours to fall back on when the shot can't be matched to a drawn surface. */
const FALLBACK: Record<Surface, number> = {
  wall: 0x8a8478,
  wood: 0x7a5a3a,
  prop: 0x3a4a44,
  plant: 0x3f6a38,
  ground: 0x6a665e,
  paint: 0x6d7480,
  metal: 0xb0b6c0,
  tyre: 0x17171b,
  glass: 0xc4e2ee,
};

const WOOD = /^(door:|pole|bench|fence|pillar|canopy)/;
const PROP = /^(bin|trashcan|mailbox|hydrant|sign|pump|planter|block)/;

function surfaceOf(tag: string): Surface | null {
  if (tag === 'ground') return 'ground';
  if (tag === 'car') return 'paint';
  if (tag === 'hedge' || tag === 'tree') return 'plant';
  if (WOOD.test(tag)) return 'wood';
  if (PROP.test(tag)) return 'prop';
  return tag ? 'wall' : null;
}

type Probe = {
  point: THREE.Vector3;
  normal: THREE.Vector3;
  colour: THREE.Color;
  /** Car part (`paint`, `glass`, `rubber`...) when the mesh is one. */
  part?: string;
  car: boolean;
  carPaint?: number;
  /** Which pane of which glass mesh, when it was glass. */
  pane?: { mesh: THREE.Mesh; index: number };
};

const ray = new THREE.Raycaster();
const _inst = new THREE.Matrix4();
const _w = new THREE.Matrix4();
const _n = new THREE.Vector3();

/** Meshes a round can hit: no lights, billboards, glowing lamps or see-through window film. */
function targets(root: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    const mat = m.material as THREE.MeshToonMaterial;
    // The sky (a small ball in the middle of the map) has no plain colour, and no round can chip it.
    if (Array.isArray(mat) || !mat?.color) return;
    // A material that glows black does not glow: `emissiveIntensity` is 1 unless somebody set it, and plain walls were left out.
    const glows = (mat.emissiveIntensity ?? 0) > 0.3 && !!(mat.emissive?.getHex() || mat.emissiveMap);
    if (!m.userData.part && (mat.transparent || glows)) return;
    out.push(m);
  });
  return out;
}

/**
 * Finds the drawn surface at a hit: casts along the shot against the level's meshes, and takes the
 * first face within a hand's width of where the sim says the round stopped (its collider boxes are
 * rougher than what is drawn). Gives the true point and facet normal, plus colour and car part.
 */
export function probe(root: THREE.Object3D, p: THREE.Vector3, dir: THREE.Vector3): Probe | null {
  const back = 0.5;
  ray.set(p.clone().addScaledVector(dir, -back), dir);
  ray.near = 0;
  ray.far = back + 0.3;
  const hits = impactHits(targets(root), ray);
  for (const h of hits) {
    if (h.distance < back - 0.4) continue;
    const mesh = h.object as THREE.Mesh;
    if (!h.face) continue;
    _w.copy(mesh.matrixWorld);
    const inst = mesh as THREE.InstancedMesh;
    if (inst.isInstancedMesh && h.instanceId !== undefined) {
      inst.getMatrixAt(h.instanceId, _inst);
      _w.multiply(_inst);
    }
    const normal = _n.copy(h.face.normal).transformDirection(_w).clone();
    if (normal.dot(dir) > 0) normal.negate();
    const mats = mesh.material as THREE.MeshToonMaterial;
    const colour = mats.color.clone();
    if (inst.isInstancedMesh && inst.instanceColor && h.instanceId !== undefined) {
      colour.multiply(new THREE.Color().fromBufferAttribute(inst.instanceColor, h.instanceId));
    }
    // Rooms are drawn as one white mesh with the paint in its corners: without this every wall chipped white.
    const corners = mats.vertexColors ? mesh.geometry.attributes.color : undefined;
    if (corners)
      colour.multiply(new THREE.Color().fromBufferAttribute(corners as THREE.BufferAttribute, h.face.a));
    let car: THREE.Object3D | null = mesh;
    while (car && !car.userData.car) car = car.parent;
    const part = mesh.userData.part as string | undefined;
    const glass = part === 'glass' || part === 'glassDoor';
    return {
      point: h.point.clone(),
      normal,
      colour,
      part,
      car: !!car,
      carPaint: (car?.userData.car as { paint: number } | undefined)?.paint,
      ...(glass && h.faceIndex !== undefined && h.faceIndex !== null
        ? { pane: { mesh, index: h.faceIndex >> 1 } }
        : {}),
    };
  }
  return null;
}

type Pane = { mesh: THREE.Mesh; base: number; hits: number; broken: boolean; orig: Float32Array | null };

export function createImpacts(
  scene: THREE.Scene,
  root: () => THREE.Object3D | null,
  boxes?: Parameters<typeof createChips>[1],
): Impacts {
  const chips = (elsewhere.bits = createChips(scene, boxes));
  const craters = createDecals(scene, craterTex(), 140);
  const dents = createDecals(scene, dentTex(), 70);
  const webs = createDecals(scene, webTex(), 40, 0.35);
  const panes = new Map<string, Pane>();
  let marks = 0;

  /** Where the six corners of a pane are in the world. */
  const cornersOf = (pane: Pane): number[] => {
    const pos = pane.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    return [0, 1, 2, 3, 4, 5].flatMap((i) =>
      v
        .fromBufferAttribute(pos, pane.base + i)
        .applyMatrix4(pane.mesh.matrixWorld)
        .toArray(),
    );
  };
  const shatter = (key: string, pane: Pane) => {
    const pos = pane.mesh.geometry.attributes.position as THREE.BufferAttribute;
    pane.orig = new Float32Array(18);
    const c = new THREE.Vector3();
    for (let i = 0; i < 6; i++) {
      const v = pane.base + i;
      pane.orig.set([pos.getX(v), pos.getY(v), pos.getZ(v)], i * 3);
      c.add(new THREE.Vector3(pos.getX(v), pos.getY(v), pos.getZ(v)));
    }
    c.multiplyScalar(1 / 6);
    for (let i = 0; i < 6; i++) pos.setXYZ(pane.base + i, c.x, c.y, c.z);
    pos.needsUpdate = true;
    pane.broken = true;
    webs.drop(key);
  };
  const restore = (pane: Pane) => {
    if (!pane.orig) return;
    const pos = pane.mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < 6; i++)
      pos.setXYZ(pane.base + i, pane.orig[i * 3]!, pane.orig[i * 3 + 1]!, pane.orig[i * 3 + 2]!);
    pos.needsUpdate = true;
    pane.orig = null;
  };

  const lift = (p: THREE.Vector3, n: THREE.Vector3, k: number) => p.clone().addScaledVector(n, k);
  const dusty = (c: THREE.Color) =>
    c.clone().lerp(new THREE.Color(0xb0acc0), 0.4).multiplyScalar(0.85).getHex();
  /** Chip colours: the surface's own, a darker and a lighter shade of it. */
  const shades = (c: THREE.Color, extra: number[] = []) => [
    c.getHex(),
    c.clone().multiplyScalar(0.7).getHex(),
    c.clone().multiplyScalar(1.25).getHex(),
    ...extra,
  ];

  return {
    hit(e, fly) {
      if (e.type !== 'shot' || e.hit?.kind !== 'world') return;
      const h = e.hit;
      const p = new THREE.Vector3(h.p.x, h.p.y, h.p.z);
      const n0 = new THREE.Vector3(h.n.x, h.n.y, h.n.z).normalize();
      // The round's real heading: misses are re-aimed after the event's `dir` is set.
      const dir = p.clone().sub(new THREE.Vector3(e.from.x, e.from.y, e.from.z));
      if (dir.lengthSq() < 1e-6) dir.set(e.dir.x, e.dir.y, e.dir.z);
      dir.normalize();
      const seed = hash32(e.t, h.p.x, h.p.y, h.p.z);
      const r = rng(seed);
      const tag = h.tag ?? '';
      const base = surfaceOf(tag);
      const lvl = root();
      const found = tag === 'ground' || !lvl ? null : probe(lvl, p, dir);
      const at = found?.point ?? p;
      const n = found?.normal ?? n0;
      const carHit = found?.car || tag === 'car';
      let surface: Surface = base ?? 'wall';
      if (carHit) {
        const part = found?.part;
        surface =
          part === 'glass' || part === 'glassDoor'
            ? 'glass'
            : part === 'rubber'
              ? 'tyre'
              : part === 'chrome' || part === 'rim' || part === 'bumper' || part === 'trim'
                ? 'metal'
                : 'paint';
      }
      let colour = found?.colour ?? new THREE.Color(FALLBACK[surface]);
      if (surface === 'paint' && found?.carPaint !== undefined && found.part !== 'dark')
        colour = new THREE.Color(found.carPaint);
      // A chip from a dark surface still has to be seen at night.
      const hsl = { h: 0, s: 0, l: 0 };
      colour.getHSL(hsl);
      if (hsl.l < 0.16) colour.setHSL(hsl.h, hsl.s, 0.16);
      const spin = r() * Math.PI * 2;
      const tint = (hex: number) => shades(new THREE.Color(hex));
      const out = lift(at, n, 0.006);
      marks++;

      switch (surface) {
        case 'wall':
        case 'wood':
        case 'plant': {
          if (surface !== 'plant' || tag === 'tree') craters.add(out, n, 0.46 + r() * 0.12, spin);
          const bare = surface === 'wood' ? [0xc8a070] : surface === 'wall' ? [0xd8d2c4] : [];
          chips.throw(at, n, surface === 'plant' ? 9 : 16, hash32(seed, 1), shades(colour, bare), fly, {
            speed: 2.6,
            size: 1,
            what: surface,
          });
          if (fly && surface !== 'plant')
            chips.puff(at, n, surface === 'wood' ? 2 : 3, hash32(seed, 2), dusty(colour));
          break;
        }
        case 'prop':
        case 'metal': {
          dents.add(out, n, 0.21 + r() * 0.05, spin);
          chips.throw(at, n, 8, hash32(seed, 1), shades(colour, [0xd0d5de]), fly, {
            speed: 2.8,
            size: 0.75,
            what: surface,
          });
          if (fly) chips.puff(at, n, 1, hash32(seed, 2), dusty(colour));
          break;
        }
        case 'paint': {
          dents.add(out, n, 0.26 + r() * 0.07, spin);
          chips.throw(at, n, 8, hash32(seed, 1), shades(colour, [0xd8dce4, 0xd8dce4]), fly, {
            speed: 2.8,
            size: 0.75,
            what: surface,
          });
          break;
        }
        case 'tyre': {
          craters.add(out, n, 0.2, spin);
          chips.throw(at, n, 5, hash32(seed, 1), tint(0x1e1e24), fly, {
            speed: 1.8,
            size: 0.9,
            what: surface,
          });
          if (fly) chips.puff(at, n, 1, hash32(seed, 2), 0x6a6670);
          break;
        }
        case 'glass': {
          const pane = found?.pane;
          const key = pane ? `${pane.mesh.uuid}:${pane.index}` : '';
          let rec = pane ? panes.get(key) : undefined;
          if (pane && !rec) {
            rec = { mesh: pane.mesh, base: pane.index * 6, hits: 0, broken: false, orig: null };
            panes.set(key, rec);
          }
          if (rec?.broken) break;
          if (rec) rec.hits++;
          if (rec && rec.hits >= PANE_HITS) {
            const corners = cornersOf(rec);
            shatter(key, rec);
            // The whole pane comes down: shards from across its middle.
            const g = rec.mesh.geometry.attributes.position as THREE.BufferAttribute;
            const mid = new THREE.Vector3();
            for (let i = 0; i < 6; i++)
              mid.add(new THREE.Vector3(g.getX(rec.base + i), g.getY(rec.base + i), g.getZ(rec.base + i)));
            mid.multiplyScalar(1 / 6).applyMatrix4(rec.mesh.matrixWorld);
            chips.throw(mid, n, 22, hash32(seed, 3), SHARDS, fly, {
              speed: 1.8,
              size: 0.9,
              flat: true,
              what: surface,
              pane: corners,
            });
          } else {
            // Sized to sit inside a side window; a few hits in one pane still bring it down.
            webs.add(lift(at, n, 0.008), n, 0.5 + r() * 0.14, spin, key || undefined);
            chips.throw(at, n, 4, hash32(seed, 1), SHARDS, fly, {
              speed: 1.5,
              size: 0.6,
              flat: true,
              what: surface,
            });
          }
          break;
        }
        case 'ground': {
          craters.add(lift(p, n0, 0.012), n0, 0.22 + r() * 0.08, spin);
          chips.throw(p, n0, 6, hash32(seed, 1), shades(colour), fly, {
            speed: 1.8,
            size: 0.7,
            what: surface,
          });
          if (fly) chips.puff(p, n0, 3, hash32(seed, 2), dusty(colour));
          break;
        }
      }
    },
    glass(e, fly) {
      const at = new THREE.Vector3(e.p.x, e.p.y, e.p.z);
      const n = new THREE.Vector3(e.n.x, e.n.y, e.n.z);
      const seed = hash32(Math.round(e.t * 100), Math.round(e.p.x * 100));
      chips.throw(at, n, 22, seed, SHARDS, fly, { speed: 1.8, size: 0.9, flat: true, what: 'glass' });
    },
    spray(e) {
      const d = { x: e.b.x - e.a.x, y: e.b.y - e.a.y, z: e.b.z - e.a.z };
      const len = Math.hypot(d.x, d.y, d.z) || 1;
      const u = { x: d.x / len, y: d.y / len, z: d.z / len };
      // A thin trail from a little way out of the nozzle to where the burst ends.
      for (let k = 0; k < 4; k++) {
        const m = Math.min(len, 0.9 + k * 0.7);
        const at = { x: e.a.x + u.x * m, y: e.a.y - 0.15 + u.y * m, z: e.a.z + u.z * m };
        chips.puff(
          at,
          { x: u.x, y: u.y + 0.15, z: u.z },
          1,
          hash32(Math.round(e.t * 100), k),
          k % 2 ? 0x9a4a1a : 0xb8703a,
        );
      }
    },
    update(dt) {
      chips.update(dt);
    },
    reset() {
      chips.reset();
      craters.reset();
      dents.reset();
      webs.reset();
      for (const pane of panes.values()) restore(pane);
      panes.clear();
      marks = 0;
    },
    count: () => marks,
    ...(chips.blood && chips.landed ? { blood: chips.blood, landed: chips.landed } : {}),
  };
}
