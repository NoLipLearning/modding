import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { BODY_SCALE } from '@ci/sim';
import { CHUNK, createSculptBody, type SculptBody } from '../src/render/sculpt/body';
import { probeGrid } from '../src/render/sculpt/carve';
import { getBuilt, setSculptQuality, variantFor, SEGMENTS } from '../src/render/sculpt';

// The shoe turns on the ankle (one skinned mesh). What is hit has to be what is drawn.

const look = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const [WIDE, HIGH] = CHUNK.kneeL!;
const ANKLE = V(0, -0.205, 0);
const turnOf = (pitch: number, yaw = 0) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));

const make = () => {
  const pivots = Object.fromEntries(SEGMENTS.map((s) => [s.name, new THREE.Group()]));
  return createSculptBody(look, pivots);
};
const legOf = (b: SculptBody, i = 0) =>
  b.meshes.filter((m) => (m as THREE.SkinnedMesh).isSkinnedMesh)[i] as THREE.SkinnedMesh;

/** Skins the leg by hand, in the knee's space as drawn: nothing here comes from the code under test. */
function drawn(m: THREE.SkinnedMesh, q: THREE.Quaternion): THREE.Vector3[] {
  const pos = m.geometry.getAttribute('position');
  return Array.from({ length: pos.count }, (_, i) => {
    const v = V(pos.getX(i) * WIDE, pos.getY(i) * HIGH, pos.getZ(i) * WIDE);
    const k = THREE.MathUtils.smoothstep(-v.y + 0.7 * Math.max(0, v.z - 0.13), 0.15, 0.222);
    return v.clone().lerp(v.clone().sub(ANKLE).applyQuaternion(q).add(ANKLE), k);
  });
}
function firstHit(m: THREE.SkinnedMesh, at: THREE.Vector3[], from: THREE.Vector3, dir: THREE.Vector3) {
  const ray = new THREE.Ray(from, dir);
  const ix = m.geometry.index!;
  let best: number | null = null;
  const p = V(0, 0, 0);
  for (let i = 0; i < ix.count; i += 3) {
    const [a, b, c] = [at[ix.getX(i)]!, at[ix.getX(i + 1)]!, at[ix.getX(i + 2)]!];
    if (!ray.intersectTriangle(a, b, c, false, p)) continue;
    const d = p.distanceTo(from);
    if (best === null || d < best) best = d;
  }
  return best;
}

const TURNS: [string, THREE.Quaternion][] = [
  ['toes up', turnOf(-0.6)],
  ['toes down', turnOf(0.5)],
  ['toes far down', turnOf(1.2)],
  ['toes down and out', turnOf(0.5, 0.5)],
  ['toes up and in', turnOf(-0.6, -0.4)],
];
/** Straight-leg spots to aim at, and the side to come from. */
const AIMS: [string, THREE.Vector3, THREE.Vector3, boolean][] = [
  ['shoe, side', V(0, -0.26, 0.1), V(1, 0, 0), true],
  ['shoe, front', V(0, -0.262, 0.1), V(0, 0, 1), true],
  ['shoe, below', V(0, -0.26, 0.08), V(0, -1, 0), true],
  ['shin, side', V(0, -0.08, 0), V(1, 0, 0), false],
  ['shin, front', V(0, -0.08, 0), V(0, 0, 1), false],
];
/** About one grid cell as drawn. */
const NEAR = 0.012;

beforeAll(() => setSculptQuality('high'));
afterAll(() => vi.restoreAllMocks());

