/** The browser game's own held things, clothes, hats and gear, written down for check.mjs in the same words as Program.cs. */
import '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import { BUILDS, HAIRDOS, HATS, OUTFITS } from '@ci/shared';
import { drapeFlap } from '../../../packages/client/src/render/apron';
import { bagHold, clearBag } from '../../../packages/client/src/render/bagClear';
import { isCloth } from '../../../packages/client/src/render/clothHoles';
import {
  createCarry,
  createLitter,
  HOLD_KINDS,
  penInLeft,
  WEAR_KINDS,
} from '../../../packages/client/src/render/carryKit';
import { addHumanDetail } from '../../../packages/client/src/render/humanDetail';
import { createHumanView } from '../../../packages/client/src/render/humanView';
import { addWear, shapeHat } from '../../../packages/client/src/render/outfitKit';
import { BIG_KINDS } from '../../../packages/client/src/render/sculpt/bigHead';
import { secondHand } from '../../../packages/client/src/render/secondHand';
import { drapeSkirt, LAID } from '../../../packages/client/src/render/skirt';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
let dice = 1;
Math.random = () => {
  dice = (dice + 0x6d2b79f5) | 0;
  let t = Math.imul(dice ^ (dice >>> 15), 1 | dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const out: Record<string, (number | string)[]> = {};
const say = (key: string, ...a: Any[]) => {
  const l = (out[key] ??= []);
  for (const x of a.flat(Infinity))
    l.push(typeof x === 'boolean' ? (x ? 1 : 0) : ArrayBuffer.isView(x) ? 0 : x);
  return l;
};
const vec = (v: THREE.Vector3) => [v.x, v.y, v.z];
function shape(l: Any[], g: THREE.BufferGeometry) {
  for (const k of Object.keys(g.attributes).sort()) {
    const a = g.attributes[k]!;
    l.push(k, a.itemSize, a.count);
    for (const v of a.array) l.push(v);
  }
  l.push('index', g.index?.count ?? 0);
  for (const v of g.index?.array ?? []) l.push(v);
}
function paint(l: Any[], m: Any) {
  l.push(
    m.type,
    m.name,
    m.color.r,
    m.color.g,
    m.color.b,
    m.emissive?.r ?? 0,
    m.emissive?.g ?? 0,
    m.emissive?.b ?? 0,
    m.emissiveIntensity ?? 1,
  );
  l.push(
    m.opacity,
    m.side,
    +m.transparent,
    +m.vertexColors,
    +!!m.flatShading,
    +m.toneMapped,
    m.type === 'MeshStandardMaterial' ? m.roughness : 1,
  );
  l.push(m.map ? 'map' : '');
}
function tell(key: string, root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const l = say(key) as Any[];
  root.traverse((o: Any) => {
    l.push(o.isLine ? 'Line' : o.isMesh ? 'Mesh' : 'Group', o.name, +o.visible, +o.castShadow, +o.receiveShadow, +o.frustumCulled, o.children.length, ...o.matrixWorld.elements); // prettier-ignore
    if (!o.geometry) return;
    paint(l, o.material);
    shape(l, o.geometry);
  });
}

const quat = (q: THREE.Quaternion) => [q.x, q.y, q.z, q.w];
/** A body that is a post: how far a spot is outside it. */
const post = { depth: ({ x, z }: Any) => Math.sqrt((x / 0.17) ** 2 + (z / 0.13) ** 2) * 0.13 - 0.13 };
function body() {
  const at = (p: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    p.add(g);
    return g;
  };
  const root = new THREE.Group();
  const hips = at(root, 0, 0.95, 0);
  const spine = at(hips, 0, 0.1, 0);
  const neck = at(spine, 0, 0.62, 0);
  const arm = (s: number) => {
    const sh = at(spine, 0.22 * s, 0.5, 0);
    const el = at(sh, 0, -0.28, 0);
    return { sh, el, hand: at(el, 0, -0.26, 0) };
  };
  const leg = (s: number) => {
    const hip = at(hips, 0.1 * s, -0.05, 0);
    return { hip, knee: at(hip, 0, -0.42, 0) };
  };
  const [L, R, LL, RL] = [arm(1), arm(-1), leg(1), leg(-1)];
  root.scale.setScalar(0.78);
  root.rotation.y = 0.6;
  root.position.set(1, 0, -2);
  return { root, hips, spine, neck, L, R, LL, RL, held: at(R.hand, 0, 0, 0) };
}
const carryOf = (b: ReturnType<typeof body>, size = 1) =>
  createCarry(b.held, { spine: b.spine, neck: b.neck, head: b.neck, hips: b.hips, footL: b.LL.knee, footR: b.RL.knee, handL: b.L.hand, thighL: b.LL.hip, thighR: b.RL.hip, shinL: b.LL.knee, shinR: b.RL.knee }, // prettier-ignore
    (feet, strapped) => say('feet', feet?.L ?? '', feet?.R ?? '', strapped), () => post, () => size); // prettier-ignore
const cloths = (key: string, root: THREE.Object3D) =>
  root.traverse((o: Any) => o.isMesh && say(key, isCloth(o)));

// ---- held
/** Fire on somebody belongs to the effects (Assets/Scripts/Effects). */
const FIRE = ['flames', 'flamesLow', 'smoulder'];
const worn = WEAR_KINDS.filter((k) => !FIRE.includes(k));
const holds = [...HOLD_KINDS].sort();
say('kinds', holds, [...worn].sort());
for (const kind of HOLD_KINDS) {
  const b = body();
  const c = carryOf(b, kind.length % 2 ? 0.85 : 1);
  b.R.sh.rotation.set(-0.5, 0, 0.1);
  b.R.el.rotation.x = -0.7;
  b.L.sh.rotation.set(-0.9, 0, 0.3);
  b.L.el.rotation.x = -0.9;
  c.hold(kind);
  c.update(1);
  tell(`hold ${kind}`, b.held);
  const both = c.inBoth();
  if (both) {
    say(`both ${kind}`, secondHand(b.L, both.kind, both.spot, 1));
    for (const j of [b.L.sh, b.L.el, b.L.hand]) say(`both ${kind}`, quat(j.quaternion));
  }
  const hung = c.hanging();
  if (hung) {
    const was = bagHold();
    const piv = { hips: b.hips, spine: b.spine, hipL: b.LL.hip, hipR: b.RL.hip, kneeL: b.LL.knee, kneeR: b.RL.knee }; // prettier-ignore
    say(`hung ${kind}`, hung.shell.length, hung.hugged, hung.shell.map(vec));
    for (let i = 0; i < 8; i++) {
      b.R.sh.rotation.set(-0.5 + i * 0.05, 0, 0.1);
      b.R.el.rotation.set(-0.7, 0, 0);
      b.R.hand.rotation.set(0, 0, 0);
      b.root.position.x += 0.02;
      clearBag({ shoulder: b.R.sh, elbow: b.R.el }, hung.spot, hung.shell, piv as Any, b.root, (_, p) => post.depth(p), () => 0, i > 5 ? (p) => p.x - 1.2 : undefined, hung.rest, was, 1 + i / 30, i * 0.02, hung.hugged); // prettier-ignore
      c.update(1 + i / 30, was.carrier ?? undefined);
      say(`hung ${kind}`, was.out, was.front, quat(b.R.sh.quaternion), quat(b.R.el.quaternion), quat(hung.spot.quaternion)); // prettier-ignore
    }
  }
}
tell('pen', penInLeft(1));
{
  // Taking, swapping, the phone out and back, and letting go.
  const b = body();
  const c = carryOf(b);
  const steps: [number, string | undefined, boolean][] = [[0, undefined, false], [0.03, 'donut', false], [0.09, 'donut', false], [0.3, 'phone', false], [0.4, 'phoneEar', false], [0.55, 'phoneEar', false], [0.8, 'phoneUp', false], [1.2, 'papers', true], [1.3, 'papers', true], [1.5, 'papers', false], [1.6, undefined, false], [1.65, undefined, false], [4, 'pen', false]]; // prettier-ignore
  for (const [t, kind, phone] of steps) {
    c.hold(kind);
    c.phone(phone);
    c.update(t);
    say('taking', c.kind() ?? '', c.settled(), b.held.children.length);
    for (const g of b.held.children) {
      const s = g.getObjectByName('spot') ?? g.children[0]!;
      say('taking', vec(s.position), quat(s.quaternion), s.scale.x);
    }
  }
  const floor = new THREE.Group();
  const litter = createLitter(floor);
  litter.apply(holds.map((item, i) => ({ item, pos: { x: i, y: 0.1, z: -i }, ry: i * 0.3 })) as Any);
  floor.children.forEach((g) => say('litter', vec(g.position), quat(g.quaternion), vec(g.scale)));
}

// ---- worn for a call
const bend = (b: ReturnType<typeof body>) => {
  b.LL.hip.rotation.set(-1.1, 0, 0.1);
  b.LL.knee.rotation.x = 1.2;
  b.RL.hip.rotation.set(0.3, 0, -0.1);
  b.RL.knee.rotation.x = 0.4;
  b.root.updateMatrixWorld(true);
};
for (const kind of worn) {
  const b = body();
  const c = carryOf(b);
  dice = 1;
  c.wear([kind]);
  c.update(1.3);
  bend(b);
  const l: THREE.Mesh[] = [];
  b.hips.traverse((o: Any) => o.name === LAID && l.push(o));
  for (const m of l) drapeSkirt(m, [b.LL, b.RL]);
  // Turned to the camera by its own hook here, by `Carried.Glare` there, which finds it by its name.
  b.root.traverse((o: Any) => Object.hasOwn(o, 'onBeforeRender') && (o.name = 'wear:glare'));
  tell(`wear ${kind}`, b.root);
}

// ---- outfits, hats, gear
const looks: Any[] = [];
OUTFITS.forEach((outfit, i) => {
  for (const build of BUILDS) looks.push({ outfit, build, sex: i % 2 ? 'f' : 'm', big: i % 3 === 0 });
});
HATS.forEach((hat, i) => {
  for (const hairdo of ['bald', 'long', 'buzz']) looks.push({ hat, hairdo, glasses: true, old: i % 2 === 0 });
  looks.push({ hat, vest: true });
});
for (const build of BUILDS) looks.push({ vest: true, build, sex: 'f' }, { vest: true, build, gloves: true });
for (let i = 0; i < 6; i++) looks.push({ hat: 'skiMask', glasses: true, salt: i, sex: i % 2 ? 'f' : 'm' });
void HAIRDOS;
const told: Any[] = [];
looks.forEach((o, i) => {
  const c = { skin: 0xc59374, top: 0x335577 + i * 977, bottom: 0x222a3a + i * 31, hair: 0x2a1a10 + i * 7919, build: 'average', sex: 'm', ...o }; // prettier-ignore
  told.push(c);
  const b = body();
  const at = { hips: b.hips, spine: b.spine, neck: b.neck, hands: [b.L.hand, b.R.hand], shoulders: [b.L.sh, b.R.sh], knees: [b.LL.knee, b.RL.knee] }; // prettier-ignore
  const key = `look ${i}`;
  const gear = addHumanDetail(c, at);
  const w = addWear(c, at);
  say(key, gear.length, w.meshes.length, w.loose.map((x) => x.what), !!w.flap, w.skirts?.length ?? 0); // prettier-ignore
  tell(key, b.root);
  cloths(key, b.root);
  bend(b);
  if (w.flap) drapeFlap(w.flap, [b.LL, b.RL]);
  for (const m of w.skirts ?? []) drapeSkirt(m, [b.LL, b.RL]);
  if (w.flap || w.skirts?.length) tell(`draped ${i}`, b.root);
  const hat = w.loose.find((x) => x.what === 'hat');
  if (hat && (o.vest || o.salt !== undefined)) {
    shapeHat(hat.obj, BIG_KINDS[i % BIG_KINDS.length]);
    tell(`big ${key}`, b.root);
  }
});

// ---- a whole person, dressed by the game's own code: everything drawn on them, for check.mjs to find Unity's things in
const PEOPLE: Any[] = [
  { vest: true, build: 'heavy' },
  { hat: 'cap', glasses: true, outfit: 'apron', sex: 'f', wear: ['backpack', 'lanyard'], hold: 'groceryBag' },
  { hat: 'santa', outfit: 'robe', big: true, wear: ['gown', 'headlamp', 'sandalL'], hold: 'papers' },
  { hat: 'hardhat', outfit: 'turnout', build: 'slim', wear: ['airTank', 'neckBrace'], hold: 'foodBag' },
];
const people = PEOPLE.map((o, i) => {
  const c = { skin: 0xc59374, top: 0x335577 + i * 977, bottom: 0x222a3a, hair: 0x2a1a10, build: 'average', sex: 'm', ...o }; // prettier-ignore
  const scene = new THREE.Group();
  const v = createHumanView(c, scene);
  const shots: Any[] = [];
  const look = (name: string) => {
    scene.updateMatrixWorld(true);
    const all: Any[] = [];
    scene.traverse((m: Any) => {
      if (!m.isMesh) return;
      const p = m.geometry.attributes.position;
      let sum = 0;
      for (const x of p.array) sum += Math.abs(x);
      all.push({ n: p.count, sum, at: [...m.matrixWorld.elements] });
    });
    shots.push({ name, all });
  };
  v.root.position.set(2, 0, 1);
  v.root.rotation.y = 0.5;
  v.pivots.hipL!.rotation.x = -0.6;
  v.pivots.shoulderR!.rotation.x = -0.4;
  v.carry.wear(o.wear);
  v.carry.hold(o.hold);
  /** The living face turns the neck itself: that is not part of this. */
  const step = (t: number) => {
    v.update(t);
    v.pivots.neck!.quaternion.identity();
  };
  step(1);
  look('dressed');
  const off = v.knockOff(1, 1, 0.5, 'all');
  for (let k = 1; k <= 30; k++) step(1 + k * 0.05);
  look(`knocked ${off}`);
  v.setLook({ ...c, hat: 'beanie', outfit: 'judge', big: !o.big } as Any);
  step(3);
  look('another look');
  return { ...c, shots };
});
(globalThis as Any).people = JSON.stringify(people);
(globalThis as Any).looks = JSON.stringify(told);
(globalThis as Any).told = JSON.stringify(out);
