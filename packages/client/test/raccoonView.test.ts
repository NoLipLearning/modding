import { buildCatalog } from '@ci/shared';
import { CRITTER_POSE, createWorld, emptyInput, step, type World } from '@ci/sim';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { contentFolder } from '../../sim/test/content';
import { critterFrame } from '../../sim/src/critters';
import { KIND, LOOKS, joints, raccoonGeometry } from '../src/render/raccoonMesh';
import { MOVES, Mover, type MoveName } from '../src/render/raccoonRig';
import { createRaccoonView, type RaccoonView } from '../src/render/raccoonView';

/** Eric, Dec 23: "movement needs to be fluid". Played through the real call, at 60 pictures a second. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-raccoon-flood')!;
const flooded = (seed: number): World => {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  for (let i = 0; i < 40; i++) step(w, emptyInput(w));
  w.mission.flags.push('flood');
  return w;
};
/** Turns to the nearest one, aims at the middle of it (lower down are its legs) and holds the trigger. */
const shoot = (w: World, i: number): void => {
  const o = w.officer;
  o.hp = 100;
  o.mags = 9;
  const c = w
    .critters!.list.filter((x) => x.st !== 'dead')
    .sort((a, b) => Math.hypot(a.x - o.pos.x, a.z - o.pos.z) - Math.hypot(b.x - o.pos.x, b.z - o.pos.z))[0];
  if (!c) return step(w, emptyInput(w)) as unknown as void;
  const d = Math.max(0.4, Math.hypot(c.x - o.pos.x, c.z - o.pos.z));
  step(w, {
    ...emptyInput(w),
    yaw: Math.atan2(o.pos.x - c.x, o.pos.z - c.z),
    pitch: Math.atan2(c.y + 0.24 * c.size - 1.35, d),
    weapon: 1,
    aim: d > 4,
    fire: i % 9 < 2,
    reload: o.ammo === 0,
  });
};
const drawn = (scene: THREE.Scene) =>
  scene.children
    .filter((m) => m.name === 'raccoons')
    .reduce((n, m) => n + ((m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount, 0);

describe('the raccoons in the picture', () => {
  let scene: THREE.Scene;
  let view: RaccoonView;
  beforeAll(() => {
    scene = new THREE.Scene();
    view = createRaccoonView(scene);
  }, 60_000);

  it('draws every one of them, dead or alive, and glides between what the rules say', () => {
    const w = flooded(3);
    const jerk: number[] = [];
    const lag: number[] = [];
    let most = 0;
    const was = new Map<number, { x: number; z: number; v: number; st: string }>();
    for (let i = 0; i < 75 * 30; i++) {
      shoot(w, i);
      const f = critterFrame(w)!;
      const lists = (f.up.length + f.dead.length) / 7;
      most = Math.max(most, lists);
      for (const t of [w.t, w.t + 1 / 60]) {
        view.apply(f, t);
        expect(drawn(scene)).toBe(lists);
        for (const c of w.critters!.list) {
          const at = view.where(c.id)?.at;
          // Out of the woods since the last list was made.
          if (!at) continue;
          expect(at.every(Number.isFinite)).toBe(true);
          const p = was.get(c.id);
          const v = p ? Math.hypot(at[0]! - p.x, at[2]! - p.z) * 60 : 0;
          if (p && c.st === 'rush' && p.st === 'rush') {
            jerk.push(Math.abs(v - p.v));
            lag.push(Math.hypot(at[0]! - c.x, at[2]! - c.z));
          }
          was.set(c.id, { x: at[0]!, z: at[2]!, v, st: c.st });
        }
      }
    }
    const at = (a: number[], share: number) => a.sort((x, y) => x - y)[Math.floor(a.length * share)]!;
    expect(most).toBe(96);
    expect(w.critters!.killed).toBe(96);
    // The view before this one: speed jumped 5.78 m/s between pictures at worst one time in a hundred,
    // and a running one was drawn 29 cm behind where a bullet would find it.
    expect(at(jerk, 0.99)).toBeLessThan(2.2);
    expect(at(lag, 0.5)).toBeLessThan(0.12);
  }, 60_000);

  it('has room for the thirtieth call in a row', () => {
    const gone = undefined;
    const P = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let call = 0; call < 40; call++) {
      const up = Array.from({ length: 96 }, (_, i) => [
        call * 100 + i,
        i % 9,
        0,
        i / 9,
        0,
        P[i % 10]!,
        1,
      ]).flat();
      view.apply({ up, dead: [] }, call * 10);
      expect(drawn(scene)).toBe(96);
    }
    view.apply(gone, 500);
    expect(drawn(scene)).toBe(0);
  });

  it('keeps running through a jump in the incident video, paused or not', () => {
    const run = [1, 5, 0, 5, Math.PI / 2, CRITTER_POSE.run, 1];
    const walk = [2, 9, 0, 5, 0, CRITTER_POSE.walk, 1];
    view.apply({ up: [...run, ...walk], dead: [] }, 900);
    for (let i = 0; i < 5; i++) view.apply({ up: [...run, ...walk], dead: [] }, 900);
    expect([view.where(1)!.move, view.where(2)!.move]).toEqual(['go', 'go']);
    expect(view.where(1)!.at[0]).toBeCloseTo(5);
    view.apply({ up: [...run, ...walk], dead: [] }, 900 + 1 / 60);
    expect(view.where(1)!.at[0]).toBeGreaterThan(5.03);
  });

  it('never snaps from one move to another', () => {
    const j = joints(LOOKS.young);
    const names = Object.keys(MOVES) as MoveName[];
    const speed: Partial<Record<MoveName, number>> = { go: 0.8, charge: 4 };
    const flat = (m: Mover) => [m.pose.y, m.pose.pitch, m.pose.arch, m.pose.neck, m.pose.headX, m.pose.tailX];
    for (const a of names)
      for (const b of names) {
        if (a === b) continue;
        const m = new Mover(j, 3);
        m.quick = 9;
        for (let i = 0; i < 40; i++) m.step(1 / 60, a, speed[a] ?? 0);
        const before = flat(m);
        m.step(1 / 60, b, speed[b] ?? 0);
        flat(m).forEach((v, i) => expect(Math.abs(v - before[i]!), `${a} to ${b}`).toBeLessThan(0.2));
      }
  });

  it('a yard full of dead ones is no heavier than the ones that were alive in it', () => {
    const scene = new THREE.Scene();
    const view = createRaccoonView(scene);
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 1.4, 0);
    cam.updateMatrixWorld();
    const triangles = () =>
      scene.children
        .filter((m) => m.name === 'raccoons')
        .reduce((n, m) => {
          const g = (m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
          return n + (g.instanceCount * g.index!.count) / 3;
        }, 0);
    const yard = (n: number, pose: number) =>
      Array.from({ length: n }, (_, i) => {
        const r = 1 + Math.sqrt(i) * 0.55;
        return [i, Math.sin(i * 2.4) * r, 0, Math.cos(i * 2.4) * r, i, pose, 1];
      }).flat();
    for (const m of scene.children)
      if (m.name === 'raccoons')
        m.onBeforeRender({} as never, scene, cam, {} as never, {} as never, {} as never);
    for (let t = 0; t < 4; t += 0.1) view.apply({ up: yard(40, CRITTER_POSE.sit), dead: [] }, t);
    const alive = triangles();
    for (let t = 4; t < 9; t += 0.1) view.apply({ up: [], dead: yard(96, CRITTER_POSE.dead) }, t);
    expect(triangles()).toBeLessThan(alive * 1.3);
    view.dispose();
  }, 60_000);

  it('has soles on its feet: no holes in a paw at any distance', () => {
    for (const fine of [1.3, 2, 3.2]) {
      const g = raccoonGeometry(joints(LOOKS.plain), fine);
      const kind = g.attributes.kind!;
      const t = g.index!.array;
      const edges = new Set<string>();
      for (let i = 0; i < t.length; i += 3)
        if (kind.getX(t[i]!) === KIND.paw)
          for (let k = 0; k < 3; k++) edges.add(`${t[i + k]},${t[i + ((k + 1) % 3)]}`);
      const open = [...edges].filter((e) => !edges.has(e.split(',').reverse().join(',')));
      expect(edges.size).toBeGreaterThan(100);
      expect(open.length, `fine ${fine}`).toBe(0);
    }
  });
});
