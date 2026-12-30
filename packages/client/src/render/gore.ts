import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import { createFabricFlecks } from './fabricFlecks';
import { createBloodTrail, startPool, poolOutline, type Pool, type WoundSpot } from './bloodTrail';
import * as THREE from 'three';
import { groundY } from './terrain';
import { LIQUID, liquidMaterial, splashBlobs, splashStreak } from './liquid';
import { toonUnique } from './style';
import { BODY_SCALE, HIT_PARTS, type JointName } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import type { HumanView } from './humanView';
import { createLumps, type LumpBox } from './lumps';
import { createImpacts, probe } from './impacts';
import { createPelletStreaks } from './pelletStreaks';
import { createLensDrops } from './lensDrops';
import { createAidScene, type AidSpot } from './aidScene';
import { hash32 } from './sculpt/sdf';
import { HEAD_EYE_Y } from './sculpt/anatomy';
import { chunkOf, variantFor } from './sculpt/body';
import { goreStyle, holeStyle, proTune } from './goreStyle';
import { createBloodSplats } from './bloodSplats';

export type Gore = {
  reset(): void;
  /** Plan 13 (horde): this body comes back as someone new, so its wounds go. */
  mend(h: HumanView): void;
  /** Visuals for one sim event. `particles` false when seeking (decals only). */
  applyEvent(e: SimEvent, driver: HumanView, particles?: boolean): void;
  update(dt: number): void;
  /** Visible persistent marks: splats, pools, wounds, carved craters, torn lumps and chipped walls, cars and glass. */
  count(): number;
  /** True while the render aid animation plays (the officer's hands are busy: the weapon is put away). */
  aiding(): boolean;
  /** Blood on the bodycam lens, for the bodycam pass. */
  lens: Float32Array;
};

const MAXP = 1200;
/** A handgun's hole going in and coming out (radius, metres), and how much each further round there adds. */
const PISTOL = { in: 0.018, out: 0.032, grow: 0.45 };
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
function spareEyes(p: THREE.Vector3, dir: THREE.Vector3, seed: number, k: number): void {
  // The numbers below are for the head as sculpted; it is drawn `k` times that size.
  const ey = p.y / k - HEAD_EYE_Y;
  const x = p.x / k;
  const front = p.z / k > 0.04 && dir.z < 0.3;
  if (!front || Math.abs(ey) > 0.052 || Math.abs(x) < 0.012 || Math.abs(x) > 0.09) return;
  // Mostly toward the temple and cheekbone so the eyes stay whole.
  p.y = (HEAD_EYE_Y + (ey >= 0 ? 0.075 : -0.075)) * k;
  p.x += Math.sign(p.x || 1) * 0.015 * k * ((seed & 3) / 3);
}

/**
 * Drops in the air are drawn as dots, and a dot is a square: right by the camera each one was a big red
 * tile on the screen. They are cut round, and one that nearly touches the lens stays a drop.
 */
export function roundDrops(m: THREE.PointsMaterial): void {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <fog_vertex>',
      'gl_PointSize = min(gl_PointSize, scale * 0.07);\n#include <fog_vertex>',
    );
    s.fragmentShader = s.fragmentShader.replace(
      '#include <clipping_planes_fragment>',
      '#include <clipping_planes_fragment>\nif (length(gl_PointCoord - 0.5) > 0.5) discard;',
    );
  };
}

