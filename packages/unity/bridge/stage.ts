/**
 * What today's game would draw, without a browser: the same code that moves its people, faces, hands, wounds,
 * blood, taser wires and dog runs here, and every picture is handed to Unity as a list of shapes to draw
 * (Stage.cs). The street itself is Unity's own copy. Nothing in here changes the call: it only reads it.
 */
import { Canvas, clock, images, words } from './page';
import * as THREE from 'three';
import './places';
import * as town from './town';
import { BODY_SCALE, callLooks, inPictureOrder, officerName, tripping, type World } from '@ci/sim';
import { levelGeometry, type SimEvent } from '@ci/shared';
import { LENS_K, type PostParams } from '../../client/src/render/bodycamPass';
import { renderTime } from '../../client/src/render/timeOfDay';
import { createWorldViews, woundedBody, type WorldViews } from '../../client/src/views';
import { solidsOf } from '../../client/src/render/ceilings';
import { createGore, type Gore } from '../../client/src/render/gore';
import { createChestRig, type ChestRig } from '../../client/src/render/viewmodel';
import { createTaserScene, type TaserScene } from '../../client/src/taserScene';
import { createSprayMist, mistFromEvent } from '../../client/src/render/sprayMist';
import { beamClearance, toolClearance } from '../../client/src/render/handClearance';
import { pelletShots } from '../../client/src/render/pellets';
import { frameAt } from '../../client/src/video/frames';
import { officerLook } from '../../client/src/render/officerLooks';
import { createCameraRig } from '../../client/src/camera/rig';
import { rideOf } from '../../client/src/camera/ride';
import { mouths } from '../../client/src/audio/mouthTrack';
import {
  blendHands,
  commandGesture,
  cuffLook,
  eventGesture,
  gestureDur,
  gestureLook,
  HAND_OVER_S,
  varied,
  type GestureId,
} from '../../client/src/render/gestures';

type Hands = ReturnType<typeof gestureLook>;
type Host = {
  Shape(id: number, kind: number, at: Float32Array, n: unknown, uv: unknown, c: unknown, cSize: number, index: unknown, bone: unknown, weight: unknown, rest: unknown): void; // prettier-ignore
  Dress(id: number, edge: unknown, cloth: unknown, paint: unknown, mask: unknown): void;
  Sky(json: string): void;
  Parts(id: number, json: string): void;
  Fur(id: number, json: string, table: Float32Array, wide: number, high: number): void;
  Paint(id: number, json: string): void;
  Picture(id: number, w: number, h: number, orders: Float64Array, json: string): void;
  Pixels(id: number, data: unknown): void;
  Face(x: number, y: number, wide: number, high: number, square: number): void;
};
const host = () => (globalThis as unknown as { host: Host }).host;
const DT = 1 / 30;

let views: WorldViews | null = null;
let gore: Gore;
let chest: ChestRig;
let tasers: TaserScene;
let mist: ReturnType<typeof createSprayMist>;
const rig = createCameraRig();
let world: World | null = null;
let seen = 0;
let gest: { id: GestureId; t: number } | null = null;
let handsOn: Hands = [];
let handsFrom: { hands: Hands; t: number } | null = null;
let doing = '';
let level: unknown;

const gesture = (id: GestureId | null, t: number) => {
  if (!id || (gest && t - gest.t < gestureDur(gest.id) * 0.5)) return;
  gest = { id: varied(id, t), t };
};
const mine = (e: SimEvent) => ((e as { oi?: number }).oi ?? 0) === 0;

/** A new call: everybody dressed, and everybody who may still turn up made ahead, so nothing stops for it later. */
export function open(w: World): void {
  world = w;
  if (!views || level !== w.level.id) {
    views = createWorldViews(w.level, 8);
    level = w.level.id;
    const v = views;
    gore = createGore(v.scene, () => 1, () => v.level.root, () => (world ? levelGeometry(world.level).colliders : []), () => v.camera.position, () => (world ? solidsOf(world.level) : [])); // prettier-ignore
    chest = createChestRig(v.camera);
    tasers = createTaserScene(v, chest);
    mist = createSprayMist(v.scene, v.camera);
  }
  const looks = callLooks(w.incident, w.seed);
  views.setSpeechScene(w.incident.id, w.seed);
  const line = inPictureOrder(w.incident.civilians, looks.civilians, w.civilians);
  views.setCivilians(line.defs, line.looks);
  views.setExtras(looks.extras);
  views.setDriverLook(looks.driver);
  views.readyForAnything();
  views.setTeammates([officerName(w.officer, 0), 'Unit 14'], 0);
  while (views.prewarmShapes([looks.driver, officerLook(1)])) void 0;
  rig.reset(w.frames[0]?.officer ?? (w.officer as never));
  gore.reset();
  tasers.reset();
  mist.clear();
  mouths.clear();
  seen = 0;
  gest = handsFrom = null;
  handsOn = [];
  doing = '';
}

function wound(e: SimEvent): void {
  const h = woundedBody(e, views!);
  if (h) gore.applyEvent(e, h);
}

