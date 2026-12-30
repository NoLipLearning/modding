import { viewPass } from './viewPass';
const animals = viewPass('animals', 4096);
import * as THREE from 'three';
import type { Meets } from './flopMeets';

/**
 * A small animal's body with nobody in it (the raccoons, and the K9): two dozen weighted points held
 * together by lengths and joint limits, thrown by whatever hit it, dragged down by its own weight and
 * stopped by the ground. It starts from the pose and the speed the animal had, so nothing cuts, and it
 * goes to sleep once it lies still. Lengths are the animal's own; the caller scales the picture.
 */
type V3 = readonly [number, number, number];
export type FlopRest = {
  /** Tops of the legs, elbows/knees and paws: left front, right front, left hind, right hind (right is +x). */
  top: readonly V3[];
  knee: readonly V3[];
  paw: readonly V3[];
  neck: V3;
  /** Middle of the skull, how big it is, and the tip of the nose. */
  skull: V3;
  skullR: number;
  nose: V3;
  tail: readonly [V3, V3, V3, V3];
  /** Middle of the chest and of the belly, and how thick they are. */
  chest: V3;
  hips: V3;
  thick: number;
  pawR: number;
  tailR: number;
};
export type FlopPart = 'head' | 'body' | 'tail' | 'leg0' | 'leg1' | 'leg2' | 'leg3';

const { max, min, hypot, sqrt } = Math;
/** Where each point is kept. */
export const FP = { front: 0, back: 5, skull: 10, knee: 13, paw: 17, tail: 21 } as const;
const N = 24;
/** Front: left, right, top, belly, neck. Back: left, right, top, belly, tail root. Skull: left, right, nose. */
const [SL, SR, ST, SB, NK] = [0, 1, 2, 3, 4];
const [HL, HR, HT, HB, TR] = [5, 6, 7, 8, 9];
const [KL, KR, NO] = [10, 11, 12];
const HZ = 120;
const TURNS = 7;
const TIRED_S = 1.1;
const SLEEP_S = 5;
/** What is left of a fall after the ground, and what the ground takes from a slide each step. */
const BOUNCE = 0.36;
const SLIDE = 0.045;

/** Which bone carries each point, told by the caller's own names. */
export type Carrier = 'hips' | 'chest' | 'head' | `knee${number}` | `paw${number}` | `tail${number}`;
export const CARRIER: readonly Carrier[] = [
  'chest', 'chest', 'chest', 'chest', 'chest', 'hips', 'hips', 'hips', 'hips', 'hips', 'head', 'head', 'head',
  'knee0', 'knee1', 'knee2', 'knee3', 'paw0', 'paw1', 'paw2', 'paw3', 'tail1', 'tail2', 'tail3',
]; // prettier-ignore

export type FlopSpec = {
  rest: THREE.Vector3[];
  r: number[];
  /** How easily each is moved. */
  w: number[];
  /** Two points, the least and the most they may be apart, and how hard that is held. */
  ties: [number, number, number, number, number][];
};

