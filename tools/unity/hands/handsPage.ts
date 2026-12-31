/** The browser game's own hands and held things, written down for check.mjs in the same words as Program.cs. */
import { ORDERS, words, type Canvas } from '../../../packages/unity/bridge/page';
import * as THREE from 'three';
import { createDogCarry } from '../../../packages/client/src/render/dogCarry';
import { gestureLook } from '../../../packages/client/src/render/gestures';
import { fingersFor, GRIPS, otherFingers } from '../../../packages/client/src/render/grips';
import { follow, roll, slopes, spring } from '../../../packages/client/src/render/handMath';
import { POSES } from '../../../packages/client/src/render/handPoses';
import * as R from '../../../packages/client/src/render/handRig';
import {
  bonesOf,
  handGeometry,
  HAND_SHAPES,
  type HandShape,
} from '../../../packages/client/src/render/handSculpt';
import * as S from '../../../packages/client/src/render/handSleeve';
import { createHeldExtinguisher } from '../../../packages/client/src/render/heldExtinguisher';
import { createHeldNozzle } from '../../../packages/client/src/render/heldNozzle';
import { buildLongGuns, FORE_END } from '../../../packages/client/src/render/longGunModel';
import { createSprayRig } from '../../../packages/client/src/render/sprayModel';
import { createTaserRig } from '../../../packages/client/src/render/taserModel';
import { createPersonHands, type HandUse } from '../../../packages/client/src/render/personHands';
import { createWarmKit } from '../../../packages/client/src/render/warmKit';
import { createMateTools } from '../../../packages/client/src/render/worldTools';
import { wornCuffs } from '../../../packages/client/src/render/cuffKit';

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

// ---- sums
const curve = [
  [0, 0, 1, 3],
  [0.2, 1, 1, -2],
  [0.5, 0.4, 2, -2],
  [0.5, 0.4, 2, 0],
  [1.1, 3, 5, 1],
];
const m = slopes(curve);
say('math', m);
for (const [hz, damp] of [
  [3, 0.7],
  [5.5, 0.4],
] as const) {
  const s = spring(hz, damp);
  say('math', s.lag, s.step, [...s.w]);
  for (const t of [-0.1, 0, 0.1, 0.33, 0.7, 1.5]) {
    const to = [0, 0, 0];
    follow(curve, m, t, s, 0.03, 0, 3, to);
    say('math', to);
  }
}
for (const t of [0, 0.4, 12.345, 3600.7, 98765.4])
  for (const salt of [0, 1, 7, 9999]) say('math', roll(t, salt));