/** What an event looks like: the same cases as `onEvent` in the browser game's play.ts. */
function show(w: World, e: SimEvent): void {
  const v = views!;
  v.officerAct(e);
  if (mine(e)) gesture(eventGesture(e as never), e.t);
  switch (e.type) {
    case 'cmd':
      if (mine(e)) gesture(e.group === 'radio' ? 'radio' : commandGesture(e.id), e.t);
      break;
    case 'shot': {
      const own = e.by === 'officer';
      const mate = own && !mine(e) ? v.teammates[(e as { oi?: number }).oi ?? 0] : null;
      if (own && !mate) {
        v.flashes.flash(chest.muzzleWorld(), 0, e);
        chest.shot(w.officer.pos.y);
      } else if (mate) v.flashes.flash(mate.tools.tip(), 1, e);
      else {
        v.flashes.flash((v.extras[(e.si ?? 0) - 1] ?? v.driver).tools.tip(), 1, e);
        if (e.hit?.kind !== 'officer') chest.rattle(0.6);
      }
      wound(e);
      v.jolt(e);
      for (const p of pelletShots(e)) wound(p);
      break;
    }
    case 'taser':
      tasers.fired(w, e);
      break;
    case 'spray':
      if (mine(e)) chest.sprayPressed();
      mistFromEvent(mist, chest.muzzleWorld(), e, w.equipment.pepper);
      break;
    case 'officerHit':
      if (mine(e)) chest.rattle(1);
      break;
    case 'brawlHit':
      v.jolt(e);
      break;
    case 'critterHit':
    case 'k9Hit':
      v.animalHit(e);
      gore.applyEvent(e, v.driver);
      break;
    case 'dryFire':
      if (mine(e)) chest.dryFire();
      break;
    default:
      gore.applyEvent(e, v.driver);
  }
}

function hands(w: World): Hands {
  const o = w.officer;
  let next: Hands = [];
  let now = '';
  if (gest && (w.t - gest.t > gestureDur(gest.id) || w.t < gest.t || !o.alive)) gest = null;
  if (o.cuffProg > 0) [next, now] = [cuffLook(o.cuffProg, w.t), 'cuff'];
  else if (gest) [next, now] = [gestureLook(gest.id, w.t - gest.t, { armed: o.weapon !== 0, seed: gest.t }), `${gest.id}@${gest.t}`]; // prettier-ignore
  if (now !== doing) [handsFrom, doing] = [handsOn.length ? { hands: handsOn, t: w.t } : null, now];
  if (handsFrom) {
    const k = (w.t - handsFrom.t) / HAND_OVER_S;
    if (k >= 1 || k < 0) handsFrom = null;
    else next = blendHands(handsFrom.hands, next, k);
  }
  return (handsOn = next);
}

/** One picture, `k` of the way from the last tick but one to the last. */
export function draw(now: number, dt: number, k: number): number {
  const w = world!;
  const v = views!;
  clock.now = now;
  const n = w.frames.length;
  const f = n >= 2 ? frameAt(w.frames, w.frames[n - 2]!.t + k * DT) : w.frames[n - 1];
  if (!f) return 0;
  const r = rig.update(f.officer, dt, 1, rideOf(f, f.officer));
  v.camera.position.set(r.pos.x, r.pos.y, r.pos.z);
  v.camera.quaternion.set(...r.quat);
  v.camera.updateMatrixWorld();
  for (; seen < w.events.length; seen++) show(w, w.events[seen]!);
  v.setBig(tripping(w));
  v.wearer(0);
  v.applyFrame(f);
  if (w.officers.length > 1) {
    v.setTeammates(w.officers.map((o, i) => officerName(o, i)), 0); // prettier-ignore
    v.applyTeammates(f);
  } else for (const m of v.teammates) if (m) m.root.visible = false;
  v.officer.root.visible = false;
  v.sceneProps.apply(w.incident, w.events, w.t);

  const o = w.officer;
  const own = f.officer;
  const cam = v.camera;
  const rd = o.reloadUntil - w.t;
  const rt = own.weapon === 2 ? w.equipment.taser.reloadTime : w.equipment.pistol.reloadTime;
  chest.pistolState(o.ammo === 0);
  tasers.before(w);
  chest.moving({
    yaw: o.yaw,
    pitch: o.pitch,
    speed: Math.hypot(o.vel.x, o.vel.z),
    wall: own.alive && own.weapon ? toolClearance(w, cam.position, cam.quaternion) : Infinity,
    beam: own.alive && own.fl ? beamClearance(w, cam.position, cam.quaternion) : Infinity,
    fx: 1,
  });
  chest.sprayState(o.pepper);
  chest.set(
    own.alive ? own.weapon : 0,
    own.aimBlend,
    own.recoil,
    r.bobX * 0.6,
    r.bobY,
    own.fl,
    rd > 0 ? 1 - rd / rt : 0,
    dt,
  );
  chest.punch(-1, 'R');
  chest.shove(-1);
  chest.tug(null);
  chest.gesture(hands(w));
  chest.hose(null, w.t);
  chest.extinguisher(null, w.t);
  if (gore.aiding()) chest.camOff(1, 0, 0);
  tasers.after(w, dt);
  mist.update(dt, cam.position);
  gore.update(dt);
  v.flashes.update(dt);
  return handOver(v, 74 + r.fovKick);
}

let faceWas = '';
/** A blurred face: where on the 1280x720 page (x, y, wide, high), and how large its squares are. */
export function blur(face: number[] | null): void {
  const f = face ?? [0, 0, 0, 0, 1];
  if (f.join() !== faceWas) host().Face(...(f as [number, number, number, number, number]));
  faceWas = f.join();
}
/** The picture as it stands, whoever made it (here, or play.ts itself). */
export function handOver(
  v: WorldViews,
  fov: number,
  post: PostParams | null = null,
  cam: THREE.Camera | null = null,
): number {
  // prettier-ignore
  // With a camera it comes from the game's own painter, which has just worked out where everything is.
  if (!cam) v.scene.updateMatrixWorld();
  at = 0;
  matrix((cam ?? v.camera).matrixWorld);
  push(fov);
  if (post) glass(post);
  return collect(v);
}

