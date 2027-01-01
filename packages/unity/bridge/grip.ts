/**
 * An officer's hands on the wrists of whoever is being cuffed, and that person's arms while he fights it: worked out in C#
 * (Assets/Scripts/Grip.cs, `globalThis.hosts.grip`), laid on the game's own bodies here. For the eye only: the rules say how
 * far the cuffing is (`cuffProg`) and how it ends, and both stay where the rules have them. Without `hosts.grip` (or with
 * --old-hands) everything is drawn as ever.
 */
import * as THREE from 'three';
import { BODY_SCALE, RIG, type Frame, type Officer, type World } from '@ci/sim';
import { hasTwist } from '../../sim/src/driver/twists';
import { solve } from '../../client/src/render/foldArms';
import type { HandPose } from '../../client/src/render/gestures';
import { POSES } from '../../client/src/render/handPoses';
import { ARMS_SCALE } from '../../client/src/render/handSleeve';
import { holds, WALKER_ID } from '../../client/src/render/holds';
import type { HumanView } from '../../client/src/render/humanView';

export type GripHost = {
  Clear(): void;
  /** What goes in and comes out is written down at `Hold` in Grip.cs. */
  Hold(who: number, t: number, prog: number, behind: boolean, from: Float32Array, to: Float32Array): void;
};
const host = () => (globalThis as unknown as { hosts?: { grip?: GripHost } }).hosts?.grip;

/** As near as cuffs can be put on (interactions.ts), m. */
const REACH = 1.9;
const [UPPER, FORE] = [RIG.upperArm * BODY_SCALE, RIG.foreArm * BODY_SCALE];
/** From the hands' work to the officer's lens: back towards him, and up (m). */
const LENS = { back: 0.4, up: 0.42, low: 0.62, high: 1.32 };
/** An officer's shoulders from his lens, level (m): out, down, behind. */
export const SHOULDER = { x: RIG.shoulderX * BODY_SCALE, y: 0.33, z: 0.1 };
/** How long he takes to bend down to it and to come up again (s). */
const [DOWN_S, UP_S] = [0.28, 0.4];

/** How far up the forearm the hand closes, as in Grip.cs. */
export const UP = 0.32;

type Held = {
  id: number;
  oi: number;
  t: number;
  h: HumanView;
  /** The officer's right hand has the arm on that side of him, whichever of the man's own it is. */
  crossed: boolean;
  out: Float32Array;
  /** Where his lens is going, what it looks at, and how much of it is there (0 to 1). */
  lens: THREE.Vector3;
  look: THREE.Vector3;
  way: THREE.Vector3;
  w: number;
  /** The officer's hands and the forearm under each: where it is, and which way its elbow lies. World. */
  hands: OnArm[];
  prog: number;
  over: boolean;
  /** Are his arms ours to move? */
  free: boolean;
};
let world: () => World | null = () => null;
let call: World | null = null;
const all = new Map<number, Held>();
/** The rules' own progress per officer at the last tick and how fast it goes, so that it runs on between ticks. */
const went = new Map<number, { t: number; p: number; rate: number }>();

/** Frames of a video of the call are older than the call itself: those show what the rules had. */
export const live = (w: World | null, f: Frame): w is World => !!w && w.frames.length > 1 && f.t > w.t - 0.2;

function progress(w: World, oi: number, t: number): number {
  const o = w.officers[oi]!;
  let g = went.get(oi);
  if (!g) went.set(oi, (g = { t: w.t, p: o.cuffProg, rate: 0 }));
  if (w.t !== g.t) {
    g.rate = o.cuffProg > g.p && g.p >= 0 ? (o.cuffProg - g.p) / (w.t - g.t) : 0;
    [g.t, g.p] = [w.t, o.cuffProg];
  }
  return o.alive && o.cuffProg > 0 ? Math.max(0.001, o.cuffProg - (w.t - t) * g.rate) : 0;
}

const spot = (w: World, id: number) =>
  id >= WALKER_ID ? w.walkers[id - WALKER_ID] : id ? w.extras[id - 1] : w.driver;