describe.each(TURNS)('%s', (_name, q) => {
  test('the mesh is skinned as worked out by hand, inside its bounds', () => {
    const b = make();
    const m = legOf(b);
    b.setAnkle('L', q);
    const by = drawn(m, q);
    const c = m.boundingSphere!.center.clone().multiply(m.scale);
    const r = m.boundingSphere!.radius * WIDE;
    const v = V(0, 0, 0);
    by.forEach((want, i) => {
      if (m.getVertexPosition(i, v).multiply(m.scale).distanceTo(want) > 1e-5) throw new Error(`vertex ${i}`);
      if (want.distanceTo(c) > r) throw new Error(`vertex ${i} is outside the sphere it is culled by`);
    });
  });

  test.each(AIMS)('%s: probed and carved where it is drawn', (_aim, spot, side, foot) => {
    const b = make();
    const m = legOf(b);
    b.setAnkle('L', q);
    const at = foot ? spot.clone().sub(ANKLE).applyQuaternion(q).add(ANKLE) : spot.clone();
    const out = foot ? side.clone().applyQuaternion(q) : side.clone();
    const from = at.clone().addScaledVector(out, 0.4);
    const dir = out.clone().negate();
    const before = drawn(m, q);
    const hit = firstHit(m, before, from, dir)!;
    expect(hit).not.toBeNull();
    const { enter, exit } = b.probe('kneeL', from, dir, 1);
    expect(Math.abs(enter!.distanceTo(from) - hit)).toBeLessThan(NEAR);
    expect(exit!.distanceTo(from)).toBeGreaterThan(hit);

    const was = m.geometry;
    b.carve('kneeL', enter!, 0.05, 7);
    expect(m.geometry).not.toBe(was);
    for (const n of ['skinIndex', 'skinWeight', 'color', 'normal'])
      expect(m.geometry.getAttribute(n).count).toBe(m.geometry.getAttribute('position').count);
    const after = drawn(m, q);
    // (A toe is mostly bone: a round goes no deeper into a straight one either.)
    const deeper = firstHit(m, after, from, dir);
    expect(deeper === null || deeper > hit + 0.004).toBe(true);
    // What moved is round the spot that was hit, and nothing else.
    const key = (v: THREE.Vector3) =>
      v
        .toArray()
        .map((n) => n.toFixed(5))
        .join();
    const kept = new Set(after.map(key));
    const gone = before.filter((v) => !kept.has(key(v)));
    expect(gone.length).toBeGreaterThan(5);
    const far = Math.max(...gone.map((v) => v.distanceTo(enter!)));
    expect(far).toBeLessThan((0.05 / BODY_SCALE) * 1.9);

    b.heal();
    expect(m.geometry).toBe(was);
  });

  test('rays from all round agree with the drawn triangles', () => {
    const b = make();
    const m = legOf(b);
    b.setAnkle('L', q);
    const at = drawn(m, q);
    let hits = 0;
    let off = 0;
    // Thousands of them: with 150, one ray more or less at an edge decided it.
    const RAYS = 3000;
    for (let i = 0; i < RAYS; i++) {
      const h = 1 - (2 * (i + 0.5)) / RAYS;
      const a = i * 2.39996;
      const s = Math.sqrt(1 - h * h);
      const out = V(s * Math.cos(a), h, s * Math.sin(a));
      const aim = at[(i * 7919) % at.length]!.clone().lerp(V(0, -0.2, 0.02), 0.35);
      const from = aim.clone().addScaledVector(out, 0.6);
      const dir = out.clone().negate();
      const want = firstHit(m, at, from, dir);
      const got = b.probe('kneeL', from, dir, 1.2).enter;
      if (want !== null) hits++;
      if ((want === null) !== !got || (got && Math.abs(got.distanceTo(from) - want!) > 0.02)) off++;
    }
    expect(hits).toBeGreaterThan(RAYS / 2);
    // A few only brush an edge, where one of the two may miss.
    expect(off / hits).toBeLessThan(0.05);
  });
});

test('reach is measured as drawn: a ray that stops short of the shoe finds nothing', () => {
  const b = make();
  const m = legOf(b);
  const q = turnOf(0.5);
  b.setAnkle('L', q);
  const dir = V(0, 1, 0);
  const from = V(0, -0.8, 0.08);
  const hit = firstHit(m, drawn(m, q), from, dir)!;
  expect(b.probe('kneeL', from, dir, hit - 0.02).enter).toBeNull();
  const just = b.probe('kneeL', from, dir, hit + 0.02);
  expect(just.enter).not.toBeNull();
  expect(just.exit).toBeNull();
  expect(b.probe('kneeL', V(0, -0.08, 0), dir, 0.01).enter!.toArray()).toEqual([0, -0.08, 0]);
});