/** How often the sensor started over (renderer.ts); play.ts has none. */
let sensor = (): number => 0;
export const useSensor = (f: () => number): void => void (sensor = f);

/** What the bodycam's glass does to this picture, with the numbers of `setUniforms` in bodycamPass.ts. */
function glass(p: PostParams): void {
  const r = p.recon;
  const time = renderTime();
  const [night, dusk] = [time !== 'day' && time !== 'dusk', time === 'dusk'];
  const muck = r ? null : p.muck;
  push(
    8,
    p.damage,
    r ? 0 : Math.min(0.55, Math.max(0, p.angVel * 0.05 - 0.18)),
    r ? 0 : p.rollShutter,
    p.flash,
  );
  push(r ? 1 : 0, p.fade, r ? 0 : LENS_K * (p.fx ?? 1), r ? 0 : (p.trip ?? 0) * (0.35 + 0.65 * (p.fx ?? 1)));
  push(r ? 0 : (p.wet ?? 0), r ? 0.03 : night ? 0.055 : dusk ? 0.045 : 0.03, night ? 0.86 : dusk ? 0.92 : 0.97, night ? 0 : dusk ? 0.15 : 0.45); // prettier-ignore
  push(...(muck ? MUCK[muck.what] : [0, 0, 0]), muck?.k ?? 0, muck?.what === 'sugar' ? 1 : 0);
  for (let i = 0; i < 24; i++) push(p.drops ? p.drops[i]! : -1);
  push(sensor());
  if (!p.smoke) return;
  const s = p.smoke;
  const pale = night ? 0.44 : dusk ? 0.72 : 1;
  push(9, 0.71 * pale, 0.72 * pale, 0.73 * pale, s.lens.x, s.lens.y);
  matrix(s.eye);
  for (const v of [...s.banks, ...s.from, ...s.to]) push(v.x, v.y, v.z, v.w);
}
const MUCK = { dye: [0.87, 0.07, 0.47], sugar: [0.96, 0.95, 0.92] };

// ---- Handing it over ----

/** The picture as numbers; Unity reads the first `at` of them. */
export let out = new Float32Array(1 << 17);
let at = 0;
const push = (...a: number[]) => {
  if (at + a.length + 64 > out.length) {
    const more = new Float32Array(out.length * 2);
    more.set(out);
    out = more;
  }
  for (const n of a) out[at++] = n;
};
const matrix = (m: THREE.Matrix4) => {
  const e = m.elements;
  if (at + 76 > out.length) push();
  for (let r = 0; r < 3; r++) for (let c = r; c < 16; c += 4) out[at++] = e[c]!;
};

/** Counts the pictures: what was looked up once for this one is not looked up again. */
let turn = 0;
/** The numbers that say whether something changed, gathered without making anything new. */
const sum = new Float64Array(96);
let sums = 0;
const add = (n: number | boolean | undefined) => void (sum[sums++] = n === undefined ? -1 : +n);
/** True when they are what they were; otherwise they are kept in `was` for next time. */
function asBefore(x: { was: Float64Array | null }): boolean {
  if (x.was?.length === sums) {
    let i = 0;
    while (i < sums && x.was[i] === sum[i]) i++;
    if (i === sums) return true;
  }
  x.was = sum.slice(0, sums);
  return false;
}
/** What is known of a shape, a paint and a thing is kept on it: looking it up elsewhere, for thousands of them, took a good part of a picture. */
type Shaped = { id: number; was: Float64Array | null; rev: number; turn: number; sure: boolean };
type Painted = { id: number; key: string; was: Float64Array | null; turn: number; shown: number; live: Record<string, { value: never }>; person: boolean; shine: string; plain: boolean }; // prettier-ignore
type WithShape = { _shape?: Shaped };
type WithPaint = { _paint?: Painted };
/** Numbers a shape is made of: they tell the shapes they are in when they change. */
type Told = { _in?: Shaped[] };
const pictures = new WeakMap<THREE.Texture["source"], { id: number; v: number }>();
let ids = 0;

/** Plain numbers of an attribute, however it is packed. */
function numbers(
  a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined,
  size: number,
): Float32Array | null {
  // prettier-ignore
  if (!a) return null;
  if (a.array instanceof Float32Array && a.itemSize === size && !('data' in a)) return a.array;
  const to = new Float32Array(a.count * size);
  for (let i = 0; i < a.count; i++) for (let c = 0; c < size; c++) to[i * size + c] = c < a.itemSize ? a.getComponent(i, c) : 1; // prettier-ignore
  return to;
}
type Versioned = { version?: number; data?: { version: number } } | null | undefined;
/** `sure`: nothing of a shape was touched since it was looked at, so there is nothing to look at. These are the ways to touch one. */
for (const by of [THREE.BufferAttribute.prototype, THREE.InterleavedBuffer.prototype])
  Object.defineProperty(by, 'needsUpdate', {
    configurable: true,
    set(this: { version: number } & Told, yes: boolean) {
      if (yes !== true) return;
      this.version++;
      if (this._in) for (const s of this._in) s.sure = false;
    },
  });
