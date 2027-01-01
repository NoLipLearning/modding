/**
 * Pulling somebody out of a brawl: the officer's hands on his arm, and the two of them hauling on it. Whether the hand can be
 * on him and what it does to both bodies is worked out in C# (Assets/Scripts/Haul.cs, `globalThis.hosts.grip`), laid on the
 * game's own bodies here. For the eye only: the rules say who has whom (`world.pull`), where they go and when he is loose
 * again. Out of arm's length there is no hand on him, and none is drawn. Without --new-pull, or in a browser, as ever.
 */
import * as THREE from 'three';
import { BODY_SCALE, isHeld, RIG, type Frame, type World } from '@ci/sim';
import type { HandPose } from '../../client/src/render/gestures';
import { holds } from '../../client/src/render/holds';
import type { HumanView } from '../../client/src/render/humanView';
import { spot } from './balance';
import { handOn, live, officerIn, onArm, reach, SHOULDER, UP, type OnArm } from './grip';

export type HaulHost = {
  HaulClear(): void;
  /** False: as ever. */
  Pulls?: boolean;
  /** What goes in and comes out is written down at `Step` in Haul.cs. */
  Haul(who: number, t: number, held: boolean, dist: number, ahead: number, left: number, to: Float32Array): void; // prettier-ignore
};
const host = () =>
  (globalThis as unknown as { hosts?: { grip?: Partial<HaulHost> } }).hosts?.grip as HaulHost;

const OUT = 12;
const ARM = (RIG.upperArm + RIG.foreArm) * BODY_SCALE - 0.012;
/** How far up his forearm the other hand closes: right behind the elbow. */
const HIGH = 0.8;
/** How high an officer's shoulders are (m). */
const SHOULDERS = 0.98;
/** Where the player's own hands do it, from his lens (m): low at his side, so that the man's hand isn't in front of his own face. And how far they reach from it. */
const OWN = { x: 0.44, y: -0.3, z: -0.62, long: 0.95 };

type Man = {
  id: string;
  n: number;
  oi: number;
  a: Float32Array;
  b: Float32Array;
  out: Float32Array;
  at: number;
  before: number;
  /** On his arm: the hand by his wrist, and the one behind his elbow. */
  low: OnArm;
  high: OnArm;
  /** Is the far one within reach (0 to 1)? */
  both: number;
  /** How far each closed hand of a partner is from where it should be, for the checks (m). */
  off: number;
  /** From him to the officer. */
  way: THREE.Vector3;
};
const men = new Map<string, Man>();
/** Whose lens this computer looks through, and where that was. */
const own = { oi: -1, p: new THREE.Vector3(), q: new THREE.Quaternion() };
let film: readonly Frame[] | null = null;

const flat = (who: string) => (who === 'driver' ? 'suspect:0' : who);
/** A number of his own that is the same on both computers. */
const number = (w: World, id: string) =>
  id === 'driver' ? 0 : 1 + w.civilians.findIndex((c) => c.id === id);