export function createGore(
  scene: THREE.Scene,
  amount: () => number,
  /** The level on show, for bullet impacts to find what they hit. */
  levelRoot: () => THREE.Object3D | null = () => null,
  /** The level's solid boxes (walls, cars), for torn lumps to land on and slide down. */
  boxes: () => readonly LumpBox[] = () => [],
  eye: () => THREE.Vector3 | null = () => null,
  /** The same with the ceilings, for what flies off and for smoke. */
  solids: () => readonly LumpBox[] = boxes,
): Gore {
  const lens = createLensDrops(amount);
  const threads = createFabricFlecks(scene);
  const pos = new Float32Array(MAXP * 3);
  const vel = new Float32Array(MAXP * 3);
  const life = new Float32Array(MAXP);
  for (let i = 0; i < MAXP; i++) pos[i * 3 + 1] = -200;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const style = goreStyle();
  const fancy = style !== 'now';
  const comic = style === 'comic';
  /** How much more of everything the option throws about. */
  const much = style === 'max' ? 2.2 : style === 'wet' ? 1.3 : style === 'comic' ? 1.5 : 1;
  const paint = (draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture => {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 64;
    draw(cv.getContext('2d')!);
    return new THREE.CanvasTexture(cv);
  };
  const dropTex = fancy
    ? paint((c) => {
        c.fillStyle = '#fff';
        c.beginPath();
        c.arc(32, 32, comic ? 22 : 26, 0, 7);
        c.fill();
        if (comic) {
          c.lineWidth = 9;
          c.strokeStyle = '#2a0000';
          c.stroke();
        }
      })
    : null;
  const points = new THREE.Points(
    geo,
    dropTex
      ? new THREE.PointsMaterial({
          color: comic ? 0xff2a2a : 0x9a0404,
          size: comic ? 0.085 : 0.06,
          map: dropTex,
          alphaTest: 0.5,
          transparent: false,
        })
      : new THREE.PointsMaterial({ color: LIQUID.blood.air, size: 0.05 }),
  );
  roundDrops(points.material);
  points.frustumCulled = false;
  let head = 0;
  // Wet options: a real shiny surface, so the flashlight glints off fresh blood.
  const blood: THREE.Material =
    style === 'wet' || style === 'max'
      ? new THREE.MeshStandardMaterial({
          color: 0x8a0303,
          roughness: 0.12,
          metalness: 0.1,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
      : liquidMaterial(comic ? 0xd01212 : LIQUID.blood.pool);
  const inkMat = new THREE.MeshBasicMaterial({
    color: 0x1c0000,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const shineMat = new THREE.MeshBasicMaterial({
    color: 0xff9a9a,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
  const holeMat = new THREE.MeshBasicMaterial({
    color: 0x050505,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const blobs = splashBlobs(comic);
  const streak = splashStreak();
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
  const pools: Pool[] = [];
  const trail = createBloodTrail(scene, blobs[0]!, blood, amount);
  /** Where the bodies were wounded (the exit side), to start a pool under the lowest one. */
  let woundSpots = new WeakMap<HumanView, WoundSpot[]>();
  const wounds: THREE.Mesh[] = [];
  const wires: { l: THREE.Line; life: number }[] = [];
  /** A taser wire is made for each shot: free its line and colour on the graphics card when it goes. */
  const dropWire = (l: THREE.Line) => {
    scene.remove(l);
    l.geometry.dispose();
    (l.material as THREE.Material).dispose();
  };

  const aid = createAidScene(scene);
  /** The last place each body was hit (the way in), for the dressing to go on. */
  const aidSpots = new Map<HumanView, AidSpot>();
  /** pro hole look: where each body has been hit, so a second round in the same place opens the wound. */
  const proHits = new Map<HumanView, { pivot: string; at: THREE.Vector3; big: boolean }[]>();
  const lumps = createLumps(scene, boxes, (p, dir) => {
    const root = levelRoot();
    const wall = root && probe(root, p, dir);
    return wall && Math.abs(wall.normal.y) < 0.5 ? wall.point : null;
  });
  const impacts = createImpacts(scene, levelRoot, solids);
  // The dots are for whoever has nobody else to throw the blood.
  if (!impacts.blood) scene.add(points);
  /** When the last thing happened and how often it has bled since: the dice for the drops, the same for a friend who joined late. */
  let moment = 0;
  let bursts = 0;
  const streaks = createPelletStreaks(scene);
  /** Wounds dug into sculpted bodies and the bodies to mend again on reset. */
  let carves = 0;
  const carved = new Set<HumanView>();

  const splats = createBloodSplats(scene, {
    max: fancy ? 420 : 240,
    blobs,
    streak,
    blood,
    ...(comic ? { comic: { ink: inkMat, shine: shineMat, disc } } : {}),
  });
  /** `turn` and `stretch` make a streak that points the way the blood was flying. */
  const splat = (x: number, z: number, s: number, turn?: number, stretch = 1) => {
    if (amount() === 0) return;
    splats.add(x, z, s, turn, stretch);
  };
  /** A short puff where the round lands: red mist (wet) or a spiky burst (comic). */
  const puffTex = fancy
    ? paint((c) => {
        if (comic) {
          c.beginPath();
          for (let i = 0; i < 20; i++) {
            const r = i % 2 ? 30 : 14;
            c.lineTo(32 + Math.cos((i / 20) * 6.283) * r, 32 + Math.sin((i / 20) * 6.283) * r);
          }
          c.closePath();
          c.fillStyle = '#e01818';
          c.fill();
          c.lineWidth = 4;
          c.strokeStyle = '#2a0000';
          c.stroke();
        } else {
          const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
          g.addColorStop(0, 'rgba(150,8,8,0.85)');
          g.addColorStop(0.5, 'rgba(120,4,4,0.4)');
          g.addColorStop(1, 'rgba(90,0,0,0)');
          c.fillStyle = g;
          c.fillRect(0, 0, 64, 64);
        }
      })
    : null;
  const puffs: { s: THREE.Sprite; t: number; grow: number }[] = [];
  let puffHead = 0;
  const puff = (p: THREE.Vector3Like, size: number) => {
    if (!puffTex || amount() === 0) return;
    let f = puffs.length < 10 ? undefined : puffs[puffHead++ % puffs.length];
    if (!f) {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false }),
      );
      scene.add(s);
      f = { s, t: 0, grow: 1 };
      puffs.push(f);
    }
    f.s.visible = true;
    f.s.position.set(p.x, p.y, p.z);
    f.s.material.rotation = Math.random() * 6.28;
    f.t = 0;
    f.grow = size;
  };
  /** Blood thrown onto the wall or car behind whoever was hit, with runs dripping down from it. */
  const wallMarks: THREE.Mesh[] = [];
  let wallHead = 0;
  const strip = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const wallMark = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    let m = wallMarks.length < 160 ? undefined : wallMarks[wallHead++ % wallMarks.length];
    if (!m) {
      m = new THREE.Mesh(geo, mat);
      scene.add(m);
      wallMarks.push(m);
    }
    m.geometry = geo;
    m.material = mat;
    m.visible = true;
    return m;
  };
  const wallRay = new THREE.Raycaster();
  const wallSplash = (from: THREE.Vector3Like, d: THREE.Vector3Like) => {
    if (!fancy || amount() === 0) return;
    const root = levelRoot();
    if (!root) return;
    const dir = new THREE.Vector3(d.x, d.y, d.z).normalize();
    wallRay.set(new THREE.Vector3(from.x, from.y, from.z), dir);
    wallRay.near = 0.05;
    wallRay.far = 5;
    const found = wallRay.intersectObject(root, true).find((h) => {
      const m = h.object as THREE.Mesh;
      const mat = m.material as THREE.Material;
      return m.isMesh && m.visible && h.face && !Array.isArray(mat) && !mat.transparent;
    });
    if (!found?.face) return;
    const wn = found.face.normal.clone().transformDirection(found.object.matrixWorld);
    if (wn.dot(dir) > 0) wn.negate();
    // Walls and the sides of things only: the ground gets its own streaks.
    if (Math.abs(wn.y) > 0.5) return;
    const nx = wn.x;
    const nz = wn.z;
    const hit = found.point.clone();
    const floor = groundY(hit.x, hit.z);
    hit.y = Math.max(floor + 0.25, hit.y);
    const face = new THREE.Quaternion().setFromUnitVectors(FORWARD, new THREE.Vector3(nx, 0, nz).normalize());
    const along = new THREE.Vector3(-nz, 0, nx).normalize();
    const n = Math.round((style === 'max' ? 16 : 8) * amount());
    for (let i = 0; i < n; i++) {
      const big = i === 0;
      const r = big ? 0.13 * (style === 'max' ? 1.5 : 1) : 0.02 + Math.random() * 0.06;
      const spread = big ? 0 : 0.12 + Math.random() * 0.55;
      const a = Math.random() * 6.28;
      const at = hit
        .clone()
        .addScaledVector(along, Math.cos(a) * spread)
        .setY(Math.max(floor + 0.05, hit.y + Math.sin(a) * spread * 0.8));
      const lift = 0.012 + i * 0.0004;
      if (comic) {
        const ink = wallMark(blobs[i % 4]!, inkMat);
        ink.quaternion.copy(face);
        ink.position.copy(at).addScaledVector(new THREE.Vector3(nx, 0, nz), lift - 0.002);
        ink.scale.setScalar(r * 1.22);
      }
      const m = wallMark(blobs[i % 4]!, blood);
      m.quaternion.copy(face);
      m.rotateZ(a);
      m.position.copy(at).addScaledVector(new THREE.Vector3(nx, 0, nz), lift);
      m.scale.setScalar(r);
      if (big || i % 3 === 0) {
        const run = wallMark(strip, blood);
        run.quaternion.copy(face);
        run.position.copy(at).addScaledVector(new THREE.Vector3(nx, 0, nz), lift + 0.001);
        run.scale.set(r * 0.28, Math.min(at.y - floor - 0.02, (big ? 0.7 : 0.15) + Math.random() * 0.5), 1);
      }
    }
  };
  /** Wounds that keep squirting for a couple of seconds (the over-the-top option). */
  const spurts: {
    owner: HumanView;
    pivot: THREE.Object3D;
    local: THREE.Vector3;
    dir: THREE.Vector3;
    left: number;
    next: number;
    seed: number;
    pulses: number;
  }[] = [];
  const emit = (
    p: THREE.Vector3Like,
    d: THREE.Vector3Like,
    n: number,
    speed: number,
    dice = hash32(moment, bursts++),
  ) => {
    const count = Math.round(n * amount());
    if (impacts.blood) {
      if (count > 0) impacts.blood(p, d, count, speed, dice);
      return;
    }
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
  /** Drops that came down (Unity version): a streak on the ground, a dot with a run under it on a wall. */
  const cameDown = () => {
    let looks = 0;
    for (const l of impacts.landed?.() ?? []) {
      if (l.n.y > 0.5) {
        // On a table or a car it would show on the ground below.
        if (l.y > groundY(l.x, l.z) + 0.05) continue;
        splat(l.x, l.z, l.size, l.fast > 1 ? Math.PI - l.way : undefined, 1 + Math.min(1.4, l.fast * 0.3));
      } else if (Math.abs(l.n.y) < 0.5 && looks++ < 4) {
        // The rules' boxes are rough: only where there really is a wall.
        const root = levelRoot();
        const n = new THREE.Vector3(l.n.x, 0, l.n.z).normalize();
        const at = new THREE.Vector3(l.x, l.y, l.z);
        const wall = root && probe(root, at, n.clone().negate());
        if (!wall || wall.car || Math.abs(wall.normal.y) > 0.5 || wall.point.distanceTo(at) > 0.12) continue;
        const face = new THREE.Quaternion().setFromUnitVectors(FORWARD, wall.normal);
        const dot = wallMark(blobs[wallHead % 4]!, blood);
        dot.quaternion.copy(face);
        dot.position.copy(wall.point).addScaledVector(wall.normal, 0.012);
        dot.scale.setScalar(l.size * 0.7);
        if (l.size < 0.045) continue;
        const run = wallMark(strip, blood);
        run.quaternion.copy(face);
        run.position.copy(wall.point).addScaledVector(wall.normal, 0.013);
        run.scale.set(l.size * 0.2, Math.min(l.y - groundY(l.x, l.z) - 0.02, l.size * 4), 1);
      }
    }
  };
  // Independent pending marks for overlapping falls and replay events.
  let pending = new WeakMap<HumanView, { size: number; bleed: number }>();
  const outline = poolOutline();
  const poolLimit = 48;
  let nextPool = 0;
  const pool = (owner: HumanView, x: number, z: number, max: number, bleed: number) => {
    const level = amount();
    if (level <= 0) return;
    const slot = nextPool++ % poolLimit;
    pools[slot] = startPool(
      scene,
      outline,
      blood,
      woundSpots.get(owner) ?? [],
      slot,
      x,
      z,
      max,
      bleed,
      level,
      pools[slot]?.m,
    );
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
    aiding: () => aid.time() > 0,
    reset() {
      for (let i = 0; i < MAXP; i++) {
        life[i] = 0;
        pos[i * 3 + 1] = -200;
      }
      geo.attributes.position!.needsUpdate = true;
      splats.reset();
      wallMarks.forEach((s) => (s.visible = false));
      puffs.forEach((f) => (f.s.visible = false));
      spurts.length = 0;
      pools.forEach((p) => scene.remove(p.m));
      pools.length = 0;
      trail.reset();
      lens.reset();
      threads.reset();
      woundSpots = new WeakMap();
      aid.reset();
      aidSpots.clear();
      proHits.clear();
      wounds.forEach((w) => w.removeFromParent());
      wounds.length = 0;
      wires.forEach((w) => dropWire(w.l));
      wires.length = 0;
      pending = new WeakMap();
      nextPool = 0;
      bursts = 0;
      for (const h of carved) h.heal();
      carved.clear();
      carves = 0;
      lumps.reset();
      impacts.reset();
      streaks.reset();
    },
    mend(h) {
      pending.delete(h);
      woundSpots.delete(h);
      aidSpots.delete(h);
      proHits.delete(h);
      for (let i = spurts.length - 1; i >= 0; i--) {
        let node: THREE.Object3D | null = spurts[i]!.pivot;
        while (node && node !== h.root) node = node.parent;
        if (node) spurts.splice(i, 1);
      }
      for (let i = wounds.length - 1; i >= 0; i--) {
        let p: THREE.Object3D | null = wounds[i]!.parent;
        while (p && p !== h.root) p = p.parent;
        if (!p) continue;
        wounds[i]!.removeFromParent();
        wounds.splice(i, 1);
      }
      if (carved.delete(h)) h.heal();
    },
    applyEvent(e, driver, particles = true) {
      if (e.t !== moment) [moment, bursts] = [e.t, 0];
      if (particles) streaks.shot(e);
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
        let name: JointName = spec?.pivot ?? 'spine';
        let pivot = driver.pivots[name];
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
          // The rules know eleven rough parts. The body has hands, hems and waists: find the one the
          // round really meets first, and carry on in that one's space.
          const met = driver.sculptShown() ? driver.partHit(name, entry, dir) : name;
          const other = met === name ? undefined : driver.pivots[met];
          if (other) {
            for (const p of [entry, exit]) other.worldToLocal(pivot.localToWorld(p));
            const back = other.getWorldQuaternion(new THREE.Quaternion()).invert();
            n.set(flesh.n.x, flesh.n.y, flesh.n.z).applyQuaternion(back).normalize();
            dir.set(e.dir.x, e.dir.y, e.dir.z).applyQuaternion(back).normalize();
            name = met;
            pivot = other;
          }
          if (amount() > 0 && driver.sculptShown()) {
            // Dig the wound into the body itself: a crater where the round goes in and a bigger one
            // where it comes out. The capsule that was hit is rougher than the sculpt, so find the
            // real skin along the shot and dig there.
            const seed = hash32(e.t, part);
            driver.setClock(e.t);
            const kind = variantFor(driver.look()).big;
            if (name === 'neck') spareEyes(entry, dir, seed, chunkOf('neck', kind)[0]);
            // A big head stands well outside its zone: start further out.
            const back = name === 'neck' && kind ? 0.4 : 0.08;
            const hit = driver.probe(name, entry.clone().addScaledVector(dir, -back), dir, 0.72 + back);
            // Chunky (playtest: the neat little holes weren't what Eric wanted): the exit tears out a
            // crater sized to the limb, ringed by a few smaller bites, and the entry is a real hole.
            // Arms and legs keep a bone core that cannot be dug out, so their craters can be as bold as
            // the torso's: nearly the width of the limb.
            if (particles && name === 'spine' && holeStyle() === 'pro' && hit.enter) {
              threads.start(
                pivot.localToWorld(hit.enter.clone()),
                flesh.n,
                seed,
                driver.look().top,
                amount(),
              );
            }
            const limb = spec.zone === 'arm' || spec.zone === 'leg';
            const hs = holeStyle();
            // A hand is small: the same bite would leave nothing of it.
            const base = name.startsWith('hand')
              ? 0.045
              : THREE.MathUtils.clamp(spec.r * BODY_SCALE * (limb ? 0.95 : 0.75), 0.04, 0.085);
            // chunk: one round takes a scoop out, like a bite from a cookie.
            // pro: what the shipped gore systems do. The way in is small, the way out is blown open,
            // a second round in the same place opens the wound up and a third bares the bone. Only
            // the first two wounds on a body get the full blow-out: more than that turns to mush.
            // The gun matters: a shotgun takes a bite out, a rifle goes clean through, a pistol is neat.
            const gunOut = e.gun === 'shotgun' ? 1.5 : e.gun === 'rifle' ? 0.85 : 1;
            let stage = 1;
            let big = true;
            if (hs === 'pro') {
              const at = hit.enter ?? entry;
              const list = proHits.get(driver) ?? [];
              proHits.set(driver, list);
              const near = list.filter((h) => h.pivot === name && h.at.distanceTo(at) < 0.11 / BODY_SCALE);
              // No cap: every round in the same place digs it deeper ("deeper if they keep blasting").
              stage = near.length + 1 + (e.gun === 'rifle' ? 2 : 0);
              big = !proTune().flat && (stage > 1 || list.filter((h) => h.big).length < 2);
              list.push({ pivot: name, at: at.clone(), big: big && stage === 1 });
            }
            // A handgun: a small dark hole in, a somewhat bigger one out, about three times life size so a
            // bodycam can see it. Rounds in the same place open it up to the big torn wound.
            const neat = hs === 'pro' && !proTune().flat && !proTune().comic && proTune().entry === 1;
            const pistol = neat && !e.gun;
            const more = stage - 1;
            const rout = pistol
              ? Math.min(PISTOL.out * (1 + PISTOL.grow * more), base * 1.75)
              : hs === 'chunk'
                ? Math.min(0.16, base * 1.9)
                : hs === 'pro'
                  ? Math.min(0.13, base * (big ? 1.15 + 0.12 * Math.min(6, stage - 1) : 0.6) * gunOut)
                  : base;
            const rin = pistol
              ? Math.min(
                  Math.max(PISTOL.in * (1 + PISTOL.grow * more), name.startsWith('hand') ? 0.03 : 0),
                  base,
                )
              : hs === 'pro'
                ? Math.max(
                    proTune().flat ? 0.02 : 0.03,
                    base * (0.45 + 0.1 * Math.min(7, stage - 1)) * proTune().entry,
                  )
                : hs === 'crater'
                  ? rout * 0.8
                  : hs === 'chunk'
                    ? rout * 0.7
                    : rout * 0.6;
            if (name === 'handL' || name === 'handR')
              driver.shotHand(name === 'handL' ? 'L' : 'R', entry, dir);
            driver.pierce(flesh.p, e.dir, rin * 1.15, rout);
            const inP = (hit.enter ?? entry).clone().addScaledVector(dir, (rin * 0.35) / BODY_SCALE);
            driver.carve(name, inP, rin, seed, true);
            const outP = (hit.exit ?? exit).clone().addScaledVector(dir, (-rout * 0.2) / BODY_SCALE);
            driver.carve(name, outP, rout, hash32(seed, 3), true);
            if (hs === 'tunnel' || hs === 'chunk') {
              // Clean through: a tunnel from the way in to the way out that you can see light through.
              const rt = hs === 'chunk' ? rout * 0.6 : Math.max(0.032, rout * 0.62);
              const len = inP.distanceTo(outP) * BODY_SCALE;
              const steps = Math.min(10, Math.ceil(len / (rt * 0.7)));
              for (let k = 0; k <= steps; k++)
                driver.carve(name, inP.clone().lerp(outP, k / steps), rt, hash32(seed, 50 + k), true);
              driver.carve(name, hit.enter ?? entry, rt * 1.15, hash32(seed, 49), true);
            }
            if (hs === 'pro' && !proTune().flat && stage > 1) {
              // Each further round bores on from where the last one stopped, until it is clean through.
              const way = inP.distanceTo(outP);
              for (let k = 1; k < stage && k <= 12; k++) {
                const t = Math.min(1, (k * rin * 0.75) / BODY_SCALE / Math.max(1e-4, way));
                driver.carve(
                  name,
                  inP.clone().lerp(outP, t),
                  rin * (e.gun === 'rifle' ? 0.5 : 0.8),
                  hash32(seed, 80 + k),
                  true,
                );
              }
            }
            if (
              hs === 'crater' ||
              (hs === 'pro' && !proTune().flat && (stage > 1 || proTune().entry > 1.5))
            ) {
              // A deep dark core down the middle of it.
              driver.carve(
                name,
                inP.clone().addScaledVector(dir, (rin * 0.9) / BODY_SCALE),
                rin * 0.6,
                hash32(seed, 59),
                true,
              );
              // The way in is torn open too: a ring of bites round it.
              for (let b = 0; b < 3; b++) {
                const a = ((hash32(seed, 60 + b) % 1000) / 1000) * Math.PI * 2;
                const o = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(
                  (rin * 0.85) / BODY_SCALE,
                );
                o.addScaledVector(dir, -o.dot(dir));
                driver.carve(name, inP.clone().add(o), rin * 0.55, hash32(seed, 70 + b), true);
              }
            }
            const side = new THREE.Vector3(0, 1, 0).cross(dir);
            if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
            side.normalize();
            const up = dir.clone().cross(side).normalize();
            const bites = hs === 'pro' ? (big && !(pistol && !more) ? 4 : 1) : rout > 0.06 ? 3 : 2;
            for (let b = 0; b < bites; b++) {
              const a = ((hash32(seed, 10 + b) % 1000) / 1000) * Math.PI * 2;
              const off = (rout * 0.8) / BODY_SCALE;
              const at = outP
                .clone()
                .addScaledVector(side, Math.cos(a) * off)
                .addScaledVector(up, Math.sin(a) * off);
              driver.carve(
                name,
                at,
                rout * (0.45 + ((hash32(seed, 20 + b) % 100) / 100) * 0.2),
                hash32(seed, 30 + b),
                b < bites - 1, // the last bite rebuilds the mesh once for the whole shot
              );
            }
            carved.add(driver);
            carves += 2 + bites;
            exit.copy(hit.exit ?? exit);
            let spots = woundSpots.get(driver);
            if (!spots) woundSpots.set(driver, (spots = []));
            spots.push({ pivot, local: exit.clone() });
            pivot.updateWorldMatrix(true, false);
            const from = pivot.localToWorld(exit.clone());
            const look = driver.look();
            const area =
              driver.colorAt(name, hit.enter ?? entry) ??
              (spec.pivot === 'hips' || spec.pivot.startsWith('hip') || spec.pivot.startsWith('knee')
                ? look.bottom
                : spec.zone === 'torso' || spec.pivot.startsWith('shoulder')
                  ? look.top
                  : look.skin);
            lumps.throw(
              from,
              e.dir,
              Math.round((head ? 28 : 20) * Math.min(1, amount() + 0.25) * (style === 'max' ? 1.6 : 1)),
              hash32(seed, 5),
              area,
              particles,
            );
          } else {
            wounds.push(...bodyHole(pivot, entry, n, r, false));
            // Through and through: a bigger, ragged hole where the round leaves the body.
            wounds.push(...bodyHole(pivot, exit, dir, r * 1.8, true));
          }
          aidSpots.set(driver, { pivot, local: entry.clone(), normal: n.clone() });
          exitWorld = pivot.localToWorld(exit.clone());
        }
        if (particles) {
          // A burst out the back and a spit from the way in.
          const out = exitWorld ?? flesh.p;
          // The burst out of the back is most of what makes a hit feel like a hit.
          const back = holeStyle() === 'pro' ? 1.7 : 1;
          emit(
            out,
            e.dir,
            (flesh.zone === 'head' ? 45 : 24) * much * back,
            (fancy ? 4.2 : 3.2) * (back > 1 ? 1.2 : 1),
          );
          emit(flesh.p, flesh.n, 8 * much, 1.2);
          puff(out, style === 'max' ? 0.75 : 0.5);
          puff(flesh.p, 0.3);
          if (
            (style === 'max' ||
              holeStyle() === 'tunnel' ||
              holeStyle() === 'chunk' ||
              holeStyle() === 'pro') &&
            pivot &&
            exitWorld &&
            spurts.length < 6
          )
            spurts.push({
              owner: driver,
              pivot,
              local: pivot.worldToLocal(exitWorld.clone()),
              dir: new THREE.Vector3(e.dir.x, e.dir.y, e.dir.z),
              left: 2.6,
              next: 0.15,
              seed: hash32(e.t, 99),
              pulses: 0,
            });
        }
        if (fancy) {
          // A fan of streaks on the ground behind them, pointing the way the round went.
          const out = exitWorld ?? flesh.p;
          const base = Math.atan2(e.dir.z, e.dir.x);
          const n = Math.round((style === 'max' ? 14 : 7) * amount());
          for (let i = 0; i < n; i++) {
            const a = base + (Math.random() - 0.5) * 0.75;
            const far = 0.5 + Math.random() * Math.random() * (style === 'max' ? 3.4 : 2.4);
            splat(
              out.x + Math.cos(a) * far,
              out.z + Math.sin(a) * far,
              (0.03 + Math.random() * 0.05) * (style === 'max' ? 1.35 : 1),
              // The drop leads, the tail trails back toward whoever was hit.
              Math.PI - a,
              1 + Math.random() * 0.8,
            );
          }
          wallSplash(out, e.dir);
        }
        const k = 0.6 + Math.random() * 1.0;
        splat(flesh.p.x + e.dir.x * k, flesh.p.z + e.dir.z * k, (0.05 + Math.random() * 0.07) * amount());
        splat(
          flesh.p.x + e.dir.x * k * 1.7,
          flesh.p.z + e.dir.z * k * 1.7,
          (0.03 + Math.random() * 0.05) * amount(),
        );
      } else if (e.type === 'carThump') {
        // Somebody thrown onto a car: a smack, and what it leaves on the road.
        if (amount() <= 0 || e.speed < 4) return;
        const hard = Math.min(1, e.speed / 10);
        if (particles) {
          emit(e.at, { x: 0, y: 1, z: 0 }, Math.round(10 + 22 * hard), 1.6 + 1.6 * hard);
          puff(e.at, 0.25 + 0.3 * hard);
        }
        for (let i = 0; i < 2 + Math.round(4 * hard); i++)
          splat(
            e.at.x + (Math.random() - 0.5) * 2,
            e.at.z + (Math.random() - 0.5) * 2,
            (0.04 + Math.random() * 0.08) * amount(),
          );
      } else if (e.type === 'critterHit' || e.type === 'k9Hit') {
        // A raccoon, or the K9: small, but there is a surprising amount of it.
        const dog = e.type === 'k9Hit';
        if (amount() <= 0) return;
        const wet =
          e.by !== 'taser' && e.by !== 'punch' && (dog ? e.by !== 'beanbag' : e.dead || e.by !== 'beanbag');
        if (!wet) return;
        const big = !dog && !!e.burst;
        if (particles) {
          emit(e.p, { x: e.dir.x * 0.7, y: 0.9, z: e.dir.z * 0.7 }, big ? 46 : 16, big ? 4.2 : 2.6);
          puff(e.p, big ? 0.6 : 0.3);
          const cam = eye();
          if (cam && big && cam.distanceTo(e.p as THREE.Vector3) < 1.6)
            lens.hit(cam.distanceTo(e.p as THREE.Vector3), Math.round(e.t * 30));
        }
        lumps.throw(
          e.p,
          e.dir,
          big ? 12 : 3,
          hash32(e.t, dog ? 7 : e.n),
          dog ? 0xa9713c : 0x8d8478,
          particles,
        );
        const turn = Math.atan2(-e.dir.z, e.dir.x);
        splat(e.p.x + e.dir.x * 0.3, e.p.z + e.dir.z * 0.3, big ? 0.34 : 0.17);
        for (let i = 0; i < (big ? 6 : 2); i++) {
          const far = 0.4 + Math.random() * (big ? 1.5 : 0.8);
          const off = (Math.random() - 0.5) * (big ? 1.3 : 0.5);
          splat(
            e.p.x + e.dir.x * far + e.dir.z * off,
            e.p.z + e.dir.z * far - e.dir.x * off,
            0.06,
            turn,
            1.5,
          );
        }
      } else if (
        e.type === 'shot' &&
        e.hit?.kind === 'world' &&
        (e.hit.tag?.startsWith('critter:') || e.hit.tag?.startsWith('drone:') || e.hit.tag === 'k9')
      ) {
        // The animal takes it (see `critterHit`), not the scenery.
      } else if (e.type === 'shot' && e.hit?.kind === 'world') {
        impacts.hit(e, particles);
      } else if (e.type === 'carGlass') {
        impacts.glass(e, particles);
      } else if (e.type === 'spray') {
        if (particles) impacts.spray(e);
      } else if (e.type === 'down' || e.type === 'fall') {
        const previous = pending.get(driver);
        pending.delete(driver);
        if (amount() <= 0) return;
        const size = Math.max(previous?.size ?? 0, e.type === 'down' ? (e.dead ? 1.1 : 0.8) : 0.45);
        const bleed = (e.type === 'down' ? e.bleed : undefined) ?? previous?.bleed ?? 1;
        if (e.ragdoll) pending.set(driver, { size, bleed });
        else pool(driver, e.pos.x, e.pos.z, size, bleed);
      } else if (e.type === 'settled') {
        const mark = pending.get(driver);
        pending.delete(driver);
        if (mark) pool(driver, e.pos.x, e.pos.z, mark.size, e.bleed ?? mark.bleed);
      } else if (e.type === 'aid') {
        aid.start(aidSpots.get(driver) ?? null, driver.pivots.spine ?? driver.root, eye(), particles);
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
      for (let i = 0; i < MAXP && !impacts.blood; i++) {
        if (life[i]! <= 0) continue;
        life[i]! -= dt;
        vel[i * 3 + 1]! -= 9.8 * dt;
        pos[i * 3]! += vel[i * 3]! * dt;
        pos[i * 3 + 1]! += vel[i * 3 + 1]! * dt;
        pos[i * 3 + 2]! += vel[i * 3 + 2]! * dt;
        if (pos[i * 3 + 1]! < groundY(pos[i * 3]!, pos[i * 3 + 2]!) + 0.01) {
          if (Math.random() < 0.45) splat(pos[i * 3]!, pos[i * 3 + 2]!, 0.025 + Math.random() * 0.06);
          life[i] = 0;
          pos[i * 3 + 1] = -200;
        } else if (life[i]! <= 0) pos[i * 3 + 1] = -200;
      }
      if (!impacts.blood) geo.attributes.position!.needsUpdate = true;
      for (const f of puffs) {
        if (!f.s.visible) continue;
        f.t += dt;
        const life = comic ? 0.14 : 0.45;
        const k = f.t / life;
        if (k >= 1) f.s.visible = false;
        else {
          f.s.scale.setScalar(f.grow * (0.35 + 0.65 * Math.sqrt(k)));
          f.s.material.opacity = comic ? 1 : 1 - k * k;
        }
      }
      for (let i = spurts.length - 1; i >= 0; i--) {
        const s = spurts[i]!;
        s.left -= dt;
        s.next -= dt;
        if (s.next <= 0) {
          s.next = 0.32;
          s.pivot.updateWorldMatrix(true, false);
          const at = s.pivot.localToWorld(s.owner.bent(s.pivot, s.local).clone());
          // Each pulse is weaker than the last.
          const left = 2.6 - 0.32 * s.pulses;
          emit(at, { x: s.dir.x * 0.6, y: 0.75, z: s.dir.z * 0.6 }, 10 * (left / 2.6), 1.2 + left, hash32(s.seed, s.pulses++)); // prettier-ignore
        }
        if (s.left <= 0) spurts.splice(i, 1);
      }
      aid.update(dt, eye());
      lumps.update(dt);
      lens.update(dt);
      threads.update(dt);
      impacts.update(dt);
      cameDown();
      streaks.update(dt);
      if (ground && pools.length && pools.length <= 1600) {
        const a = ground.data;
        let i = 1;
        for (const p of pools) {
          a[i++] = p.age = (p.age ?? 0) + dt;
          a[i++] = p.max;
          a[i++] = p.rate;
        }
        a[0] = pools.length;
        ground.run(8, i, pools.length);
        for (let j = 0; j < pools.length; j++) {
          const p = pools[j]!;
          p.r = a[j]!;
          p.m.scale.setScalar(p.r);
        }
      } else
        for (const p of pools)
          if (p.r < p.max) {
            p.r = Math.min(p.max, p.r + dt * p.rate);
            p.m.scale.setScalar(p.r);
          }
      for (let i = wires.length - 1; i >= 0; i--) {
        wires[i]!.life -= dt;
        if (wires[i]!.life <= 0) {
          dropWire(wires[i]!.l);
          wires.splice(i, 1);
        }
      }
    },
    count() {
      return (
        splats.count() +
        wallMarks.filter((s) => s.visible).length +
        pools.length +
        trail.count() +
        wounds.length +
        carves +
        lumps.count() +
        aid.count() +
        impacts.count()
      );
    },
  };
}
