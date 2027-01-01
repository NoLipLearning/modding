// The old game's half (compare.sh runs it): whole people are dressed, posed, shot and restyled, and everything on them is written down.
import { writeFileSync } from 'node:fs';
import { POSES } from '@ci/sim';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import {
  createHumanView,
  type HumanColors,
  type HumanView,
} from '../../../../packages/client/src/render/humanView';
import { lookFrom } from '../../../../packages/client/src/render/faceRig';
import type { LifeInput } from '../../../../packages/client/src/render/life';

const BASE = { skin: 0xd9a27a, top: 0x335577, bottom: 0x22334a, hair: 0x2a1a10 };
const PEOPLE: { look: HumanColors; hold?: string; wear?: string[] }[] = [
  { look: { ...BASE }, hold: 'cup' },
  {
    look: { ...BASE, sex: 'f', hairdo: 'bun', outfit: 'apron', glasses: true },
    hold: 'foodBag',
    wear: ['headphones'],
  },
  {
    look: { ...BASE, build: 'heavy', hat: 'cap', outfit: 'robe', old: true },
    hold: 'trafficCone',
    wear: ['backpack', 'headlamp'],
  },
  { look: { ...BASE, vest: true, gloves: true, hat: 'fireHelmet', outfit: 'turnout' } },
  {
    look: { ...BASE, sex: 'f', hairdo: 'long', build: 'slim', outfit: 'hoodie' },
    hold: 'phoneEar',
    wear: ['sandalL', 'sandalR', 'waistGrip'],
  },
  {
    look: { ...BASE, build: 'stocky', hat: 'beanie', hairdo: 'bald', glasses: true, outfit: 'tank' },
    hold: 'foodBagArm',
    wear: ['neckBrace'],
  },
];
const PARTS = ['neck', 'spine', 'hips', 'shoulderL', 'elbowL', 'handR', 'hipL', 'kneeR'] as const;