const far = (a: { pos: { x: number; z: number } }, b: { pos: { x: number; z: number } }) =>
  Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

/** The officer who has hold of `id`: the rules take whoever is nearest to him. */
function holder(w: World, id: number): number {
  const d = spot(w, id);
  if (!d) return -1;
  if (id >= WALKER_ID) {
    const by = w.walkers[id - WALKER_ID]!.stop?.by ?? -1;
    return w.officers[by] && w.officers[by]!.cuffProg > 0 && far(d, w.officers[by]!) < REACH ? by : -1;
  }
  return w.officers.findIndex((o) => {
    if (!o.alive || o.cuffProg <= 0 || far(d, o) > REACH) return false;
    if (w.walkers.some((x) => x.stop && x.stop.by === w.officers.indexOf(o) && far(x, o) < REACH))
      return false;
    return [w.driver, ...w.extras].every((x) => far(x, o) >= far(d, o));
  });
}

/** How hard he fights it, 0 to 1. */
function fight(w: World, id: number, prog: number): number {
  if (id >= WALKER_ID) return w.walkers[id - WALKER_ID]!.stop?.mood === 'stand' ? 0.45 : 0.2;
  const d = spot(w, id) as World['driver'];
  if (d.state === 'struggling') return 1;
  const sour =
    Math.max(0, Math.min(0.6, (60 - d.compliance) / 80)) + (d.temper.kind === 'hostile' ? 0.25 : 0);
  // He is about to rip himself loose, and it shows a moment before.
  const tears = !id && hasTwist(w, 'pullAway') ? Math.max(0, prog - 0.2) * 2.6 : 0;
  return Math.min(1, 0.15 + sour + tears);
}

const _in = new Float32Array(32);
const _q = new THREE.Quaternion();
const _qi = new THREE.Quaternion();
const _o = new THREE.Vector3();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _to = new THREE.Quaternion();
const Y = new THREE.Vector3(0, 1, 0);

export const officerIn = (f: Frame, oi: number) => (oi ? f.others?.[oi - 1] : f.officer);

/** Points a man's arm: the elbow and the wrist, both in the space of his chest (m). `k`: how much of it. */
function aim(h: HumanView, s: 'L' | 'R', elbow: THREE.Vector3, wrist: THREE.Vector3, k: number): void {
  const sh = h.pivots[`shoulder${s}`]!;
  const el = h.pivots[`elbow${s}`]!;
  _a.copy(sh.position).multiplyScalar(BODY_SCALE);
  const to = solve(
    [elbow.x - _a.x, elbow.y - _a.y, elbow.z - _a.z],
    [wrist.x - elbow.x, wrist.y - elbow.y, wrist.z - elbow.z],
  );
  sh.quaternion.slerp(to.q, k);
  // A loose body's elbow turns any way; a posed one only bends.
  el.quaternion.slerp(_q.setFromAxisAngle(_a.set(1, 0, 0), to.bend), k);
}

/** Wrists behind the back: the hands hang side by side instead of running into each other. */
function apart(h: HumanView): void {
  const chest = h.pivots.spine!;
  chest.updateWorldMatrix(true, true);
  chest.getWorldPosition(_o);
  _qi.copy(chest.getWorldQuaternion(_q)).invert();
  for (const s of ['L', 'R'] as const) {
    const hand = h.pivots[`hand${s}`]!;
    const el = h.pivots[`elbow${s}`]!;
    const at = hand.getWorldPosition(_v).sub(_o).applyQuaternion(_qi);
    const k = Math.min(1, Math.max(0, (-at.z - 0.1) / 0.1)) * Math.min(1, Math.max(0, (0.34 - Math.abs(at.x)) / 0.14)); // prettier-ignore
    if (!k) continue;
    const out = s === 'L' ? 1 : -1;
    _a.set(0.06 * out, -1, -0.12).normalize().applyQuaternion(_q).applyQuaternion(el.getWorldQuaternion(_to).invert()); // prettier-ignore
    // No further than a wrist goes without the thumb ending up in the sleeve.
    hand.quaternion.identity().slerp(_to.setFromUnitVectors(_b.set(0, -1, 0), _a), k * 0.6);
  }
}

