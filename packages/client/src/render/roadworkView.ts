import * as THREE from 'three';
import type { Frame, WorksBit } from '@ci/sim';
import { Batch } from './batch';
import { signTexture, stripeTexture } from './signKit';
import { toon, toonUnique } from './style';
import { groundY } from './terrain';

/**
 * The street that is dug up this shift (`sim/src/roadwork.ts`): the barriers, cones and boards wherever they
 * are by now, the hole, and what the men have brought with them. Drawn from the frame alone, so both
 * players and the video see the same.
 */
type Works = NonNullable<Frame['roadwork']>;

const rnd = (i: number, salt: number): number => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** At most this many of one kind. */
const MOST = 10;
/** How high the middle of each kind lies once it is flat on the road (m). */
const LIES: Record<WorksBit['kind'], number> = { barrier: 0.24, cone: 0.17, sign: 0.06 };

function barrier(b: Batch, lamp: THREE.Material): void {
  const stripes = toonUnique({ map: stripeTexture(0xf0641e, 0xf4f2ea, 7), color: 0xffffff, raw: true });
  const leg = toon(0xf4f2ea);
  for (const y of [0.52, 0.92]) b.add(stripes, new THREE.BoxGeometry(1.9, 0.24, 0.05), 0, y, 0);
  for (const x of [-0.78, 0.78])
    for (const s of [-1, 1])
      b.add(leg, new THREE.BoxGeometry(0.07, 1.14, 0.07), x, 0.55, s * 0.13, { rx: -s * 0.22 });
  for (const x of [-0.78, 0.78]) b.add(lamp, new THREE.SphereGeometry(0.085, 12, 8), x, 1.16, 0);
}

function cone(b: Batch): void {
  const orange = toon(0xf0641e);
  const white = toon(0xf4f2ea);
  b.box(toon(0x2a2d33), 0.4, 0.045, 0.4, 0, 0.022, 0);
  b.add(orange, new THREE.CylinderGeometry(0.03, 0.155, 0.66, 18), 0, 0.37, 0);
  b.add(white, new THREE.CylinderGeometry(0.078, 0.105, 0.14, 18), 0, 0.42, 0);
}

function board(b: Batch): void {
  const steel = toon(0x7d8894);
  const face = toonUnique({ map: signTexture('ROAD CLOSED\n(ROAD GONE)', 0xffb04a, 2.2), raw: true });
  for (const x of [-0.6, 0.6]) {
    b.box(steel, 0.07, 1.9, 0.07, x, 0.95, 0);
    b.box(steel, 0.08, 0.06, 0.8, x, 0.03, 0);
  }
  b.box(toon(0x1a1b22), 1.7, 0.8, 0.06, 0, 1.5, 0.05);
  // It reads from the way you come.
  b.add(face, new THREE.PlaneGeometry(1.62, 0.74), 0, 1.5, 0.085);
}

/** A ragged disc lying on the road. */
function ragged(r: number, salt: number): THREE.ShapeGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const w = r + Math.sin(a * 5 + salt) * 0.13 + Math.sin(a * 11 + salt * 2) * 0.08;
    pts.push(new THREE.Vector2(Math.cos(a) * w, Math.sin(a) * w));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts));
  g.rotateX(-Math.PI / 2);
  return g;
}

