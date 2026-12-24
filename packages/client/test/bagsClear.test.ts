import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelGeometry, type Level } from '@ci/shared';
import * as THREE from 'three';
import { medicPose, posed } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { createHumanView, type HumanView } from '../src/render/humanView';
import { setWalls } from '../src/render/offWalls';

/**
 * Bags people carry (Eric, Dec 24: the grocery bag is too loose, and it and the medics' bag cut through
 * people). Everybody walks off, stops and turns round with each bag, and what is measured is what is drawn:
 * no corner of the body may be inside the bag, and the bag may sway but not fly about.
 */
const LOOKS = {
  man: { sex: 'm' },
  'heavy man': { sex: 'm', build: 'heavy' },
  woman: { sex: 'f' },
  'heavy old woman': { sex: 'f', build: 'heavy', old: true },
  'man in an apron': { sex: 'm', build: 'stocky', outfit: 'apron' },
} as const;
/** The solid part of each bag, in its own space: without the handles and the laces. */
const box = (x: number, y0: number, y1: number, z: number) =>
  new THREE.Box3(new THREE.Vector3(-x, y0, -z), new THREE.Vector3(x, y1, z));
const BAGS = {
  foodBag: box(0.1, 0, 0.235, 0.06),
  jumpBag: box(0.22, -0.4, -0.14, 0.1),
  laundryBag: box(0.12, 0.05, 0.36, 0.12),
  lootBag: box(0.12, 0.02, 0.26, 0.09),
};
type Bag = keyof typeof BAGS;
const BODY = ['spine', 'hips', 'hipL', 'hipR', 'kneeL', 'kneeR'] as const;

const person = (look: object) =>
  createHumanView({ skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618, ...look }, new THREE.Group()); // prettier-ignore

const _p = new THREE.Vector3();
const _into = new THREE.Matrix4();
/** How far the drawn body is inside the bag (m), and how far the bag leans (radians). */
function look(h: HumanView, bag: Bag) {
  h.root.updateMatrixWorld(true);
  let spot!: THREE.Object3D;
  h.pivots.handR!.traverseVisible((o) => void (o.name === 'spot' && (spot = o)));
  // The grip puts the model into the spot; its own space is the model's.
  const model = spot.children[0]!;
  _into.copy(model.matrixWorld).invert();
  const size = model.matrixWorld.getMaxScaleOnAxis();
  const b = BAGS[bag];
  let deep = 0;
  let part = '';
  for (const name of BODY)
    for (const o of h.pivots[name]!.children) {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !h.bodyMeshes.includes(m)) continue;
      const n = m.geometry.getAttribute('position').count;
      for (let i = 0; i < n; i += 11) {
        m.getVertexPosition(i, _p).applyMatrix4(m.matrixWorld).applyMatrix4(_into);
        const d = Math.min(_p.x - b.min.x, b.max.x - _p.x, _p.y - b.min.y, b.max.y - _p.y, _p.z - b.min.z, b.max.z - _p.z) * size; // prettier-ignore
        if (d > deep) [deep, part] = [d, name];
      }
    }
  const up = new THREE.Vector3(0, 1, 0).transformDirection(spot.matrixWorld);
  return { deep, part, lean: up.angleTo(new THREE.Vector3(0, 1, 0)) };
}

function walkOff(as: object, bag: Bag, speed: number) {
  const h = person(as);
  h.carry.hold(bag);
  let worst = { deep: 0, part: '', at: 0 };
  let lean = 0;
  let snap = 0;
  let ahead = 0;
  let wide = 0;
  let last: THREE.Vector3 | undefined;
  for (let i = 0; i <= 150; i++) {
    const t = i / 30;
    const z = Math.min(2.5, Math.max(0, t - 0.5)) * speed;
    const yaw = Math.PI * 0.9 * Math.min(1, Math.max(0, t - 3.8) / 0.7);
    h.root.position.z = z;
    h.root.rotation.y = yaw;
    const pose = bag === 'jumpBag' ? medicPose('walk', t) : posed({ hold: bag, busy: false }, t);
    h.applyLivePose(pose, { t, x: 0, z, yaw, lookAt: null });
    h.update(t);
    if (i < 6) continue;
    h.root.updateMatrixWorld(true);
    const fist = h.root.worldToLocal(h.pivots.handR!.getWorldPosition(new THREE.Vector3()));
    const shoulder = h.root.worldToLocal(h.pivots.shoulderR!.getWorldPosition(new THREE.Vector3()));
    const free = fist.clone().sub(shoulder);
    if (last) snap = Math.max(snap, free.distanceTo(last));
    ahead = Math.max(ahead, Math.abs(fist.z));
    wide = Math.max(wide, Math.abs(fist.x));
    last = free;
    if (i % 3) continue;
    const l = look(h, bag);
    if (l.deep > worst.deep) worst = { deep: l.deep, part: l.part, at: t };
    lean = Math.max(lean, l.lean);
  }
  return { ...worst, lean, snap, ahead, wide };
}