const made = THREE.BufferGeometry.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
for (const how of ['setAttribute', 'deleteAttribute', 'setIndex', 'copy']) {
  const real = made[how]!;
  made[how] = function (this: WithShape, ...a: unknown[]) {
    if (this._shape) this._shape.sure = false;
    return real.apply(this, a);
  };
}
function listen(g: THREE.BufferGeometry, s: Shaped): void {
  for (const a of [g.index, ...Object.values(g.attributes)]) {
    if (!a) continue;
    const from = ((a as THREE.InterleavedBufferAttribute).data ?? a) as Told;
    if (!from._in) from._in = [s];
    else if (!from._in.includes(s)) from._in.push(s);
  }
  s.sure = true;
}
const ver = (x: unknown) => add(x ? ((x as Versioned)!.version ?? (x as Versioned)!.data?.version ?? 0) : -1);
/** 0 a surface, 1 dots, 2 a line, 3 loose lines, 4 a picture that faces you. */
const split = new WeakSet<THREE.BufferGeometry>();
function shape(g: THREE.BufferGeometry, kind: number, parts = false): number {
  // Cut in parts only for somebody with a paint for each: a plain box has six, and is one thing to draw.
  let s = (g as WithShape)._shape;
  if (s !== undefined && !parts && kind === 0 && s.sure) {
    s.turn = turn;
    return s.id;
  }
  if (s?.turn === turn && (!parts || split.has(g))) return s.id;
  if (parts) {
    split.add(g);
    if (s) s.sure = false;
  }
  const p = g.attributes.position;
  if (!p) return 0;
  const a = g.attributes;
  sums = 0;
  ver(p);
  ver(a.normal);
  ver(a.uv);
  ver(a.look ?? a.color);
  ver(g.index); // prettier-ignore
  add(g.index?.count);
  add(p.count);
  add(split.has(g) ? g.groups.length : 0);
  add(kind === 0 ? 0 : g.drawRange.start + g.drawRange.count); // prettier-ignore
  ver(a.rest ?? a.glow ?? a.kind);
  ver(a.pdEdge);
  ver(a.pdCloth4);
  ver(a.pdPaint);
  ver(a.pdMask); // prettier-ignore
  if (!s) (g as WithShape)._shape = s = { id: ++ids, was: null, rev: 0, turn, sure: false };
  s.turn = turn;
  if (kind === 0 && !split.has(g)) listen(g, s);
  if (asBefore(s)) return s.id;
  s.rev++;
  const n = kind ? Math.min(p.count, g.drawRange.start + g.drawRange.count) : p.count;
  const at3 = numbers(p, 3)!;
  host().Shape(
    s.id,
    kind,
    n < p.count ? at3.slice(0, n * 3) : at3,
    numbers(a.normal, 3),
    numbers(a.uv, 2),
    numbers(a.look ?? a.color, a.color?.itemSize ?? 3),
    a.color?.itemSize ?? 3,
    g.index ? Uint32Array.from(g.index.array) : null,
    numbers(a.skinIndex ?? a.bone, 4),
    numbers(a.skinWeight ?? a.boneW, 4),
    numbers(a.rest ?? a.glow ?? a.kind, 3),
  );
  if (a.pdEdge || a.pdCloth4 || a.pdMask) host().Dress(s.id, numbers(a.pdEdge, 4), numbers(a.pdCloth4, 4), numbers(a.pdPaint, 4), numbers(a.pdMask, 1)); // prettier-ignore
  if (kind === 0 && split.has(g)) host().Parts(s.id, JSON.stringify(g.groups.map((q) => [q.start, q.count])));
  return s.id;
}

function picture(t: THREE.Texture): number {
  // Copies of a picture (a longer line, a stripe turned a little) share what is painted on it.
  let p = pictures.get(t.source);
  if (!p) pictures.set(t.source, (p = { id: ++ids, v: -1 }));
  const c = t.image as Canvas | { data: ArrayLike<number>; width: number; height: number } | null;
  if (p.v === t.source.version || !c) return p.id;
  p.v = t.source.version;
  const how = JSON.stringify({ srgb: t.colorSpace === THREE.SRGBColorSpace, wrap: t.wrapS === THREE.RepeatWrapping, sharp: t.magFilter === THREE.NearestFilter, flip: t.flipY, canvas: c instanceof Canvas ? c.id : 0 }); // prettier-ignore
  if (c instanceof Canvas) {
    const text = JSON.stringify(words.slice(told));
    if (words.length > told) host().Pixels(-1, text);
    told = words.length;
    for (; shown < images.length; shown++) host().Pixels(-2 - shown, new Uint8Array(images[shown]!));
    host().Picture(p.id, c.width, c.height, Float64Array.from(c.orders), how);
    c.orders = [];
  } else if (c.data) {
    host().Picture(p.id, c.width, c.height, new Float64Array(0), how);
    host().Pixels(p.id, Uint8Array.from(c.data));
  }
  return p.id;
}
let told = 0;
let shown = 0;

