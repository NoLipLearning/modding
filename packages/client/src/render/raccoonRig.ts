import * as THREE from 'three';
import { grownInUnity } from './animalHost';
import { toonGradient } from './style';
import { CARRIED, layOut, skinEnds, under, type Floor } from './animalFloor';
import { CARRIER, FP, flopReader, flopSpec, type FlopPart, type FlopPose, type FlopRest } from './flop';
import { B, KIND, TAIL_L, TAIL_N, joints, raccoonGeometry, type Joints, type Look } from './raccoonMesh';

/** What one raccoon is doing with its body: every number is a joint or a mood. */
const CH = [
  'y', 'z', 'pitch', 'roll', 'yaw', 'arch', 'bendY', 'chest', 'neck', 'headX', 'headY', 'headZ',
  'jaw', 'ear', 'earOut', 'lid', 'tailX', 'tailCurl', 'tailY', 'mood',
] as const; // prettier-ignore
type Ch = (typeof CH)[number];
/** Paws: where each is under the animal, how it is turned, how far the toes bend. */
export type Pose = Record<Ch, number> & { p: number[][] };
type Ctx = { t: number; ph: number; run: number; speed: number; seed: number; j: Joints };
type Move = (c: Ctx) => Pose;

const { sin, cos, PI, max, min, abs, exp } = Math;
const sm = THREE.MathUtils.smoothstep;
const mixN = THREE.MathUtils.lerp;
const L = B.leg;
const stand = (j: Joints): Pose => ({
  ...(Object.fromEntries(CH.map((k) => [k, 0])) as Record<Ch, number>),
  arch: 0.22, neck: 0.16, headX: -0.08, tailX: -0.42, tailCurl: 0.13,
  p: [0, 1, 2, 3].map((l) => [...j.at[L + l * 4 + 2]!, 0, 0]),
}); // prettier-ignore

const rnd = (n: number) => {
  const x = sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
};
/** Looks here, rests, looks there: eased at both ends, never a pendulum. */
const glance = (t: number, s: number, every = 1.7, over = 0.5) => {
  const k = t / every + s * 0.37;
  const n = Math.floor(k);
  const u = min(1, ((k - n) * every) / over);
  const e = u * u * u * (u * (u * 6 - 15) + 10);
  return mixN(rnd(n + s * 9.1), rnd(n + 1 + s * 9.1), e) * 2 - 1;
};
const blink = (t: number, s: number) => {
  const k = (t + s * 1.37) % (2.7 + (s % 3) * 0.7);
  return k < 0.2 ? sin((k / 0.2) * PI) ** 2 : 0;
};
const alive = (o: Pose, c: Ctx, look = 1): Pose => {
  o.headY += glance(c.t, c.seed) * 0.42 * look;
  o.headZ += glance(c.t, c.seed + 5, 2.3, 0.7) * 0.16 * look;
  o.bendY += glance(c.t, c.seed) * 0.08 * look;
  o.lid = max(o.lid, blink(c.t, c.seed));
  o.y += 0.0025 * sin(c.t * 3.4 + c.seed);
  o.tailY += 0.16 * sin(c.t * 1.5 + c.seed);
  return o;
};
const sitUp = (o: Pose, j: Joints) => {
  Object.assign(o, { pitch: -1.02, y: -0.052 * j.look.leg - 0.004, z: -0.035, arch: 0.42, chest: 0.14, neck: 0.42, headX: 0.62, tailX: 0.92, tailCurl: 0.08 }); // prettier-ignore
  for (const l of [2, 3]) {
    const f = j.at[L + l * 4 + 2]!;
    o.p[l] = [f[0] * 1.22, f[1], f[2] + 0.075, 0, 0];
  }
};
const cross = (o: Pose) => Object.assign(o, { mood: 1, ear: -0.75, earOut: 0.42, lid: 0.3 });