/** Worked out once a tick of the call, and shown in between, so that it is the same for everybody who watches. */
function go(w: World, id: string, f: Frame): Man | null {
  const { frames } = w;
  if (frames !== film) {
    film = frames;
    men.clear();
    host().HaulClear();
  }
  let m = men.get(id);
  const held = isHeld(w, id);
  if (!m) {
    if (!held) return null;
    m = { id, n: number(w, id), oi: -1, a: new Float32Array(OUT), b: new Float32Array(OUT), out: new Float32Array(OUT), at: -1, before: -1, low: onArm(f.t), high: onArm(f.t), both: 0, off: 0, way: new THREE.Vector3() }; // prettier-ignore
    men.set(id, m);
  }
  if (held) m.oi = w.pull!.held[id]!.oi;
  if (f.t < m.before - 0.05) m.at = -1;
  for (let i = m.at < 0 ? frames.length - 1 : Math.max(0, frames.length - 15); i < frames.length; i++) {
    const tick = frames[i]!;
    if (tick.t <= m.at + 1e-4) continue;
    const p = spot(w, tick, flat(id));
    const o = officerIn(tick, m.oi);
    if (!p || !o) continue;
    const [dx, dz] = [o.pos.x - p.x, o.pos.z - p.z];
    const d = Math.hypot(dx, dz) || 1e-3;
    const [sin, cos] = [Math.sin(p.yaw), Math.cos(p.yaw)];
    [m.a, m.b] = [m.b, m.a];
    const on = held && o.alive && !o.seated;
    host().Haul(m.n, tick.t, on, d, (dx * sin + dz * cos) / d, (dx * cos - dz * sin) / d, m.b);
    m.before = m.at < 0 ? tick.t - 1 / 30 : m.at;
    m.at = tick.t;
  }
  if (!held && !m.b[11]) {
    men.delete(id);
    return null;
  }
  const u = Math.min(1, Math.max(0, (f.t - m.before) / (m.at - m.before || 1)));
  for (let i = 0; i < OUT; i++) m.out[i] = m.a[i]! + (m.b[i]! - m.a[i]!) * u;
  // A side is one or the other, never in between.
  m.out[1] = m.b[1]!;
  return m;
}

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _to = new THREE.Vector3();
const _from = new THREE.Vector3();
const Y = new THREE.Vector3(0, 1, 0);

const lean = (h: HumanView, o: ArrayLike<number>, i: number) => {
  h.pivots.spine!.quaternion.multiply(_q.setFromEuler(_e.set(o[i]!, o[i + 1]!, o[i + 2]!, 'YXZ')));
  h.root.updateMatrixWorld(true);
};

/** The hand that has his wrist: his right one, or the left if there is something in it. */
const hand = (o: { weapon: number }) => (o.weapon ? 'L' : 'R');

/** The man has just been posed: he hangs on the officer's arm, and his own goes out to him. */
function pulled(world: () => World | null, id: string, h: HumanView, f: Frame, free: boolean): void {
  const w = world();
  if (!live(w, f)) return;
  const m = go(w, id, f);
  if (!m) return;
  const o = m.out;
  const by = officerIn(f, m.oi);
  if (!by || !free) return void (o[0] = 0);
  m.way.set(by.pos.x - h.root.position.x, 0, by.pos.z - h.root.position.z).normalize();
  h.root.position.addScaledVector(m.way, o[8]!);
  lean(h, o, 2);
  const k = o[0]!;
  if (!k) return;
  const s = o[1]! > 0 ? 'L' : 'R';
  h.pivots[`shoulder${s}`]!.getWorldPosition(_to);
  let mine: number;
  if (own.oi === m.oi) {
    // In the player's own view: up in front of his lens, on the side his arm is on anyway.
    const side = _a.subVectors(_to, own.p).applyQuaternion(_q.copy(own.q).invert()).x < 0 ? -1 : 1;
    _from
      .set(OWN.x * side, OWN.y, OWN.z)
      .applyQuaternion(own.q)
      .add(own.p);
    mine = _from.distanceTo(_to);
  } else {
    _from
      .set(SHOULDER.x * (by.weapon ? -1 : 1), SHOULDERS, 0)
      .applyAxisAngle(Y, by.yaw)
      .add(_a.set(by.pos.x, by.pos.y, by.pos.z))
      .addScaledVector(m.way, -o[9]!);
    mine = _from.distanceTo(_to) - ARM * 0.72;
  }
  // Stretched as far as there is something to stretch it for, and it sags less the harder they haul.
  _b.copy(_to).lerp(_from, Math.min(1, Math.min(ARM, Math.max(0.2, mine)) / _from.distanceTo(_to)));
  _b.y -= 0.05 * (1 - Math.min(1, Math.abs(o[10]!)));
  // With a chair in that hand he is taken above the elbow, and the chair stays where it is: not in the officer's face.
  const full = s === 'R' && f.civilians?.[m.n - 1]?.hold;
  if (!full) reach(h, s, _b, k);
  h.root.updateMatrixWorld(true);
  const elbow = h.pivots[`${full ? 'shoulder' : 'elbow'}${s}`]!.getWorldPosition(_a);
  const wrist = h.pivots[`${full ? 'elbow' : 'hand'}${s}`]!.getWorldPosition(_b);
  for (const [on, up] of [
    [m.low, own.oi === m.oi ? UP : 0.12],
    [m.high, HIGH],
  ] as const) {
    // prettier-ignore
    on.p.lerpVectors(wrist, elbow, up);
    on.up.subVectors(elbow, wrist).normalize();
    on.close = k;
  }
  if (own.oi === m.oi) m.both = near(OWN.long - own.p.distanceTo(m.high.p));
}
const near = (spare: number) => Math.max(0, Math.min(1, spare / 0.08));

