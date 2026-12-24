import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { BODY_SCALE, POSES, beatInfo, layBeat, posed, type StageBody } from '@ci/sim';
import { SEGMENT_BY_NAME, type Variant } from '../src/render/sculpt/anatomy';
import { variantFor } from '../src/render/sculpt';
import { createHumanView, type HumanView } from '../src/render/humanView';

/**
 * The poses themselves keep the hands out of the head and chest (Eric, Dec 24: nothing passes through
 * bodies). `armClear.ts` pushes an arm out that is too deep, but a pose that starts deep gets thrown: the
 * hand that signs went 50 cm up over the head. So these are measured twice: how deep the drawn hand is
 * with that switched off, and how far it moves the hand when it is on.
 */
const flag = vi.hoisted(() => ({ clear: true }));
vi.mock('../src/render/armClear', async (orig) => {
  const m = await orig<typeof import('../src/render/armClear')>();
  const clearArms: typeof m.clearArms = (...a) => void (flag.clear && m.clearArms(...a));
  return { ...m, clearArms };
});
const nothing: object = new Proxy(
  {},
  { get: (_t, k) => (k === 'then' ? undefined : () => nothing), set: () => true },
);
const canvas = () => ({ width: 0, height: 0, getContext: () => nothing });
vi.stubGlobal('document', { createElement: canvas, createElementNS: canvas });

const PEOPLE = { man: {}, 'heavy man': { build: 'heavy' as const }, woman: { sex: 'f' as const } };
type Folded = 'foldArms' | 'hugSelf' | 'hugBag';
type Case = { pose: (t: number) => readonly number[]; at?: number[]; hold?: string; folded?: Folded };
const stage = (s: Partial<StageBody>, more: Omit<Case, 'pose'> = {}): Case => ({
  pose: (t) => posed(s, t),
  ...more,
});
const move = (name: 'flex' | 'sign' | 'papers', hold?: string) =>
  stage({ move: { name, from: 0, yaw: 0 }, ...(hold ? { hold } : {}) }, { at: [0, 0.7, 2.3, 4], ...(hold ? { hold } : {}) }); // prettier-ignore
const carry = (hold: string) => stage({ arms: 'carry', hold }, { hold });

const person = (look: object, hold?: string): HumanView => {
  const h = createHumanView(
    { skin: 0xffccaa, top: 0x333333, bottom: 0x222222, hair: 0x111111, ...look },
    new THREE.Group(),
  );
  h.carry.hold(hold);
  for (let i = 0; i < 30; i++) h.update(i / 30);
  return h;
};
let clock = 10;
const set = (h: HumanView, c: Case, t: number, clear: boolean) => {
  flag.clear = clear;
  // Each one straight there, as after a cut.
  clock += 2;
  h.applyLivePose(c.pose(t).slice(), {
    t: clock,
    x: 0,
    z: 0,
    yaw: 0,
    lookAt: null,
    ...(c.folded ? { folded: c.folded } : {}),
  });
  h.root.updateMatrixWorld(true);
};
/** How deep the drawn hand is in the head and neck (m). */
const inHead = (h: HumanView, side: 'L' | 'R', v: Variant): number => {
  const count = (o: THREE.Object3D) => (o as THREE.Mesh).geometry.attributes.position!.count;
  const skin = (p: 'neck' | `hand${'L' | 'R'}`) =>
    h.pivots[p]!.children.filter(
      (o) => h.bodyMeshes.includes(o as THREE.Mesh) && (o as THREE.Mesh).geometry.attributes.color,
    ).sort((a, b) => count(b) - count(a))[0] as THREE.Mesh;
  const hand = skin(`hand${side}`);
  const { x, y } = skin('neck').scale;
  const p = new THREE.Vector3();
  let deep = 0;
  for (let i = 0; i < count(hand); i += 12) {
    h.pivots.neck!.worldToLocal(hand.localToWorld(hand.getVertexPosition(i, p)));
    if (p.lengthSq() > 0.8) continue;
    const d = -SEGMENT_BY_NAME.get('neck')!.sample(p.x / x, p.y / y, p.z / x, v);
    deep = Math.max(deep, d * Math.min(x, y) * BODY_SCALE);
  }
  return deep;
};

test('hands beside the head are beside it, not in it', () => {
  const thumbAt = beatInfo('thumb').hit;
  const cases: Record<string, Case> = {
    hookWindR: { pose: () => POSES.hookWindR },
    hookWindL: { pose: () => POSES.hookWindL },
    flex: move('flex'),
    foldArms: stage({ arms: 'foldArms' }, { folded: 'foldArms' }),
    hugSelf: stage({ arms: 'hugSelf' }, { folded: 'hugSelf' }),
    thumb: { pose: () => ((p) => (layBeat(p, 'thumb', thumbAt), p))(posed({})) },
  };
  const bad: string[] = [];
  for (const [who, look] of Object.entries(PEOPLE)) {
    const h = person(look);
    const v = variantFor(h.look());
    for (const [name, c] of Object.entries(cases))
      for (const t of c.at ?? [0]) {
        set(h, c, t, false);
        const d = Math.max(inHead(h, 'L', v), inHead(h, 'R', v));
        if (d > 0.05) bad.push(`${name}, ${who}: ${(d * 100).toFixed(0)} cm`);
      }
  }
  expect(bad).toEqual([]);
});

test('no arm is thrown about to get out of the body', () => {
  const cases: Record<string, Case> = {
    sign: move('sign', 'pen'),
    papers: move('papers', 'papers'),
    clasped: stage({ arms: 'clasped' }),
    gnome: carry('gnome'),
    hotDog: carry('hotDog'),
    hugeMug: carry('hugeMug'),
  };
  const bad: string[] = [];
  const raw = new THREE.Vector3();
  const now = new THREE.Vector3();
  for (const [who, look] of Object.entries(PEOPLE))
    for (const [name, c] of Object.entries(cases)) {
      const h = person(look, c.hold);
      for (const t of c.at ?? [0]) {
        set(h, c, t, false);
        h.pivots.handR!.getWorldPosition(raw);
        set(h, c, t, true);
        const d = h.pivots.handR!.getWorldPosition(now).distanceTo(raw);
        if (d > 0.12) bad.push(`${name}, ${who}: ${(d * 100).toFixed(0)} cm`);
      }
    }
  expect(bad).toEqual([]);
});
