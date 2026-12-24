import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import { paint, PartKit } from './partKit';
import { toonUnique } from './style';

/** The small racing drone as other people see it: a flat carbon X, four blurred props and a camera in front. */
type Body = { root: THREE.Object3D; pivots: Record<string, THREE.Object3D> };
const CELLS = 13;
/** Side of a net laid out (m). */
const SIDE = 2.5;

/** A square net of lines whose knots can be put anywhere. */
function netMesh(): {
  lines: THREE.LineSegments;
  put(at: (i: number, u: number, v: number) => THREE.Vector3): void;
} {
  const n = CELLS + 1;
  const pos = new Float32Array(n * n * 3);
  const idx: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      if (i < CELLS) idx.push(j * n + i, j * n + i + 1);
      if (j < CELLS) idx.push(j * n + i, (j + 1) * n + i);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xf2f0e4 }));
  lines.frustumCulled = false;
  return {
    lines,
    put(at) {
      for (let k = 0; k < n * n; k++) {
        const p = at(k, (k % n) / CELLS - 0.5, Math.floor(k / n) / CELLS - 0.5);
        pos.set([p.x, p.y, p.z], k * 3);
      }
      geo.getAttribute('position').needsUpdate = true;
    },
  };
}

/** `flown`: the picture is the drone's own, so it is not in it. `body`: runner 0 or 1 as drawn right now. */
export function createFpvDrone(
  scene: THREE.Scene,
  body: (si: number) => Body | undefined,
): { apply(f: Frame['fpv'], flown: boolean): void } {
  const k = new PartKit();
  const CARBON = 0x1e2126;
  for (const s of [-1, 1]) k.box(CARBON, [0.03, 0.012, 0.34], [0, 0, 0], [0, (s * Math.PI) / 4, 0]);
  k.box(CARBON, [0.07, 0.045, 0.16], [0, 0.03, 0.005]);
  k.box(0xe0a020, [0.045, 0.04, 0.095], [0, 0.072, 0.02]);
  k.box(0x15171b, [0.05, 0.05, 0.04], [0, 0.04, -0.1], [0.45, 0, 0]);
  k.tube(0x5fb0d8, [0.014, 0.014, 0.012], [0, 0.05, -0.124], [Math.PI / 2 + 0.45, 0, 0], 8);
  k.tube(0xc23a34, [0.004, 0.004, 0.09], [0, 0.09, 0.09], [0.5, 0, 0], 5);
  const root = k.build('fpvDrone');
  const blur = paint(0xb9c2cc).clone();
  blur.transparent = true;
  blur.opacity = 0.28;
  blur.depthWrite = false;
  for (const x of [-0.12, 0.12])
    for (const z of [-0.12, 0.12]) {
      const m = new PartKit().tube(0xc23a34, [0.014, 0.016, 0.03], [x, 0.015, z]).build('motor');
      root.add(m);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(0.064, 14).rotateX(-Math.PI / 2), blur);
      disc.position.set(x, 0.036, z);
      root.add(disc);
    }
  const light = new THREE.Mesh(
    new THREE.BoxGeometry(0.03, 0.015, 0.01),
    toonUnique({ color: 0xff3020, emissive: 0xff3020, emissiveIntensity: 1.4 }),
  );
  light.position.set(0, 0.05, 0.088);
  root.add(light);
  root.visible = false;
  scene.add(root);
  root.rotation.order = 'YXZ';
  type Net = ReturnType<typeof netMesh>;
  const flying: Net[] = [];
  const over: (Net | undefined)[] = [];
  const get = (list: (Net | undefined)[], i: number) => {
    if (!list[i]) scene.add((list[i] = netMesh()).lines);
    return list[i]!;
  };
  const v = new THREE.Vector3();
  const e = new THREE.Euler();
  /** Laid over whoever is under it: each knot rests on the highest thing below it and slopes off to the ground. */
  const drape = (net: Net, b: Body) => {
    b.root.updateWorldMatrix(true, true);
    const pts = Object.entries(b.pivots).map(([k, o]) => ({
      p: o.getWorldPosition(new THREE.Vector3()),
      r: k === 'head' || k === 'hips' || k === 'spine' ? 0.2 : 0.1,
    }));
    const c = pts.reduce((a, q) => a.add(q.p), new THREE.Vector3()).divideScalar(pts.length);
    const floor = b.root.position.y + 0.02;
    net.put((i, x, z) => {
      v.set(c.x + x * SIDE, floor, c.z + z * SIDE);
      for (const { p, r } of pts) {
        const d = Math.hypot(p.x - v.x, p.z - v.z);
        const top = p.y + r - Math.max(0, d - r) * 1.5 - (d < r ? r - Math.sqrt(r * r - d * d) : r);
        v.y = Math.max(v.y, top + 0.05);
      }
      // Not a sheet: the knots hang a little unevenly.
      v.x += Math.sin(i * 12.9) * 0.03;
      v.z += Math.sin(i * 7.7) * 0.03;
      return v;
    });
  };
  return {
    apply(f, flown) {
      for (const l of [...flying, ...over]) if (l) l.lines.visible = false;
      f?.nets?.forEach((n, k) => {
        const net = get(flying, k);
        net.lines.visible = true;
        const w = SIDE * (0.12 + 0.88 * n.open);
        e.set(-n.pitch, n.yaw, 0, 'YXZ');
        net.put((_, x, y) => {
          // The weighted corners lead, the middle bags out behind.
          const lag = -(0.5 - (x * x + y * y)) * 0.9 * n.open;
          return v
            .set(x * w, y * w, lag)
            .applyEuler(e)
            .add(n.pos as THREE.Vector3);
        });
      });
      for (const { si } of f?.netted ?? []) {
        const b = body(si);
        if (!b) continue;
        const net = get(over, si);
        net.lines.visible = true;
        drape(net, b);
      }
      root.visible = !!f && !flown;
      if (!f) return;
      root.position.set(f.pos.x, f.pos.y, f.pos.z);
      root.rotation.set(-f.tilt[0] * 0.9, f.yaw, f.phase === 'tour' || f.dead ? f.roll : -f.tilt[1] * 0.9);
    },
  };
}
