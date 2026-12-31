/** The browser's faces at play, for compare.mjs. Whatever is done to them is written down, and Program.cs does the same to the C# ones. */
import { Canvas, Book } from '../../../../packages/unity/bridge/page';
import '../../../../packages/unity/bridge/sums';
import * as THREE from 'three';
import type { ExpressionCue, Face } from '@ci/sim';
import { SEGMENTS } from '../../../../packages/client/src/render/sculpt/anatomy';
import { createSculptBody } from '../../../../packages/client/src/render/sculpt/body';
import type { SculptColors } from '../../../../packages/client/src/render/sculpt/palette';
import { LIP_H, LIP_W, type Speaking } from '../../../../packages/client/src/audio/mouthTrack';
import { readLip, type LipTrack } from '../../../../packages/client/src/audio/lipSync';
import { motion, shape, accents } from '../../../../packages/client/src/render/expressionStyles';
import * as X from '../../../../packages/client/src/render/expression';
import * as A from '../../../../packages/client/src/render/faceActing';
import { drawFace, type FaceStyle } from '../../../../packages/client/src/render/faceDraw';
import { createFaceKit, type FaceKit } from '../../../../packages/client/src/render/faceKit';
import * as B from '../../../../packages/client/src/render/faceBend';
import * as G from '../../../../packages/client/src/render/gaze';
import * as R from '../../../../packages/client/src/render/faceRig';
import { tornFace } from '../../../../packages/client/src/render/faceTorn';
import { litLevel, setRenderTime } from '../../../../packages/client/src/render/timeOfDay';
import { finishFaces, startFaces } from '../../../../packages/unity/bridge/faceMotion';

const g = globalThis as unknown as Record<string, unknown>;
// The faces' own list of words, as empty as the C#'s when it starts.
const book = new Book();
(g.document as { createElement: unknown }).createElement = () => {
  const c = new Canvas();
  c.book = book;
  return c;
};

// ---- what is written down ------------------------------------------------------------------------------
type Op = Record<string, unknown>;
let ops: Op[] = [];
let names: string[] = [];
let sizes: number[] = [];
let words: string[] = [];
let numbers: number[][] = [];
/** The next thing done; what comes out of it is kept after it. */
const did = (op: string, more: Op = {}) => ops.push({ op, ...more });
const keep = (name: string, a: ArrayLike<number>) => {
  names.push(name);
  sizes.push(a.length);
  numbers.push(Array.from(a));
};
const says = (name: string, ...s: (string | undefined | null)[]) => {
  names.push('"' + name);
  sizes.push(s.length);
  words.push(...s.map((x) => x ?? '~'));
};