test('a straight ankle digs and probes exactly as the plain leg did', () => {
  const b = make();
  b.setAnkle('L', new THREE.Quaternion());
  const grid = getBuilt(
    SEGMENTS.find((s) => s.name === 'kneeL')!,
    variantFor(look),
  ).grid;
  for (const [, spot, side] of AIMS) {
    const from = spot.clone().addScaledVector(side, 0.4);
    const dir = side.clone().negate();
    const plain = probeGrid(
      grid,
      V(from.x / WIDE, from.y / HIGH, from.z / WIDE),
      V(dir.x / WIDE, dir.y / HIGH, dir.z / WIDE),
      1,
    );
    const got = b.probe('kneeL', from, dir, 1);
    for (const k of ['enter', 'exit'] as const)
      expect(got[k]!.toArray()).toEqual(plain[k]!.multiply(V(WIDE, HIGH, WIDE)).toArray());
  }
});

test('a hole goes back to the same place on the leg after the ankle has moved on', () => {
  const [a, b] = [make(), make()];
  const spot = V(0.04, -0.25, 0.1);
  for (const [body, q] of [
    [a, turnOf(0)],
    [b, turnOf(1.2, 0.3)],
  ] as const) {
    body.setAnkle('L', q);
    const at = spot.clone().sub(ANKLE).applyQuaternion(q).add(ANKLE);
    expect(body.straight('kneeL', at).distanceTo(spot)).toBeLessThan(1e-6);
    body.carve('footL', at, 0.04, 3);
  }
  const [p, q] = [a, b].map((x) => legOf(x).geometry.getAttribute('position'));
  expect(q!.count).toBe(p!.count);
  expect(b.straight('spine', spot).toArray()).toEqual(spot.toArray());
});

test('each ankle turns its own shoe, and one that has not moved costs nothing', () => {
  const b = make();
  const [l, r] = [legOf(b), legOf(b, 1)];
  const q = turnOf(0.5);
  b.setAnkle('R', q);
  const v = V(0, 0, 0);
  const low = (m: THREE.SkinnedMesh) => {
    const by = drawn(m, new THREE.Quaternion());
    const i = by.findIndex((p) => p.y < -0.25 && p.z > 0.1);
    return m.getVertexPosition(i, v).multiply(m.scale).distanceTo(by[i]!);
  };
  expect(low(l)).toBeLessThan(1e-6);
  expect(low(r)).toBeGreaterThan(0.03);
  const write = vi.spyOn(THREE.Matrix4.prototype, 'makeScale');
  for (let i = 0; i < 100; i++) b.setAnkle('R', q);
  expect(write).not.toHaveBeenCalled();
  write.mockRestore();
});

test('dispose frees the bones picture', () => {
  const b = make();
  const sk = legOf(b).skeleton;
  expect(legOf(b, 1).skeleton).toBe(sk);
  sk.computeBoneTexture();
  const freed = vi.fn();
  sk.boneTexture!.addEventListener('dispose', freed);
  b.dispose();
  expect(freed).toHaveBeenCalledTimes(1);
});

test('the light falls on a turned shoe the way it is drawn', () => {
  const b = make();
  const m = legOf(b);
  const s = { uniforms: {}, vertexShader: '#include <skinnormal_vertex>', fragmentShader: '' };
  (m.material as THREE.Material).onBeforeCompile(s as never, undefined as never);
  expect(s.vertexShader).toContain('transpose( inverse( mat3( skinMatrix ) ) )');
  // The same sum here: the front of a shoe with its toes 0.5 down faces 0.5 down.
  b.setAnkle('L', turnOf(0.5));
  const skin = new THREE.Matrix3().setFromMatrix4(m.skeleton.bones[1]!.matrixWorld).invert().transpose();
  const mesh = new THREE.Matrix3().getNormalMatrix(new THREE.Matrix4().makeScale(...m.scale.toArray()));
  const n = V(0, 0, 1).applyMatrix3(skin).applyMatrix3(mesh).normalize();
  expect(n.distanceTo(V(0, 0, 1).applyQuaternion(turnOf(0.5)))).toBeLessThan(1e-6);
});