export function flopSpec(j: FlopRest): FlopSpec {
  const t = j.thick;
  const v = (p: V3, x = 0, y = 0, z = 0): V3 => [p[0] + x, p[1] + y, p[2] + z];
  const s = j.skullR;
  const pts: V3[] = [
    j.top[0]!, j.top[1]!, v(j.chest, 0, t * 0.5), v(j.chest, 0, -t * 0.5), j.neck,
    j.top[2]!, j.top[3]!, v(j.hips, 0, t * 0.5), v(j.hips, 0, -t * 0.5), j.tail[0],
    v(j.skull, -s * 0.55), v(j.skull, s * 0.55), j.nose,
    ...j.knee, ...j.paw, j.tail[1], j.tail[2], j.tail[3],
  ]; // prettier-ignore
  const side = max(0.02, t - Math.abs(j.top[0]![0]));
  const r = [
    side, side, t * 0.5, t * 0.5, t * 0.4, side, side, t * 0.5, t * 0.5, j.tailR,
    s * 0.62, s * 0.62, s * 0.3, ...j.knee.map(() => j.pawR), ...j.paw.map(() => j.pawR), j.tailR, j.tailR, j.tailR,
  ]; // prettier-ignore
  const w = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.3, 1.3, 1.6, 2.4, 2.4, 2.4, 2.4, 3, 3, 3, 3, 3, 3.4, 4];
  const ties: FlopSpec['ties'] = [];
  const far = (a: number, b: number) =>
    hypot(pts[a]![0] - pts[b]![0], pts[a]![1] - pts[b]![1], pts[a]![2] - pts[b]![2]);
  const tie = (a: number, b: number, lo = 1, hi = 1, k = 1) =>
    ties.push([a, b, far(a, b) * lo, far(a, b) * hi, k]);
  const stiff = (...p: number[]) => p.forEach((a, i) => p.slice(i + 1).forEach((b) => tie(a, b)));
  stiff(SL, SR, ST, SB, NK);
  stiff(HL, HR, HT, HB, TR);
  stiff(KL, KR, NO, NK);
  // The back: it folds, stretches and twists, each only so far.
  tie(ST, HT, 0.88, 1.1, 0.7);
  tie(SB, HB, 0.78, 1.12, 0.7);
  tie(SL, HL, 0.72, 1.08, 0.7);
  tie(SR, HR, 0.72, 1.08, 0.7);
  tie(SL, HR, 0.8, 1.06, 0.6);
  tie(SR, HL, 0.8, 1.06, 0.6);
  // The neck: chin to the chest, nose to either shoulder, back of the head to the back.
  tie(NO, SB, 0.55, 1.5, 0.5);
  tie(NO, SL, 0.62, 1.4, 0.5);
  tie(NO, SR, 0.62, 1.4, 0.5);
  tie(KL, ST, 0.7, 1.45, 0.5);
  tie(KR, ST, 0.7, 1.45, 0.5);
  for (let l = 0; l < 4; l++) {
    const [T, K, F] = [l < 2 ? SL + l : HL + l - 2, FP.knee + l, FP.paw + l] as const;
    const over = l < 2 ? ST : HT;
    const other = l < 2 ? SL + (1 - l) : HL + (3 - l);
    tie(T, K, 1, 1, 0.9);
    tie(K, F, 1, 1, 0.9);
    // Limp, but long: legs that fold up under it make a heap of it, legs that stick out are the joke.
    ties.push([T, F, (far(T, K) + far(K, F)) * 0.74, 9, 0.5]);
    // A leg swings under the body and out to its own side, never up over the back or through the ribs.
    ties.push([K, over, max(t * 0.85, far(K, over) * 0.72), 9, 0.4]);
    ties.push([F, over, far(F, over) * 0.68, 9, 0.35]);
    ties.push([K, other, far(K, other) * 0.7, 9, 0.4]);
    ties.push([F, l < 2 ? SB : HB, j.pawR + t * 0.45, 9, 0.4]);
  }
  tie(FP.paw, FP.paw + 1, 0.4, 3.2, 0.3);
  tie(FP.paw + 2, FP.paw + 3, 0.4, 3.2, 0.3);
  const [a, b, c] = [FP.tail, FP.tail + 1, FP.tail + 2];
  tie(TR, a, 1, 1, 0.9);
  tie(a, b, 1, 1, 0.9);
  tie(b, c, 1, 1, 0.9);
  tie(TR, b, 0.8, 1.05, 0.3);
  tie(a, c, 0.8, 1.05, 0.3);
  tie(HT, a, 0.75, 1.5, 0.3);
  tie(HB, a, 0.75, 1.5, 0.3);
  return { rest: pts.map((p) => new THREE.Vector3(...p)), r, w, ties };
}

const STRUCK: Record<FlopPart, readonly number[]> = {
  head: [KL, KR, NO, NK],
  body: [ST, SB, HT, HB, SL, SR, HL, HR],
  tail: [21, 22, 23, TR],
  leg0: [13, 17, SL],
  leg1: [14, 18, SR],
  leg2: [15, 19, HL],
  leg3: [16, 20, HR],
};

export class Flop {
  /** Where every point is, and where it was one step ago (x, y, z in turn). */
  readonly p = new Float64Array(N * 3);
  private readonly o = new Float64Array(N * 3);
  asleep = false;
  age = 0;
  private quiet = 0;
  private kicks: { at: number; leg: number; up: number; x: number }[] = [];
  /** Points to climb back to (it is getting up), and how hard it tries. */
  private aim: Float64Array | null = null;
  private pull = 0;

