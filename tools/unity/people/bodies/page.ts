/** The browser's bodies at play, for compare.mjs. Whatever is done to them is written down, and Program.cs does the same to the C# ones. */
import * as THREE from 'three';
import { BODY_SCALE } from '@ci/sim';
import { BUILDS, HAIRDOS, HATS, OUTFITS } from '@ci/shared';
import { SEGMENTS } from '../../../../packages/client/src/render/sculpt/anatomy';
import * as body from '../../../../packages/client/src/render/sculpt/body';
import type { SculptBody, SculptQuality } from '../../../../packages/client/src/render/sculpt/body';
import type { SculptColors } from '../../../../packages/client/src/render/sculpt/palette';
import { sculptAhead } from '../../../../packages/client/src/render/sculpt/ahead';
import { BIG_KINDS, bigPoint, bigScale } from '../../../../packages/client/src/render/sculpt/bigHead';
import { createDots } from '../../../../packages/client/src/render/sculpt/dots';
import { clothed, hanging } from '../../../../packages/client/src/render/sculpt/fabric';
import { bodyLit, ownLit, rollOff, setBodyExposure, setBodyLight } from '../../../../packages/client/src/render/bodyLight';
import { goreStyle, holeStyle, proTune } from '../../../../packages/client/src/render/goreStyle';
import { asCloth, copyHoles, holesIn, isCloth, mendCloth, pierce } from '../../../../packages/client/src/render/clothHoles';
import { stumpMesh } from '../../../../packages/client/src/render/stump';
import { setFlat, toonGradient, toonUnique } from '../../../../packages/client/src/render/style';
import { setRenderTime } from '../../../../packages/client/src/render/timeOfDay';

const g = globalThis as unknown as Record<string, unknown>;
type Op = (string | number | boolean | null | object)[];
type List = ArrayLike<number>;
let ops: Op[] = [];
let found: { name: string; data: Float64Array }[] = [];
const keep = (name: string, a: List | null | undefined) => found.push({ name, data: a ? Float64Array.from(a) : new Float64Array(0) });
const spot = (v: { x: number; y: number; z: number } | null) => (v ? [1, v.x, v.y, v.z] : [0]);

