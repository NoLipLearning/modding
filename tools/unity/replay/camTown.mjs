// For the camera parts: a three.js scene written down so that the C# can look at the same one, and scenes to look at.
import * as THREE from 'three';
import { Buffer } from 'node:buffer';
import process from 'node:process';
import { CATALOG } from './kit.mjs';
import { buildLevelView } from '../../../packages/client/src/render/levelView.ts';

const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');

/** The tree with its shapes, places, sides, layers and what is hidden. Things get their number in the order they come. */
export function written(root) {
  root.updateMatrixWorld(true);
  const shapes = [];
  const known = new Map();
  const p = new THREE.Vector3();
  const shapeOf = (g) => {
    if (known.has(g)) return known.get(g);
    const { position } = g.attributes;
    const all = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) p.fromBufferAttribute(position, i).toArray(all, i * 3);
    known.set(g, shapes.length);
    const range = [g.drawRange.start, g.drawRange.count === Infinity ? null : g.drawRange.count];
    shapes.push({ positions: bytes(all), index: g.index ? bytes(Int32Array.from(g.index.array)) : null, range, groups: g.groups.map((x) => [x.start, x.count, x.materialIndex]), kind: g.type }); // prettier-ignore
    return shapes.length - 1;
  };
  const one = (o) => {
    if (o.isBatchedMesh) throw Error('a BatchedMesh is not something the C# knows');
    const t = { name: o.name, type: o.type, visible: o.visible, layers: o.layers.mask, world: o.matrixWorld.toArray(), under: o.children.map(one) }; // prettier-ignore
    if (o.isMesh && o.geometry.attributes.position) {
      const m = o.material;
      Object.assign(t, {
        shape: shapeOf(o.geometry),
        several: Array.isArray(m),
        sides: [m].flat().map((x) => x.side),
      });
      if (!Array.isArray(m) && m.color) t.colour = m.color.getHexString();
      if (o.isInstancedMesh)
        t.copies = bytes(Float32Array.from(o.instanceMatrix.array.slice(0, o.count * 16)));
      if (o.isSkinnedMesh || (o.morphTargetInfluences ?? []).some(Boolean)) {
        const n = o.geometry.attributes.position.count;
        t.posed = [];
        for (let i = 0; i < n; i++) t.posed.push(...o.getVertexPosition(i, p).toArray());
      }
    }
    return t;
  };
  const tree = one(root);
  return { shapes, tree };
}
/** Every thing under it in the order of `written`. */
export function everything(root) {
  const all = [];
  root.traverse((o) => all.push(o));
  return all;
}

// The models that come from files do not come here: only what the game builds itself.
const warn = globalThis.console.warn;
globalThis.console.warn = (...a) => void (/^asset not loaded/.test(a[0]) || warn(...a));
process.on('unhandledRejection', (e) => {
  if (!/BASE_URL/.test(e?.message)) throw e;
});

/** Real places as the game builds them, without a screen to paint signs on. */
export function place(id) {
  const g = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (t, k) => (k in t ? t[k] : k === 'then' ? undefined : () => g), set: () => true },
  );
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => g }) };
  const scene = new THREE.Scene();
  const level = CATALOG.levels[id];
  const view = buildLevelView(level, 1, scene);
  scene.updateMatrixWorld(true);
  return { scene, root: view.root, level };
}

/** Walls, crates, big balls, a row of copies, bones, morphs, half-drawn shapes and several materials, all over the place. */
/** `sign`: with a sprite too. The old security camera stops the game on one: its sight line does not say where the camera is. */
export function jumble(seed, sign = false) {
  const root = new THREE.Group();
  let n = seed;
  const dice = () => (n = (n * 48271) % 2147483647) / 2147483647;
  const paint = (side) => new THREE.MeshBasicMaterial({ side, color: Math.floor(dice() * 0xffffff) });
  let parent = root;
  for (let i = 0; i < 160; i++) {
    let g = i % 6 === 0 ? new THREE.SphereGeometry(2, 40, 30) : new THREE.BoxGeometry(1 + dice() * 4, 0.5 + dice() * 5, 0.3); // prettier-ignore
    if (i % 9 === 0) g = g.toNonIndexed();
    if (i % 12 === 6) g.setDrawRange(600, 1500);
    const sides = [0, 1, 2].map((s) => paint(s));
    const m = new THREE.Mesh(g, i % 10 === 1 ? [...sides, ...sides] : sides[i % 3]);
    m.name = i % 4 ? 'thing ' + i : '';
    m.position.set(dice() * 30 - 15, dice() * 3, dice() * 30 - 15);
    m.rotation.set(0, dice() * 6, dice() * 0.3);
    m.scale.set(0.6 + dice(), 0.6 + dice(), (0.6 + dice()) * (i % 13 ? 1 : -1));
    if (i % 17 === 3) m.visible = false;
    if (i % 19 === 4) m.layers.set(1);
    if (i % 23 === 5) {
      parent = new THREE.Group();
      parent.name = 'heap ' + i;
      parent.visible = i !== 28;
      parent.position.set(dice(), 0, dice());
      root.add(parent);
    }
    parent.add(m);
  }
  const row = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 3, 0.5), paint(0), 9);
  for (let i = 0; i < 9; i++) row.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i - 4, 1.5, 6));
  row.rotation.y = 0.2;
  root.add(row);
  const bent = new THREE.CylinderGeometry(0.4, 0.4, 4, 8, 6);
  const at = bent.attributes.position;
  const [bi, bw] = [[], []];
  for (let i = 0; i < at.count; i++) {
    const k = (at.getY(i) + 2) / 4;
    bi.push(0, 1, 0, 0);
    bw.push(1 - k, k, 0, 0);
  }
  bent.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bi, 4));
  bent.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bw, 4));
  const limb = new THREE.SkinnedMesh(bent, paint(0));
  const bones = [new THREE.Bone(), new THREE.Bone()];
  bones[0].add(bones[1]);
  limb.add(bones[0]);
  limb.bind(new THREE.Skeleton(bones));
  bones[1].position.set(2, 0.5, 0);
  bones[1].rotation.z = 0.7;
  limb.position.set(-3, 2, 3);
  root.add(limb);
  root.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-9, 1, 0), new THREE.Vector3(9, 1, 0)]))); // prettier-ignore
  if (sign) root.add(new THREE.Sprite());
  root.updateMatrixWorld(true);
  return root;
}