// ---- hands
for (const [k, p] of Object.entries(POSES)) say(`pose ${k}`, p);
for (const [k, g] of Object.entries(GRIPS)) say(`grip ${k}`, fingersFor(g as Any), otherFingers(g as Any));
for (const [k, s] of Object.entries(HAND_SHAPES) as [string, HandShape][]) {
  say(
    `bones ${k}`,
    bonesOf(s).map((b) => [...b.a, ...b.b, b.ra, b.rb, b.slot]),
  );
  for (const left of [false, true]) {
    const l = say(`sculpted ${k} ${left ? 'L' : 'R'}`) as Any[];
    const g = handGeometry(s, left);
    shape(l, g);
    l.push(...g.userData.slot);
    const n = say(`still ${k} ${left ? 'L' : 'R'}`) as Any[];
    for (const h of R.stillHand(s, left)) {
      shape(n, h);
      n.push(...h.userData.slot);
    }
  }
}
for (const left of [false, true]) {
  const side = left ? 'L' : 'R';
  const p = R.palmMesh(left);
  say(`palm ${side}`, [...p.position], [...p.normal], [...p.slot], [...p.index]);
  const d = R.digitsLayout(left);
  say(`layout ${side}`, d.verts, [...d.index], [...d.nails]);
  // Shots at a hand.
  for (const name of ['splay', 'fist', 'loose'] as const) {
    const pos = new Float32Array(d.verts * 3);
    const nor = new Float32Array(d.verts * 3);
    R.drawDigits(POSES[name], left ? -1 : 1, pos, nor);
    for (let i = 0; i < 60; i++) {
      const from = new THREE.Vector3(((i % 10) - 4.5) * 0.02, 0.06 + Math.floor(i / 10) * 0.025, -0.5);
      const hit = R.digitHit(pos, from, new THREE.Vector3(0.02, 0.01, 1).normalize());
      say(`shot ${name} ${side}`, hit ? [hit.digit, hit.row] : [-1, -1]);
      if (hit && i % 7 === 0) {
        const [a, b] = [pos.slice(), nor.slice()];
        R.cutDigit(a, b, hit);
        say(
          `shot ${name} ${side}`,
          [...a],
          [...b],
          Array.from({ length: d.verts }, (_, k) => R.stumpRed(k, hit)),
        );
      }
    }
  }
  const h = R.createJointedHand(side);
  tell(`arm ${side} new`, h.group);
  const f = left ? -1 : 1;
  const turns = [
    new THREE.Euler(-1.2, 0.2, 0.4),
    new THREE.Euler(0.3, 1.9 * f, -0.4),
    new THREE.Euler(-2, -0.7, 2.2),
  ];
  turns.forEach((e, i) => {
    h.pose({ x: 0.2 * f - i * 0.05, y: -0.2 + i * 0.1, z: -0.4 - i * 0.35 }, new THREE.Quaternion().setFromEuler(e), POSES[(['open', 'fist', 'point'] as const)[i]!], i * 0.4 - 0.3); // prettier-ignore
    tell(`arm ${side} ${i}`, h.group);
  });
  h.setLook({ skin: 0x70442c, glove: 0x223344, guard: 0xffaa00 });
  tell(`arm ${side} look`, h.group);
}
say('sleeve', [...S.SHOULDER], S.UPPER, S.FORE);
for (const pitch of [-0.8, 0, 0.5]) {
  const [s, e] = [new THREE.Vector3(), new THREE.Vector3()];
  for (const flip of [1, -1] as const) {
    S.solveArm(flip, new THREE.Vector3(0.1 * flip, -0.3, -0.7), null, pitch, s, e);
    say('sleeve', vec(s), vec(e));
  }
}

// ---- tools
const taser = createTaserRig();
tell('taser new', taser.group);
dice = 1;
const step = (name: string, st: Any, reload: number, dt: number) => {
  const r = taser.update(st, reload, dt);
  const l = taser.look();
  say(`taser ${name}`, r.buzz, r.carryW, vec(taser.carry), vec(taser.muzzle), l.readout, l.arc, l.doors);
  tell(`taser ${name}`, taser.group);
  const c = (taser.group.children.find((o: Any) => o.material?.map) as Any).material.map.image as Canvas;
  const o = c.orders.slice();
  const told: Any[] = [];
  for (let i = 0; i < o.length; i += 2 + o[i + 1]!) {
    const n = ORDERS[o[i]!]!;
    const a: Any[] = o.slice(i + 2, i + 2 + o[i + 1]!);
    if (/Text|Style|font|text/.test(n)) a[0] = words[a[0]];
    told.push([n, ...a]);
  }
  say(`screen ${name}`, told.slice(-7));
};
step('ready', { armed: true, linked: false, left: 0 }, 0, 0.016);
taser.fired();
for (let i = 0; i < 6; i++)
  step(`cycle ${i}`, { armed: false, linked: true, left: 4.96 - i * 0.05 }, 0, 0.0171);
step('spent', { armed: false, linked: false, left: 0 }, 0, 0.5);
step('linked', { armed: false, linked: true, left: 0 }, 0, 0.5);
for (const r of [0.05, 0.12, 0.2, 0.3, 0.4, 0.47, 0.6, 0.7, 0.8, 0.95])
  step(`load ${r}`, { armed: false, linked: false, left: 0 }, r, 0.016);