const plain = { ...Object.values(CATALOG.levels)[0]!, props: [], solids: [], doors: [] } as Level;

describe('bags people carry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Object.defineProperty(levelGeometry(plain), 'colliders', { value: [] });
    setWalls(plain);
  });

  for (const [who, as] of Object.entries(LOOKS))
    it.each([
      ['foodBag', 1.3],
      ['jumpBag', 1.6],
      ['jumpBag', 2.8],
      ['laundryBag', 1.3],
    ] as const)(`${who}: the %s at %s m/s stays out of the body and hangs firmly`, (bag, speed) => {
      const { deep, part, at, lean, snap, ahead, wide } = walkOff(as, bag, speed);
      if (process.env.SHOW) process.stderr.write([who, bag, speed, 'deep', deep.toFixed(3), part, at.toFixed(2), 'lean', lean.toFixed(2), 'snap', snap.toFixed(3), 'ahead', ahead.toFixed(2)].join(' ') + '\n'); // prettier-ignore
      expect(deep, `in the ${part} at ${at.toFixed(2)} s`).toBeLessThan(0.02);
      expect(lean).toBeGreaterThan(0.02);
      expect(lean).toBeLessThan(0.2);
      // A full bag keeps that arm down and nearly still, and it never jumps.
      expect(ahead).toBeLessThan(0.3);
      expect(snap).toBeLessThan(0.09);
      // And no further out than the bag needs (it once stood out like a wing).
      expect(wide).toBeLessThan(0.52);
    });

  it.each(['man', 'heavy old woman'] as const)('%s: along a wall the bag comes round to the front', (who) => {
    // A wall half a step to their right.
    const level = { ...plain };
    const wall = { center: { x: -0.7, y: 1.5, z: 0 }, half: { x: 0.15, y: 1.5, z: 9 }, tag: 'wall' };
    Object.defineProperty(levelGeometry(level), 'colliders', { value: [wall] });
    setWalls(level);
    const h = person(LOOKS[who]);
    h.carry.hold('jumpBag');
    let [deep, over] = [0, 0];
    for (let i = 0; i < 75; i++) {
      const t = i / 30;
      h.root.position.z = t * 1.4;
      h.applyLivePose(medicPose('walk', t), { t, x: 0, z: t * 1.4, yaw: 0, lookAt: null });
      h.update(t);
      if (i < 30 || i % 3) continue;
      deep = Math.max(deep, look(h, 'jumpBag').deep);
      const b = new THREE.Box3().setFromObject(h.pivots.handR!.getObjectByName('spot')!);
      over = Math.max(over, -0.55 - b.min.x);
    }
    if (process.env.SHOW)
      process.stderr.write(`${who} wall: deep ${deep.toFixed(3)} over ${over.toFixed(3)}\n`);
    expect(deep).toBeLessThan(0.02);
    expect(over).toBeLessThan(0.04);
  });

  it.each(Object.entries(LOOKS))('%s: a grocery bag in the arm rests on the chest', (who, as) => {
    for (const body of ['stand', 'sit'] as const) {
      const h = person(as);
      h.carry.hold('foodBagArm');
      let deep = 0;
      let part = '';
      for (let i = 0; i < 40; i++) {
        const t = i / 20;
        const pose = posed({ body, hold: 'foodBag', arms: 'free', busy: true }, t);
        h.applyLivePose(pose, { t, x: 0, z: 0, yaw: 0, lookAt: null, folded: 'hugBag' });
        h.update(t);
        if (i < 10) continue;
        const l = look(h, 'foodBag');
        if (l.deep > deep) [deep, part] = [l.deep, l.part];
      }
      if (process.env.SHOW)
        process.stderr.write([who, body, 'hug deep', deep.toFixed(3), part].join(' ') + '\n');
      expect(deep, `${body}: in the ${part}`).toBeLessThan(0.03);
    }
  });
});