type AnyMat = THREE.MeshToonMaterial & { flatShading?: boolean; size?: number; sizeAttenuation?: boolean; rotation?: number };
let bodyLight = { value: 0 };
/** How a picture is laid on a surface: repeated, moved, turned. */
function laid(t: THREE.Texture | null): number[] {
  if (!t) return [1, 0, 0, 0, 1, 0];
  if (t.matrixAutoUpdate) t.updateMatrix();
  const e = t.matrix.elements;
  return [e[0]!, e[3]!, e[6]!, e[1]!, e[4]!, e[7]!];
}
/** The light a material gives off by itself: `[own glow times the corner's colour, times the corner's glow, corner's colour, plain colour, corner's glow]`. */
function selfLight(glsl: string): number[] {
  const add = /totalEmissiveRadiance \+= (vColor|diffuseColor|vGlow)(?:\.rgb)?(?: \* (\d*\.?\d+))?/.exec(
    glsl,
  );
  const k = add ? Number(add[2] ?? 1) : 0;
  return [/Radiance \*= vColor/.test(glsl) ? 1 : 0, /Radiance \*= vGlow/.test(glsl) ? 1 : 0, add?.[1] === 'vColor' ? k : 0, add?.[1] === 'diffuseColor' ? k : 0, add?.[1] === 'vGlow' ? 1 : 0]; // prettier-ignore
}
function paint(m: AnyMat): number {
  let p = (m as WithPaint)._paint;
  if (p?.turn === turn) return p.shown;
  if (!p) {
    // What a material does beyond the usual is in the numbers it hands its shader.
    const s = {
      uniforms: {} as Record<string, { value: never }>,
      vertexShader: '#include <begin_vertex>',
      fragmentShader: '#include <emissivemap_fragment>',
    };
    try {
      m.onBeforeCompile(s as never, null as never);
    } catch {
      /* a shader nobody here needs */
    }
    const live = s.uniforms;
    const plain = !live.uBendA && !live.uHoles && !live.holes && !live.pdCount && !live.dotN;
    (m as WithPaint)._paint = p = { id: ++ids, key: '', was: null, turn, shown: 0, live, person: /pdEdge|pdCloth4|pdMask|vDot/.test(s.vertexShader), shine: s.fragmentShader, plain }; // prettier-ignore
  }
  p.turn = turn;
  const live = p.live;
  if ('uBodyLight' in live) bodyLight = live.uBodyLight as unknown as { value: number };
  const glow = m.emissive ?? null;
  const own = (m as { uniforms?: unknown }).uniforms;
  const own4 = own as Record<string, { value: THREE.Color }> | undefined;
  // The three painters of their own: the light a fire throws on the ground (1), and a cloud of dye (2). The sting of pepper
  // spray is on the lens (`collect`).
  const art = !own
    ? 0
    : own4!.dark
      ? 2
      : (m as unknown as { fragmentShader: string }).fragmentShader.includes('0.16, 0.012')
        ? 1
        : -1;
  if (art < 0) return 0;
  const map = m.map ? picture(m.map) : 0;
  const shines = m.emissiveMap ? picture(m.emissiveMap) : 0;
  const cloth = live.uPaint?.value ? picture(live.uPaint.value as THREE.Texture) : 0;
  const eyes = 'eyeMotion' in live ? (live.eyeMotion!.value as unknown as THREE.Vector2) : null;
  const on = m.map ?? m.emissiveMap ?? null;
  if (on?.matrixAutoUpdate) on.updateMatrix();
  sums = 0;
  add(m.color?.r);
  add(m.color?.g);
  add(m.color?.b);
  add(m.opacity);
  add(m.transparent); // prettier-ignore
  add(glow?.r);
  add(glow?.g);
  add(glow?.b);
  add(glow ? (m.emissiveIntensity ?? 1) : 0); // prettier-ignore
  add(map);
  add(shines);
  add(cloth);
  add(eyes?.x);
  add(eyes?.y); // prettier-ignore
  add(m.vertexColors);
  add(m.flatShading);
  add(m.side);
  add(m.blending);
  add(m.blendSrc as number);
  add(m.alphaTest); // prettier-ignore
  add(m.depthWrite);
  add(m.depthTest);
  add(m.polygonOffset);
  add(m.polygonOffsetFactor);
  add(m.polygonOffsetUnits);
  add(m.fog);
  add(m.size); // prettier-ignore
  if (on) for (let i = 0; i < 9; i++) add(on.matrix.elements[i]);
  if (art === 2) for (const c of [own4!.dark!.value, own4!.light!.value]) { add(c.r); add(c.g); add(c.b); } // prettier-ignore
  if (asBefore(p)) return (p.shown = p.id);
  const key = JSON.stringify({
    lit: !!glow,
    art,
    dark: art === 2 ? own4!.dark!.value.toArray() : [0, 0, 0],
    light: art === 2 ? own4!.light!.value.toArray() : [0, 0, 0],
    // It only darkens what is there (the patches under feet).
    shade: m.blending === THREE.CustomBlending && m.blendSrc === THREE.ZeroFactor,
    c: m.color ? [m.color.r, m.color.g, m.color.b, m.transparent ? m.opacity : 1] : [1, 1, 1, m.opacity],
    glow: glow ? glow.toArray().map((n) => n * (m.emissiveIntensity ?? 1)) : [0, 0, 0],
    // A light of its own in the colour of each corner: hands, and small models painted corner by corner.
    self: selfLight(p.shine),
    map,
    laid: laid(on),
    // A screen or a lit window: the light it gives off is a picture too.
    shines,
    corners: !!m.vertexColors,
    flat: !!m.flatShading,
    side: m.side,
    see: m.transparent,
    add: m.blending === THREE.AdditiveBlending,
    cut: m.alphaTest,
    deep: m.depthWrite,
    top: !m.depthTest,
    near: m.polygonOffset ? [m.polygonOffsetFactor, m.polygonOffsetUnits] : [0, 0],
    fog: m.fog !== false,
    size: art === 2 ? 1 : (m.size ?? 0),
    body: 'uBodyLight' in live,
    person: p.person,
    cloth,
    eyes: eyes ? eyes.toArray() : null,
  });
  if (key !== p.key) host().Paint(p.id, (p.key = key));
  return (p.shown = p.id);
}