// ---- dice ---------------------------------------------------------------------------------------------
let seed = 1;
function r(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const span = (a: number, b: number) => a + (b - a) * r();
const pick = <T>(l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
const chance = (p: number) => r() < p;

// ---- the clock: every look at it takes a little while, so looking more or less often shows --------------
let ms = 1000;
g.performance = { now: () => (ms += 0.25) };
function wait(by: number) {
  ops.push(['wait', by]);
  ms += by;
}

// ---- paints -------------------------------------------------------------------------------------------
const paints = new Map<unknown, number>();
const idOf = (m: unknown) => {
  if (!paints.has(m)) paints.set(m, paints.size);
  return paints.get(m)!;
};
type Uniforms = Record<string, { value: never }>;
function live(m: THREE.Material): { u: Uniforms; text: string } {
  const s = {
    uniforms: {} as Uniforms,
    vertexShader: '#include <begin_vertex>\n#include <skinnormal_vertex>\n',
    fragmentShader: '#include <color_fragment>\n#include <normal_fragment_maps>\n#include <opaque_fragment>\n',
  };
  m.onBeforeCompile(s as never, null as never);
  return { u: s.uniforms, text: s.vertexShader };
}
const FOURS = (l: THREE.Vector4[]) => l.flatMap((v) => [v.x, v.y, v.z, v.w]);
function paint(m: THREE.Material): void {
  const t = m as THREE.MeshToonMaterial & { flatShading?: boolean };
  const { u, text } = live(m);
  const v = (k: string) => u[k]?.value as never;
  keep('paint', [
    idOf(m), t.color.r, t.color.g, t.color.b, m.side, +!!t.flatShading, +m.vertexColors, +m.transparent, m.opacity, +m.visible,
    +('uBodyLight' in u), +/pdEdge|pdCloth4|pdMask|vDot/.test(text), t.gradientMap ? idOf(t.gradientMap) : -1, v('uPaint') ? idOf(v('uPaint')) : -1,
  ]); // prettier-ignore
  if (u.uBodyLight) keep('body light', [v('uBodyLight') as number]);
  if (u.uKind) keep('weave', FOURS([v('uKind')]));
  if (u.pdCount) {
    const [d, n] = [v('pdDown') as THREE.Vector3, v('pdCount') as number];
    keep('soaking blood', [n, d.x, d.y, d.z, v('pdWidth'), ...FOURS(v('pdCenters')), ...(v('pdSize') as Float32Array)]);
  }
  if (u.dotN) {
    const [d, s] = [v('dotDown') as THREE.Vector3, v('dotScale') as THREE.Vector3];
    keep('dots', [v('dotN'), d.x, d.y, d.z, s.x, s.y, s.z, ...FOURS(v('dotAt')), ...(v('dotAge') as Float32Array)]);
  }
  if (u.uHoles) {
    const s = v('uHoleSize') as THREE.Vector3;
    keep('holes in cloth', [v('uHoleN'), s.x, s.y, s.z, ...FOURS(v('uHoles'))]);
  }
}
const LISTS = ['position', 'normal', 'color', 'pdCloth4', 'pdPaint', 'pdEdge', 'pdMask', 'skinIndex', 'skinWeight'];
function shape(geo: THREE.BufferGeometry): void {
  for (const name of LISTS) {
    const a = geo.getAttribute(name) as THREE.BufferAttribute | undefined;
    keep(name, a ? (a.normalized ? Float64Array.from(a.array, (x) => x / 255) : a.array) : null);
  }
  keep('corners', geo.index?.array);
  const b = geo.boundingSphere;
  if (b) keep('ball', [...b.center.toArray(), b.radius]);
}

// ---- bodies -------------------------------------------------------------------------------------------
const JOINTS = ['root', 'hips', 'spine', 'neck', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR', 'hipL', 'kneeL', 'hipR', 'kneeR'] as const; // prettier-ignore
const ABOVE = [-1, 0, 1, 2, 2, 4, 5, 2, 7, 8, 1, 10, 1, 12];
type Joint = (typeof JOINTS)[number];
type Person = { it: SculptBody; joints: Record<string, THREE.Group>; has: Joint[]; pictures: number };
let people: Person[] = [];
/** The untouched shape of every mesh. */
const whole0 = new WeakMap<THREE.Mesh, THREE.BufferGeometry>();
const byQuality = (low: boolean): SculptQuality => (low ? 'low' : 'high');
function quality(low: boolean) {
  ops.push(['quality', low]);
  body.setSculptQuality(byQuality(low));
  keep('quality', [+(body.sculptQuality() === 'low')]);
}
function born(look: SculptColors, only: Joint[] | null = null): number {
  ops.push(['body', look, only]);
  const joints = Object.fromEntries(JOINTS.map((j) => [j, new THREE.Group()]));
  JOINTS.forEach((j, i) => i && joints[JOINTS[ABOVE[i]!]!]!.add(joints[j]!));
  joints.root!.scale.setScalar(BODY_SCALE);
  const has = SEGMENTS.map((s) => s.name as Joint).filter((n) => !only || only.includes(n));
  const it = body.createSculptBody({ ...look }, Object.fromEntries(has.map((n) => [n, joints[n]])));
  people.push({ it, joints, has, pictures: -1 });
  for (const m of it.meshes) whole0.set(m, m.geometry);
  return people.length - 1;
}
function turn(who: number, joint: Joint, q: THREE.Quaternion) {
  ops.push(['turn', who, joint, ...q.toArray()]);
  people[who]!.joints[joint]!.quaternion.copy(q);
}
const anyTurn = (much = Math.PI) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(span(-1, 1), span(-1, 1), span(-1, 1)).normalize(), span(-much, much)); // prettier-ignore
function stretch(who: number, joint: Joint, k: number) {
  ops.push(['stretch', who, joint, k]);
  const p = people[who]!;
  p.it.meshes[p.has.indexOf(joint)]!.scale.multiplyScalar(k);
}
function carve(who: number, j: string, at: THREE.Vector3Like, radius: number, dice: number, later: boolean) {
  ops.push(['carve', who, j, at.x, at.y, at.z, radius, dice, later]);
  people[who]!.it.carve(j as Joint, { x: at.x, y: at.y, z: at.z }, radius, dice, later);
}
function update(who: number, t: number) {
  ops.push(['update', who, t]);
  people[who]!.it.update(t);
}
function heal(who: number) {
  ops.push(['heal', who]);
  people[who]!.it.heal();
}
function look(who: number, c: SculptColors) {
  ops.push(['look', who, c]);
  people[who]!.it.setLook({ ...c });
}
function pants(who: number, down: boolean) {
  ops.push(['pants', who, down]);
  people[who]!.it.setPants(down);
}
function ankle(who: number, side: 'L' | 'R', q: THREE.Quaternion) {
  ops.push(['ankle', who, side === 'L', ...q.toArray()]);
  people[who]!.it.setAnkle(side, q);
}
function ask(who: number, j: string, at: THREE.Vector3Like, dir: THREE.Vector3Like, far: number) {
  ops.push(['ask', who, j, at.x, at.y, at.z, dir.x, dir.y, dir.z, far]);
  const b = people[who]!.it;
  const c = b.colorAt(j as Joint, at);
  keep('colour at', c ? [1, c.r, c.g, c.b] : [0]);
  keep('depth', [b.depth(j as Joint, at)]);
  keep('straight', spot(b.straight(j as Joint, at)));
  const p = b.probe(j as Joint, at, dir, far);
  keep('probe', [...spot(p.enter), ...spot(p.exit)]);
  keep('scale', b.scaleOf(j as Joint));
}
/** Everything there is to see of somebody; `whole`: the untouched shapes as well. */
function show(who: number, whole: boolean) {
  ops.push(['show', who, whole]);
  const p = people[who]!;
  const b = p.it;
  const picture = live(b.meshes.find((m) => (m.material as THREE.Material).vertexColors && 'uPaint' in live(m.material as THREE.Material).u)?.material as THREE.Material ?? bodyLit(new THREE.MeshToonMaterial())).u.uPaint?.value as THREE.DataTexture | undefined; // prettier-ignore
  b.meshes.forEach((m, i) => {
    keep('mesh', [
      JOINTS.indexOf(p.has[i]!), +(m.parent === p.joints[p.has[i]!]), +m.visible, +m.castShadow, +m.receiveShadow, +m.frustumCulled, m.renderOrder,
      ...m.scale.toArray(), ...m.position.toArray(), ...m.quaternion.toArray(), +!!(m as THREE.SkinnedMesh).isSkinnedMesh,
      +!!m.geometry.index && m.geometry.index!.count,
    ]); // prettier-ignore
    paint(m.material as THREE.Material);
    const wounded = m.geometry !== whole0.get(m);
    keep('wounded', [+wounded]);
    if (whole || wounded) shape(m.geometry);
    if (whole) shape(whole0.get(m)!);
    const s = m as THREE.SkinnedMesh;
    if (!s.isSkinnedMesh) return;
    keep('leg ball', [...s.boundingSphere!.center.toArray(), s.boundingSphere!.radius]);
    keep('bones', s.skeleton.bones.flatMap((o) => o.matrixWorld.toArray()));
    keep('bind', [...s.skeleton.boneInverses.flatMap((o) => o.toArray()), ...s.bindMatrix.toArray(), ...s.bindMatrixInverse.toArray()]);
  });
  keep('counts', [b.meshes.length, b.carved(), b.triangles(), b.head ? b.meshes.indexOf(b.head) : -1]);
  if (b.head) {
    const f = b.faceHead();
    keep('face head', [b.meshes.indexOf(f.mesh), +(f.whole.geometry === whole0.get(f.mesh))]);
    keep('face slots', f.slots);
    if (whole) keep('whole face slots', f.whole.slots);
  }
  if (picture && picture.version !== p.pictures) {
    p.pictures = picture.version;
    keep('picture', [picture.version, picture.image.width, picture.image.height, +(picture.colorSpace === THREE.SRGBColorSpace), picture.anisotropy, +picture.generateMipmaps, +picture.flipY,
      picture.magFilter === THREE.LinearFilter ? 1 : 0, picture.minFilter === THREE.LinearMipmapLinearFilter ? 2 : 0]); // prettier-ignore
    keep('picture dots', picture.image.data as Uint8Array);
  }
}
function stats() {
  ops.push(['stats']);
  const s = body.sculptStats();
  keep('stats', [s.cached, s.carves, s.lastMs, s.maxMs, s.avgMs]);
}
function dispose(who: number) {
  ops.push(['dispose', who]);
  people[who]!.it.dispose();
}

const SKINS = [0x8a5a3c, 0xf0c8a8, 0x4a2c1c, 0xc98f6b];
const TOPS = [0x2d3138, 0xb02a2a, 0xe8e4da, 0x3a6a4a, 0x6a2a6a];
const BOTTOMS = [0x2b3552, 0x3a3a3a, 0x7a6a4a];
const HAIRS = [0x14110f, 0x553311, 0xc8a050, 0x9a9a9a];
function anyLook(): SculptColors {
  const skin = pick(SKINS);
  const c: SculptColors = { skin, top: pick(TOPS), bottom: chance(0.12) ? skin : pick(BOTTOMS), hair: pick(HAIRS) };
  if (chance(0.15)) c.vest = true;
  if (chance(0.2)) c.gloves = true;
  if (chance(0.85)) c.outfit = pick(OUTFITS);
  if (chance(0.8)) c.build = pick(BUILDS);
  if (chance(0.3)) c.hat = pick(HATS);
  if (chance(0.15)) c.strapped = true;
  if (chance(0.3)) c.hairdo = pick(HAIRDOS);
  if (chance(0.1)) c.barefoot = true;
  if (chance(0.08)) c.bare = true;
  if (chance(0.2)) c.old = true;
  if (chance(0.5)) c.sex = pick(['m', 'f'] as const);
  if (chance(0.2)) c.big = true;
  if (chance(0.2)) c.feet = { L: pick(['sock', 'sandal', 'flipflop'] as const), ...(chance(0.5) ? { R: 'sock' as const } : {}) };
  return c;
}
const boxOf = (j: string) => SEGMENTS.find((s) => s.name === (j === 'footL' ? 'kneeL' : j === 'footR' ? 'kneeR' : j))?.box ?? [-0.2, 0.2, -0.2, 0.2, -0.2, 0.2];
/** A spot in or round a part as it is drawn. */
function near(who: number, j: string, room = 1): THREE.Vector3 {
  const b = boxOf(j);
  const [w, h] = people[who]!.it.scaleOf(j as Joint);
  const f = (a: number, c: number, k: number) => ((a + c) / 2 + ((c - a) / 2) * span(-room, room)) * k;
  return new THREE.Vector3(f(b[0]!, b[1]!, w), f(b[2]!, b[3]!, h), f(b[4]!, b[5]!, w));
}
/** A spot on the skin, looked for with the original itself (not written down). */
function onSkin(who: number, j: string): THREE.Vector3 {
  for (let n = 0; n < 12; n++) {
    const from = near(who, j, 1.2);
    const dir = near(who, j, 0.3).sub(from).normalize();
    const p = people[who]!.it.probe(j as Joint, from, dir, 1.5);
    if (p.enter) return p.enter;
  }
  return near(who, j, 0.4);
}
const PLACES = [...JOINTS, 'footL', 'footR'];
const RADII = [0.012, 0.02, 0.031, 0.034, 0.05, 0.08, 0.11];
function shots(who: number, n: number, only?: string[]) {
  for (let i = 0; i < n; i++) {
    const j = pick(only ?? PLACES);
    const at = onSkin(who, j);
    const [r1, dice] = [pick(RADII), Math.floor(r() * 1e6)];
    carve(who, j, at, r1, dice, chance(0.5));
    if (chance(0.3)) carve(who, j, at, pick(RADII), dice + 1, chance(0.5));
  }
}
function questions(who: number, n: number, only?: string[]) {
  for (let i = 0; i < n; i++) {
    const j = pick(only ?? PLACES);
    const at = chance(0.5) ? onSkin(who, j) : near(who, j, 1.3);
    const dir = near(who, j, 0.5).sub(at).normalize();
    ask(who, j, at, dir, pick([0, 0.05, 0.3, 1]));
  }
}
function days(who: number, n: number, from: number): number {
  let t = from;
  for (let i = 0; i < n; i++) {
    t += pick([0.016, 0.05, 0.13, 0.33, 1.3, 4, 11, -0.01, -0.3, -6]);
    wait(pick([5, 16, 40, 200]));
    if (chance(0.3)) turn(who, pick(JOINTS), anyTurn());
    update(who, t);
  }
  return t;
}

const plays: Record<string, () => void> = {};
const PLAIN: SculptColors = { skin: SKINS[0]!, top: TOPS[1]!, bottom: BOTTOMS[0]!, hair: HAIRS[1]!, outfit: 'tee', build: 'heavy' };
const NAMED: [string, SculptColors][] = [
  ['tee', PLAIN],
  ['hoodie', { ...PLAIN, outfit: 'hoodie', sex: 'f', build: 'stocky' }],
  ['officer', { ...PLAIN, vest: true, gloves: true, build: 'slim' }],
  ['bare', { ...PLAIN, bare: true }],
  ['without trousers', { ...PLAIN, bottom: PLAIN.skin, outfit: 'robe' }],
  ['woman without trousers', { ...PLAIN, bottom: PLAIN.skin, sex: 'f' }],
  ['big grill man', { ...PLAIN, big: true, outfit: 'apron' }],
  ['big woman', { ...PLAIN, big: true, sex: 'f', outfit: 'jogger' }],
  ['sandals', { ...PLAIN, feet: { L: 'sandal', R: 'flipflop' }, outfit: 'turnout' }],
];
function life(c: SculptColors, low: boolean) {
  quality(low);
  const a = born(c);
  show(a, true);
  stats();
  for (const j of ['spine', 'neck', 'hipL'] as const) turn(a, j, anyTurn(1));
  let t = days(a, 14, 3);
  show(a, true);
  questions(a, 20);
  shots(a, 9);
  t = days(a, 3, t);
  show(a, false);
  for (const s of ['L', 'R'] as const) ankle(a, s, anyTurn(0.9));
  questions(a, 40, ['kneeL', 'kneeR', 'footL', 'footR']);
  shots(a, 5, ['footL', 'footR', 'kneeL', 'spine', 'neck']);
  questions(a, 30);
  t = days(a, 5, t);
  show(a, false);
  ankle(a, 'L', new THREE.Quaternion());
  ankle(a, 'R', anyTurn(0.00001));
  questions(a, 8, ['kneeL', 'kneeR']);
  pants(a, true);
  show(a, true);
  pants(a, true);
  const next = anyLook();
  look(a, next);
  t = days(a, 4, t);
  show(a, true);
  pants(a, false);
  // More holes in one trunk than the blood shader draws.
  for (let i = 0; i < 12; i++) carve(a, 'spine', near(a, 'spine', 0.75), 0.03, i, i % 4 !== 3);
  for (const j of ['hips', 'shoulderL', 'kneeR']) for (let i = 0; i < 10; i++) carve(a, j, onSkin(a, j), 0.02 + i * 0.0005, i, false);
  t = days(a, 6, t);
  show(a, false);
  stretch(a, 'spine', 1.1);
  stretch(a, 'elbowL', 0.8);
  stretch(a, 'kneeL', 1.2);
  shots(a, 4, ['spine', 'elbowL', 'kneeL']);
  questions(a, 8, ['spine', 'elbowL', 'kneeL']);
  look(a, c);
  show(a, false);
  heal(a);
  show(a, true);
  // Healed with holes that were not drawn yet, then all of them at once.
  shots(a, 3);
  heal(a);
  for (const j of ['spine', 'hips', 'neck', 'handL', 'hipR']) carve(a, j, onSkin(a, j), 0.05, 5, true);
  update(a, t);
  show(a, false);
  for (const j of ['spine', 'hips', 'neck', 'handL', 'hipR']) carve(a, j, onSkin(a, j), 0.06, 6, true);
  for (let i = 0; i < 3; i++) {
    update(a, (t += 0.02));
    show(a, false);
  }
  const lone = born(next, ['kneeL']);
  shots(lone, 2, ['footL', 'kneeL', 'spine']);
  update(lone, t);
  questions(lone, 6);
  show(lone, true);
  const arm = born(c, ['shoulderR', 'elbowR', 'handR']);
  ankle(arm, 'L', anyTurn());
  show(arm, true);
  stats();
  dispose(a);
}
NAMED.forEach(([name, c], i) => (plays[`life: ${name}`] = () => life(c, i % 3 !== 0)));
for (let i = 0; i < 14; i++) plays[`life: any ${i}`] = () => life(anyLook(), i % 4 !== 0);
plays['others'] = () => {
  ops.push(['others']);
  for (const k of BIG_KINDS) {
    for (const s of SEGMENTS) {
      keep('big scale', [bigScale(k, s.name), ...body.chunkOf(s.name, k), ...body.chunkOf(s.name)]);
      const c = body.CHUNK[s.name]!;
      keep('chunk', c);
    }
    for (let y = -0.2; y < 0.8; y += 0.013) keep('big point', spot(bigPoint(k, { x: 0.1 + y, y, z: 0.07 - y * 0.2 })));
  }
  for (const b of BUILDS) keep('width', [body.BUILD_WIDTH[b]]);
  for (let x = -1; x < 6; x += 0.07) keep('roll off', [rollOff(x)]);
  for (const t of ['day', 'dusk', 'night', null] as const)
    for (const on of [true, false]) {
      setRenderTime(t);
      setBodyLight(on);
      paint(ownLit(new THREE.MeshToonMaterial({ color: 0x336699, side: THREE.DoubleSide })));
    }
  setBodyLight();
  setBodyExposure(2);
  keep('ramp', toonGradient().image.data as Uint8Array);
  for (const k of ['wool', 'cotton', 'twill'] as const) paint(hanging(new THREE.MeshToonMaterial({ color: 0x336699 }), k));
  const flat = new THREE.MeshToonMaterial({ color: 0x112233, transparent: true, opacity: 0.5, vertexColors: true, gradientMap: toonGradient() });
  setFlat(flat, true);
  paint(ownLit(flat));
  paint(clothed(bodyLit(flat.clone()), { value: null }));
  const s = stumpMesh(0.17);
  keep('stump', [...s.scale.toArray(), +s.castShadow, +(s.name === 'stump'), +(stumpMesh(1).geometry === s.geometry)]);
  paint(s.material as THREE.Material);
  shape(s.geometry);
  keep('style', [['now', 'wet', 'comic', 'max'].indexOf(goreStyle()), ['now', 'tunnel', 'crater', 'chunk', 'pro'].indexOf(holeStyle()), proTune().entry, proTune().ring, proTune().stain, +proTune().comic, +!!proTune().flat]); // prettier-ignore
};
plays['dots'] = () => {
  const scale = new THREE.Vector3(1.5, 0.5, 1.5);
  const d = createDots(new THREE.MeshToonMaterial(), scale);
  ops.push(['dots']);
  const showDots = () => {
    ops.push(['dots show']);
    keep('dot count', [d.count()]);
    paint(d.material);
  };
  let t = 100;
  for (let i = 0; i < 400; i++) {
    t += pick([0.1, 0.5, 3, -0.005, -0.02, -4]);
    if (chance(0.4)) {
      const [x, y, z, rad] = [span(-0.1, 0.1), span(-0.3, 0.1), span(-0.1, 0.1), span(0.01, 0.03)];
      ops.push(['dots add', x, y, z, rad, t]);
      d.add({ x, y, z }, rad, t);
    } else if (chance(0.1)) {
      const k = span(0.8, 1.2);
      ops.push(['dots scale', k]);
      scale.multiplyScalar(k);
    } else {
      const v = new THREE.Vector3(span(-1, 1), span(-1, 1), span(-1, 1));
      ops.push(['dots update', t, v.x, v.y, v.z]);
      d.update(t, v);
    }
    showDots();
  }
};
plays['shapes'] = () => {
  for (let i = 0; i < 6; i++) {
    const c = anyLook();
    quality(i % 2 === 0);
    ops.push(['shapes', c]);
    const low = i % 2 === 0;
    const has = () => keep('has', [+body.hasShapes(c), +body.hasClothes(c), +body.hasClothes(c, byQuality(!low))]);
    has();
    let n = 0;
    while (body.prebuild(c)) if (++n % 5 === 0) has();
    keep('prebuilt', [n]);
    has();
    stats();
  }
  // A part made elsewhere is taken in unless there is one already.
  quality(true);
  const c = anyLook();
  ops.push(['adopt', c]);
  const all = [...body.shapesOf(c, 'low')];
  keep('answers', all.map((a) => a.mesh.vertexCount));
  for (const a of all) {
    keep('position', a.mesh.position);
    keep('tile', a.tile);
    body.adoptShape(a);
  }
  const some = [...body.clothesOf([c, PLAIN, c], 'low')];
  keep('answers', some.map((a) => a.mesh.vertexCount));
  for (const a of some) keep('tile', a.tile);
  // (Here these two makers also keep what they made; in C# only `Adopt` does. In the game they run beside it, with shapes of their own.)
  keep('has', [+body.hasShapes(c), +body.hasClothes(c)]);
};

// ---- loose cloth --------------------------------------------------------------------------------------
type Sheet = { m: THREE.Mesh; up: THREE.Group };
let sheets: Sheet[] = [];
function sheet(kind: { indexed: boolean; rest: boolean; box: boolean; ball: boolean; flat: boolean; part: number }): number {
  const [n, points, corners] = [7, [] as number[], [] as number[]];
  const [bend, wide] = [span(-1, 1), span(0.3, 0.9)];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const [x, y] = [(i / (n - 1) - 0.5) * wide, (j / (n - 1) - 0.5) * 0.7];
      points.push(Math.fround(x + span(-0.01, 0.01)), Math.fround(y), Math.fround(0.15 + bend * x * x + span(-0.01, 0.01)));
    }
  // A second face behind it, now and then close enough to count as the same sheet.
  const gap = pick([0.01, 0.02, 0.25]);
  const front = points.length / 3;
  for (let i = 0; i < front; i++) points.push(points[i * 3]!, points[i * 3 + 1]!, Math.fround(points[i * 3 + 2]! - gap));
  for (const off of [0, front])
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < n - 1; j++) {
        const a = off + i * n + j;
        corners.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
  const flat = kind.indexed ? points : corners.flatMap((c) => points.slice(c * 3, c * 3 + 3));
  const rest = kind.rest ? flat.map((x, i) => Math.fround(i % 3 === 1 ? x * 1.5 - 0.1 : x * 0.9)) : null;
  const where = [span(-1, 1), span(-1, 1), span(-1, 1), span(0.7, 1.5), span(0.7, 1.5), span(0.7, 1.5), ...anyTurn().toArray()];
  const above = [span(-1, 1), span(-1, 1), span(-1, 1), 0.9, ...anyTurn().toArray()];
  ops.push(['sheet', kind, flat, kind.indexed ? corners : null, rest, where, above]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flat), 3));
  if (kind.indexed) geo.setIndex(corners);
  if (rest) geo.setAttribute('rest', new THREE.BufferAttribute(new Float32Array(rest), 3));
  if (kind.box) geo.computeBoundingBox();
  if (kind.ball) geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0.1), 0.3);
  if (kind.part) geo.setDrawRange(0, kind.part);
  const mat = toonUnique({ color: 0x884422, raw: true, smooth: !kind.flat });
  const m = new THREE.Mesh(geo, kind.flat ? mat : bodyLit(mat));
  m.position.fromArray(where, 0);
  m.scale.fromArray(where, 3);
  m.quaternion.fromArray(where, 6);
  const up = new THREE.Group();
  up.position.fromArray(above, 0);
  up.scale.setScalar(above[3]!);
  up.quaternion.fromArray(above, 4);
  up.add(m);
  sheets.push({ m, up });
  return sheets.length - 1;
}
function showSheet(i: number) {
  ops.push(['sheet show', i]);
  const { m } = sheets[i]!;
  keep('cloth', [holesIn(m), +isCloth(m), +!!m.userData.trim, +!!m.userData.holes]);
  paint(m.material as THREE.Material);
  const b = m.geometry.boundingSphere;
  keep('ball', b ? [...b.center.toArray(), b.radius] : null);
}
plays['cloth'] = () => {
  const kinds = [];
  for (let i = 0; i < 24; i++) kinds.push({ indexed: i % 2 === 0, rest: i % 3 === 0, box: i % 4 === 1, ball: i % 5 === 2, flat: i % 3 === 1, part: i % 7 === 3 ? 90 : 0 });
  for (const k of kinds) sheet(k);
  for (let i = 0; i < 24; i += 2) {
    const trims = i % 4 === 0 ? [i + 1] : [];
    ops.push(['as cloth', i, trims]);
    asCloth(sheets[i]!.m, trims.map((t) => sheets[t]!.m));
  }
  for (let round = 0; round < 700; round++) {
    const i = Math.floor(r() * sheets.length);
    const { m, up } = sheets[i]!;
    if (chance(0.06)) {
      ops.push(['mend', i]);
      mendCloth(m);
    } else if (chance(0.05)) {
      const to = Math.floor(r() * sheets.length);
      ops.push(['copy holes', i, to]);
      copyHoles(m, sheets[to]!.m);
      showSheet(to);
    } else if (chance(1 / 20)) {
      const k = span(0.9, 1.1);
      ops.push(['sheet size', i, k]);
      m.scale.multiplyScalar(k);
    } else {
      up.updateMatrixWorld(true);
      const goal = m.localToWorld(new THREE.Vector3(span(-0.35, 0.35), span(-0.35, 0.35), 0.1));
      const dir = chance(0.1) ? new THREE.Vector3(...pick([[1, 0, 0], [0, -1, 0], [0, 0, 1]] as const)) : new THREE.Vector3(span(-1, 1), span(-1, 1), span(-1, 1)).normalize();
      const at = goal.addScaledVector(dir, pick([0, 0, -0.1, -0.7, -1.5, 0.5]));
      const [a, b] = [span(0.01, 0.03), span(0.03, 0.09)];
      ops.push(['pierce', i, at.x, at.y, at.z, dir.x, dir.y, dir.z, a, b]);
      pierce(m, at, dir, a, b);
    }
    showSheet(i);
  }
};