function body(id: number, h: HumanView, f: Frame, free: boolean, cuffed: boolean): void {
  const w = world();
  if (!live(w, f)) return void (all.size && all.clear());
  if (hang(id, h, f, free, cuffed)) free = true;
  if (free && (cuffed || all.has(id))) apart(h);
}

function hang(id: number, h: HumanView, f: Frame, free: boolean, cuffed: boolean): boolean | undefined {
  const w = world()!;
  if (w !== call) {
    call = w;
    all.clear();
    went.clear();
    host()!.Clear();
  }
  let g = all.get(id);
  const oi = g?.over === false && w.officers[g.oi]?.cuffProg ? g.oi : holder(w, id);
  if (!g && (oi < 0 || cuffed)) return undefined;
  if (g && (g.t > f.t || f.t - g.t > 0.4 || (g.over && oi >= 0 && !cuffed))) {
    all.delete(id);
    g = undefined;
    if (oi < 0 || cuffed) return undefined;
  }
  const prog = g?.over || cuffed ? 0 : oi >= 0 ? progress(w, oi, f.t) : 0;
  const by = officerIn(f, g?.oi ?? oi);
  const d = spot(w, id);
  if (!by || !d) return undefined;
  const chest = h.pivots.spine!;
  chest.updateWorldMatrix(true, true);
  chest.getWorldPosition(_o);
  chest.getWorldQuaternion(_q);
  _qi.copy(_q).invert();
  // A loose body flat on its chest: the arms can be had. On its back they are left where they are, and only the hands go there.
  free ||= _a.set(0, 0, 1).applyQuaternion(_q).y < (g?.free ? -0.2 : -0.5);
  const inChest = (v: THREE.Vector3) => v.sub(_o).applyQuaternion(_qi);
  if (!g) {
    g = { id, oi, t: f.t, h, crossed: false, out: new Float32Array(28), lens: new THREE.Vector3(), look: new THREE.Vector3(), way: new THREE.Vector3(), w: 0, hands: [onArm(f.t), onArm(f.t)], prog: 0, over: false, free }; // prettier-ignore
    all.set(id, g);
  }
  const dt = f.t - g.t;
  g.t = f.t;
  g.h = h;
  g.free = free;
  if (prog > 0) {
    // Where the work is: behind his back, on the officer's side of him.
    _v.set(by.pos.x - _o.x, 0, by.pos.z - _o.z);
    if (_v.lengthSq() < 1e-4) _v.set(Math.sin(by.yaw), 0, Math.cos(by.yaw));
    g.way.copy(_v.normalize());
    // Whose arm is whose is settled before a hand has closed: he may still be going down when it starts.
    const fresh = !g.prog || prog < 0.19;
    const upright = _a.set(0, 1, 0).applyQuaternion(_q).y > 0.6;
    // On the ground: from the side of him, not over his head.
    if (!upright) {
      const side = _b.set(1, 0, 0).applyQuaternion(_q).setY(0).normalize();
      g.way
        .multiplyScalar(0.35)
        .addScaledVector(side, g.way.dot(side) < 0 ? -1 : 1)
        .normalize();
    }
    if (upright)
      g.look
        .copy(_o)
        .addScaledVector(g.way, 0.2)
        .setY(_o.y + 0.22);
    else
      g.look
        .copy(_o)
        .add(_a.multiplyScalar(0.2))
        .setY(_o.y + 0.1);
    g.lens.copy(g.look).addScaledVector(g.way, LENS.back);
    g.lens.y = Math.max(by.pos.y + LENS.low, Math.min(by.pos.y + LENS.high, g.look.y + LENS.up));
    if (fresh && upright && !w.opts.handsOn)
      g.crossed = _b.set(-g.way.z, 0, g.way.x).applyQuaternion(_qi).x < 0;
    else if (fresh && !upright) {
      // The officer's hand on the head's side goes over to the far arm, so that his own two never cross.
      const near = _b.copy(g.way).applyQuaternion(_qi).x > 0;
      const head = _b.set(g.way.z, 0, -g.way.x).applyQuaternion(_qi).y > 0;
      g.crossed = head !== near;
    }
    g.prog = prog;
    // His hands drop out of the way first, and then the lens goes in.
    if (prog > 0.1) g.w = Math.min(1, g.w + dt / DOWN_S);
  } else {
    g.over = true;
    g.w = Math.max(0, g.w - dt / UP_S);
  }
  const yaw = Math.atan2(g.way.x, g.way.z);
  const drop = Math.atan2(g.look.y - g.lens.y, LENS.back);
  _in[0] = fight(w, id, g.prog);
  _in[1] = free ? 1 : 0;
  _in[2] = cuffed ? 1 : 0;
  [_in[3], _in[4], _in[5]] = [UPPER, FORE, (UPPER + FORE) * 1.2];
  // Crossed, C# sees him in a mirror: the arm it calls the left one is his right.
  const flip = g.crossed ? -1 : 1;
  const sides = g.crossed ? (['R', 'L'] as const) : (['L', 'R'] as const);
  const put = (at: number) => (inChest(_v).toArray(_in, at), void (_in[at]! *= flip));
  const joint = (name: 'shoulder' | 'elbow' | 'hand', s: 'L' | 'R', at: number) => {
    h.pivots[`${name}${s}`]!.getWorldPosition(_v);
    put(at);
  };
  for (const [i, s] of sides.entries()) {
    joint('shoulder', s, 6 + i * 3);
    joint('elbow', s, 12 + i * 6);
    joint('hand', s, 15 + i * 6);
    // His chest leans with what he looks down at, less than his head does.
    _v.set(SHOULDER.x * (i ? 1 : -1), -SHOULDER.y, SHOULDER.z).applyEuler(_e.set(drop * 0.4, yaw, 0, 'YXZ')).add(g.lens); // prettier-ignore
    put(24 + i * 3);
  }
  const neck = h.pivots.neck!.position.y * BODY_SCALE;
  [_in[30], _in[31]] = [neck + RIG.headY * BODY_SCALE, 0.25];
  host()!.Hold(id, f.t, prog, free ? !!(d as World['driver']).handsBehind : false, _in, g.out);
  const o = g.out;
  if (!o[27]) {
    if (!g.w) all.delete(id);
    return free;
  }
  const k = o[25]!;
  for (let i = 0; i < 6; i++) o[i * 3 + (i > 3 ? 3 : 0)]! *= flip;
  if (g.crossed) [o[13], o[14]] = [-o[13]!, -o[14]!];
  if (free) {
    chest.quaternion.multiply(_q.setFromEuler(_e.set(o[12]! * k, o[13]! * k, o[14]! * k, 'YXZ')));
    aim(h, sides[0], _v.fromArray(o, 0), _b.fromArray(o, 3), k);
    aim(h, sides[1], _v.fromArray(o, 6), _b.fromArray(o, 9), k);
    chest.updateWorldMatrix(true, true);
    chest.getWorldPosition(_o);
    chest.getWorldQuaternion(_q);
  }
  for (const [i, s] of sides.entries()) {
    const hand = g.hands[i]!;
    hand.p.fromArray(o, 15 + i * 3).applyQuaternion(_q).add(_o); // prettier-ignore
    h.pivots[`elbow${s}`]!.getWorldPosition(_a);
    h.pivots[`hand${s}`]!.getWorldPosition(_b);
    hand.up.subVectors(_a, _b).normalize();
    hand.close = o[21 + i]!;
    // Once closed, on the forearm exactly as it is drawn.
    if (prog > 0) hand.p.lerp(_v.copy(_b).lerp(_a, UP), hand.close);
  }
  if (!cuffed) {
    const [l, r] = [!!o[23], !!o[24]];
    if (l || r) h.setCuffs(true, { first: sides[0], both: r });
    else h.setCuffs(false);
  }
  return free;
}