  /** `floor`: how high the ground is under a point. `size`: how big one length of it is, in metres. */
  constructor(
    readonly spec: FlopSpec,
    private size: number,
    private seed: number,
    private floor = 0,
    /** The cars and the walls (left out: only the ground). */
    private meets?: Meets,
  ) {}

  private rnd(): number {
    this.seed = (Math.imul(this.seed ^ 0x9e37, 0x5bd1e995) + 0x3c6ef372) >>> 0;
    this.seed ^= this.seed >>> 13;
    return (this.seed >>> 0) / 4294967296;
  }

  /** Puts it where the animal is, moving as the animal was (metres a second). */
  start(at: ArrayLike<number>, v: V3): void {
    const h = 1 / HZ / this.size;
    for (let i = 0; i < N * 3; i++) {
      this.p[i] = at[i]!;
      this.o[i] = at[i]! - v[i % 3]! * h;
    }
    this.age = 0;
    this.wake();
  }

  private wake(): void {
    this.asleep = false;
    this.quiet = 0;
    this.aim = null;
    this.pull = 0;
  }

  private kick(i: number, x: number, y: number, z: number): void {
    const h = 1 / HZ / this.size;
    this.o[i * 3]! -= x * h;
    this.o[i * 3 + 1]! -= y * h;
    this.o[i * 3 + 2]! -= z * h;
  }

  /** Something hit it: the part it hit goes first and drags the rest along. */
  hit(part: FlopPart, dir: { x: number; y: number; z: number }, push: number, jolt = false): void {
    this.wake();
    this.age = min(this.age, 0.4);
    const lift = push * 0.5 + 0.8;
    // Head over heels (Eric, Dec 23: the ragdolls are where the laughs are): over the way it was hit, or,
    // with its legs shot from under it, the other way round. The harder the hit, the more turns it does.
    const over = jolt
      ? 0
      : min(15, 3 + push * 2.6) * (part.startsWith('leg') ? -0.8 : 1) * (0.75 + this.rnd() * 0.5);
    const mid = this.middle(new THREE.Vector3());
    for (let i = 0; i < N; i++) {
      const [x, y, z] = [0, 1, 2].map((a) => (this.p[i * 3 + a]! - mid.getComponent(a)) * this.size) as [
        number,
        number,
        number,
      ];
      const along = x * dir.x + z * dir.z;
      this.kick(
        i,
        dir.x * (push * 0.4 + over * y),
        lift * 0.7 - over * along,
        dir.z * (push * 0.4 + over * y),
      );
    }
    const on = STRUCK[part];
    const k = part === 'body' ? 0.75 : part === 'head' ? 1.25 : 1.7;
    for (const i of on) this.kick(i, dir.x * push * k, lift * k + dir.y * push * 0.4, dir.z * push * k);
    // Never dead flat: it always comes round a bit one way or the other.
    const spin = (this.rnd() - 0.5) * push * 0.9;
    for (const [a, b] of [[SL, SR], [HL, HR]] as const) {
      this.kick(a, 0, spin, 0);
      this.kick(b, 0, -spin, 0);
    } // prettier-ignore
    this.shock = jolt ? this.age + 1.6 : 0;
    this.jerk.fill(0);
    this.kicks = [];
    const n = jolt ? 26 : 2 + Math.floor(this.rnd() * 4);
    for (let i = 0; i < n; i++)
      this.kicks.push({
        at: this.age + (jolt ? 0.05 + i * 0.045 : 0.55 + this.rnd() * 1.1),
        leg: Math.floor(this.rnd() * 4),
        up: jolt ? 1.5 + this.rnd() * 1.6 : 0.5 + this.rnd() * 0.9,
        x: (this.rnd() - 0.5) * (jolt ? 3 : 1.4),
      });
  }

  /** It is alive and wants up: from here on it works its way to these points. `k`: 0 to 1, how hard. */
  climb(to: Float64Array, k: number): void {
    this.asleep = false;
    this.aim = to;
    this.pull = k;
  }

  /** Middle of the body. */
  middle(out: THREE.Vector3): THREE.Vector3 {
    out.set(0, 0, 0);
    for (const i of [ST, SB, HT, HB]) out.add(TMP.fromArray(this.p, i * 3));
    return out.multiplyScalar(0.25);
  }