const FLAGS = { shadow: 1, bend: 2, bones: 4, holes: 8, many: 16, tint: 32, marks: 64 };
const _m = new THREE.Matrix4();
const _i = new THREE.Matrix4();
/** A flock of raccoons: every one is a row in a table of bones (raccoonRig.ts). */
const tables = new Map<number, number>();
function flock(o: THREE.Mesh, live: Record<string, { value: never }>, id: number): void {
  const g = o.geometry as THREE.InstancedBufferGeometry;
  if (!g.instanceCount) return;
  const t = live.bones!.value as THREE.DataTexture;
  if (tables.get(id) !== t.version) {
    tables.set(id, t.version);
    const v = (k: string) => (live[k]!.value as THREE.Vector3).toArray();
    const how = { _FurHeadC: v('headC'), _FurHeadK: v('headK'), _FurEyeL: v('eyeL'), _FurEyeR: v('eyeR'), _FurSock: live.sock!.value, _FurBodyY: live.bodyY!.value, _FurTail0: live.tail0!.value }; // prettier-ignore
    host().Fur(
      id,
      JSON.stringify(how),
      t.image.data as unknown as Float32Array,
      t.image.width,
      t.image.height,
    );
  }
  push(11, shape(g, 0), id, o.castShadow ? 1 : 0, g.instanceCount);
  for (let i = 0; i < g.instanceCount; i++) push(g.attributes.iRow!.getX(i));
}
/**
 * Something plain that has stood still for a few pictures is handed over once, and Unity keeps it until it changes or goes.
 * Most of the town is like that, and so is most of the work of a picture.
 */
type Kept = { n: number; id: number; rev: number; paint: number; flags: number; order: number; many: number; at: Float64Array; still: number; turn: number; on: boolean }; // prettier-ignore
/** Something in one piece that Unity keeps: what to look at to know that nothing about it changed. */
type Stood = {
  k: Kept;
  g: THREE.BufferGeometry;
  s: Shaped;
  m: AnyMat;
  p: Painted;
  place: number;
  shadow: boolean;
};
type Standing = THREE.Object3D & { _kept?: Kept[]; _stood?: Stood; _rev?: number };
/** The short way for what `stands` said Unity has. When in doubt, no: `item` then looks at everything. */
function stood(o: THREE.Mesh, q: Stood): boolean {
  const { k, g, s, m, p } = q;
  if (!k.on || k.turn !== turn - 1 || o.geometry !== g || o.material !== m) return false;
  if ((o as Standing)._rev !== q.place || o.castShadow !== q.shadow || o.renderOrder !== k.order)
    return false;
  if (!s.sure || s.rev !== k.rev) return false;
  if (p.turn !== turn) {
    if (!drawn(m)) return false;
    paint(m);
  }
  if (p.shown !== k.paint) return false;
  s.turn = k.turn = turn;
  return true;
}
const drawn = (m: AnyMat): boolean => !(!m || !m.visible || m.colorWrite === false || (m.transparent && m.opacity <= 0.001)); // prettier-ignore
const standing: Kept[] = [];
let keptN = 0;
/** Handing a whole town over at once would hold up a picture. */
let room = 0;
const STILL = 4;
/** True when Unity has it as it is now. Otherwise it goes in the list, `now` saying whether Unity should keep it. */
function stands(
  o: THREE.Mesh,
  part: number,
  id: number,
  paintId: number,
  flags: number,
): 'has' | 'keep' | 'show' {
  const all = ((o as Standing)._kept ??= []);
  const s = (o.geometry as WithShape)._shape!;
  const rev = s.rev;
  const inst = o as unknown as THREE.InstancedMesh;
  const many = flags & FLAGS.many ? inst.count + inst.instanceMatrix.version * 1e5 + (inst.instanceColor?.version ?? 0) * 1e10 : 0; // prettier-ignore
  const e = o.matrixWorld.elements;
  let k = all[part + 1];
  if (!k) all[part + 1] = k = { n: ++keptN, id: 0, rev: 0, paint: 0, flags: 0, order: 0, many: 0, at: new Float64Array(16), still: 0, turn: 0, on: false }; // prettier-ignore
  let same = k.turn === turn - 1 && k.id === id && k.rev === rev && k.paint === paintId && k.flags === flags && k.order === o.renderOrder && k.many === many; // prettier-ignore
  for (let i = 0; same && i < 16; i++) same = k.at[i] === e[i];
  k.turn = turn;
  if (!same) {
    [k.id, k.rev, k.paint, k.flags, k.order, k.many, k.still] = [
      id,
      rev,
      paintId,
      flags,
      o.renderOrder,
      many,
      0,
    ];
    for (let i = 0; i < 16; i++) k.at[i] = e[i]!;
    if (k.on) gone(k);
    return 'show';
  }
  if (k.on) {
    // Next time the short way.
    const p = ((o.material as WithPaint)._paint as Painted | undefined) ?? null;
    const place = (o as Standing)._rev;
    if (
      part < 0 &&
      s.sure &&
      p?.plain &&
      place &&
      !(flags & FLAGS.many) &&
      o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender
    )
      (o as Standing)._stood = {
        k,
        g: o.geometry,
        s,
        m: o.material as AnyMat,
        p,
        place,
        shadow: o.castShadow,
      };
    return 'has';
  }
  if (++k.still < STILL || room <= 0) return 'show';
  room -= flags & FLAGS.many ? inst.count : 1;
  k.on = true;
  standing.push(k);
  push(12, k.n);
  return 'keep';
}
function gone(k: Kept): void {
  k.on = false;
  push(13, k.n);
}
/** What was there in the last picture and is not in this one. */
function leftovers(): void {
  let n = 0;
  for (const k of standing) {
    if (k.on && k.turn !== turn) gone(k);
    if (k.on) standing[n++] = k;
  }
  standing.length = n;
}
function item(o: THREE.Mesh, m: AnyMat, part: number, kind: number): void {
  if (!drawn(m)) return;
  const id = paint(m);
  if (!id) return;
  const live = (m as WithPaint)._paint!.live;
  if (o.geometry.attributes.iRow) return flock(o, live, id);
  const inst = o as unknown as THREE.InstancedMesh;
  const many = !!inst.isInstancedMesh;
  if (many && !inst.count) return;
  const skin = (o as THREE.SkinnedMesh).isSkinnedMesh ? (o as THREE.SkinnedMesh) : null;
  const holes = (live.uHoles ?? live.holes)?.value as unknown as THREE.Vector4[] | undefined;
  const nHoles = holes ? (live.uHoleN ? Number(live.uHoleN.value) : holes.length) : 0;
  const n = Number((live.pdCount ?? live.dotN)?.value ?? 0);
  const marks = n > 0;
  const flags = (o.castShadow ? FLAGS.shadow : 0) | (live.uBendA ? FLAGS.bend : 0) | (skin ? FLAGS.bones : 0) | (nHoles ? FLAGS.holes : 0) | (many ? FLAGS.many : 0) | (many && inst.instanceColor ? FLAGS.tint : 0) | (marks ? FLAGS.marks : 0); // prettier-ignore
  const form = shape(kind === 4 ? (o as unknown as THREE.Sprite).geometry : o.geometry, kind, part >= 0);
  if (!form) return;
  if (kind !== 1 && kind !== 4 && !(flags & ~(FLAGS.shadow | FLAGS.many | FLAGS.tint)) && stands(o, part, form, id, flags) === 'has') return; // prettier-ignore
  push(1, form, id, part, kind, flags, o.renderOrder);
  matrix(o.matrixWorld);
  if (flags & FLAGS.bend) {
    for (const u of [live.uBendA!, live.uBendB!, live.uBendC!]) push(...(u.value as THREE.Vector4).toArray());
    matrix(live.uToHead!.value as THREE.Matrix4);
    matrix(live.uFromHead!.value as THREE.Matrix4);
  }
  if (skin) {
    const b = skin.skeleton;
    push(b.bones.length);
    _i.copy(skin.bindMatrixInverse);
    b.bones.forEach((bone, i) => {
      _m.multiplyMatrices(bone.matrixWorld, b.boneInverses[i]!).multiply(skin.bindMatrix).premultiply(_i);
      matrix(_m);
    });
  }
  if (nHoles) {
    const s = (live.uHoleSize?.value as unknown as THREE.Vector3) ?? { x: 0, y: 0, z: 0 };
    push(nHoles, live.uHoles ? 1 : 2, s.x, s.y, s.z);
    for (let i = 0; i < nHoles; i++) push(...holes![i]!.toArray());
  }
  if (marks) {
    // Blood soaking into cloth (1), or small holes drawn on (2).
    const soak = !!live.pdCount;
    const down = (soak ? live.pdDown : live.dotDown)!.value as THREE.Vector3;
    const size = soak ? null : (live.dotScale!.value as THREE.Vector3);
    push(n, soak ? 1 : 2, down.x, down.y, down.z);
    if (size) push(size.x * BODY_SCALE, size.y * BODY_SCALE, size.z * BODY_SCALE);
    else push(Number(live.pdWidth!.value), 0, 0);
    const spots = (soak ? live.pdCenters : live.dotAt)!.value as unknown as THREE.Vector4[];
    const more = (soak ? live.pdSize : live.dotAge)!.value as unknown as Float32Array;
    for (let i = 0; i < n; i++) push(...spots[i]!.toArray(), more[i]!);
  }
  if (many) {
    push(inst.count);
    for (let i = 0; i < inst.count; i++) {
      inst.getMatrixAt(i, _m);
      matrix(_m.premultiply(o.matrixWorld));
      if (inst.instanceColor) push(...Array.from(inst.instanceColor.array.slice(i * 3, i * 3 + 3)));
    }
  }
}