it('writes down whole people', () => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const el = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: el, createElementNS: el });
  const out: string[] = [];
  const say = (o: object) => void out.push(JSON.stringify(o));
  const camera = new THREE.PerspectiveCamera(70, 1.6, 0.05, 200);
  camera.position.set(0.5, 1.5, 3);
  camera.updateMatrixWorld(true);

  PEOPLE.forEach((who, n) => {
    const scene = new THREE.Group();
    const h: HumanView = createHumanView({ ...who.look }, scene);
    h.gun.visible = n === 3;
    h.knife.visible = false;
    say({ op: 'new', n, look: who.look, gun: n === 3 });
    let t = 0;
    const frames = (count: number, face?: 'pain' | 'hostile') => {
      for (let i = 0; i < count; i++) {
        t += 1 / 30;
        const f: LifeInput = { t, x: 0, z: 0, yaw: 0.2, lookAt: { x: 1, z: 3, y: 1.3 }, eyes: 1.4, voice: 0 };
        lookFrom(camera, 1, t);
        h.root.position.set(0, 0, 0);
        h.root.rotation.set(0, 0.2, 0);
        h.applyLivePose(n === 3 ? (POSES.offAim ?? POSES.idle) : POSES.idle, f);
        h.root.updateMatrixWorld(true);
        h.setFace(face, 1, 0, undefined, { gaze: f.lookAt });
        h.update(t);
        say({
          op: 'frame',
          t,
          pose: n === 3 ? 'aim' : 'idle',
          p: [...(n === 3 ? (POSES.offAim ?? POSES.idle) : POSES.idle)],
          face: face ?? null,
        });
      }
    };
    /** Everything hanging on them, in the order it hangs there. */
    const show = (name: string) => {
      h.root.updateMatrixWorld(true);
      const all: object[] = [];
      const walk = (o: THREE.Object3D, seen: boolean, path: string) => {
        const on = seen && o.visible;
        const m = o as THREE.Mesh;
        if (m.isMesh && on) {
          const a = m.geometry.getAttribute('position');
          const mid = [0, 0, 0];
          for (let i = 0; i < a.count; i++) {
            mid[0]! += a.getX(i) / a.count;
            mid[1]! += a.getY(i) / a.count;
            mid[2]! += a.getZ(i) / a.count;
          }
          const paint = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshToonMaterial;
          all.push({
            path,
            count: a.count,
            mid,
            at: [...m.matrixWorld.elements],
            color: paint.color?.getHex() ?? -1,
          });
        }
        o.children.forEach((c, i) => walk(c, on, `${path}/${i}`));
      };
      walk(h.root, true, '');
      say({ op: 'show', name, all });
    };
    const ask = () => {
      for (const part of PARTS) {
        const at = { x: 0.02, y: part === 'neck' ? 0.17 : part === 'spine' ? 0.2 : -0.08, z: 0.5 };
        const dir = { x: 0.03, y: -0.02, z: -1 };
        const p = h.probe(part, at, dir, 1.2);
        const v = (q: THREE.Vector3 | null) => (q ? [q.x, q.y, q.z] : []);
        say({
          op: 'ask', part, at: [at.x, at.y, at.z], dir: [dir.x, dir.y, dir.z],
          enter: v(p.enter), exit: v(p.exit), hit: p.enter ? h.partHit(part, p.enter, dir) : null, color: p.enter ? h.colorAt(part, p.enter) : null,
        }); // prettier-ignore
      }
    };
    const dig = (part: (typeof PARTS)[number], radius: number, seed: number) => {
      const at = { x: 0.01, y: part === 'neck' ? 0.14 : part === 'spine' ? 0.12 : -0.1, z: 0.5 };
      const skin = h.probe(part, at, { x: 0, y: 0, z: -1 }, 1.2).enter;
      if (!skin) return;
      h.setClock(t);
      h.carve(part, skin, radius, seed);
      say({ op: 'carve', t, part, at: [skin.x, skin.y, skin.z], radius, seed });
    };

    frames(3);
    show('new');
    ask();
    if (who.hold) {
      h.carry.hold(who.hold);
      say({ op: 'hold', kind: who.hold });
    }
    if (who.wear) {
      h.carry.wear(who.wear);
      say({ op: 'wear', kinds: who.wear });
    }
    frames(40);
    show('holding');
    dig('spine', 0.05, 7);
    dig('neck', 0.04, 9);
    dig('hipL', 0.05, 11);
    dig('handR', 0.03, 12);
    h.jolt(t, 1, 0.5, 0.6, 1, 0.1);
    say({ op: 'jolt', t });
    frames(10, 'pain');
    show('shot');
    ask();
    h.setBig(true);
    say({ op: 'big', on: true });
    frames(4, 'hostile');
    show('big head');
    h.setBig(false);
    say({ op: 'big', on: false });
    h.setPants(true);
    say({ op: 'pants', on: true });
    h.setLost([{ limb: 'armL' }, { limb: 'legR' }]);
    say({ op: 'lost', limbs: ['armL', 'legR'] });
    h.setCuffs(n % 2 === 0);
    say({ op: 'cuffs', on: n % 2 === 0 });
    frames(4);
    show('limbs off');
    const next = { ...BASE, top: 0x884422, outfit: n % 2 ? 'polo' : 'suit', hairdo: 'curly' } as HumanColors;
    h.setLook(next);
    say({ op: 'look', look: next });
    h.setLost(undefined);
    say({ op: 'lost', limbs: [] });
    h.setPants(false);
    say({ op: 'pants', on: false });
    h.heal();
    say({ op: 'heal' });
    frames(4);
    show('restyled and healed');
    h.setBare(true);
    say({ op: 'bare', on: true });
    frames(2);
    show('bare');
  });
  writeFileSync(process.env.OUT!, out.join('\n'));
  expect(out.length).toBeGreaterThan(0);
});