// ---- dice ----------------------------------------------------------------------------------------------
let seed = 1;
function r(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const span = (a: number, b: number) => a + (b - a) * r();
const whole = (n: number) => Math.floor(r() * n);
const pick = <T>(l: readonly T[]): T => l[whole(l.length)]!;
const chance = (p: number) => r() < p;
/** Pictures come at an even pace, or not at all; now and then the clock jumps or goes back. */
const nextDt = (rough: boolean): number => {
  const k = r();
  if (!rough) return 1 / 60;
  return k < 0.6 ? 1 / 60 : k < 0.8 ? span(0.002, 0.05) : k < 0.9 ? span(0.05, 0.3) : k < 0.93 ? 0 : k < 0.99 ? 1 / 144 : k < 0.995 ? span(0.45, 2) : -span(0.1, 3); // prettier-ignore
};

const FACES: Face[] = ['calm', 'nervous', 'drunk', 'hostile', 'pain', 'out'];
const MOODS = [...A.EXPRESSIONS, ...FACES] as A.Mood[];
const KEYS = Object.keys(A.REST) as (keyof A.Controls)[];
const SOUNDS = ['jaw', 'open', 'wide', 'round', 'shut', 'bite', 'teeth', 'tongue', 'loud'] as const;
const controls = (c: A.Controls) => KEYS.map((k) => c[k]);
const mouth = (m: A.Mouth) => SOUNDS.map((k) => m[k]);
const frame = (a: A.ActorFrame) => [...controls(a), ...mouth(a.lip), a.shake, a.t, a.talk];

// ---- lines --------------------------------------------------------------------------------------------
const tracks: LipTrack[] = [];
function line(): number {
  const n = 40 + whole(260);
  const t = { n, phones: [], beats: [] } as unknown as LipTrack;
  for (const k of SOUNDS) {
    const [a, b, c] = [span(0.03, 0.4), span(0, 6), span(-0.4, 0.4)];
    t[k] = Float32Array.from({ length: n }, (_, i) =>
      Math.max(0, Math.min(1, 0.5 + c + 0.6 * Math.sin(i * a + b))),
    );
  }
  for (let at = span(0, 0.4); at < n / 100; at += span(0.15, 0.9)) t.beats.push({ t: at, k: r() });
  tracks.push(t);
  did('line', { n, sounds: SOUNDS.map((k) => Array.from(t[k])), beats: t.beats.map((b) => [b.t, b.k]) });
  return tracks.length - 1;
}

// ---- pictures -----------------------------------------------------------------------------------------
const drawn = (name: string, c: { orders: number[] }) => {
  keep(name, c.orders);
  c.orders = [];
};
const seen = new Map<unknown, number>();
const idOf = (o: unknown) => {
  if (o == null) return -1;
  if (!seen.has(o)) seen.set(o, seen.size);
  return seen.get(o)!;
};
function paint(m: THREE.Material): void {
  const t = m as THREE.MeshToonMaterial & { flatShading?: boolean };
  const s = { uniforms: {} as Record<string, { value: never }>, vertexShader: '', fragmentShader: '' };
  if (Object.hasOwn(m, 'onBeforeCompile')) m.onBeforeCompile(s as never, null as never);
  const u = s.uniforms;
  const four = (v: THREE.Vector4) => [v.x, v.y, v.z, v.w];
  const eye = u.eyeMotion?.value as THREE.Vector2 | undefined;
  keep('paint', [
    idOf(m), idOf(B.unbent(m)), t.color.r, t.color.g, t.color.b, m.opacity, +m.transparent, +m.depthWrite, +m.polygonOffset,
    m.polygonOffsetFactor, m.polygonOffsetUnits, m.side, +!!t.flatShading, +m.vertexColors, idOf(t.map), +!!t.gradientMap,
    ...(t.emissive ? t.emissive.toArray() : [-1, -1, -1]), +('uBodyLight' in u), ...(eye ? [1, eye.x, eye.y] : [0]),
  ]); // prettier-ignore
  if (u.uBodyLight) keep('body light', [u.uBodyLight.value]);
  if (t.map) keep('picture', [t.map.anisotropy, +t.map.generateMipmaps, +(t.map.minFilter === THREE.LinearFilter), +(t.map.colorSpace === THREE.SRGBColorSpace), t.map.source.version]); // prettier-ignore
  if (u.uBendA)
    keep('bend in the paint', [
      ...four(u.uBendA.value), ...four(u.uBendB!.value), ...four(u.uBendC!.value),
      ...(u.uToHead!.value as THREE.Matrix4).elements, ...(u.uFromHead!.value as THREE.Matrix4).elements,
    ]); // prettier-ignore
  const c = t.map?.image as { orders?: number[] } | undefined;
  if (c?.orders?.length) drawn('drawing', c as { orders: number[] });
}
const paints = (m: THREE.Mesh) => {
  const all = Array.isArray(m.material) ? m.material : [m.material];
  keep('paints on it', [all.length, +Array.isArray(m.material)]);
  all.forEach(paint);
};

// ---- heads --------------------------------------------------------------------------------------------
type Head = { geometry: THREE.BufferGeometry; slots: Float32Array };
const heads: Head[] = [];
const wholeOf: number[] = [];
function head(h: Head, from: number): number {
  const same = heads.findIndex((x) => x.geometry === h.geometry);
  if (same >= 0) return same;
  heads.push(h);
  const id = heads.length - 1;
  wholeOf.push(from < 0 ? id : from);
  const list = (k: string) => Array.from(h.geometry.getAttribute(k)!.array);
  const torn = from < 0 ? null : tornFace(h.geometry, h.slots);
  did('head', { position: list('position'), normal: list('normal'), index: Array.from(h.geometry.index!.array), slots: Array.from(h.slots), torn, whole: wholeOf[id] }); // prettier-ignore
  return id;
}
const LOOKS: SculptColors[] = [
  { skin: 0xf0c8a8, top: 0xb02a2a, bottom: 0x2b3552, hair: 0x14110f },
  { skin: 0x4a2c1c, top: 0xe8e4da, bottom: 0x3a3a3a, hair: 0x9a9a9a, old: true },
  { skin: 0xc98f6b, top: 0x3a6a4a, bottom: 0x7a6a4a, hair: 0x553311, sex: 'f', hairdo: 'long' },
];
/** Each look's head, whole and with more and more shot out of it. */
const shot: number[][] = [];
function makeHeads() {
  if (shot.length) return;
  const HITS = [[0.06, 0.19, 0.12, 0.045], [-0.02, 0.08, 0.15, 0.03], [0.03, 0.12, 0.15, 0.09]]; // prettier-ignore
  for (const look of LOOKS) {
    const pivots = Object.fromEntries(SEGMENTS.map((s) => [s.name, new THREE.Group()]));
    const body = createSculptBody(look, pivots);
    const copy = (): Head => {
      const h = body.faceHead();
      const geometry = h.mesh.geometry;
      if (geometry === h.whole.geometry) return { geometry, slots: h.slots };
      const own = new THREE.BufferGeometry();
      for (const k of ['position', 'normal']) own.setAttribute(k, new THREE.BufferAttribute((geometry.getAttribute(k).array as Float32Array).slice(), 3)); // prettier-ignore
      own.setIndex(Array.from(geometry.index!.array));
      return { geometry: own, slots: h.slots.slice() };
    };
    const first = head(copy(), -1);
    const all = [first];
    HITS.forEach(([x, y, z, radius], i) => {
      body.carve('neck', { x: x!, y: y!, z: z! }, radius!, i + 1);
      all.push(head(copy(), first));
    });
    shot.push(all);
  }
}

// ---- the plays ----------------------------------------------------------------------------------------
const plays: Record<string, () => void> = {};

plays.lists = () => {
  did('lists');
  for (const k of A.EXPRESSIONS) {
    says('expression', k, accents[k]);
    keep('motion', motion[k] as unknown as number[]);
    keep('shape', shape[k] as unknown as number[]);
  }
  keep('lips', [...LIP_W, ...LIP_H]);
  for (const mood of MOODS) {
    did('mood', { mood });
    for (const other of [false, true])
      for (let q = -1; q < 10; q++)
        keep('aim', controls(A.aim(mood, q < 0 ? {} : A.restingFace(q & 7, q > 7), other)));
    keep('blinks', A.BLINKS[mood] ?? [1, 1]);
    says('manner', A.mannerOf(mood));
  }
  for (let q = 0; q < 16; q++)
    for (const old of [false, true]) {
      did('resting', { q, old });
      const c = A.restingFace(q, old);
      keep(
        'resting',
        KEYS.map((k) => c[k] ?? NaN),
      );
    }
  const some = [0, 1, 0xffffff, 0x17100d, ...LOOKS.flatMap((l) => [l.skin, l.hair, l.top])];
  for (let i = 0; i < 300; i++) some.push(whole(0x1000000));
  for (const hex of some) {
    did('colour', { hex });
    const c = new THREE.Color(hex);
    const hsl = c.getHSL({ h: 0, s: 0, l: 0 });
    keep('colour', [c.r, c.g, c.b, hsl.h, hsl.s, hsl.l]);
  }
};

plays.mouths = () => {
  for (let i = 0; i < 6; i++) {
    const n = line();
    for (let k = 0; k < 60; k++) {
      const t = span(-0.2, tracks[n]!.n / 100 + 0.2);
      did('read', { line: n, t });
      keep(
        'mouth read',
        SOUNDS.map((s) => readLip(tracks[n]![s], t)),
      );
    }
  }
  for (const [how, manner] of A.MANNERS.entries())
    for (let i = 0; i < 120; i++) {
      const l = Object.fromEntries(SOUNDS.map((k) => [k, r()])) as A.Mouth;
      const o = A.aim(pick(MOODS), {}, chance(0.5));
      const [k, t] = [chance(0.1) ? 0 : r(), span(0, 60)];
      did('say as', { how, lip: mouth(l), controls: controls(o), k, t });
      A.sayAs(l, o, manner, k, t);
      keep('said', [...mouth(l), ...controls(o)]);
    }
};

const unpin = () => {
  delete A.pin.other;
  delete A.pin.hurt;
  delete A.pin.flinch;
};
/** One face through a few moods. */
function acts(from: number, to: number) {
  const canvas = new Canvas();
  canvas.book = book;
  canvas.width = 480;
  canvas.height = 576;
  did('canvas', { w: 480, h: 576 });
  const pen = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  for (let m = from; m < Math.min(to, MOODS.length); m++)
    for (let go = 0; go < 4; go++) {
      const rough = go > 0;
      const pins = go === 2 ? { other: chance(0.5), hurt: whole(8), flinch: whole(3) } : {};
      unpin();
      Object.assign(A.pin, pins);
      did('pin', pins);
      // (One seed is the one its own dice start at nothing from.)
      const [s, q, old, plain] = [
        m === from && go === 0 ? 1255026433 : whole(1e6) - (chance(0.1) ? 1e6 : 0),
        whole(8),
        chance(0.25),
        chance(0.15),
      ];
      did('actor', { seed: s, q, old, plain });
      const actor = plain ? A.createActor(s) : A.createActor(s, A.restingFace(q, old));
      const style: FaceStyle = { fem: chance(0.4), old, dark: chance(0.4), tooth: chance(0.4), ...(old ? { brow: '#6d5f57', browW: 0.0105 } : {}) }; // prettier-ignore
      const under = pick(FACES);
      // What is on now, and until when.
      let input: A.Input = { mood: under, under };
      let [t, until, step] = [0, span(0.2, 1.2), 0];
      let [speaks, at, talkFrom] = [-1, 0, 0];
      for (let i = 0; i < 190; i++) {
        const dt = go === 3 ? 0.05 : nextDt(rough);
        t += Math.abs(dt);
        if (t > until) {
          step++;
          const mood = step % 3 === 1 ? MOODS[m]! : pick(MOODS);
          input = { mood, under: chance(0.5) ? under : pick(FACES) };
          if (chance(0.7)) input.level = span(0, 1.3);
          if (chance(0.4)) input.look = span(-1, 1);
          if (chance(0.4)) input.lookY = span(-1, 1);
          if (chance(0.15)) input.hurtL = r();
          if (chance(0.15)) input.hurtR = r();
          if (chance(0.06)) input.blind = true;
          if (chance(0.06)) input.shock = true;
          if (chance(0.3)) input.rough = r();
          speaks = chance(0.5) ? line() : -1;
          at = -span(0, 0.3);
          talkFrom = t;
          until = t + span(0.3, chance(0.35) ? 9 : 2.2);
        }
        if (input.level !== undefined && chance(0.05)) input.level = span(0, 1.3);
        input.lips = speaks < 0 ? null : tracks[speaks]!;
        input.at = at + t - talkFrom;
        if (chance(0.02)) {
          const [k, way, x, z] = [span(0.1, 1.3), chance(0.7), span(-1, 1), span(-1, 1)];
          did('flinch', { k, way, x, z });
          if (way) actor.flinch(k, x, z);
          else actor.flinch(k);
        }
        if (chance(0.003)) {
          did('forget');
          actor.forget();
        }
        const { lips: _, ...rest } = input;
        did('act', { dt, input: rest, line: speaks });
        const a = actor.update(dt, input);
        keep('face', frame(a));
        keep('since', [actor.since]);
        if (i % 19 === 7) {
          did('draw', { frame: null, style, rubber: 0.6 });
          drawFace(pen, a, style, 0.6);
          drawn('drawn face', canvas);
        }
      }
    }
  unpin();
  did('pin');
}
for (let i = 0; i < MOODS.length; i += 14) plays[`actor ${i / 14 + 1}`] = () => acts(i, i + 14);

plays.drawing = () => {
  makeHeads();
  const canvas = new Canvas();
  canvas.book = book;
  for (let i = 0; i < 900; i++) {
    if (i % 100 === 0) {
      const k = pick([1, 1.5, 0.5]);
      did('canvas', { w: 320 * k, h: 384 * k, again: i > 0 });
      canvas.width = 320 * k;
      canvas.height = 384 * k;
    }
    const a = { ...A.aim(pick(MOODS), {}, chance(0.5)), lip: {} as A.Mouth, shake: r(), t: span(0, 200), talk: chance(0.5) ? 0 : span(0, 1.2) } as A.ActorFrame; // prettier-ignore
    for (const k of SOUNDS) a.lip[k] = chance(0.5) ? 0 : r();
    // Some controls pushed about, past where any mood takes them too.
    for (const k of KEYS) if (chance(0.25)) a[k] = k === 'pupil' || k === 'st' ? span(0.4, 1.8) : k === 'el' || k === 'er' ? span(-0.1, 1.5) : span(-1.2, 1.4); // prettier-ignore
    const style: FaceStyle = {};
    if (chance(0.5)) style.fem = chance(0.6);
    if (chance(0.5)) style.old = chance(0.6);
    if (chance(0.5)) style.dark = chance(0.6);
    if (chance(0.5)) style.tooth = chance(0.8);
    if (chance(0.3)) style.brow = '#6d5f57';
    if (chance(0.3)) style.browW = 0.0105;
    const wound = chance(0.5) ? shot[whole(3)]![1 + whole(3)]! : -1;
    const blood = chance(0.35) ? undefined : {
      runs: Array.from({ length: whole(4) }, () => ({ x: span(-0.1, 0.1), y: span(0.03, 0.29), age: span(0, 9), dx: span(-1, 1), dy: span(-1, 1), k: r(), r: span(0.01, 0.06) })),
      mouth: chance(0.5) ? 0 : r(),
      torn: wound < 0 ? null : { ...tornFace(heads[wound]!.geometry, heads[wound]!.slots), eyeL: r(), eyeR: r() },
      big: chance(0.5),
    }; // prettier-ignore
    const rubber = r();
    did('draw', {
      frame: frame(a),
      style,
      rubber,
      blood: blood && { ...blood, torn: wound, eyes: blood.torn && [blood.torn.eyeL, blood.torn.eyeR] },
    });
    drawFace(canvas.getContext('2d') as unknown as CanvasRenderingContext2D, a, style, rubber, blood);
    drawn('drawn face', canvas);
  }
};

function cue(from: number): ExpressionCue {
  const beat = (at: number) => {
    const until = at + (chance(0.05) ? 0 : span(0.1, 4));
    return {
      name: pick(A.EXPRESSIONS),
      from: at,
      until,
      ...(chance(0.3) ? { release: until + span(-0.3, 1.2) } : {}),
      ...(chance(0.6) ? { level: 1 + whole(5) } : {}),
      ...(chance(0.6) ? { finish: pick(A.EXPRESSIONS) } : {}),
      ...(chance(0.3) ? { held: true } : {}),
    } as ExpressionCue;
  };
  const c = beat(from);
  if (chance(0.5)) c.previous = beat(from - span(0.1, 2));
  return c;
}
/** Keeps what an expression is, if there is one. */
const performance = (p: X.Performance | undefined) => {
  says('expression now', p?.name, p?.gesture, p?.key);
  if (p) keep('expression numbers', [p.strength, p.turn, p.pulse, p.phase, p.rapid, p.twitch, p.pitch, p.yaw, p.roll, p.full, +!!p.held, ...p.values]); // prettier-ignore
};
plays.expressions = () => {
  const canvas = new Canvas();
  canvas.book = book;
  canvas.width = 320;
  canvas.height = 384;
  did('canvas', { w: 320, h: 384 });
  const neck = new THREE.Object3D();
  did('look', { cue: null, t: 1 });
  performance(X.performanceAt(undefined, 1));
  for (let i = 0; i < 700; i++) {
    const c = cue(span(0, 20));
    if (i < A.EXPRESSIONS.length) c.name = A.EXPRESSIONS[i]!;
    // Names nobody knows.
    if (chance(0.02)) c.name = 'nobody' as never;
    if (chance(0.02) && c.previous) c.previous.name = 'nobody' as never;
    if (chance(0.02)) c.finish = 'nobody' as never;
    for (let k = 0; k < 8; k++) {
      const t = c.from + span(-0.1, 1.2) * Math.max(0.3, c.until - c.from);
      const face = chance(0.4) ? pick(FACES) : undefined;
      did('look', { cue: c, t, face });
      const p = X.performanceAt(c, t, face);
      performance(p);
      did('nod');
      neck.rotation.set(0.1, 0.2, 0.3);
      X.act(neck, p);
      keep('neck', [...neck.rotation.toArray().slice(0, 3), ...neck.quaternion.toArray()] as number[]);
      if (!p || k % 2) continue;
      const [opening, eyes, dark, old] = [
        whole(20),
        pick([0, 1, -1, 2, 3] as const),
        chance(0.5),
        chance(0.5),
      ];
      did('draw expression', { opening, eyes, dark, old });
      X.drawPerformance(
        canvas.getContext('2d') as unknown as CanvasRenderingContext2D,
        p,
        opening,
        eyes,
        dark,
        old,
      );
      drawn('drawn expression', canvas);
    }
  }
};

plays.kits = () => {
  makeHeads();
  for (let n = 0; n < 26; n++) {
    const which = n % 3;
    const opts = { skin: chance(0.7) ? LOOKS[which]!.skin : whole(0xffffff), quirk: whole(4), fem: chance(0.4), old: chance(0.3), living: chance(0.5) }; // prettier-ignore
    const on = [new THREE.Mesh(), new THREE.Mesh()];
    let [now, body] = [shot[which]![0]!, 0];
    on[0]!.geometry = heads[now]!.geometry;
    const first = shot[which]![0]!;
    did('kit', { ...opts, head: now });
    const kit: FaceKit = createFaceKit(
      () => ({ mesh: on[body]!, slots: heads[now]!.slots, whole: heads[first]! }),
      opts.skin, opts.quirk, opts.fem, opts.old, opts.living,
    ); // prettier-ignore
    const show = (say = true) => {
      if (say) did('kit seen');
      const m = kit.meshes[0]!;
      keep('kit', [
        on.indexOf(m.parent as THREE.Mesh),
        idOf(m.geometry),
        +m.castShadow,
        +m.receiveShadow,
        kit.meshes.length,
      ]);
      paints(m);
      const t = kit.torn();
      keep('torn', t ? [t.mouth, t.eyeL, t.eyeR, ...t.shapes.flat()] : []);
    };
    const skin = () => {
      const p = kit.meshes[0]!.geometry;
      for (const k of ['position', 'uv', 'normal']) keep('wrapped ' + k, p.getAttribute(k)?.array ?? []);
    };
    show(false);
    skin();
    let c = cue(0);
    let t = 0;
    for (let i = 0; i < 110; i++) {
      const k = r();
      if (k < 0.75) {
        const face = chance(0.05) ? undefined : pick(FACES);
        const [amount, motion] = [chance(0.4) ? 0 : whole(20) - 1, pick([0, 0, 1, -1, 2, 3] as const)];
        t += span(0, 0.2);
        if (t > c.until) c = cue(t);
        const p = chance(0.4) ? X.performanceAt(c, t) : undefined;
        did('wear', { face, amount, motion, cue: p ? c : null, t });
        kit.set(face, amount, motion, p);
        // The same again: nothing happens.
        if (chance(0.3)) {
          did('wear', { face, amount, motion, cue: p ? c : null, t });
          kit.set(face, amount, motion, p);
        }
      } else if (k < 0.8) {
        const hex = chance(0.5) ? opts.skin : pick(LOOKS).skin;
        did('skin', { hex });
        kit.setSkin(hex);
      } else if (k < 0.84) {
        const yes = chance(0.5);
        did('old', { yes });
        kit.setOld(yes);
      } else if (k < 0.88) {
        const yes = chance(0.5);
        did('fem', { yes });
        kit.setFem(yes);
      } else if (k < 0.91) {
        did('no more expression');
        kit.disposePerformance();
      } else {
        if (chance(0.2)) body = 1 - body;
        now = pick(shot[which]!);
        on[body]!.geometry = heads[now]!.geometry;
        did('carved', { body, head: now });
        kit.sync();
        show(false);
        skin();
        continue;
      }
      show();
    }
  }
};

// ---- things that hang together ---------------------------------------------------------------------------
type Thing = { it: THREE.Object3D; mesh: boolean };
let things: Thing[] = [];
let stuff: THREE.Material[] = [];
const place = (o: THREE.Object3D) => {
  o.position.set(span(-0.3, 0.3), span(-0.3, 0.5), span(-0.3, 0.3));
  o.rotation.set(span(-1, 1), span(-1, 1), span(-1, 1));
  o.scale.setScalar(span(0.7, 1.4));
  return [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray()];
};
function thing(kind: string, on: number, mats: number[], many: boolean, stiff: unknown): number {
  const m = many ? mats.map((i) => stuff[i]!) : stuff[mats[0]!]!;
  const o =
    kind === 'group' ? new THREE.Group()
    : kind === 'lines' ? new THREE.LineSegments(new THREE.BufferGeometry(), m)
    : kind === 'line' ? new THREE.Line(new THREE.BufferGeometry(), m)
    : kind === 'points' ? new THREE.Points(new THREE.BufferGeometry(), m)
    : new THREE.Mesh(new THREE.BufferGeometry(), m); // prettier-ignore
  if (stiff !== undefined) o.userData.stiff = stiff;
  things.push({ it: o, mesh: kind === 'mesh' });
  if (on >= 0) things[on]!.it.add(o);
  did('thing', { kind, on, mats, many, stiff, at: place(o) });
  return things.length - 1;
}
function material(): number {
  const kind = pick(['toon', 'toon', 'basic', 'lambert'] as const);
  const o = { color: whole(0x1000000), flatShading: chance(0.3), transparent: chance(0.3), opacity: r(), side: whole(3) as THREE.Side, vertexColors: chance(0.3) }; // prettier-ignore
  const { flatShading, ...plain } = o;
  const m = kind === 'toon' ? new THREE.MeshToonMaterial(plain) : kind === 'basic' ? new THREE.MeshBasicMaterial(plain) : new THREE.MeshLambertMaterial(plain); // prettier-ignore
  if (kind !== 'basic') (m as THREE.MeshLambertMaterial).flatShading = flatShading;
  stuff.push(m);
  did('material', { kind, ...o });
  return stuff.length - 1;
}
const someBend = (): B.Bend => ({
  jaw: span(0, 0.06), st: span(0.75, 1.3), sq: span(-0.2, 1.4), brow: r(), wob: span(0, 0.004), t: span(-50, 400), puffL: span(-0.3, 1),
  puffR: span(-0.3, 1), pucker: r(), lean: span(-0.15, 0.15), sway: span(-0.15, 0.15), flap: span(-0.05, 0.05),
}); // prettier-ignore
const bendList = (b: B.Bend) => [
  b.jaw,
  b.st,
  b.sq,
  b.brow,
  b.wob,
  b.t,
  b.puffL,
  b.puffR,
  b.pucker,
  b.lean,
  b.sway,
  b.flap,
];
const allPaints = () => {
  did('all paints');
  for (const x of things) if (!(x.it as THREE.Group).isGroup) paints(x.it as THREE.Mesh);
  keep('ever bent', [B.bentMade()]);
};

plays.bends = () => {
  for (let i = 0; i < 1500; i++) {
    const b = someBend();
    const p = new THREE.Vector3(span(-0.2, 0.2), span(-0.15, 0.4), span(-0.2, 0.25));
    did('bend point', { b: bendList(b), p: p.toArray() });
    keep('bent point', B.bendPoint(b, p).toArray());
  }
  for (let n = 0; n < 8; n++) {
    [things, stuff] = [[], []];
    did('nothing there');
    const mats = Array.from({ length: 5 }, material);
    const root = thing('group', -1, [], false, undefined);
    const necks = [0, 1].map(() => thing('group', root, [], false, undefined));
    const skulls = necks.map((k) => thing('mesh', k, [pick(mats)], false, undefined));
    did('bends');
    const bends = [B.createBend(), B.createBend()];
    const some = () => {
      const kind = pick(['mesh', 'mesh', 'mesh', 'mesh', 'group', 'lines', 'line', 'points']);
      const many = chance(0.3);
      const parents = things.map((_, i) => i).filter((i) => i > 0 && things[i]!.it.parent);
      return thing(kind, pick(parents), many ? [pick(mats), pick(mats), ...(chance(0.3) ? [pick(mats)] : [])] : [pick(mats)], many, chance(0.1) ? chance(0.5) : undefined); // prettier-ignore
    };
    for (let i = 0; i < 6; i++) some();
    for (let i = 0; i < 130; i++) {
      const [k, w] = [r(), whole(2)];
      if (k < 0.1) some();
      else if (k < 0.18) {
        const o = whole(things.length);
        if (o < 5) continue;
        did('off', { o });
        things[o]!.it.removeFromParent();
      } else if (k < 0.24) {
        const [o, on] = [whole(things.length), pick(necks)];
        if (o < 5) continue;
        did('onto', { o, on });
        things[on]!.it.add(things[o]!.it);
      } else if (k < 0.32) {
        // Somebody else gives it another material.
        const o = whole(things.length);
        const m = things[o]!.it as THREE.Mesh;
        if (!things[o]!.mesh) continue;
        const many = chance(0.3);
        const now = many ? [pick(mats), pick(mats)] : [pick(mats)];
        did('repaint', { o, mats: now, many });
        m.material = many ? now.map((x) => stuff[x]!) : stuff[now[0]!]!;
      } else if (k < 0.4) {
        const o = whole(things.length);
        did('move', { o, at: place(things[o]!.it) });
      } else if (k < 0.75) {
        const refit = chance(0.4);
        did('dress', { w, neck: necks[w], head: skulls[w], refit });
        if (refit) bends[w]!.dress(things[necks[w]!]!.it, things[skulls[w]!]!.it, true);
        else bends[w]!.dress(things[necks[w]!]!.it, things[skulls[w]!]!.it);
        keep('worn', [bends[w]!.worn()]);
        allPaints();
      } else if (k < 0.95) {
        const b = someBend();
        did('set bend', { w, b: bendList(b) });
        bends[w]!.set(b);
        allPaints();
      } else {
        did('undress', { w });
        bends[w]!.undress();
        keep('worn', [bends[w]!.worn()]);
        allPaints();
      }
    }
  }
};

// ---- eyes ---------------------------------------------------------------------------------------------
const LINES = [
  "He's got my wallet, officer, and she's laughing about it.", 'They were like that when I got here.', 'Ask THIS GUY, not me!', 'No.',
  'You two, over there. That woman saw it, and that man, and these two.', "She'd never. HE'D never. The officers know him.", '',
  "I have been standing here for an hour and nobody, nobody has asked me what I think about any of this, them, or him.", 'the sheer hershey they\u2019re \u017Fhe \u212Aid',
]; // prettier-ignore
const looks = (l: G.Look | null) => {
  keep('looks', l ? [1, l.x, l.z, l.y ?? NaN, l.head, +!!l.now] : [0]);
  says('looks at', l?.who);
};
plays.gaze = () => {
  for (const text of LINES) {
    did('names', { text });
    const all = G.namesIn(text);
    keep(
      'names at',
      all.map((n) => n.at),
    );
    says('names', ...all.map((n) => n.who));
  }
  for (let n = 0; n < 45; n++) {
    did('attention');
    const it = G.createAttention();
    let all = new Map<string, G.Person>();
    const keys = ['s0', 's1', 'c:4', 'c:9', 'o0', 'o1', 'f1', 'm', 'c:'].filter(
      (k, i) => i < 1 || chance(0.65),
    );
    const size = pick([3, 6, 14, 30]);
    const fresh = (k: string): G.Person => ({
      x: span(-size, size), z: span(-size, size), y: span(1.2, 1.8), side: k[0] === 'o' ? 'officer' : k[0] === 's' ? 'suspect' : 'other',
      ...(chance(0.8) ? { sex: pick(['m', 'f'] as const) } : {}), ...(chance(0.08) ? { out: true } : {}),
      ...(chance(0.15) ? { armed: true } : {}), ...(k[0] === 'o' && chance(0.8) ? { aim: span(-4, 4) } : {}),
    }); // prettier-ignore
    for (const k of keys) all.set(k, fresh(k));
    let t = span(0, 5);
    let far = span(0.2, 6);
    let kind = '';
    const event = (): Record<string, unknown> => {
      const type = (kind =
        kind === 'shot' && chance(0.6)
          ? 'shot'
          : pick(['speak', 'speak', 'speak', 'ask', 'cmd', 'yell', 'cutOff', 'shot', 'hordeShot', 'door']));
      const e: Record<string, unknown> = { type, t: t - span(0, 0.2) };
      if (chance(0.6)) e.dur = span(0.4, 6);
      if (type === 'shot') e.from = { x: span(-20, 20), z: span(-20, 20) };
      if (type === 'hordeShot') e.id = pick(['4', '9', '77']);
      if (type === 'yell') Object.assign(e, { man: whole(2) }, chance(0.6) ? { words: pick(LINES) } : {});
      if (type === 'speak' || type === 'cutOff') Object.assign(e, { who: pick(['officer', 'driver', 'driver', 'civilian', 'civilian', 'medic', 'radio']) }); // prettier-ignore
      if (type === 'speak' || type === 'ask' || type === 'cmd') e.text = pick(LINES);
      if (chance(0.5)) e.oi = whole(2);
      if (chance(0.5)) e.si = whole(2);
      if (chance(0.8)) e.civ = pick(['4', '9']);
      return e;
    };
    for (let i = 0; i < 330; i++) {
      t += chance(0.01) ? -span(0.2, 6) : chance(0.02) ? span(2, 9) : span(0.01, 0.25);
      if (t > far) {
        const e = event();
        did('happens', { event: e });
        it.note(e as never);
        says('speaker', G.speakerKey(e as never));
        far =
          t + (e.type === 'shot' && chance(0.7) ? span(0.2, 1.3) : chance(0.3) ? span(0, 0.5) : span(0.5, 7));
      }
      if (i % 3 === 0) {
        all = new Map(all);
        for (const [k, p] of all) all.set(k, { ...p, x: p.x + span(-0.2, 0.2), z: p.z + span(-0.2, 0.2) });
        if (chance(0.03)) all.delete(pick(keys));
        if (chance(0.15)) {
          const k = pick(keys);
          all.set(k, fresh(k));
        }
        did('see', { all: [...all] });
        it.see(all);
      }
      if (chance(0.004)) {
        did('clear');
        it.clear();
      }
      for (const k of keys) {
        const s = k.length * 7 + n * 13 + (k.charCodeAt(1) || 5) * (chance(0.02) ? -1 : 1);
        const m = r();
        if (m < 0.1) {
          did('hears', { k, t, s });
          looks(it.hears(k, t, s));
        } else if (m < 0.25) {
          did('passing', { k, t, s });
          looks(it.passing(k, t, s));
        } else {
          const near = all.get(pick(keys));
          const given = m < 0.7 ? undefined : m < 0.74 ? null : near && chance(0.8) ? { x: near.x + span(-0.3, 0.3), z: near.z + span(-0.3, 0.3) } : { x: span(-9, 9), z: span(-9, 9) }; // prettier-ignore
          const attends = chance(0.6);
          did('looks', { k, t, s, given, unsaid: given === undefined, attends });
          looks(it.look(k, t, s, given, attends));
        }
      }
    }
  }
};

// ---- the whole face, on somebody ---------------------------------------------------------------------------
plays.slosh = () => {
  for (let n = 0; n < 30; n++) {
    did('slosh');
    const s = R.createSlosh();
    const at = new THREE.Vector3(span(-9, 9), 1.5, span(-9, 9));
    const v = new THREE.Vector3();
    for (let i = 0; i < 150; i++) {
      const dt = nextDt(n % 2 > 0);
      v.add(new THREE.Vector3(span(-0.5, 0.5), span(-0.5, 0.5), span(-0.5, 0.5)));
      at.addScaledVector(v, dt);
      if (chance(0.01)) at.x += 3;
      if (chance(0.02)) {
        const k = [span(-2, 2), span(-2, 2), span(-2, 2)] as const;
        did('knock', { k });
        s.knock(...k);
      }
      if (chance(0.01)) {
        did('settle');
        s.reset();
      }
      const bounce = chance(0.5) ? 1 : r();
      did('drag', { dt, at: at.toArray(), bounce });
      if (bounce === 1) s.step(dt, at.x, at.y, at.z);
      else s.step(dt, at.x, at.y, at.z, bounce);
      keep('slosh', s.off.toArray());
    }
  }
};

type One = { root: number; neck: number; skull: number; look: number; hole: number; kit: FaceKit; rig: R.FaceRig; at: THREE.Vector3; cue: ExpressionCue | null; speaks: number; since: number; face: Face; gone: boolean }; // prettier-ignore
const HOURS = ['day', 'dusk', 'night'] as const;
const PIC = new THREE.PerspectiveCamera();
function crowd(driven: boolean, count: number, pictures: number, rough: boolean) {
  makeHeads();
  [things, stuff] = [[], []];
  did('nothing there');
  if (driven) startFaces(() => all.map((o, i) => (i === 1 ? null : { root: things[o.root]!.it })));
  did('driven', { driven });
  const mats = Array.from({ length: 5 }, material);
  const lines = Array.from({ length: 6 }, line);
  const all: One[] = [];
  const born = (i: number) => {
    const look = i % 3;
    const c = LOOKS[look]!;
    const root = thing('group', -1, [], false, undefined);
    const spine = thing('group', root, [], false, undefined);
    const neck = thing('group', spine, [], false, undefined);
    const skull = thing('mesh', neck, [pick(mats)], false, undefined);
    if (i % 2) {
      for (const o of [spine, skull]) {
        did('move', { o, at: [0, 0, 0, 0, 0, 0, 1, 1, 1, 1] });
        const s = things[o]!.it;
        s.position.set(0, 0, 0);
        s.quaternion.identity();
        s.scale.setScalar(1);
      }
    }
    // A hat, glasses, a badge that doesn't bend.
    const hat = thing('mesh', neck, [pick(mats), pick(mats)], true, undefined);
    thing('mesh', hat, [pick(mats)], false, undefined);
    thing('mesh', neck, [pick(mats)], false, true);
    const [quirk, seed, fem, old] = [whole(8), whole(500), c.sex === 'f', !!c.old];
    did('somebody', { root, neck, skull, look: shot[look]![0], skin: c.skin, quirk, seed, fem, old });
    const mesh = things[skull]!.it as THREE.Mesh;
    const o = { root, neck, skull, look, hole: 0, at: new THREE.Vector3(), cue: null, speaks: -1, since: 0, face: 'calm', gone: false } as unknown as One; // prettier-ignore
    mesh.geometry = heads[shot[look]![0]!]!.geometry;
    o.kit = createFaceKit(() => ({ mesh, slots: heads[shot[look]![o.hole]!]!.slots, whole: heads[shot[look]![0]!]! }), c.skin, quirk & 3, fem, old, true); // prettier-ignore
    o.rig = R.createFaceRig({
      seed, quirk, neck: things[neck]!.it, root: things[root]!.it, head: () => mesh, mesh: o.kit.meshes[0]!, ...(i === 4 ? {} : { torn: o.kit.torn }),
    }); // prettier-ignore
    if (i !== 5) {
      did('dress as', { i, skin: c.skin, fem, old });
      o.rig.dressAs(c.skin, fem, old);
    }
    if (chance(0.5)) {
      did('rig dress', { i });
      o.rig.dress();
    }
    o.at.set(i % 2 ? span(-3, 3) : span(-14, 14), 0, i % 2 ? span(-4, -1) : span(-45, 9));
    all.push(o);
    return o;
  };
  for (let i = 0; i < count; i++) born(i);
  let t = 3;
  const scene = new THREE.Group();
  for (let n = 0; n < pictures; n++) {
    t += nextDt(rough);
    if (n % 40 === 0) {
      setRenderTime(pick(HOURS));
      did('hour', { lit: litLevel() });
    }
    PIC.position.set(span(-0.2, 0.2), 1.5, span(-0.2, 0.2));
    PIC.rotation.set(0, Math.floor(n / 50) % 2 ? 2.6 : span(-0.1, 0.1), 0);
    did('camera', { at: PIC.position.toArray(), turn: PIC.quaternion.toArray(), seed: 7, t });
    R.lookFrom(PIC, 7, t);
    all.forEach((o, i) => {
      // A picture with nobody in it.
      if (n === 9) return;
      if (o.gone) {
        if (chance(0.95)) return;
        o.gone = false;
      }
      // The pose of this picture: the neck starts afresh every time.
      const root = things[o.root]!.it, neck = things[o.neck]!.it; // prettier-ignore
      const falls = i % 4 === 3 && n % 120 > 70;
      root.position
        .copy(o.at)
        .add(
          new THREE.Vector3(Math.sin(t * 2 + i) * 0.5, falls ? -0.9 : Math.abs(Math.sin(t * 7)) * 0.05, 0),
        );
      // Now and then flat on their back, with nowhere for the blood to run.
      const flat = falls && n % 240 > 120;
      root.rotation.set(flat ? -Math.PI / 2 : falls ? -1.4 : 0, flat ? 0 : Math.sin(t * 0.7 + i) * 2, 0);
      root.scale.setScalar(0.908);
      neck.position.set(0, 1.45, 0);
      neck.scale.setScalar(1);
      if (flat) neck.rotation.set(0, 0, 0);
      else neck.rotation.set(0.1 * Math.sin(t), 0.05, 0);
      did('pose', { root: o.root, neck: o.neck, at: [...root.position.toArray(), ...root.quaternion.toArray(), ...root.scale.toArray()], to: [...neck.position.toArray(), ...neck.quaternion.toArray(), ...neck.scale.toArray()] }); // prettier-ignore
      const k = flat && n % 240 === 192 ? 0 : r();
      if (k < 0.01) {
        // Half of them where the last one went in.
        const by = chance(0.5) ? o.rig.hurts().at(-1) : undefined;
        const [x, y, z, hole] = by
          ? [by.x + span(-0.02, 0.02), by.y, by.z, span(0.008, 0.06)]
          : [
              span(-0.12, 0.12),
              flat ? 0.15 : span(-0.02, 0.3),
              flat || chance(0.8) ? span(0.02, 0.2) : span(-0.2, 0),
              span(0.008, 0.06),
            ];
        did('wound', { i, x, y, z, t, hole });
        o.rig.wound(x, y, z, t, hole);
        if (o.hole < 3) o.hole++;
        did('hole', { i, head: shot[o.look]![o.hole] });
        (things[o.skull]!.it as THREE.Mesh).geometry = heads[shot[o.look]![o.hole]!]!.geometry;
        o.kit.sync();
      } else if (k < 0.02) {
        const [much, x, z] = [span(0.1, 2), chance(0.3) ? 0 : span(-1, 1), span(-1, 1)];
        did('hit', { i, much, x, z });
        if (x) o.rig.flinch(much, x, z);
        else o.rig.flinch(much);
      } else if (k < 0.023) {
        did('cough', { i, t });
        o.rig.cough(t);
      } else if (k < 0.026) {
        did('heal', { i });
        o.rig.heal();
        o.hole = 0;
        did('hole', { i, head: shot[o.look]![0] });
        (things[o.skull]!.it as THREE.Mesh).geometry = heads[shot[o.look]![0]!]!.geometry;
        o.kit.sync();
      } else if (k < 0.028) {
        did('release', { i });
        o.rig.release();
        o.rig.dress();
        o.gone = chance(0.8);
        if (o.gone) return;
      } else if (k < 0.031) {
        const [fem, old] = [chance(0.5), chance(0.5)];
        did('dress as', { i, skin: LOOKS[o.look]!.skin, fem, old });
        o.rig.dressAs(LOOKS[o.look]!.skin, fem, old);
      } else if (k < 0.035) {
        did('rig dress', { i, refit: true });
        o.rig.dress(true);
      }
      if (chance(0.02)) o.face = pick(FACES);
      if (o.cue ? t > o.cue.until || t < o.cue.from - 1 : chance(0.02)) o.cue = chance(0.7) ? cue(t) : null;
      if (chance(0.02)) [o.speaks, o.since] = [chance(0.6) ? pick(lines) : -1, t + 0.1];
      const speaking: Speaking | undefined = o.speaks >= 0 ? { track: tracks[o.speaks]!, at: t - o.since, rough: r() } : chance(0.05) ? { track: null, at: 0, rough: r() } : undefined; // prettier-ignore
      const gaze = chance(0.1) ? null : i % 3 === 0 ? { x: PIC.position.x + 0.2, z: PIC.position.z } : { x: span(-5, 5), z: span(-5, 5), ...(chance(0.5) ? { y: 1.6 } : {}) }; // prettier-ignore
      const input: R.FaceInput = {
        ...(chance(0.95) ? { face: o.face } : {}), ...(chance(0.5) ? { eyes: pick([0, 1, -1, 2, 3] as const) } : {}), ...(speaking ? { speaking } : {}),
        ...(chance(0.1) ? { opening: r() } : {}), ...(falls ? { neck: false } : {}), ...(i === 2 && n % 90 > 80 ? { shock: true } : {}),
        ...(i === 5 && n % 90 > 60 ? { blind: true } : {}), ...(chance(0.8) ? { gaze } : {}),
      }; // prettier-ignore
      const p = o.cue ? X.performanceAt(o.cue, t) : undefined;
      if (p) input.performance = p;
      did('rig step', { i, t, input: { ...input, performance: undefined, speaking: speaking && { at: speaking.at, rough: speaking.rough, line: speaking.track ? o.speaks : -1 } }, cue: p ? o.cue : null }); // prettier-ignore
      o.rig.step(t, input);
      // Gone before the picture was finished.
      if (chance(0.002)) {
        did('release', { i });
        o.rig.release();
        o.rig.dress();
        o.gone = true;
      }
    });
    did('finish', { people: all.map((o, i) => (i === 1 ? -1 : o.root)) });
    if (driven) finishFaces();
    // As the renderer does, before the next picture looks at where anybody's head was.
    for (const x of things) if (!x.it.parent) scene.add(x.it);
    scene.updateMatrixWorld();
    all.forEach((o, i) => {
      did('seen', { i });
      const neck = things[o.neck]!.it;
      keep('neck on a person', [
        ...neck.rotation.toArray().slice(0, 3),
        ...neck.quaternion.toArray(),
      ] as number[]);
      keep('face on a person', o.rig.frame ? frame(o.rig.frame) : []);
      keep('bend of a person', bendList(o.rig.shown));
      keep(
        'holes in a person',
        o.rig.hurts().flatMap((h) => [h.x, h.y, h.z, h.t, h.k, h.r]),
      );
      keep('a spot on a person', o.rig.bent(new THREE.Vector3(0.05, 0.1, 0.15)).toArray());
      paints(o.kit.meshes[0]!);
    });
    did('crowd');
    keep('faces drawn', [R.facesDrawn()]);
    if (n % 25 === 0) allPaints();
  }
  all.forEach((o, i) => {
    did('release', { i });
    o.rig.release();
    o.rig.dress();
  });
  allPaints();
  R.faceMotion.current = undefined;
  did('driven', { driven: false });
}
plays['crowd, even'] = () => {
  for (let i = 0; i < 60; i++) {
    const [d, front] = [pick([1, 2, 2.01, 4.9, 5, 9, 10, 15, 20, 39, 40, 90]), chance(0.5)];
    did('draw every', { d, front });
    keep('draw every', [R.drawEvery(d, front)]);
    const p = new THREE.Vector3(span(-12, 12), 1, span(-12, 12));
    did('viewer near', { p: p.toArray() });
    keep('viewer near', [+R.viewerNear(p)]);
  }
  crowd(false, 5, 500, false);
};
plays['crowd, rough'] = () => crowd(false, 12, 420, true);
plays['crowd, driven'] = () => crowd(true, 7, 420, false);
plays['crowd, driven rough'] = () => crowd(true, 6, 300, true);

g.plays = () => Object.keys(plays).join('|');
g.play = (name: string) => {
  [ops, names, sizes, words, numbers] = [[], [], [], [], []];
  seed = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7);
  seen.clear();
  plays[name]!();
  did('words');
  says('words of the pictures', ...book.list);
};
g.ops = () => ops.length;
g.done = (from: number, to: number) => JSON.stringify(ops.slice(from, to));
g.names = () => JSON.stringify(names);
g.sizes = () => Float64Array.from(sizes);
g.words = () => JSON.stringify(words);
g.numbers = () => {
  const all = new Float64Array(numbers.reduce((n, a) => n + a.length, 0));
  let at = 0;
  for (const a of numbers) {
    all.set(a, at);
    at += a.length;
  }
  numbers = [];
  return all;
};