const mine = (oi: number) => {
  for (const g of all.values()) if (g.oi === oi && g.w > 0) return g;
  return undefined;
};
export const ease = (k: number) => k * k * (3 - 2 * k);

function lens(oi: number, cam: THREE.Camera, f: Frame): void {
  const g = mine(oi);
  if (!g || !live(world(), f)) return;
  const k = ease(g.w);
  cam.position.lerp(g.lens, k);
  // He looks at what his hands do; the player's own look still moves it a little.
  _m.lookAt(cam.position, g.look, Y);
  cam.quaternion.slerp(_to.setFromRotationMatrix(_m), k * 0.85);
  // What the other one does to him comes up through his arms.
  const jerk = g.over ? 0 : g.out[26]! * 0.02;
  cam.quaternion.multiply(_to.setFromEuler(_e.set(Math.sin(f.t * 31) * jerk, Math.sin(f.t * 23) * jerk, Math.sin(f.t * 27) * jerk * 1.5, 'XYZ'))); // prettier-ignore
  cam.updateMatrixWorld();
}

const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _w = new THREE.Vector3();
/** How long a hand takes to roll over to the other grip (s). */
const ROLL_S = 0.18;
const mix = (a: readonly number[], b: readonly number[], k: number) => a.map((v, i) => v + (b[i]! - v) * k);
/** Round something as thick as a sleeve: half way between reaching and holding a bar. */
const ROUND = mix(POSES.reach, POSES.hook, 0.55);

