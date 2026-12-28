/**
 * The fight over the officer's gun: his two hands on it, and both of them hauling. Where the gun goes and what it does to the
 * two bodies is worked out in C# (Assets/Scripts/Tug.cs, `globalThis.hosts.grip`), laid on the game's own bodies here. For the
 * eye only: the rules say who is winning (`world.grab`) and who ends up with it. With --old-hands, or in a browser, as ever.
 */
import * as THREE from 'three';
import { BODY_SCALE, RIG, type Frame, type World } from '@ci/sim';
import { HAND_AT, spotOf } from '../../client/src/render/grips';
import { holds } from '../../client/src/render/holds';
import type { HumanView } from '../../client/src/render/humanView';
import { reach } from './grip';

export type TugHost = {
  TugClear(): void;
  Yanked(t: number, side: number): void;
  /** What goes in and comes out is written down at `Step` in Tug.cs. */
  Tug(t: number, phase: number, left: number, bar: number, to: Float32Array): void;
};
const host = () => (globalThis as unknown as { hosts?: { grip?: Partial<TugHost> } }).hosts?.grip as TugHost;

const OUT = 16;
const ARM = (RIG.upperArm + RIG.foreArm) * BODY_SCALE - 0.012;
/** How thick the thing in his fists is, as in grips.ts, and where on it each hand closes: along the barrel and up (m). */
const ROUND = { as: 'bar', r: 0.03 } as const;
const ON = { L: { along: -0.015, up: 0.016 }, R: { along: -0.035, up: -0.045 } };
/** No further than this does he step in to get at it (m). */
const STEP_IN = 0.1;
/** Both pull it to the middle between them, and out to where the other one gets at it (m). In the player's own view: to his left. */
const [MIDDLE, FORTH, LEFT] = [0.85, 0.09, 0.06];

let film: readonly Frame[] | null = null;
let at = -1;
let before = -1;
let oi = -1;
let heard = -1;
let [a, b] = [new Float32Array(OUT), new Float32Array(OUT)];
const out = new Float32Array(OUT);
/** The man whose hands are on it, as posed in this picture. */
let man: { h: HumanView; f: Frame; free: boolean } | null = null;
/** How far he has stepped in, and where the gun was last seen. */
let near = 0;
const gun = { p: new THREE.Vector3(), way: new THREE.Vector3(0, 0, 1), seen: false };

const clear = () => {
  host().TugClear();
  at = before = oi = -1;
  near = 0;
  gun.seen = false;
  a.fill(0);
  b.fill(0);
};

/** Worked out once a tick of the call, and shown in between, like everything else that has to be the same for both players. */
function go(w: World, f: Frame): Float32Array | null {
  const { frames } = w;
  if (frames.length < 2 || f.t < w.t - 0.2) return null;
  if (frames !== film || f.t < before - 0.05) {
    film = frames;
    clear();
    heard = f.t - 0.1;
  }
  const g = w.grab;
  const now = frames[frames.length - 1]!.t;
  if (g) oi = g.oi;
  if (oi < 0) {
    heard = now;
    return null;
  }
  if (now > at + 1e-4) {
    for (let i = w.events.length - 1; i >= 0 && w.events[i]!.t > heard + 1e-4; i--) {
      const e = w.events[i]!;
      if (e.type === 'grab' && e.phase === 'yank') host().Yanked(e.t, Math.round(e.t * 30) % 2 ? 1 : -1);
    }
    heard = now;
    [a, b] = [b, a];
    const phase = !g ? 0 : g.phase === 'tell' ? 1 : 2;
    host().Tug(now, phase, phase === 1 ? Math.max(0, g!.at + (g!.len ?? 0.6) - now) : 0, g?.bar ?? 0, b);
    before = at < 0 ? now - 1 / 30 : at;
    at = now;
    if (!phase && !b[13]) {
      clear();
      return null;
    }
  }
  const u = Math.min(1, Math.max(0, (f.t - before) / (at - before)));
  for (let i = 0; i < OUT; i++) out[i] = a[i]! + (b[i]! - a[i]!) * u;
  return out;
}

const own = new Float32Array(OUT);
const _q = new THREE.Quaternion();
const _p = new THREE.Quaternion();
const _e = new THREE.Euler();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _y = new THREE.Vector3();
const _z = new THREE.Vector3();
const _v = new THREE.Vector3();
const _c = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

const lean = (h: HumanView, o: ArrayLike<number>, i: number) => {
  h.pivots.spine!.quaternion.multiply(_q.setFromEuler(_e.set(o[i]!, o[i + 1]!, o[i + 2]!, 'YXZ')));
  h.root.updateMatrixWorld(true);
};

/** Where his wrist is, and how it is turned, for a fist closed at `c`: his fingers go `fingers`, his thumb `thumb`. */
function wrist(
  s: 'L' | 'R',
  hand: number,
  c: THREE.Vector3,
  thumb: THREE.Vector3,
  fingers: THREE.Vector3,
): THREE.Quaternion {
  _z.copy(thumb).normalize();
  _y.copy(fingers).addScaledVector(_z, -fingers.dot(_z)).normalize().negate();
  _x.crossVectors(_y, _z);
  _p.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
  spotOf(ROUND, _v);
  if (s === 'L') _v.x *= -1;
  _v.add(_x.set(...HAND_AT))
    .multiplyScalar(hand * BODY_SCALE)
    .applyQuaternion(_p);
  c.sub(_v);
  return _p;
}