export const MOVES = {
  sniff: (c) => {
    const o = stand(c.j);
    const down = 0.5 + 0.5 * glance(c.t, c.seed + 2, 2.1, 0.8);
    o.neck += 0.34 * down;
    o.headX += 0.22 * down + 0.018 * sin(c.t * 11) * down;
    o.y -= 0.006 * down;
    o.arch += 0.12 * down;
    return alive(o, c);
  },
  /** Walk and run are one movement: legs, back and head change over together as it speeds up. */
  go: (c) => alive(gait(c), c, 0.35 * (1 - c.run)),
  charge: (c) => {
    const o = gait(c);
    cross(o);
    o.jaw = 0.22 + 0.06 * sin(c.ph * PI * 2);
    return o;
  },
  /** Up on its behind with its paws held in: please. */
  beg: (c) => {
    const o = stand(c.j);
    sitUp(o, c.j);
    const sway = sin(c.t * 1.9 + c.seed);
    o.roll = 0.045 * sway;
    o.headZ = -0.06 * sway;
    o.y += 0.004 * sin(c.t * 3.8 + 2 * c.seed);
    for (const l of [0, 1]) {
      const d = l ? 1 : -1;
      const pat = sin(c.t * 3.8 + l * 0.9);
      o.p[l] = [
        d * 0.036,
        c.j.at[B.chest]![1] + 0.092 + 0.009 * pat,
        0.078 + 0.006 * pat,
        0.55 + 0.12 * pat,
        0.35,
      ];
    }
    return alive(o, c, 0.7);
  },
  /** Up on its behind with both paws in the air, swaying: praise be. Only the menu's film asks for it. */
  praise: (c) => {
    const o = stand(c.j);
    sitUp(o, c.j);
    const sway = sin(c.t * 3.1 + (c.seed % 3) * 0.12);
    const pump = 0.5 + 0.5 * sin(c.t * 6.2 + (c.seed % 5) * 0.2);
    o.roll = 0.12 * sway;
    o.headX -= 0.3;
    o.jaw = 0.1 + 0.1 * pump;
    for (const l of [0, 1])
      o.p[l] = [
        (l ? 1 : -1) * 0.085 - 0.05 * sway,
        c.j.at[B.chest]![1] + 0.33 + 0.03 * pump,
        0.075,
        -1.3,
        0.2,
      ];
    return alive(o, c, 0.25);
  },
  /** Chest and chin on the ground, behind in the air. */
  bow: (c) => {
    const o = stand(c.j);
    Object.assign(o, { y: -0.035, pitch: 0.42, arch: -0.05, neck: 0.12, headX: 0.12, lid: 0.8, tailX: 0.1, tailCurl: 0.1 }); // prettier-ignore
    for (const l of [0, 1]) o.p[l]![2]! += 0.09;
    o.tailY += 0.2 * sin(c.t * 5 + c.seed);
    return alive(o, c, 0.1);
  },
  eat: (c) => {
    const o = stand(c.j);
    sitUp(o, c.j);
    // A few quick bites, a look round, a few more.
    const chew = sm(glance(c.t, c.seed + 3, 1.5, 0.4), -0.5, 0.1);
    const bite = sin(c.t * 13) * chew;
    o.headX += 0.12 + 0.02 * bite;
    o.jaw = (0.07 + 0.07 * bite) * chew;
    for (const l of [0, 1])
      o.p[l] = [(l ? 1 : -1) * 0.03, c.j.headC[1] + 0.035 + 0.003 * bite, 0.098, -0.5, 0.5];
    return alive(o, c, 0.6 * (1 - chew * 0.7));
  },
  /** The turn: low at the front, back up, ears flat, a slow sway with its eyes on you. */
  threat: (c) => {
    const o = stand(c.j);
    const g = 0.5 + 0.5 * sin(c.t * 2.4 + c.seed);
    const sway = sin(c.t * 1.7 + c.seed);
    Object.assign(o, { y: 0.004, pitch: 0.1, arch: 0.62 + 0.08 * g, chest: 0.05, neck: 0.24, headX: -0.16 - 0.06 * g, roll: 0.035 * sway, headY: -0.1 * sway, bendY: 0.06 * sway, jaw: 0.16 + 0.2 * g, tailX: 0.25, tailCurl: 0.16, tailY: 0.3 * sin(c.t * 2.4) }); // prettier-ignore
    cross(o);
    for (let l = 0; l < 4; l++) o.p[l]![0]! *= 1.14;
    return o;
  },
  crouch: (c) => {
    const o = stand(c.j);
    const w = sin(c.t * 13);
    Object.assign(o, { y: -0.028, z: -0.04, pitch: 0.06, arch: 0.35, neck: 0.05, headX: -0.14, yaw: w * 0.04, bendY: -w * 0.05, tailX: -0.15, tailY: w * 0.2 }); // prettier-ignore
    return cross(o);
  },
  leap: (c) => {
    const o = stand(c.j);
    const k = sm(c.t, 0, 0.16);
    const grab = sm(c.t, 0.18, 0.55);
    Object.assign(o, { y: 0.015, pitch: -0.42 * k + 0.4 * grab, arch: -0.28 * k + 0.55 * grab, neck: -0.1, headX: 0.24 * k - 0.2 * grab, jaw: 0.35 * k, tailX: -0.1, tailCurl: -0.04 }); // prettier-ignore
    cross(o);
    for (const l of [0, 1]) {
      const d = l ? 1 : -1;
      const w = c.j.at[L + l * 4 + 2]!;
      o.p[l] = [w[0] + d * 0.022 * k, w[1] + 0.12 * k, w[2] + 0.12 * k, -0.7 * k, -0.2 * k];
      const f = c.j.at[L + (l + 2) * 4 + 2]!;
      o.p[l + 2] = [
        f[0],
        f[1] + 0.015 * k + 0.045 * grab,
        f[2] - 0.09 * k + 0.17 * grab,
        0.9 * k - 0.9 * grab,
        0.2,
      ];
    }
    return o;
  },
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;

/** Steps a second, and the share of a step a foot is down, from a walk to a flat run. */
const beat = (run: number, speed: number) => mixN(1.55, 3.1, run) * min(1.9, max(1, speed / 2.4));
const down = (run: number) => mixN(0.64, 0.36, run);
/**
 * A raccoon walks both feet of one side nearly together (a "pace"), back arched, head low. Running, it
 * bounds: hind feet, then front, with the back folding and opening. A foot on the ground moves exactly as
 * fast as the ground, and leaves and meets it at that speed, so nothing skates and nothing kicks.
 */
function gait({ ph, run, speed, seed, j }: Ctx): Pose {
  const o = stand(j);
  const c = ph * PI * 2;
  const duty = down(run);
  const reach = (speed * duty) / (2 * beat(run, speed));
  const off = [mixN(0.14, 0.46, run), mixN(0.64, 0.6, run), 0, mixN(0.5, 0.13, run)];
  for (let l = 0; l < 4; l++) {
    const k = (((ph + 1 - off[l]!) % 1) + 1) % 1;
    const p = o.p[l]!;
    const back = l < 2 ? 0 : 0.03;
    if (k < duty) p[2]! += back + reach * (1 - (2 * k) / duty);
    else {
      const u = (k - duty) / (1 - duty);
      const m = (-2 * reach * (1 - duty)) / duty;
      const u2 = u * u, u3 = u2 * u; // prettier-ignore
      p[2]! +=
        back -
        reach * (2 * u3 - 3 * u2 + 1) +
        m * (u3 - 2 * u2 + u) +
        reach * (3 * u2 - 2 * u3) +
        m * (u3 - u2);
      p[1]! += 16 * u2 * (1 - u) * (1 - u) * mixN(0.03, 0.055, run);
    }
    // The heel peels off first and the toes come up before it lands.
    const w = (from: number, len: number) => {
      const u = (((k - from) % 1) + 1) % 1;
      return u < len ? sin((u / len) * PI) ** 2 : 0;
    };
    const peel = mixN(0.13, 0.17, run);
    p[3] =
      mixN(0.75, 0.6, run) * w(duty - peel, mixN(0.56, 0.62, run)) - mixN(0.3, 0.12, run) * w(0.66, 0.34);
    p[4] = -mixN(0.4, 0.25, run) * w(duty - peel, mixN(0.42, 0.5, run));
  }
  const W = 1 - run;
  o.y = W * 0.006 * cos(c * 2 + 0.6) + run * (0.012 + 0.024 * sin(c - 1.9));
  o.roll = W * 0.07 * sin(c + 0.4);
  o.yaw = W * 0.06 * cos(c + 0.4);
  o.bendY = W * 0.1 * cos(c - 0.2);
  o.pitch = run * 0.12 * sin(c - 0.6);
  o.arch = mixN(0.34, 0.2 + 0.34 * cos(c - 0.4), run);
  o.neck = mixN(0.3 + 0.03 * cos(c * 2), 0.06 - 0.1 * sin(c - 0.6), run);
  o.headX = mixN(-0.04, -0.07 - 0.06 * sin(c - 0.9), run);
  o.headZ = -0.05 * W * sin(c + 0.4);
  o.headY = -0.06 * W * cos(c - 0.2);
  o.tailX = mixN(-0.42, -0.02 + 0.16 * sin(c - 1.2), run);
  o.tailCurl = mixN(0.12, 0.03 + 0.07 * sin(c - 2), run);
  o.tailY = W * 0.22 * sin(c + seed * 0);
  o.ear = -0.3 * run;
  return o;
}

/** Three legs do the work of four: the bad one is held up and the body dips over the gap where it was. */
function favour(o: Pose, hurt: number, j: Joints, ph: number): void {
  for (let l = 0; l < 4; l++) {
    if (!(hurt & (1 << l))) continue;
    const f = j.at[L + l * 4 + 2]!;
    const dip = 0.5 + 0.5 * sin(ph * PI * 2 + l);
    o.p[l] = [f[0] * 0.8, f[1] + 0.05 + 0.012 * dip, f[2] + (l < 2 ? 0.02 : 0.05), 0.5, 0.3];
    o.roll += (l % 2 ? -1 : 1) * 0.07 * dip;
    o.y -= 0.01 + 0.012 * dip;
    if (l < 2) o.pitch += 0.09 * dip;
  }
}

/** A value on a spring. `z` under 1 swings past and settles. */
type Sp = { x: number; v: number };
const pull = (s: Sp, to: number, w: number, z: number, dt: number, push = 0) => {
  s.v += (w * w * (to - s.x) - 2 * z * w * s.v + push) * dt;
  s.x += s.v * dt;
};
const flat = (o: Pose) => [...CH.map((k) => o[k]), ...o.p.flat()];
/** How fast what is left of the last move fades, by part: feet soonest, then the body, the head last. */
const FADE = [...CH.map((k) => (k.startsWith('head') || k === 'neck' ? 8 : k === 'mood' ? 7 : 9.5)), ...Array(20).fill(12)] as number[]; // prettier-ignore

/**
 * Keeps one animal moving. A new move never cuts or cross-fades: the body carries on from exactly where
 * it is, at the speed it is going, and the difference dies away. Tail, ears, head and belly are loose on
 * top and arrive late.
 */
export class Mover {
  private name: MoveName | '' = '';
  private began = 0;
  private t = 0;
  private ph = 0;
  private speed: Sp = { x: 0, v: 0 };
  private off: Sp[] = FADE.map(() => ({ x: 0, v: 0 }));
  private last: number[] = [];
  private rate: number[] = [];
  private tail = Array.from(
    { length: TAIL_N },
    () =>
      [
        { x: 0, v: 0 },
        { x: 0, v: 0 },
      ] as [Sp, Sp],
  );
  private ears: [Sp, Sp] = [
    { x: 0, v: 0 },
    { x: 0, v: 0 },
  ];
  private belly: Sp = { x: 0, v: 0 };
  private vy = 0;
  gone = 0;
  /** How soon the legs believe a change of speed. */
  quick = 4;
  /** Legs it can't stand on (bit 0: left front, then right front, left hind, right hind). */
  hurt = 0;
  pose: Pose;
  loose = { tail: [] as [number, number][], ears: [0, 0], belly: 0 };
  constructor(
    private j: Joints,
    private seed: number,
  ) {
    this.pose = stand(j);
  }
  /** `air`: how high its feet are off the ground, for what is loose to feel. */
  step(dt: number, move: MoveName, speed: number, air = 0, hz = 120): void {
    const n = max(1, Math.round(dt * hz));
    for (let i = 0; i < n; i++) this.tick(dt / n, move, speed, air);
  }
  private at(move: MoveName, t: number, ph: number): number[] {
    const run = sm(this.speed.x, 0.55, 1.7);
    const o = MOVES[move]({ t: t - (move === 'leap' ? this.began : 0), ph, run, speed: this.speed.x, seed: this.seed, j: this.j }); // prettier-ignore
    if (this.hurt && move !== 'beg' && move !== 'eat') favour(o, this.hurt, this.j, ph);
    return flat(o);
  }
  private air = 0;
  private tick(dt: number, move: MoveName, speed: number, air: number): void {
    const f0 = beat(sm(this.speed.x, 0.55, 1.7), this.speed.x);
    if (move !== this.name) {
      const first = this.name === '';
      this.name = move;
      this.began = this.t;
      if (!first) {
        const a = this.at(move, this.t, this.ph);
        const b = this.at(move, this.t + dt, this.ph + f0 * dt);
        this.off.forEach((s, i) => {
          s.x = this.last[i]! - a[i]!;
          s.v = this.rate[i]! - (b[i]! - a[i]!) / dt;
        });
      }
    }
    pull(this.speed, speed, this.quick, 1, dt);
    this.t += dt;
    this.ph += f0 * dt;
    this.gone += this.speed.x * dt;
    const to = this.at(move, this.t, this.ph);
    const out = to.map((v, i) => {
      const s = this.off[i]!;
      const w = FADE[i]!;
      const e = exp(-w * dt);
      const q = s.v + w * s.x;
      s.x = (s.x + q * dt) * e;
      s.v = (s.v - q * w * dt) * e;
      return v + s.x;
    });
    const was = this.last.length ? this.last : out;
    this.rate = out.map((v, i) => (v - was[i]!) / dt);
    this.last = out;
    const o = this.pose;
    CH.forEach((k, i) => (o[k] = out[i]!));
    o.p = [0, 1, 2, 3].map((l) => out.slice(CH.length + l * 5, CH.length + l * 5 + 5));
    // What is loose.
    const up = (o.y - was[0]!) / dt + (air - this.air) / dt;
    const push = max(-60, min(60, (up - this.vy) / dt));
    this.air = air;
    this.vy = up;
    const base = [o.pitch + o.tailX, o.yaw + o.tailY * 0.45];
    let px = base[0]!, py = base[1]!; // prettier-ignore
    this.loose.tail = this.tail.map(([a, b], i) => {
      const w = 19 - i * 1.7;
      pull(a, px + (i ? o.tailCurl : 0), w, 0.62, dt, push * 0.35 * (i + 1) * 0.4);
      pull(b, py + (i ? o.tailY * 0.3 : 0), w, 0.62, dt);
      const r: [number, number] = [a.x - (i ? px : o.pitch), b.x - (i ? py : o.yaw)];
      px = a.x;
      py = b.x;
      return r;
    });
    const turn = this.rate[CH.indexOf('headY')]!;
    const nod = this.rate[CH.indexOf('headX')]! + this.rate[CH.indexOf('neck')]!;
    this.ears.forEach((s, i) => pull(s, -0.05 * nod + (i ? 0.03 : -0.03) * turn, 30, 0.42, dt, -push * 0.5));
    this.loose.ears = this.ears.map((s) => max(-0.6, min(0.6, s.x)));
    pull(this.belly, 0, 24, 0.32, dt, -push * 0.55);
    this.loose.belly = max(-0.09, min(0.09, this.belly.x));
  }
}

/** Three texels a bone, one for its mood (angry, how many wounds, what is missing, mouth open), then its wounds. */
const MOOD = B.count * 3;
export const WOUNDS = 5;
const COLS = MOOD + 1 + WOUNDS;
/** Read the same world transforms as the raccoon shader without copying them. */
export const flockTables = new WeakMap<THREE.Object3D, { data: Float32Array; width: number; mood: number }>();
/** A hole: where on the animal at rest, how far the blood spreads, and when it was made. */
export type Wound = { p: THREE.Vector3; r: number; at: number };
export type Drawn = {
  root: THREE.Matrix4;
  who: Mover;
  /** Its own row of the table, kept while it is about. */
  row?: number;
  /** 0 close by, 1 across the yard, 2 far off: how fine a skin it wears. */
  tier?: number;
  /** Where it has been hit, and what time it is now (blood takes a moment to spread). */
  wounds?: readonly Wound[];
  now?: number;
  /** Nobody is moving it: the points of its falling body (`flop.ts`), in its own lengths. */
  flop?: Float64Array;
  /** The ground round it, in its own lengths (it lies on a hill the way the hill goes). */
  floor?: Floor;
  /** Only knocked over. */
  awake?: boolean;
  noTail?: boolean;
  /** Blown apart, this many seconds ago. */
  burst?: number;
  seed?: number;
  /** Nothing about it has changed since it was last drawn. */
  still?: boolean;
};

const HEAD = /* glsl */ `
attribute vec4 bone; attribute vec4 boneW; attribute float kind; attribute float iRow;
uniform highp sampler2D bones;
varying vec3 vRest; varying vec3 vRestN; varying float vKind; varying vec4 vMood; varying float vRow;
mat4 boneAt(float b){ int x=int(b+.5)*3; int y=int(iRow+.5);
  vec4 a=texelFetch(bones,ivec2(x,y),0),c=texelFetch(bones,ivec2(x+1,y),0),d=texelFetch(bones,ivec2(x+2,y),0);
  return mat4(a.x,c.x,d.x,0., a.y,c.y,d.y,0., a.z,c.z,d.z,0., a.w,c.w,d.w,1.); }
`;
const SKIN = `mat4 bm = boneAt(bone.x)*boneW.x+boneAt(bone.y)*boneW.y+boneAt(bone.z)*boneW.z+boneAt(bone.w)*boneW.w;`;
/** Missing parts shrink to a point, which draws nothing: 1 the tail, 2 the body. */
const GONE = `int k0=int(kind+.5); if((k0==2&&(vMood.z==1.||vMood.z==3.))||(k0==0&&vMood.z>1.5)) transformed=vec3(0.,-9.,0.);`;
const patchVertex = (v: string, deep = false) =>
  v
    .replace('#include <common>', `#include <common>\n${HEAD}`)
    .replace('#include <beginnormal_vertex>', deep ? 'vec3 objectNormal=normal;' : `${SKIN} vec3 objectNormal=normalize(mat3(bm)*normal);`)
    .replace(
      '#include <begin_vertex>',
      `${deep ? SKIN : ''} vRest=position; vRestN=normal; vKind=kind; vRow=iRow; vMood=texelFetch(bones,ivec2(${MOOD},int(iRow+.5)),0); vec3 transformed=(bm*vec4(position,1.)).xyz; ${GONE}`,
    ); // prettier-ignore

/** Flat colours with clean edges, worked out from where a point sits on the animal at rest. */
const PAINT = /* glsl */ `
varying vec3 vRest; varying vec3 vRestN; varying float vKind; varying vec4 vMood; varying float vRow;
uniform highp sampler2D bones; uniform vec3 headC; uniform vec4 headK; uniform vec3 eyeL; uniform vec3 eyeR; uniform float tail0; uniform float sock; uniform float bodyY;
float el(vec2 p,vec2 c,vec2 r,float a){ p-=c; float s=sin(a),q=cos(a); p=vec2(q*p.x+s*p.y,-s*p.x+q*p.y)/r; return length(p); }
float in1(float d){ float w=max(fwidth(d),.02); return smoothstep(1.+w,1.-w,d); }
float over(float a){ float w=max(fwidth(a),.0006); return smoothstep(-w,w,a); }
float wet(vec3 p,vec3 c,float r){ float d=length(p-c)/r; d+=.16*sin(p.x*95.+p.y*70.)*sin(p.z*88.+p.y*50.); return in1(d); }
vec3 paint(out float glow);
/** The animal, then the blood. */
vec3 painted(out float glow){
  vec3 c=paint(glow); int k=int(vKind+.5); vec3 red=vec3(.33,.012,.016), deep=vec3(.1,.004,.006);
  if(k!=4) for(int i=0;i<${WOUNDS};i++){ if(float(i)+.5>vMood.y) break; vec4 h=texelFetch(bones,ivec2(${MOOD + 1}+i,int(vRow+.5)),0);
    float a=wet(vRest,h.xyz,h.w); c=mix(c,red,a); glow*=1.-a; c=mix(c,deep,in1(length(vRest-h.xyz)/min(.02,h.w*.42))); }
  if(k==4&&(vMood.y>.5||vMood.z>1.5)) glow*=.4;
  if(vMood.z>1.5){ if(k==1){ vec3 p=(vRest-headC)/headK.x; float a=wet(p,vec3(0.,-.045,-.1),.085); c=mix(c,red,a); glow*=1.-a; }
    if(k==2) c=mix(c,red,wet(vRest,vec3(0.,bodyY+.05,tail0+.02),.085));
    if(k==3) c=mix(c,red,over((vRest.y-.036)*.05)); }
  return c;
}
vec3 paint(out float glow){
  glow=0.; int k=int(vKind+.5);
  vec3 grey=vec3(.265,.232,.2), back=vec3(.15,.128,.112), pale=vec3(.78,.72,.61), mask=vec3(.03,.026,.025);
  if(k==0){ float ax=abs(vRest.x); float yy=vRest.y-bodyY; vec3 c=mix(grey,back,in1(length(vec2(ax/.088,(yy-.115)/.075))));
    c=mix(c,pale*.86,in1(length(vec2(ax/.078,(yy+.105)/.085)))*step(vKind,.3));
    c=mix(c,pale*.86,in1(length(vec2(vRest.x/.056,(vRest.y-headC.y+.085)/.075)))*step(headC.z-.09,vRest.z)*step(0.,vRestN.z));
    return mix(c,mask*1.7,over(sock-vRest.y)*over((vKind-.2)*.05)); }
  if(k==3) return mask*1.7;
  if(k==1){ vec3 p=(vRest-headC)/headK.x; float ax=abs(p.x); vec2 q=vec2(ax,p.y); float m=vMood.x; float front=over(p.z+.004);
    vec3 c=mix(grey,back,over((p.y-.05)*.6)*over(.03-p.z));
    c=mix(c,pale,in1(el(q,vec2(.05,.041-.004*m),vec2(.053,.0155),-.3+.42*m))*front);
    c=mix(c,pale,in1(el(q,vec2(.05,-.052),vec2(.077,.034),.12))*over(p.z+.02));
    c=mix(c,pale,in1(length(vec2(ax/.036,(p.y+.032)/.034)))*over(p.z-.05));
    c=mix(c,mask,in1(el(q,vec2(.057,-.003),vec2(.049,.0285),-.3+.72*m))*front*over(max(ax-.021,.074-p.z)));
    c=mix(c,back*.62,in1(length(vec2(ax/.0115,(p.y-.034)/.05)))*front*over(p.y+.0145));
    float my=-.047+.02*smoothstep(.004,.044,ax); float line=smoothstep(.0021,.0011,abs(p.y-my))*step(ax,.036)*step(.03,p.z);
    line=max(line,smoothstep(.0016,.0008,ax)*step(my,p.y)*step(p.y,-.026)*step(.07,p.z));
    c=mix(c,mask,line*(1.-vMood.w)*.85);
    float gum=over((-vRestN.y-.62)*.05)*in1(length(vec2(ax/.027,(p.z-.07)/.05)))*step(p.y,-.034);
    return mix(c,vec3(.045,.024,.024),gum*vMood.w); }
  if(k==8) return mix(pale,vec3(.42,.1,.11),over((vRestN.y-.35)*.05)*vMood.w);
  if(k==7){ float rim=over((vRest.y-headC.y)/headK.x-.095); return mix(mix(back,vec3(.33,.2,.175),over((vRestN.z-.35)*.05)),pale,rim); }
  if(k==2){ float z=(tail0-vRest.z)/.056; float r=over((abs(fract(z*.62+.08)-.5)-.24)*.06); vec3 c=mix(mask*1.6,grey*1.15,r); return mix(c,mask*1.6,over((z-5.75)*.05)); }
  if(k==5) return vec3(.9,.86,.74);
  if(k==6){ vec3 p=(vRest-headC)/headK.x; glow=.35*in1(length(vec2(p.x/.0055,(p.y+.011)/.0026))); return vec3(.014,.012,.013); }
  vec3 e=vRest.x<0.?eyeL:eyeR; vec2 r=(vRest.xy-e.xy)/headK.y;
  glow=in1(length((r-vec2(-.3,.36))/.25))+.35*in1(length((r-vec2(.28,-.34))/.12)); return vec3(.011,.008,.007);
}
`;

/** How fine the skin is, close by, across the yard and far off. */
export const FINE = [1.3, 2, 3.2] as const;
const FLAT: Floor = () => 0;
type Skins = readonly THREE.BufferGeometry[];

/** What its falling body is made of. */
const restOf = (j: Joints): FlopRest => {
  const leg = (l: number, k: number) => j.at[L + l * 4 + k]!;
  const four = (k: number) => [0, 1, 2, 3].map((l) => leg(l, k));
  const s = j.look.head;
  const tail = (d: number) => [0, j.at[B.tail]![1], j.at[B.tail]![2] - d * TAIL_N * TAIL_L] as const;
  return {
    top: four(0), knee: four(1), paw: four(2), neck: j.at[B.neck]!,
    skull: j.headC, skullR: 0.082 * s, nose: [0, j.headC[1] - 0.012 * s, j.headC[2] + 0.1 * s],
    tail: [tail(0), tail(1 / 3), tail(2 / 3), tail(1)],
    chest: j.at[B.chest]!, hips: j.at[B.hips]!, thick: 0.1 * j.look.belly, pawR: 0.026, tailR: 0.04,
  }; // prettier-ignore
};

export function createRaccoonFlock(
  scene: THREE.Object3D,
  look: Look,
  cap = 160,
  fine: readonly number[] = FINE,
) {
  const j = joints(look);
  const grown = new Map([...new Set(fine)].map((f) => [f, grownInUnity(j, f) ?? raccoonGeometry(j, f)]));
  const skins: Skins = fine.map((f) => grown.get(f)!);
  const data = new Float32Array(COLS * cap * 4);
  const tex = new THREE.DataTexture(data, COLS, cap, THREE.RGBAFormat, THREE.FloatType);
  const uni = {
    bones: { value: tex },
    headC: { value: new THREE.Vector3(...j.headC) },
    headK: { value: new THREE.Vector4(look.head, 0.0142 * look.head * look.eye, 0, 0) },
    eyeL: { value: new THREE.Vector3(...j.at[B.eyeL]!) },
    eyeR: { value: new THREE.Vector3(...j.at[B.eyeR]!) },
    sock: { value: 0.07 },
    bodyY: { value: j.at[B.spine]![1] - 0.025 },
    tail0: { value: j.at[B.tail]![2] },
  };
  const mat = new THREE.MeshToonMaterial({ gradientMap: toonGradient() });
  mat.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, uni);
    p.vertexShader = patchVertex(p.vertexShader);
    p.fragmentShader = p.fragmentShader
      .replace('#include <common>', `#include <common>\n${PAINT}`)
      .replace('#include <color_fragment>', 'float glow; vec3 col=painted(glow); diffuseColor.rgb=col;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vec3(glow);');
  };
  mat.customProgramCacheKey = () => 'raccoon';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  depth.onBeforeCompile = (p) => {
    Object.assign(p.uniforms, uni);
    p.vertexShader = patchVertex(p.vertexShader, true);
  };
  const meshes = skins.map((skin) => {
    const g = new THREE.InstancedBufferGeometry();
    const rows = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
    rows.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('iRow', rows);
    wear(g, skin);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, mat);
    mesh.customDepthMaterial = depth;
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = 'raccoons';
    flockTables.set(mesh, { data, width: COLS, mood: MOOD });
    scene.add(mesh);
    return { mesh, g, rows };
  });

  const out = Array.from({ length: B.count }, () => new THREE.Matrix4());
  const ends = skinEnds(skins.at(-1)!, 'bone', 'boneW', B.count);
  const m = new THREE.Matrix4(), r = new THREE.Matrix4(), w = new THREE.Matrix4(), b1 = new THREE.Matrix4(); // prettier-ignore
  const e = new THREE.Euler();
  const sc = new THREE.Vector3();
  const at = j.at.map((v) => new THREE.Vector3(...v));
  const vec = () => new THREE.Vector3();
  /** Turns bone `i` about its own joint, in the frame its parent has already been carried to. */
  const joint = (
    parent: THREE.Matrix4 | null,
    i: number,
    x: number,
    y: number,
    z: number,
    sx = 1,
    sy = sx,
    sz = sx,
  ) => {
    const p = at[i]!;
    m.makeRotationFromEuler(e.set(x, y, z, 'YXZ')).scale(sc.set(sx, sy, sz));
    m.setPosition(p.x, p.y, p.z);
    out[i]!.copy(m.multiply(r.makeTranslation(-p.x, -p.y, -p.z)));
    if (parent) out[i]!.premultiply(parent);
    return out[i]!;
  };
  const bx = vec(), bp = vec(), bd = vec(); // prettier-ignore
  const basis = (to: THREE.Matrix4, d: THREE.Vector3, pole: THREE.Vector3, k = 1) => {
    bx.crossVectors(d, pole).normalize();
    bp.crossVectors(bx, d).normalize();
    return to.makeBasis(bd.copy(d).multiplyScalar(k), bp, bx);
  };
  /** What never changes about each leg: its bones' lengths and which way they point at rest. */
  const legs = [0, 1, 2, 3].map((l) => {
    const i = B.leg + l * 4;
    const [A, E, W] = [at[i]!, at[i + 1]!, at[i + 2]!];
    const d0 = W.clone().sub(A).normalize();
    const rest = E.clone().sub(A);
    rest.addScaledVector(d0, -rest.dot(d0)).normalize();
    const back = (a: THREE.Vector3, b: THREE.Vector3) =>
      basis(new THREE.Matrix4(), b.clone().sub(a).normalize(), rest)
        .transpose()
        .multiply(new THREE.Matrix4().makeTranslation(-a.x, -a.y, -a.z));
    return { i, A, W, la: E.distanceTo(A), lb: W.distanceTo(E), up: back(A, E), low: back(E, W) };
  });
  const limb = (
    i: number,
    rest: THREE.Matrix4,
    len: number,
    a: THREE.Vector3,
    b: THREE.Vector3,
    pole: THREE.Vector3,
  ) => {
    const k = ld.subVectors(b, a).length() / len;
    out[i]!.makeTranslation(a.x, a.y, a.z)
      .multiply(basis(b1, ld.normalize(), pole, k))
      .multiply(rest);
  };
  const ld = vec(), a2 = vec(), t2 = vec(), e2 = vec(), d = vec(), pole = vec(); // prettier-ignore

  function skeleton(who: Mover) {
    const o = who.pose;
    const { tail, ears, belly } = who.loose;
    const hips = joint(null, B.hips, o.pitch, o.yaw, o.roll, 1 - belly * 0.5, 1 + belly, 1);
    hips.premultiply(w.makeTranslation(0, o.y, o.z));
    const spine = joint(hips, B.spine, o.arch * 0.5, o.bendY, 0, 1 - belly * 0.7, 1 + belly * 0.8, 1);
    const chest = joint(spine, B.chest, o.arch * 0.35 + o.chest, o.bendY, 0);
    // A bent back turns the front down: the neck gives it back, so the face keeps looking at you.
    const neck = joint(chest, B.neck, o.neck - o.arch * 0.5 - o.chest * 0.6, o.headY * 0.35, 0);
    const head = joint(neck, B.head, o.headX - o.arch * 0.35 - o.chest * 0.4 - o.pitch * 0.35 * (o.pitch > -0.6 ? 1 : 0), o.headY * 0.65, o.headZ); // prettier-ignore
    face(head, o, ears);
    let last = hips;
    for (let i = 0; i < TAIL_N; i++) last = joint(last, B.tail + i, tail[i]?.[0] ?? 0, tail[i]?.[1] ?? 0, 0);
    const sit = sm(-o.pitch, 0.3, 0.9);
    for (let l = 0; l < 4; l++) {
      const { i, A, W, la, lb, up, low } = legs[l]!;
      const front = l < 2;
      const p = o.p[l]!;
      a2.copy(A).applyMatrix4(front ? chest : hips);
      t2.set(p[0]!, p[1]!, p[2]!);
      // Rolled over its toes, the whole foot is that much higher, or they would be in the ground.
      const paw = joint(null, i + 2, p[3]!, 0, 0);
      paw.premultiply(w.makeTranslation(t2.x - W.x, t2.y - W.y, t2.z - W.z));
      joint(paw, i + 3, p[4]!, 0, 0);
      const deep = max(under(ends[i + 2]!, paw, FLAT), under(ends[i + 3]!, out[i + 3]!, FLAT));
      if (deep) {
        t2.y += deep;
        for (const k of [i + 2, i + 3]) out[k]!.premultiply(w.makeTranslation(0, deep, 0));
      }
      d.subVectors(t2, a2);
      const far = max(0.03, d.length());
      // A leg near its full length gives a little instead of locking straight, which is where knees pop.
      const over = max(0, far / (la + lb) - 0.9);
      const grow = 1 + (over * over) / (over + 0.1);
      const D = max(abs(la - lb) + 0.004, far);
      const [ga, gb] = [la * grow, lb * grow];
      d.normalize();
      const x0 = l % 2 ? 1 : -1;
      if (front) pole.set(x0 * mixN(0.25, 0.7, sit), mixN(-0.15, -1, sit), mixN(-1, -0.3, sit));
      else pole.set(x0 * 0.35, 0.1, 1);
      pole.addScaledVector(d, -pole.dot(d)).normalize();
      const x = min(ga, max(-ga, (ga * ga - gb * gb + D * D) / (2 * D)));
      e2.copy(a2)
        .addScaledVector(d, x)
        .addScaledVector(pole, Math.sqrt(max(0, ga * ga - x * x)));
      limb(i, up, la, a2, e2, pole);
      limb(i + 1, low, lb, e2, t2, pole);
    }
  }
  const face = (head: THREE.Matrix4, o: Pose, ears: number[]) => {
    joint(head, B.jaw, o.jaw, 0, 0);
    joint(head, B.earL, o.ear + ears[0]!, 0, o.earOut);
    joint(head, B.earR, o.ear + ears[1]!, 0, -o.earOut);
    for (const i of [0, 1])
      joint(head, B.eyeL + i, 0, 0, (i ? 1 : -1) * 0.5 * o.mood, 1, max(0.08, 1 - o.lid), 1);
  };

  const spec = flopSpec(restOf(j));
  const reader = flopReader(spec, at[B.spine]!);
  const moves = Array.from({ length: B.count }, (_, b): readonly number[] => {
    if (b >= B.leg) {
      const l = (b - B.leg) >> 2;
      return (b - B.leg) % 4 ? CARRIED.lower(l) : CARRIED.upper(l);
    }
    if (b >= B.tail) return CARRIED.tail((b - B.tail) >> 1);
    return b === B.hips ? CARRIED.hips : b === B.spine ? CARRIED.spine
      : b === B.chest ? CARRIED.chest : b === B.neck ? CARRIED.neck : CARRIED.head; // prettier-ignore
  });
  const laid = new Float64Array(CARRIER.length * 3);
  /** The face of one that is dead, and of one that is only knocked over. */
  const FACES = [
    Object.assign(stand(j), { jaw: 0.26, lid: 1, ear: 0.25 }),
    Object.assign(stand(j), { jaw: 0.14, lid: 0.3, ear: -0.5, earOut: 0.3 }),
  ] as const;
  const faceOf = (it: Drawn) => FACES[it.awake ? 1 : 0];
  const back = new THREE.Vector3(), way = new THREE.Vector3(), turnQ = new THREE.Quaternion(); // prettier-ignore
  const lastQ = new THREE.Quaternion(), from3 = new THREE.Vector3(), to3 = new THREE.Vector3(); // prettier-ignore
  const ONE = new THREE.Vector3(1, 1, 1);
  /** The same bones, read off a body that is falling or lying there. */
  function flopped(points: Float64Array, o: Pose, ears: number[]) {
    const f: FlopPose = reader.read(points);
    for (const [i, k] of [[B.hips, f.hips], [B.spine, f.spine], [B.chest, f.chest], [B.neck, f.neck], [B.head, f.head]] as const) out[i]!.copy(k); // prettier-ignore
    face(out[B.head]!, o, ears);
    // The tail hangs along its own four points, one bone turning a little further than the last.
    lastQ.setFromRotationMatrix(f.hips);
    const line = [9, FP.tail, FP.tail + 1, FP.tail + 2];
    const long = (TAIL_N * TAIL_L) / 3;
    for (let i = 0; i < TAIL_N; i++) {
      const spot = (d: number, to: THREE.Vector3) => {
        const u = min(2.999, d / long);
        const k = Math.floor(u);
        return to.fromArray(points, line[k]! * 3).lerp(way.fromArray(points, line[k + 1]! * 3), u - k);
      };
      spot(i * TAIL_L, from3);
      spot((i + 1) * TAIL_L, to3)
        .sub(from3)
        .normalize();
      back.set(0, 0, -1).applyQuaternion(lastQ);
      lastQ.premultiply(turnQ.setFromUnitVectors(back, to3));
      out[B.tail + i]!.compose(from3, lastQ, ONE).multiply(
        m.makeTranslation(-at[B.tail + i]!.x, -at[B.tail + i]!.y, -at[B.tail + i]!.z),
      );
    }
    for (let l = 0; l < 4; l++) {
      const i = B.leg + l * 4;
      out[i]!.copy(f.upper[l]!);
      out[i + 1]!.copy(f.lower[l]!);
      joint(out[i + 1]!, i + 2, l < 2 ? 0.7 : 0.5, 0, 0);
      joint(out[i + 2]!, i + 3, 0.25, 0, 0);
    }
  }
  const boneOf = (c: string) =>
    c.startsWith('knee') ? B.leg + Number(c[4]) * 4 : c.startsWith('paw') ? B.leg + Number(c[3]) * 4 + 1
      : c.startsWith('tail') ? B.tail + Number(c[4]) * 2 - 1 : B[c as 'hips' | 'chest' | 'head']; // prettier-ignore
  const carried = CARRIER.map(boneOf);
  /** Every bone as `it` is drawn now, in its own space. */
  const pose = (it: Drawn): THREE.Matrix4[] => {
    if (it.flop) {
      const face = faceOf(it);
      const read = (p: Float64Array) => (flopped(p, face, [0, 0]), out);
      layOut(it.flop, laid, it.floor ?? FLAT, ends, moves, read);
      read(laid);
    } else skeleton(it.who);
    return out;
  };
  /** The points of a falling body, taken from the pose it is in. */
  function pointsOf(it: Drawn, to = new Float64Array(CARRIER.length * 3)): Float64Array {
    const bones = pose(it);
    spec.rest.forEach((p, i) =>
      way
        .copy(p)
        .applyMatrix4(bones[carried[i]!]!)
        .toArray(to, i * 3),
    );
    return to;
  }
  /** Where on the animal at rest a point (in its own space) is, on its skin, on the part that was hit. */
  function skinAt(it: Drawn, p: THREE.Vector3, part: FlopPart): THREE.Vector3 {
    const bones = pose(it);
    const leg = part.startsWith('leg') ? B.leg + Number(part[3]) * 4 : 0;
    const tries = leg ? [leg, leg + 1] : part === 'head' ? [B.head]
      : part === 'tail' ? [0, 2, 4].map((i) => B.tail + i) : [B.hips, B.spine, B.chest]; // prettier-ignore
    const best = new THREE.Vector3();
    let near = Infinity;
    for (const b of tries) {
      from3.copy(p).applyMatrix4(m.copy(bones[b]!).invert());
      // How far that is from the middle of this bone's own piece of the animal.
      const end = part === 'head' ? HC : leg ? at[b + 1]! : at[b]!;
      const d = to3.copy(at[b]!).lerp(end, 0.5).distanceTo(from3);
      if (d < near) {
        near = d;
        best.copy(from3);
      }
    }
    const skin = skins.at(-1)!.attributes;
    const [pos, kind, bw] = [skin.position!, skin.kind!, skin.bone!];
    const mine = (i: number) => {
      const k = Math.round(kind.getX(i));
      if (part === 'head') return k === KIND.head;
      if (part === 'tail') return k === KIND.tail;
      if (leg) return bw.getX(i) >= leg && bw.getX(i) < leg + 4;
      return k === KIND.body && bw.getX(i) < B.head;
    };
    near = Infinity;
    from3.copy(best);
    for (let i = 0; i < pos.count; i++) {
      if (!mine(i)) continue;
      const d = to3.fromBufferAttribute(pos, i).distanceToSquared(from3);
      if (d < near) {
        near = d;
        best.copy(to3);
      }
    }
    return best;
  }

  const headEnds = [B.head, B.jaw, B.earL, B.earR].flatMap((b) => ends[b]!);
  /** Blown apart: the head, the tail and four paws fly out in an arc and lie where they land. */
  const HC = new THREE.Vector3(...j.headC);
  function scatter(o: Pose, seed: number, t: number) {
    const k = min(1, t / 0.6);
    const hop = 4 * k * (1 - k);
    const go = 1 - (1 - k) ** 2;
    const spin = (1 - k) ** 2;
    const fly = (i: number, from: THREE.Vector3, x: number, y: number, z: number, high: number, rx: number, ry: number, rz: number) => {
      m.makeRotationFromEuler(e.set(rx + spin * 5 * (rnd(seed + i) - 0.5), ry + spin * 4, rz + spin * 7 * (rnd(seed + i * 3) - 0.5), 'YXZ'));
      m.setPosition(from.x + (x - from.x) * go, from.y + (y - from.y) * k + high * hop, from.z + (z - from.z) * go);
      out[i]!.copy(m.multiply(r.makeTranslation(-from.x, -from.y, -from.z)));
      // The toes and the ears go with it, and none of it lands in the ground.
      const all = i >= B.leg ? [...ends[i]!, ...ends[i + 1]!] : i === B.head ? headEnds : ends[i]!;
      const deep = under(all, out[i]!, FLAT);
      return deep ? out[i]!.premultiply(w.makeTranslation(0, deep, 0)) : out[i]!;
    }; // prettier-ignore
    const turn = rnd(seed) * 2 - 1;
    Object.assign(o, { jaw: 0.35, lid: 1, ear: 0.2, earOut: 0, mood: 0 });
    face(
      fly(B.head, HC, 0.12 * turn, 0.1 * look.head, 0.3, 0.3, -0.25, turn * 0.8, turn > 0 ? 1.25 : -1.25),
      o,
      [0, 0],
    );
    let last = fly(B.tail, at[B.tail]!, -0.12 * turn, 0.05, -0.26, 0.22, 0, -turn, 0);
    for (let i = 1; i < TAIL_N; i++) last = joint(last, B.tail + i, 0, 0.16 * turn, 0);
    out[B.hips]!.copy(out[B.tail]!);
    legs.forEach(({ i, W }, l) => {
      const a = l * 1.57 + 0.8 + rnd(seed + l * 7);
      const far = 0.24 + 0.16 * rnd(seed + l * 5);
      const paw = fly(i + 2, W, sin(a) * far, 0.026, cos(a) * far, 0.18 + 0.2 * rnd(seed + l), 1.3, a, 0.4);
      for (const q of [0, 1, 3]) out[i + q]!.copy(paw);
    });
  }

  return {
    joints: j,
    spec,
    pointsOf,
    skinAt,
    tris: skins.map((s) => s.index!.count / 3),
    /** A finer skin that took its time (see `raccoonWorker`). */
    wear: (tier: number, skin: THREE.BufferGeometry) => wear(meshes[tier]!.g, skin),
    /** Its coarsest skin, and how many numbers one of them has in the table: for `animalHost.ts`. */
    coarse: skins.at(-1)!,
    size: COLS * 4,
    /** What `draw` does, with the numbers worked out in Unity: `one` for each of them, then `shown`. */
    one(row: number, tier: number, fresh?: Float64Array) {
      const k = meshes[tier]!;
      k.rows.array[k.g.instanceCount++] = row;
      if (fresh) data.set(fresh, row * COLS * 4);
    },
    none() {
      for (const k of meshes) k.g.instanceCount = 0;
    },
    shown(fresh: boolean) {
      for (const k of meshes) {
        k.mesh.visible = k.g.instanceCount > 0;
        k.rows.needsUpdate = true;
      }
      if (fresh) tex.needsUpdate = true;
    },
    draw(list: readonly Drawn[]) {
      for (const k of meshes) k.g.instanceCount = 0;
      let fresh = false;
      for (let n = 0; n < min(cap, list.length); n++) {
        const it = list[n]!;
        const row = it.row ?? n;
        const k = meshes[min(it.tier ?? 0, meshes.length - 1)]!;
        k.rows.array[k.g.instanceCount++] = row;
        if (it.still) continue;
        fresh = true;
        if (it.burst !== undefined) scatter(it.who.pose, it.seed ?? 1, it.burst);
        else pose(it);
        for (let b = 0; b < B.count; b++) {
          const q = w.multiplyMatrices(it.root, out[b]!).elements;
          let a = (row * COLS + b * 3) * 4;
          for (let c = 0; c < 3; c++) for (let v = 0; v < 4; v++) data[a++] = q[c + v * 4]!;
        }
        const o = it.flop ? faceOf(it) : it.who.pose;
        let a = (row * COLS + MOOD) * 4;
        data[a] = max(0, min(1, o.mood));
        data[a + 1] = it.burst === undefined ? min(WOUNDS, it.wounds?.length ?? 0) : 0;
        data[a + 2] = (it.noTail ? 1 : 0) + (it.burst !== undefined ? 2 : 0);
        data[a + 3] = sm(o.jaw, 0.03, 0.12);
        for (const h of (it.wounds ?? []).slice(0, WOUNDS)) {
          a += 4;
          h.p.toArray(data, a);
          data[a + 3] = h.r * (0.4 + 0.6 * sm((it.now ?? 99) - h.at, 0, 1.6));
        }
      }
      for (const k of meshes) {
        k.mesh.visible = k.g.instanceCount > 0;
        k.rows.needsUpdate = true;
      }
      if (fresh) tex.needsUpdate = true;
    },
    dispose() {
      for (const k of meshes) {
        k.mesh.removeFromParent();
        k.g.dispose();
      }
      mat.dispose();
      depth.dispose();
      tex.dispose();
    },
    meshes: meshes.map((k) => k.mesh),
  };
}
const wear = (g: THREE.BufferGeometry, skin: THREE.BufferGeometry) => {
  g.setIndex(skin.index);
  for (const [k, a] of Object.entries(skin.attributes)) g.setAttribute(k, a);
};