/** A hand of the officer's own on somebody's forearm: where, and which way its elbow lies (world), and how shut it is. */
export type OnArm = {
  p: THREE.Vector3;
  up: THREE.Vector3;
  close: number;
  turn: number;
  over: boolean;
  t: number;
};
export const onArm = (t: number): OnArm => ({
  p: new THREE.Vector3(),
  up: new THREE.Vector3(0, 1, 0),
  close: 0,
  turn: 0,
  over: false,
  t,
});

/** That hand before his lens, `i` 0 his left one. `t`: now; `drop`: still so far below (m); `open`: its fingers before they shut. */
export function handOn(
  h: OnArm,
  i: number,
  cam: THREE.Camera,
  t: number,
  drop: number,
  open = POSES.reach,
): HandPose {
  // prettier-ignore
  _qi.copy(cam.quaternion).invert();
  _w.set(0, 0, -1).applyQuaternion(cam.quaternion);
  const flip = i ? 1 : -1;
  // From above: palm down on the forearm, thumb towards his hand, fingers over it and down the far side.
  _y.set(SHOULDER.x * flip * 0.6, -SHOULDER.y, SHOULDER.z).applyQuaternion(cam.quaternion).add(cam.position); // prettier-ignore
  _z.subVectors(h.p, _y).normalize();
  // The back of the hand to the lens: pointing away from it, the sleeve would lie over the hand that does the work.
  _z.multiplyScalar(0.4).add(_w);
  _z.y -= 0.2;
  _x.set(flip, 0, 0)
    .applyQuaternion(cam.quaternion)
    .lerp(h.up, 0.25 + 0.75 * h.close)
    .normalize();
  _z.addScaledVector(_x, -_z.dot(_x)).normalize();
  _x.multiplyScalar(-flip);
  _y.crossVectors(_z, _x);
  // Fingers never down the picture, or the arm comes from above and lies over everything: with his hand away
  // from the officer the thumb goes towards his elbow instead. It rolls round there, it does not jump.
  const down = _v.copy(_y).applyQuaternion(_qi).y;
  if (down < -0.35) h.over = true;
  else if (down > 0.1) h.over = false;
  const dt = Math.min(0.1, Math.max(0, t - h.t));
  h.t = t;
  h.turn = Math.max(0, Math.min(1, h.turn + (h.over ? dt : -dt) / ROLL_S));
  if (h.turn) {
    _x.applyAxisAngle(_z, flip * Math.PI * ease(h.turn));
    _y.crossVectors(_z, _x);
  }
  _to.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  const off = 0.4 + 0.6 * h.close;
  _v.copy(h.p)
    .addScaledVector(_y, -0.06)
    .addScaledVector(_z, -0.068 * off);
  cam.worldToLocal(_v).divideScalar(ARMS_SCALE);
  _v.y -= drop;
  _to.premultiply(_qi);
  return {
    side: i ? 'R' : 'L',
    x: _v.x,
    y: _v.y,
    z: _v.z,
    q: [_to.x, _to.y, _to.z, _to.w] as const,
    fingers: mix(open, ROUND, h.close),
  };
}