  /**
   * `x`, `z`: where the rules have it, and `y` how high. It is drawn toward that without being stopped in its
   * tracks, and never pulled down.
   */
  step(dt: number, x: number, z: number, y = 0): void {
    const m = this.middle(TMP2);
    // A car comes over it, or carries it off: no sleeping through that.
    const going = !this.aim && !!this.meets?.look(m.x, m.z, m.y, !this.asleep);
    if (going) {
      if (this.asleep && m.y * this.size < 0.4) this.bump();
      this.asleep = false;
      this.quiet = 0;
      this.age = min(this.age, SLEEP_S - 2);
    }
    if (this.asleep) return;
    const n = max(1, min(24, Math.round(dt * HZ)));
    for (let i = 0; i < n; i++) this.tick(x, z, y, (n - 1 - i) / HZ);
  }

  /** The wheels go over it where it lies. */
  private bump(): void {
    const i = Math.floor(this.rnd() * N);
    for (let k = 0; k < N; k++) this.kick(k, 0, k === i ? 2.4 : 0.9 * this.rnd(), 0);
  }

  private left = 0;
  /** Tased: every bit of it jerks this way and that until then. On the spot: nothing sends it up in the air. */
  private shock = 0;
  private readonly jerk = new Float64Array(N * 3);
  private beat = 0;
  private buzz(): void {
    this.quiet = 0;
    if (this.beat++ % 4) return;
    const { jerk } = this;
    const over = this.age >= this.shock - 0.05;
    for (let i = 0; i < N; i++) {
      // The last jerk is taken back as the next one comes, so they never add up.
      const [x, y, z] = [0, 1, 2].map((a) => {
        const now = over ? 0 : (this.rnd() - 0.5) * (a === 1 ? 1.6 : 3.4);
        const by = now - jerk[i * 3 + a]!;
        jerk[i * 3 + a] = now;
        return by;
      }) as [number, number, number];
      this.kick(i, x, y, z);
    }
  }
  private tick(x: number, z: number, y: number, left: number): void {
    const { p, o } = this;
    const { r, w, ties } = this.spec;
    const h = 1 / HZ;
    this.age += h;
    const tired = this.aim ? 0.02 : this.age > TIRED_S ? min(0.06, (this.age - TIRED_S) * 0.03) : 0;
    const keep = 0.997 - tired;
    const g = (9.81 * h * h * (1 - this.pull * 0.8)) / this.size;
    if (animals) {
      const d = animals.data;
      d.set([N * 3, keep, g]);
      d.set(p, 3);
      d.set(o, 3 + N * 3);
      animals.run(4, 3 + 6 * N, 3 + 6 * N);
      for (let i = 0; i < N * 3; i++) {
        p[i] = d[i + 3]!;
        o[i] = d[i + 3 + 3 * N]!;
      }
    } else
      for (let i = 0; i < N * 3; i++) {
        const v = (p[i]! - o[i]!) * keep;
        o[i] = p[i]!;
        p[i]! += i % 3 === 1 ? v - g : v;
      }
    while (this.kicks[0] && this.age >= this.kicks[0].at) {
      const k = this.kicks.shift()!;
      this.kick(FP.paw + k.leg, k.x, k.up, k.x * 0.5);
      this.kick(FP.knee + k.leg, k.x * 0.5, k.up * 0.6, 0);
    }
    if (this.age < this.shock && !this.aim) this.buzz();
    this.kicks.sort((a, b) => a.at - b.at);
    if (this.aim) for (let i = 0; i < N * 3; i++) p[i]! += (this.aim[i]! - p[i]!) * this.pull * 0.22;
    else {
      const m = this.middle(TMP2);
      // The whole of it is carried along, so this never bends or turns it.
      const [ex, ez] = [(x - m.x) * 0.035, (z - m.z) * 0.035];
      const ey = y > 0.05 ? max(0, y + 0.13 - m.y) * 0.16 : 0;
      for (let i = 0; i < N; i++) {
        p[i * 3]! += ex;
        o[i * 3]! += ex;
        p[i * 3 + 2]! += ez;
        o[i * 3 + 2]! += ez;
        p[i * 3 + 1]! += ey;
        o[i * 3 + 1]! += ey;
      }
    }
    if (animals && 4 + 5 * N + 5 * ties.length <= animals.data.length) {
      const d = animals.data;
      d.set([N, TURNS, this.floor, ties.length]);
      d.set(p, 4);
      d.set(r, 4 + 3 * N);
      d.set(w, 4 + 4 * N);
      let b = 4 + 5 * N;
      for (const tie of ties) {
        d.set(tie, b);
        b += 5;
      }
      animals.run(3, b, 4 + 3 * N);
      for (let i = 0; i < N * 3; i++) p[i] = d[i + 4]!;
    } else
      for (let turn = 0; turn < TURNS; turn++) {
        for (const [a, b, lo, hi, k] of ties) {
          const [i, j] = [a * 3, b * 3];
          const dx = p[j]! - p[i]!, dy = p[j + 1]! - p[i + 1]!, dz = p[j + 2]! - p[i + 2]!; // prettier-ignore
          const d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          const want = d < lo ? lo : d > hi ? hi : d;
          if (want === d) continue;
          const f = (((d - want) / d) * k) / (w[a]! + w[b]!);
          const [fa, fb] = [f * w[a]!, f * w[b]!];
          p[i]! += dx * fa;
          p[i + 1]! += dy * fa;
          p[i + 2]! += dz * fa;
          p[j]! -= dx * fb;
          p[j + 1]! -= dy * fb;
          p[j + 2]! -= dz * fb;
        }
        for (let i = 0; i < N; i++) p[i * 3 + 1] = max(this.floor + r[i]!, p[i * 3 + 1]!);
      }
    if (!this.aim) this.meets?.push(p, o, r, h, left);
    // On the ground: a small bounce, and a drag that turns into a full stop.
    let fast = 0;
    for (let i = 0; i < N; i++) {
      const [a, b, c] = [i * 3, i * 3 + 1, i * 3 + 2];
      if (p[b]! <= this.floor + r[i]! + 1e-5 && !this.aim) {
        const vy = p[b]! - o[b]!;
        const fall = -vy * HZ * this.size;
        o[b] = fall > 0.9 ? p[b]! + vy * BOUNCE : p[b]!;
        const s = hypot(p[a]! - o[a]!, p[c]! - o[c]!) * HZ * this.size;
        const drag = s < 0.12 ? 0.9 : SLIDE;
        o[a]! += (p[a]! - o[a]!) * drag;
        o[c]! += (p[c]! - o[c]!) * drag;
      }
      fast = max(fast, hypot(p[a]! - o[a]!, p[b]! - o[b]!, p[c]! - o[c]!) * HZ * this.size);
    }
    this.quiet = fast < 0.07 ? this.quiet + h : 0;
    if (!this.aim && this.age > 0.6 && !this.kicks.length && (this.quiet > 0.25 || this.age > SLEEP_S))
      this.asleep = true;
    this.left = fast;
  }
  /** How fast its fastest point is going (m/s). */
  get speed(): number {
    return this.asleep ? 0 : this.left;
  }
}
const TMP = new THREE.Vector3();
const TMP2 = new THREE.Vector3();