// ---- beside the game ----------------------------------------------------------------------------------
type Answer = body.ShapeAnswer | null;
type Fake = { onmessage: ((e: { data: Answer }) => void) | null; onerror: ((e: unknown) => void) | null; queue: Answer[]; quiet: boolean };
const hired: Fake[] = [];
let working: Fake | null = null;
/** What goes wrong with the next ones: `hire`, `post`, `quiet` or nothing. */
let wrong = '';
let me: { onmessage(e: { data: unknown }): void; postMessage(a: Answer): void } | null = null;
class FakeWorker implements Fake {
  onmessage: Fake['onmessage'] = null;
  onerror: Fake['onerror'] = null;
  queue: Answer[] = [];
  quiet = wrong === 'quiet';
  constructor() {
    if (wrong === 'hire') throw new Error('no worker');
    hired.push(this);
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    working = this;
    keep('hired', [hired.length]);
  }
  postMessage(job: { clothes: SculptColors[]; looks: SculptColors[]; quality: string }) {
    if (wrong === 'post') throw new Error('no post');
    keep('job', [job.quality === 'low' ? 1 : 0, ...job.clothes.map(body.lookSeed), -1, ...job.looks.map(body.lookSeed)]);
    if (this.quiet) return;
    if (!me) {
      // The worker file with shapes of its own.
      const own = Object.create(globalThis) as NonNullable<typeof me>;
      (g.sideCode as (g: unknown) => void)(own);
      me = own;
    }
    me.postMessage = (a) => this.queue.push(a);
    me.onmessage({ data: JSON.parse(JSON.stringify(job)) });
  }
  terminate() {
    keep('fired', [hired.indexOf(this)]);
    if (working === this) working = null;
  }
}
function beside(trouble: string) {
  g.Worker = trouble === 'nobody' ? undefined : FakeWorker;
  ops.push(['side', trouble === 'nobody']);
  const crowd = Array.from({ length: 7 }, anyLook);
  let t = 5;
  const state = (c: SculptColors) => {
    ops.push(['side state', c]);
    keep('side state', [working ? working.queue.length : -1, +body.hasShapes(c), +body.hasClothes(c)]);
  };
  let failed = false;
  for (let i = 0; i < 160; i++) {
    wait(pick([5, 16, 33, 90, 400]));
    if (i > 60 && trouble !== 'nobody' && !failed && trouble !== 'fine') {
      failed = true;
      if (trouble === 'error') {
        ops.push(['side error']);
        working?.onerror?.(new Error('broken'));
      } else {
        wrong = trouble;
        ops.push(['side wrong', trouble]);
      }
    }
    if (chance(0.12)) quality(chance(0.6));
    if (chance(0.3) || (failed && chance(0.5))) {
      const some = Array.from({ length: 1 + Math.floor(r() * 3) }, () => (chance(failed ? 0.6 : 0.1) ? anyLook() : pick(crowd)));
      ops.push(['expect', some]);
      sculptAhead(some.map((l) => ({ ...l })));
    }
    if (people.length < 9 && chance(failed ? 0.2 : 0.06)) show(born(failed ? anyLook() : pick(crowd)), false);
    const n = pick([0, 1, 1, 2, 9, 40]);
    ops.push(['deliver', n]);
    for (let k = 0; k < n && working?.queue.length; k++) {
      const w: Fake = working;
      w.onmessage?.({ data: w.queue.shift()! });
    }
    t += 0.03;
    for (let p = 0; p < people.length; p++) {
      update(p, t);
      if (chance(0.15)) show(p, false);
    }
    state(pick(crowd));
  }
  people.forEach((_, p) => show(p, false));
  stats();
}
for (const trouble of ['fine', 'nobody', 'hire', 'post', 'quiet', 'error']) plays[`beside: ${trouble}`] = () => beside(trouble);
plays['beside: many'] = () => {
  g.Worker = FakeWorker;
  ops.push(['side', false]);
  quality(true);
  wrong = 'quiet';
  ops.push(['side wrong', 'quiet']);
  // Nobody ever answers, so it only shows who is asked for: at most 64.
  const many = Array.from({ length: 80 }, anyLook);
  ops.push(['expect', many]);
  sculptAhead(many);
  const c = anyLook();
  const a = born(c);
  for (let i = 0; i < 60; i++) {
    wait(90);
    update(a, i);
  }
  show(a, false);
};

g.play = (name: string, at: number) => {
  [ops, found, people, sheets] = [[], [], [], []];
  seed = at;
  plays[name]!();
  return JSON.stringify(ops);
};
g.plays = () => Object.keys(plays).join('|');
g.names = () => found.map((f) => f.name).join('|');
g.list = (i: number) => found[i]!.data;
g.wipe = () => (found = []);