const spray = createSprayRig();
tell('spray new', spray.group);
say('spray new', vec(spray.muzzle));
[
  [5, 0, 0.016],
  [5, 0.6, 0.05],
  [4, 0.6, 0.1],
  [2, 0.1, 0.03],
  [0, 0, 0.03],
  [3, 0, 1],
  [3, 0, 0],
  [1, 1, 0],
].forEach(([c, a, dt], i) => {
  if (i === 2 || i === 4) spray.pressed();
  spray.update(c!, a!, dt!);
  const l = spray.look();
  say(`spray ${i}`, l.guard, l.lit, l.press);
  tell(`spray ${i}`, spray.group);
});

const fist = new THREE.Group();
fist.position.set(1, 2, 3);
fist.rotation.set(0.2, 0.4, -0.3);
const mate = createMateTools(fist);
tell('mate new', fist);
(
  [
    [1, 0.7, 1],
    [2, 0.7, 1.1],
    [2, 0, 1.2],
    [3, 0, 1.3],
    [3, 0, 2],
    [4, 0.3, 2.1, false, 'rifle'],
    [4, 0, 2.2, true, 'lmg'],
    [4, 0, 2.3, false, 'beanbag'],
    [4, 0, 2.4],
    [0, 0, 2.5],
    [1, 1, 3],
    [1, 0.4, 2.9],
    [7, 0, 4],
  ] as Any[]
).forEach((a, i) => {
  // prettier-ignore
  (mate.set as Any)(...a);
  const l = mate.look();
  say(`mate ${i}`, l.tool, l.rise, l.kick, mate.long() ?? '', vec(mate.tip()));
  tell(`mate ${i}`, fist);
});

const long = buildLongGuns();
say('long', [...FORE_END.at], FORE_END.r, vec(long.muzzle));
for (const id of [undefined, 'beanbag', 'rifle'] as const) {
  long.look(id);
  tell(`long ${id ?? ''}`, long.group);
}

const arms = new THREE.Group();
arms.scale.setScalar(0.62);
const ext = createHeldExtinguisher(arms);
const noz = createHeldNozzle(arms);
tell('fire new', arms);
for (const [on, t] of [
  [false, 1],
  [true, 1.37],
  [true, 22.2],
] as const) {
  ext.set(on, t);
  noz.set({ load: t / 30, on }, t);
  say(`fire ${t}`, vec(ext.mouth()));
  const still = gestureLook('extinguisher', 0, { k: 0.6 });
  ext.hands(on, t).forEach((p, i) => say(`fire ${t}`, p.x - still[i]!.x, p.y - still[i]!.y));
  const hose = gestureLook('hose', 0, { k: 0.6 });
  noz
    .hands({ load: t / 30, on }, t)
    .forEach((p, i) => say(`fire ${t}`, p.z, p.x - hose[i]!.x, p.y - hose[i]!.y));
  tell(`fire ${t}`, arms);
}

const body = new THREE.Group();
body.scale.setScalar(0.9);
body.rotation.y = 0.7;
body.position.set(3, 0, -2);
const elbows = [1, -1].map((s) => {
  const e = new THREE.Group();
  e.position.set(0.3 * s, 0.8, 0);
  body.add(e);
  return e;
});
const cuffs = wornCuffs(body, elbows, 0.17);
(
  [
    [false],
    [true, { first: 'L', both: false }],
    [true, { first: 'R', both: false }],
    [true, { first: 'R', both: true }],
    [true],
    [true],
    [false],
  ] as Any[]
).forEach((a, i) => {
  elbows[0]!.rotation.set(0.5, 0.1 * i, i === 5 ? 1.5 : -1);
  elbows[1]!.rotation.set(0.6, -0.1 * i, i === 5 ? -1.5 : 0.9);
  (cuffs.set as Any)(...a);
  cuffs.update();
  tell(`cuffs ${i}`, body);
});