function hands(oi: number, cam: THREE.Camera): HandPose[] | null {
  const g = mine(oi);
  if (!g || g.over) return null;
  cam.updateMatrixWorld();
  // Up from below as he bends down to it, not through whatever is in front of the lens.
  const drop = 1.2 * (1 - ease(Math.min(1, Math.max(0, g.prog - 0.05) / 0.17)));
  return g.hands.map((h, i) => {
    const cuffs = i === 1 && !g.out[24];
    const pose = handOn(h, i, cam, g.t, drop, cuffs && h.close < 0.5 ? POSES.pinch : POSES.reach);
    return cuffs && !g.out[23] ? { ...pose, holds: 'cuffs' } : pose;
  });
}

/** A partner's own arm, bent so that his hand is on it. */
export function reach(h: HumanView, s: 'L' | 'R', to: THREE.Vector3, k: number): void {
  const chest = h.pivots.spine!;
  chest.updateWorldMatrix(true, true);
  chest.getWorldPosition(_o);
  _qi.copy(chest.getWorldQuaternion(_q)).invert();
  const S = h.pivots[`shoulder${s}`]!.position.clone().multiplyScalar(BODY_SCALE);
  const W = to.clone().sub(_o).applyQuaternion(_qi);
  const way = W.clone().sub(S);
  const d = Math.min(UPPER + FORE - 0.004, Math.max(0.12, way.length()));
  way.normalize();
  const along = (UPPER * UPPER - FORE * FORE + d * d) / (2 * d);
  const pole = new THREE.Vector3(s === 'L' ? 0.7 : -0.7, -1, -0.2);
  pole.addScaledVector(way, -pole.dot(way)).normalize();
  const E = S.clone().addScaledVector(way, along).addScaledVector(pole, Math.sqrt(Math.max(0, UPPER * UPPER - along * along))); // prettier-ignore
  aim(h, s, E, S.addScaledVector(way, d), k);
}

export function hold(w: () => World | null): void {
  if (!host()) return;
  world = w;
  holds.body = body;
  holds.lens = lens;
  holds.hands = hands;
  holds.at = (oi, f) => {
    const g = mine(oi);
    const o = officerIn(f, oi) as Officer | undefined;
    if (!g || !o || !live(world(), f)) return undefined;
    const k = ease(g.w);
    const down = Math.max(0, Math.min(1, (1.25 - (g.lens.y - o.pos.y)) / 0.5));
    // The lens is on his chest, a little ahead of the middle of him.
    const [x, z] = [g.lens.x + g.way.x * 0.02, g.lens.z + g.way.z * 0.02];
    const yaw = Math.atan2(g.way.x, g.way.z);
    const turn = Math.atan2(Math.sin(yaw - o.yaw), Math.cos(yaw - o.yaw));
    return {
      x: o.pos.x + (x - o.pos.x) * k,
      z: o.pos.z + (z - o.pos.z) * k,
      yaw: o.yaw + turn * k,
      w: k,
      down,
    };
  };
  holds.mate = (oi, h) => {
    const g = mine(oi);
    if (!g) return;
    const k = g.over ? 0 : ease(g.w);
    if (k) for (const [i, s] of (['L', 'R'] as const).entries()) reach(h, s, g.hands[i]!.p, k);
  };
}

/** For the checks: how far each closed hand is from the forearm it holds, and how much of the hold is on show. */
export const held = () =>
  [...all.values()].map((g) => ({ id: g.id, oi: g.oi, w: g.w, over: g.over, out: Array.from(g.out) }));