/** His hands go to the gun, as it is drawn in this picture. */
function clamp(o: ArrayLike<number>): void {
  if (!man?.free || !gun.seen) return;
  const { h } = man;
  const k = o[12]!;
  h.clench = k > 0.6;
  // On his way in, and hanging on it.
  // Square to it, whichever side it is on.
  const yaw = h.root.rotation.y;
  _v.subVectors(gun.p, h.root.position);
  const off = _v.x * Math.cos(yaw) - _v.z * Math.sin(yaw);
  const ahead = Math.max(0.2, _v.x * Math.sin(yaw) + _v.z * Math.cos(yaw));
  const body = [o[6]!, o[7]! + Math.max(-0.5, Math.min(0.5, Math.atan2(off, ahead))) * 0.8 * k, o[8]!];
  lean(h, body, 0);
  if (!k) return;
  const side = new THREE.Vector3().crossVectors(UP, gun.way).normalize();
  // Towards the officer. The barrel wanders; the hands turn with it.
  const back = gun.way.clone().negate();
  const goals = (['L', 'R'] as const).map((s) => {
    const c = _c.copy(gun.p).addScaledVector(gun.way, ON[s].along).addScaledVector(UP, ON[s].up).clone(); // prettier-ignore
    // The left one comes over the top of it, the right one from underneath, both in from the side.
    const fingers = side.clone().multiplyScalar(s === 'L' ? 1 : -1).addScaledVector(back, 0.55); // prettier-ignore
    const thumb = s === 'L' ? gun.way.clone() : back.clone();
    const q = wrist(s, h.handSize(), c, thumb.addScaledVector(UP, s === 'L' ? 0.25 : 0.1), fingers).clone();
    return { s, c, q };
  });
  // Too far off: he steps in, he doesn't grow.
  let short = 0;
  for (const g of goals) {
    h.pivots[`shoulder${g.s}`]!.getWorldPosition(_v);
    const [dx, dz, dy] = [g.c.x - _v.x, g.c.z - _v.z, g.c.y - _v.y];
    short = Math.max(short, Math.hypot(dx, dz) - Math.sqrt(Math.max(0.01, ARM * ARM - dy * dy)));
  }
  near = Math.max(near * 0.94, Math.min(STEP_IN, short));
  _v.copy(back)
    .setY(0)
    .normalize()
    .multiplyScalar(near * k);
  h.root.position.add(_v);
  h.root.updateMatrixWorld(true);
  for (const g of goals) {
    reach(h, g.s, g.c, k);
    const hand = h.pivots[`hand${g.s}`]!;
    h.pivots[`elbow${g.s}`]!.updateWorldMatrix(true, false);
    hand.quaternion.slerp(h.pivots[`elbow${g.s}`]!.getWorldQuaternion(_q).invert().multiply(g.q), k);
  }
  h.root.updateMatrixWorld(true);
}

export function tug(world: () => World | null): void {
  if (!host()?.Tug) return;
  const body = holds.body;
  holds.body = (id, h, f, free, cuffed) => {
    body?.(id, h, f, free, cuffed);
    if (id) return;
    man = { h, f, free };
    h.clench = false;
  };
  /** The player's own: `chest` hands over the gun once it is where C# has it. */
  holds.pull = (who, f) => {
    const w = world();
    const o = w && go(w, f);
    if (!o || oi !== who) return null;
    own.set(o);
    own[0]! += FORTH * o[12]!;
    own[2]! -= LEFT * o[12]!;
    return own;
  };
  holds.grabbed = (at_) => {
    gun.p.setFromMatrixPosition(_m.copy(at_));
    gun.way.set(0, 0, -1).transformDirection(at_);
    gun.seen = true;
    clamp(out);
  };
  /** Somebody else's: his own arms take the gun along, and then it is grabbed where it is. */
  holds.hauled = (who, h, f, armed) => {
    const w = world();
    const o = w && go(w, f);
    if (!o || oi !== who || !man) return;
    if (armed) {
      lean(h, o, 9);
      const yaw = h.root.rotation.y;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const mid = h.gun.getWorldPosition(new THREE.Vector3()).sub(h.root.position);
      // How far to his right the gun is, away from the line between them.
      const right = -(mid.x * cos - mid.z * sin);
      const [forth, aside] = [o[0]! + FORTH * o[12]!, o[2]! - right * MIDDLE * o[12]!];
      for (const s of ['L', 'R'] as const) {
        const hand = h.pivots[`hand${s}`]!;
        const p = hand.getWorldPosition(new THREE.Vector3());
        // To the officer's right is away from his own left (+x of his chest).
        p.x += sin * forth - cos * aside;
        p.z += cos * forth + sin * aside;
        p.y += o[1]!;
        hand.getWorldQuaternion(_p);
        const turned = _p.clone().premultiply(_q.setFromAxisAngle(_v.set(sin, 0, cos), o[3]!));
        reach(h, s, p, 1);
        h.pivots[`elbow${s}`]!.updateWorldMatrix(true, false);
        hand.quaternion.copy(h.pivots[`elbow${s}`]!.getWorldQuaternion(_q).invert().multiply(turned));
      }
      h.root.updateMatrixWorld(true);
      _m.copy(h.gun.matrixWorld).multiply(FRONT);
      gun.p.setFromMatrixPosition(_m);
      gun.way.set(0, 0, -1).transformDirection(_m);
      gun.seen = true;
    }
    clamp(o);
  };
}
/** The front of the slide of a pistol in somebody's fist (worldTools.ts). */
const FRONT = new THREE.Matrix4().makeTranslation(0, 0.075, -0.1);

/** For the checks: who is fighting over his gun, what C# says of it, and how far off it his two wrists are (m). */
export const tugged = () => {
  if (oi < 0) return null;
  const off = (['L', 'R'] as const).map((s) =>
    gun.seen && man ? man.h.pivots[`hand${s}`]!.getWorldPosition(_v).distanceTo(gun.p) : -1,
  );
  return { oi, out: Array.from(out), near, off };
};