/** The hole itself and what stands about it: along the road is z, as in the sim. */
function dug(half: number): THREE.Group {
  const g = new THREE.Group();
  const b = new Batch();
  const tar = [toon(0x3d4049), toon(0x4a4d57)];
  const soil = toon(0x5a4030);
  // Down through the road, the stones under it, the soil, and then nothing.
  for (const [r, y, c] of [
    [2.3, 0.07, 0x8f929b],
    [2.12, 0.075, 0x6b4a30],
    [1.92, 0.08, 0x3a2616],
    [1.7, 0.085, 0x0b090d],
  ] as const) {
    const m = new THREE.Mesh(
      ragged(r, 1),
      c === 0x0b090d ? new THREE.MeshBasicMaterial({ color: c }) : toon(c),
    );
    m.position.y = y;
    m.receiveShadow = true;
    g.add(m);
  }
  // What was the road, broken up round the edge.
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + rnd(i, 1) * 0.25;
    const r = 2.25 + rnd(i, 2) * 0.3;
    const s = 0.22 + rnd(i, 3) * 0.3;
    const slab = new THREE.DodecahedronGeometry(s, 0).scale(1, 0.42, 1);
    b.add(tar[i % 2]!, slab, Math.cos(a) * r, 0.06, Math.sin(a) * r, {
      ry: rnd(i, 4) * 6,
      rx: rnd(i, 5) * 0.5,
    });
  }
  // The soil that came out, at the kerb, with the small shovel in it.
  const x = -(half - 0.7);
  for (const [dx, dz, r, h] of [
    [0, 0, 1.0, 0.75],
    [0.25, 0.85, 0.7, 0.45],
    [-0.1, -0.8, 0.62, 0.4],
  ] as const) {
    const lump = new THREE.IcosahedronGeometry(1, 2);
    const p = lump.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [px, py, pz] = [p.getX(i), p.getY(i), p.getZ(i)];
      const n = 1 + 0.09 * Math.sin(px * 7 + dz) * Math.cos(pz * 6) + 0.05 * Math.sin(py * 13 + px * 9);
      p.setXYZ(i, px * n * r, Math.max(-0.02, py * n * h), pz * n * r);
    }
    lump.computeVertexNormals();
    b.add(soil, lump, x + dx, 0, -4.6 + dz);
  }
  b.add(toon(0x9a6a3c), new THREE.CylinderGeometry(0.018, 0.018, 0.8, 8), x + 0.1, 1.0, -4.55, { rz: 0.24 });
  b.add(toon(0xc8352a), new THREE.TorusGeometry(0.06, 0.017, 6, 14), x + 0.0, 1.44, -4.55, { rz: 0.24 });
  // Everything they need: something to sit on and something to drink.
  const [cx, cz] = [half - 0.75, 3.9];
  b.add(toon(0xf07a1c), new THREE.CylinderGeometry(0.17, 0.16, 0.42, 18), cx, 0.23, cz);
  b.add(toon(0xf4f2ea), new THREE.CylinderGeometry(0.18, 0.18, 0.09, 18), cx, 0.47, cz);
  b.box(toon(0x2a2d33), 0.05, 0.05, 0.08, cx - 0.17, 0.13, cz);
  const seat = toon(0x2f7fd0);
  const tube = toon(0xb9bec6);
  const [sx, sz] = [cx - 0.1, 3.0];
  b.box(seat, 0.5, 0.03, 0.46, sx, 0.42, sz);
  b.add(seat, new THREE.BoxGeometry(0.03, 0.46, 0.46), sx + 0.31, 0.7, sz, { rz: -0.18 });
  for (const s of [-1, 1]) {
    b.add(tube, new THREE.CylinderGeometry(0.014, 0.014, 0.66, 8), sx, 0.23, sz + s * 0.25, { rz: 0.85 });
    b.add(tube, new THREE.CylinderGeometry(0.014, 0.014, 0.66, 8), sx, 0.23, sz + s * 0.25, { rz: -0.85 });
    b.box(tube, 0.5, 0.025, 0.04, sx, 0.64, sz + s * 0.26);
  }
  b.flush(g, true);
  return g;
}

export function createRoadworkView(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'roadwork';
  root.visible = false;
  scene.add(root);
  const lamp = toonUnique({ color: 0xffa020, emissive: 0xffa020, emissiveIntensity: 1 });
  let kinds: Record<WorksBit['kind'], THREE.InstancedMesh[]> | undefined;
  let hole: { half: number; group: THREE.Group } | undefined;
  let shown: readonly WorksBit[] | undefined;

  const instanced = (make: (b: Batch) => void): THREE.InstancedMesh[] => {
    const g = new THREE.Group();
    const b = new Batch();
    make(b);
    b.flush(g, true);
    const out: THREE.InstancedMesh[] = [];
    g.updateMatrixWorld(true);
    g.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const geo = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld);
      const m = new THREE.InstancedMesh(geo, o.material as THREE.Material, MOST);
      m.castShadow = m.receiveShadow = true;
      // They are spread along the road and slide off it: never judged by the first one's bounds.
      m.frustumCulled = false;
      root.add(m);
      out.push(m);
    });
    return out;
  };

  const at = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const flat = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const across = new THREE.Vector3(1, 0, 0);
  const one = new THREE.Vector3(1, 1, 1);
  const pos = new THREE.Vector3();

  return {
    apply(w: Works | undefined, t: number): void {
      root.visible = !!w;
      if (!w) return;
      kinds ??= {
        barrier: instanced((b) => barrier(b, lamp)),
        cone: instanced(cone),
        sign: instanced(board),
      };
      if (hole?.half !== w.half) {
        if (hole) root.remove(hole.group);
        hole = { half: w.half, group: dug(w.half) };
        root.add(hole.group);
      }
      hole!.group.position.set(w.x, groundY(w.x, w.z), w.z);
      hole!.group.rotation.y = w.yaw;
      lamp.emissiveIntensity = t % 1 < 0.5 ? 2.6 : 0.15;
      if (shown === w.bits) return;
      shown = w.bits;
      for (const kind of ['barrier', 'cone', 'sign'] as const) {
        const list = w.bits.filter((b) => b.kind === kind).slice(0, MOST);
        for (const m of kinds[kind]) {
          m.count = list.length;
          list.forEach((b, i) => {
            const over = Math.sin((Math.min(1, b.tip) * Math.PI) / 2);
            q.setFromAxisAngle(up, b.yaw).multiply(
              flat.setFromAxisAngle(across, ((i % 2 ? -1 : 1) * over * Math.PI) / 2),
            );
            // A small hop as it is hit.
            const hop = b.tip < 1 ? Math.sin(b.tip * Math.PI) * 0.35 : 0;
            pos.set(b.x, groundY(b.x, b.z) + LIES[kind] * over + hop - (b.down ?? 0), b.z);
            m.setMatrixAt(i, at.compose(pos, q, one));
          });
          m.instanceMatrix.needsUpdate = true;
        }
      }
    },
  };
}