// Somebody's fingers: talking, at the wheel, holding, shot at, healed, and back to the mittens.
{
  const both = new THREE.Group();
  const joints = { L: new THREE.Group(), R: new THREE.Group() };
  joints.L.position.x = 1;
  both.add(joints.L, joints.R);
  const mitts = { L: new THREE.Mesh(), R: new THREE.Mesh() };
  for (const s of ['L', 'R'] as const) {
    const geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    const c = Array.from({ length: geo.getAttribute('position').count }, (_, i) =>
      i < 5 ? [0.4, 0.01, 0.01] : s === 'L' ? [0.7, 0.45, 0.3] : [0.02, 0.02, 0.03],
    );
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c.flat(), 3));
    mitts[s] = new THREE.Mesh(geo, new THREE.MeshToonMaterial({ vertexColors: true }));
    mitts[s].scale.setScalar(s === 'L' ? 2.2 : 2.6);
    joints[s].add(mitts[s]);
  }
  let fem = false;
  const h = createPersonHands(joints, (s) => mitts[s], () => fem); // prettier-ignore
  const uses: HandUse[] = [
    { bent: [0, 1] },
    { bent: [1, 1], doing: ['point', 'count'] },
    { bent: [1, 1], doing: ['nodding', null], hold: 'donut' },
    { bent: [1, 1], hold: 'pizzaBox', both: true },
    { bent: [1, 1], hold: 'nobody knows' },
    { bent: [0, 0], wheel: [true, false] },
  ];
  uses.forEach((use, i) => {
    h.step(1 + i * 0.1, true, use);
    tell(`people ${i}`, both);
  });
  h.wound('L', new THREE.Vector3(0, -0.1, 0.02), 0.01);
  const hit: Any[] = [];
  for (const s of ['L', 'R'] as const)
    for (const y of [-0.05, -0.12, -0.16, -0.2])
      hit.push(h.shot(s, new THREE.Vector3(-0.5, y, 0.01), new THREE.Vector3(1, 0, 0)));
  say('people shot', hit);
  h.step(3, true, uses[1]!);
  tell('people hurt', both);
  fem = true;
  h.heal();
  h.dress();
  h.step(4, true, uses[0]!);
  tell('people healed', both);
  h.step(5, false, uses[0]!);
  tell('people far', both);
}

const yard = new THREE.Group();
const dog = { root: new THREE.Group(), mouth: (v: THREE.Vector3) => v.set(1, 0.4, 2) };
const teeth = createDogCarry(yard);
for (const item of [undefined, 'donut', 'rifle', 'flipFlop', 'lostShoe', 'nothing', 'pizzaBox']) {
  dog.root.rotation.y += 0.4;
  teeth.show(item, dog as Any);
  tell(`dog ${item}`, yard);
}
dog.root.visible = false;
teeth.show('pizzaBox', dog as Any);
tell('dog hidden', yard);

try {
  const extra = new THREE.Group();
  const kit = createWarmKit({ shirt: 0x445566, pants: 0x223344, skin: 0xc59374, hair: 0x221100 } as Any, [
    extra,
  ]);
  const rest = new THREE.Group();
  rest.name = kit.name;
  rest.visible = kit.visible;
  rest.add(...kit.children.filter((o: Any) => o.geometry?.type === 'TorusGeometry'), extra);
  tell('warm', rest);
} catch (e) {
  (globalThis as Any).warm = String((e as Error).stack);
}
/** How far off the two hands on the fire hose are: the gestures are not part of what is checked here. */
(globalThis as Any).hose = gestureLook('hose', 0, { k: 0.6 }).map((p) => p.z).join(); // prettier-ignore
(globalThis as Any).told = JSON.stringify(out);