/** An officer the others see has just been posed: he leans into it, and his hands go to the man's arm as it is drawn now. */
function pulls(m: Man, h: HumanView, by: Frame['officer']): void {
  h.root.position.addScaledVector(m.way, -m.out[9]!);
  lean(h, m.out, 5);
  const k = m.out[0]!;
  if (!k) return;
  const one = hand(by);
  reach(h, one, m.low.p, k);
  if (one === 'R') {
    m.both = near(ARM + 0.06 - h.pivots.shoulderL!.getWorldPosition(_a).distanceTo(m.high.p));
    if (m.both) reach(h, 'L', m.high.p, k * m.both);
  }
  h.root.updateMatrixWorld(true);
  m.off = h.pivots[`hand${one}`]!.getWorldPosition(_a).distanceTo(m.low.p);
}

export function haul(world: () => World | null): void {
  if (!host()?.Haul || host().Pulls === false) return;
  const { body, hauled, lens } = holds;
  holds.body = (id, h, f, free, cuffed) => {
    body?.(id, h, f, free, cuffed);
    if (!id) pulled(world, 'driver', h, f, free && !cuffed);
  };
  holds.bystander = (id, h, f, free) => pulled(world, id, h, f, free);
  const his = (oi: number) => {
    for (const m of men.values()) if (m.oi === oi && m.out[11]) return m;
    return undefined;
  };
  holds.hauled = (oi, h, f, armed) => {
    hauled?.(oi, h, f, armed);
    const m = his(oi);
    const by = officerIn(f, oi);
    if (m && by && live(world(), f)) pulls(m, h, by);
  };
  holds.lens = (oi, cam, f) => {
    lens?.(oi, cam, f);
    own.oi = oi;
    own.p.copy(cam.position);
    own.q.copy(cam.quaternion);
    const m = his(oi);
    if (!m || !live(world(), f)) return;
    // He throws himself at it, and it comes up the officer's own arm.
    cam.quaternion.multiply(_q.setFromEuler(_e.set(-0.035 * m.out[10]!, 0, 0.03 * m.out[10]! * m.out[1]!)));
    cam.updateMatrixWorld();
  };
  holds.haul = (oi, cam): HandPose[] | null => {
    const m = his(oi);
    if (!m || !m.out[0] || !live(world(), film![film!.length - 1]!)) return null;
    cam.updateMatrixWorld();
    const drop = 0.9 * (1 - m.out[0]);
    const armed = !!world()!.officers[oi]?.weapon;
    const low = handOn(m.low, armed ? 0 : 1, cam, m.at, drop);
    return armed ? [low] : [low, handOn(m.high, 0, cam, m.at, drop + 0.7 * (1 - m.both))];
  };
}

/** For the checks: who is being hauled by whom, what C# says of it, and how far off a partner's hand is (m). */
export const hauling = () =>
  [...men.values()].map((m) => ({ id: m.id, oi: m.oi, out: Array.from(m.out), both: m.both, off: m.off }));