const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
let skyWas = '';
let skySeen = false;
/** A place without a sky of its own has one plain colour behind it (the pier by day). */
function plainSky(v: WorldViews): void {
  const now = JSON.stringify({
    plain: ((v.scene.background as THREE.Color | null) ?? new THREE.Color(0)).toArray(),
  });
  if (now !== skyWas) host().Sky((skyWas = now));
}
function sky(o: THREE.Mesh): void {
  skySeen = true;
  const u = (o.material as THREE.ShaderMaterial).uniforms;
  const plain = Object.fromEntries(Object.entries(u).filter(([k]) => k !== 'uTime').map(([k, x]) => [k, x.value?.toArray ? x.value.toArray() : x.value])); // prettier-ignore
  const now = JSON.stringify(plain);
  if (now !== skyWas) host().Sky((skyWas = now));
}

/** What the hooks of the browser's drawing ask of it. */
const gl = { getRenderTarget: () => null, getDrawingBufferSize: (to: THREE.Vector2) => to.set(1280, 720) } as unknown as THREE.WebGLRenderer; // prettier-ignore
function collect(v: WorldViews): number {
  turn++;
  room = 600;
  v.scene.onBeforeRender(gl, v.scene, v.camera, null as never, null as never, null as never);
  skySeen = false;
  town.before(v.scene, v.camera, bodyLight.value);
  const theirs = town.leads();
  const fog = v.scene.fog as THREE.FogExp2 | null;
  if (!theirs) push(6, fog?.color.r ?? 0, fog?.color.g ?? 0, fog?.color.b ?? 0, fog?.density ?? 0);
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || town.held(o)) return;
    const c = o.children;
    const q = (o as Standing)._stood;
    if (q !== undefined && stood(o as THREE.Mesh, q)) {
      for (let i = 0; i < c.length; i++) walk(c[i]!);
      return;
    }
    if ((o as THREE.LOD).isLOD) (o as THREE.LOD).update(v.camera);
    if (o.name === 'sky') return sky(o as THREE.Mesh);
    const x = o as THREE.Mesh & { isPoints?: boolean; isLine?: boolean; isLineSegments?: boolean; isSprite?: boolean; isPointLight?: boolean }; // prettier-ignore
    const kind = x.isMesh ? 0 : x.isPoints ? 1 : x.isLineSegments ? 3 : x.isLine ? 2 : x.isSprite ? 4 : -1;
    if (kind >= 0) {
      if (x.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) x.onBeforeRender(gl, v.scene, v.camera, x.geometry, x.material as THREE.Material, null as never); // prettier-ignore
      const sting = (x.material as THREE.ShaderMaterial).uniforms?.uSting;
      if (sting) return void push(10, sting.value);
      if (Array.isArray(x.material)) {
        const all = x.material as unknown as AnyMat[];
        if (x.geometry.groups.length)
          x.geometry.groups.forEach((q, i) => item(x, all[q.materialIndex ?? 0]!, i, kind));
      } else item(x, x.material as AnyMat, -1, kind);
    } else if (x.isPointLight) {
      const l = o as unknown as THREE.PointLight;
      if (l.intensity > 0) push(2, l.matrixWorld.elements[12]!, l.matrixWorld.elements[13]!, l.matrixWorld.elements[14]!, l.color.r, l.color.g, l.color.b, l.intensity, l.distance); // prettier-ignore
    } else if ((o as THREE.SpotLight).isSpotLight) {
      const l = o as THREE.SpotLight;
      const to = _v.setFromMatrixPosition(l.target.matrixWorld).sub(_w.setFromMatrixPosition(l.matrixWorld)).normalize(); // prettier-ignore
      if (l.intensity > 0) push(4, _w.x, _w.y, _w.z, to.x, to.y, to.z, l.color.r, l.color.g, l.color.b, l.intensity, l.distance, l.angle, l.penumbra, l.castShadow ? 1 : 0, l.decay); // prettier-ignore
    } else if ((o as THREE.HemisphereLight).isHemisphereLight) {
      const l = o as THREE.HemisphereLight;
      const k = l.intensity;
      push(3, l.color.r * k, l.color.g * k, l.color.b * k, l.groundColor.r * k, l.groundColor.g * k, l.groundColor.b * k); // prettier-ignore
    } else if ((o as THREE.DirectionalLight).isDirectionalLight) {
      const l = o as THREE.DirectionalLight;
      const to = _v.setFromMatrixPosition(l.target.matrixWorld).sub(_w.setFromMatrixPosition(l.matrixWorld)).normalize(); // prettier-ignore
      push(5, to.x, to.y, to.z, l.color.r, l.color.g, l.color.b, l.intensity, l.castShadow ? 1 : 0); // prettier-ignore
    }
    for (let i = 0; i < c.length; i++) walk(c[i]!);
  };
  walk(v.scene);
  leftovers();
  if (theirs) skyWas = '';
  else {
    if (!skySeen) plainSky(v);
    push(7, bodyLight.value);
  }
  push(0);
  return at;
}