/** Reads the turned and moved pieces of a body back out of its points. */
export type FlopPose = {
  hips: THREE.Matrix4;
  spine: THREE.Matrix4;
  chest: THREE.Matrix4;
  neck: THREE.Matrix4;
  head: THREE.Matrix4;
  /** Four legs: the upper and the lower part. */
  upper: THREE.Matrix4[];
  lower: THREE.Matrix4[];
};

export function flopReader(spec: FlopSpec, spineAt: THREE.Vector3) {
  const pose: FlopPose = {
    hips: new THREE.Matrix4(),
    spine: new THREE.Matrix4(),
    chest: new THREE.Matrix4(),
    neck: new THREE.Matrix4(),
    head: new THREE.Matrix4(),
    upper: [0, 1, 2, 3].map(() => new THREE.Matrix4()),
    lower: [0, 1, 2, 3].map(() => new THREE.Matrix4()),
  };
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); // prettier-ignore
  const u = new THREE.Vector3(), v = new THREE.Vector3(), c = new THREE.Vector3(); // prettier-ignore
  const m = new THREE.Matrix4(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(); // prettier-ignore
  const ONE = new THREE.Vector3(1, 1, 1);
  type Get = (i: number, o: THREE.Vector3) => THREE.Vector3;
  const restOf: Get = (i, o) => o.copy(spec.rest[i]!);
  let p: Float64Array;
  const nowOf: Get = (i, o) => o.fromArray(p, i * 3);
  /** A frame from a pair across the body and a point off to one side of it. */
  const frame = (get: Get, l: number, r: number, up: number, down: number, to: THREE.Matrix4) => {
    get(r, X).sub(get(l, u)).normalize();
    get(up, Y).sub(get(down, u));
    Y.addScaledVector(X, -Y.dot(X)).normalize();
    Z.crossVectors(X, Y);
    c.set(0, 0, 0);
    for (const i of [l, r, up, down]) c.addScaledVector(get(i, u), 0.25);
    return to.makeBasis(X, Y, Z).setPosition(c);
  };
  const body = (to: THREE.Matrix4, l: number, r: number, up: number, down: number, back: THREE.Matrix4) =>
    frame(nowOf, l, r, up, down, to).multiply(back);
  const inv = (l: number, r: number, up: number, down: number) =>
    frame(restOf, l, r, up, down, new THREE.Matrix4()).invert();
  const front0 = inv(SL, SR, ST, SB);
  const back0 = inv(HL, HR, HT, HB);
  const head0 = inv(KL, KR, NK, NO);
  /** Halfway between two pieces, held at the joint they share. */
  const between = (to: THREE.Matrix4, a: THREE.Matrix4, b: THREE.Matrix4, at: THREE.Vector3) => {
    q0.setFromRotationMatrix(a).slerp(q1.setFromRotationMatrix(b), 0.5);
    u.copy(at).applyMatrix4(a);
    v.copy(at).applyMatrix4(b);
    return to.compose(u.lerp(v, 0.5), q0, ONE).multiply(m.makeTranslation(-at.x, -at.y, -at.z));
  };
  const basis = (to: THREE.Matrix4, a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3, k = 1) => {
    X.copy(b).sub(a);
    const d = X.length();
    X.divideScalar(d || 1);
    Y.copy(pole).addScaledVector(X, -pole.dot(X)).normalize();
    Z.crossVectors(X, Y);
    return to.makeBasis(X.multiplyScalar(k ? d / k : 1), Y, Z).setPosition(a);
  };
  const A = new THREE.Vector3(), K = new THREE.Vector3(), F = new THREE.Vector3(), pole = new THREE.Vector3(); // prettier-ignore
  const legs = [0, 1, 2, 3].map((l) => {
    const [a, k, f] = [l < 2 ? SL + l : HL + l - 2, FP.knee + l, FP.paw + l].map((i) => spec.rest[i]!) as [
      THREE.Vector3,
      THREE.Vector3,
      THREE.Vector3,
    ];
    const d = f.clone().sub(a).normalize();
    const out = k.clone().sub(a);
    out.addScaledVector(d, -out.dot(d));
    if (out.length() < 1e-3) out.set(0, 0, l < 2 ? -1 : 1);
    const pole = out.normalize();
    return {
      pole,
      la: a.distanceTo(k),
      lb: k.distanceTo(f),
      up: basis(new THREE.Matrix4(), a, k, pole, a.distanceTo(k)).invert(),
      low: basis(new THREE.Matrix4(), k, f, pole, k.distanceTo(f)).invert(),
    };
  });
  return {
    pose,
    read(points: Float64Array): FlopPose {
      p = points;
      body(pose.hips, HL, HR, HT, HB, back0);
      body(pose.chest, SL, SR, ST, SB, front0);
      body(pose.head, KL, KR, NK, NO, head0);
      between(pose.spine, pose.hips, pose.chest, spineAt);
      between(pose.neck, pose.chest, pose.head, spec.rest[NK]!);
      legs.forEach((g, l) => {
        nowOf(l < 2 ? SL + l : HL + l - 2, A);
        nowOf(FP.knee + l, K);
        nowOf(FP.paw + l, F);
        // Which way the knee points: where it is, or, when the leg is straight, where it would be on the body.
        u.copy(F).sub(A).normalize();
        v.copy(K).sub(A);
        v.addScaledVector(u, -v.dot(u));
        pole.copy(g.pole).transformDirection(l < 2 ? pose.chest : pose.hips);
        const bend = v.length() / (g.la + g.lb);
        pole.multiplyScalar(max(0, 0.08 - bend) + 0.004).add(v.divideScalar(g.la + g.lb));
        basis(pose.upper[l]!, A, K, pole, g.la).multiply(g.up);
        basis(pose.lower[l]!, K, F, pole, g.lb).multiply(g.low);
      });
      return pose;
    },
  };
}