/** Somebody starts a line: `pcm` is the recording, as Unity plays it. */
export function speak(slot: string, text: string, key: string, pcm: Float32Array, hz: number): void {
  mouths.start(slot, () => clock.now, pcm, hz, 0, pcm.length / hz, 1, text, key || undefined);
}
export const mime = (slot: string, text: string, seconds: number): void => void mouths.mime(slot, text, seconds, () => clock.now); // prettier-ignore
export const names = (): string => {
  const all: string[] = [];
  views!.scene.traverseVisible((o) => { if ((o as THREE.Mesh).isMesh) { let p: THREE.Object3D | null = o, s = ''; while (p) { s = `${p.name || p.type}/${s}`; if (p === views!.level.root) return; p = p.parent; } all.push(s); } }); // prettier-ignore
  return all.join('\n');
};

/** What shines in this picture: every lamp, and every material with a strong glow of its own. */
export function shining(v: WorldViews): string {
  const out: string[] = [];
  const eye = new THREE.Vector3().setFromMatrixPosition(v.camera.matrixWorld);
  v.scene.traverseVisible((o) => {
    const l = o as THREE.PointLight;
    const at = _v.setFromMatrixPosition(o.matrixWorld);
    if ((l as unknown as THREE.Light).isLight) out.push(`${o.type} ${o.name} ${at.toArray().map((n) => n.toFixed(1))} ${l.color.getHexString()} x${l.intensity.toFixed(2)} r${l.distance} ${l.castShadow} far ${at.distanceTo(eye).toFixed(0)}`); // prettier-ignore
    const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
    if (m?.emissive && m.emissiveIntensity > 1.5 && m.emissive.getHex()) out.push(`GLOW ${o.name} ${at.toArray().map((n) => n.toFixed(1))} ${m.emissive.getHexString()} x${m.emissiveIntensity} paint ${(m as WithPaint)._paint?.id} ${(m as WithPaint)._paint?.key.slice(0, 160)}`); // prettier-ignore
  });
  return out.join('\n');
}
