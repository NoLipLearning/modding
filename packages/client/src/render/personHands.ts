import * as THREE from 'three';
import { HAND_SIZE } from '@ci/sim';
import {
  cutDigit,
  digitHit,
  drawDigits,
  palmMesh,
  POSE_N,
  digitsLayout,
  stumpRed,
  type Stump,
} from './handRig';
import { POSES, type PoseName } from './handPoses';
import { fingersFor, otherFingers, GRIPS, RIM, HAND, HAND_AT } from './grips';

/**
 * Real fingers for everybody. The sculpted hand is one closed mitten; up close it is swapped for the
 * officer's jointed hand at the same size and colour, whose fingers bend: open while talking, pointing,
 * a fist, closed round whatever is held. Far away the mitten stays. A round that meets a finger takes it
 * off where it hit; one in the palm leaves a hole there. The other fingers go on moving.
 */
export type HandUse = {
  /** What the right hand holds, by name (`gun` and `knife` too). */
  hold?: string;
  /** The gesture each hand is making (a beat's name), left then right. */
  doing?: readonly [string | null, string | null];
  /** Which hands are on a steering wheel: they close round it. */
  wheel?: readonly [boolean, boolean];
  /** The left hand has hold of it too (secondHand.ts). */
  both?: boolean;
  /** How far each elbow is bent, 0 or more: a raised hand opens. */
  bent: readonly [number, number];
};
export type PersonHands = {
  /** Shows the fingers (or the mittens) and moves them on to time `t`. */
  step(t: number, on: boolean, use: HandUse, body?: boolean): void;
  /** Blood round a hole dug at `at` (the hand joint's space), `r` across in the same units. */
  wound(side: 'L' | 'R', at: THREE.Vector3Like, r: number): void;
  /** A round through that hand, from `at` along `dir` in the hand joint's space. True when a finger went. */
  shot(side: 'L' | 'R', at: THREE.Vector3Like, dir: THREE.Vector3Like): boolean;
  heal(): void;
  /** The body was re-made or re-dressed: new mittens, new colour. */
  dress(): void;
  shown(): boolean;
};

/** What the fingers do in a gesture. Anything not here is an open, talking hand. */
const DOING: Partial<Record<string, PoseName>> = {
  clasp: 'hook',
  point: 'point',
  pointDown: 'point',
  noNo: 'point',
  outThere: 'pointSoft',
  temple: 'pointSoft',
  thumb: 'thumbUp',
  chop: 'flat',
  chops: 'flat',
  slap: 'flat',
  stop: 'splay',
  whoa: 'splay',
  startle: 'splay',
  duck: 'splay',
  pushDoor: 'press',
  openUp: 'splay',
  fling: 'splay',
  wave: 'splay',
  thisBig: 'reach',
  facepalm: 'press',
  self: 'press',
  pinch: 'ring',
  count: 'two',
  beckon: 'crook',
  fistShake: 'fist',
  write: 'pen',
  scratch: 'reach',
  rubNeckOnce: 'reach',
  rubHands: 'soft',
  plead: 'flat',
};
/** Size and place of the jointed hand on the arm, matched to the mitten it stands in for. */
const SIZE = HAND / (2.2 * HAND_SIZE); // for each unit of the mitten's own scale
export const FEM = 0.86;
/** Fingers get there about this fast (per second). */
const RATE = 14;
const TURN = {
  L: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, Math.PI / 2, 0, 'YXZ')),
  R: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, -Math.PI / 2, 0, 'YXZ')),
};

/** The biggest hole in a palm, in the jointed hand's units (it is about 0.08 wide). */
const HOLE = 0.011;
const BLOOD = new THREE.Color(0x7a0c0a);
const DARK = new THREE.Color(0x1c0202);
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** The colour most of the mitten has: its skin or glove, also when there is a bloody hole in it. */
function commonest(c: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): [number, number, number] {
  const seen = new Map<string, number>();
  let best = 0;
  let most = 0;
  for (let i = 0; i < c.count; i++) {
    const key = `${c.getX(i).toFixed(3)},${c.getY(i).toFixed(3)},${c.getZ(i).toFixed(3)}`;
    const n = (seen.get(key) ?? 0) + 1;
    seen.set(key, n);
    if (n > most) [most, best] = [n, i];
  }
  return [c.getX(best), c.getY(best), c.getZ(best)];
}

type Hand = {
  side: 'L' | 'R';
  mesh: THREE.Mesh | null;
  mitt: THREE.Mesh | null;
  now: Float32Array;
  drawn: Float32Array;
  /** Fingers shot off, and holes: where (the jointed hand's own space) and how big. */
  stumps: Stump[];
  holes: { at: THREE.Vector3; r: number }[];
};

export function createPersonHands(
  joint: Record<'L' | 'R', THREE.Object3D>,
  mittOf: (side: 'L' | 'R') => THREE.Mesh | undefined,
  fem: () => boolean,
): PersonHands {
  const hands: Hand[] = (['L', 'R'] as const).map((side) => ({
    side,
    mesh: null,
    mitt: null,
    now: Float32Array.from(POSES.loose),
    drawn: new Float32Array(POSE_N).fill(NaN),
    stumps: [],
    holes: [],
  }));
  let last = 0;
  let on = false;

  const build = (h: Hand): THREE.Mesh => {
    const d = digitsLayout(h.side === 'L');
    const palm = palmMesh(h.side === 'L');
    const n = d.verts + palm.position.length / 3;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(n * 3);
    const nor = new Float32Array(n * 3);
    pos.set(palm.position, d.verts * 3);
    nor.set(palm.normal, d.verts * 3);
    const index = new Uint32Array(d.index.length + palm.index.length);
    index.set(d.index);
    palm.index.forEach((v, i) => (index[d.index.length + i] = v + d.verts));
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    geo.setIndex(new THREE.BufferAttribute(index, 1));
    // Any bend of the fingers fits in this.
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.09, 0), 0.15);
    const mesh = new THREE.Mesh(geo, h.mitt!.material);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.quaternion.copy(TURN[h.side]);
    mesh.name = `fingers${h.side}`;
    joint[h.side].add(mesh);
    return mesh;
  };
  const colour = (h: Hand) => {
    const mesh = h.mesh!;
    const from = h.mitt!.geometry.getAttribute('color');
    const [r, g, b] = commonest(from);
    // No skin is as dark as a black glove, and no nails show through one.
    const gloved = Math.max(r, g, b) < 0.05;
    const to = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const { nails, verts: palmFrom } = digitsLayout(h.side === 'L');
    const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < to.count; i++) {
      const k = nails[i] && !gloved ? 0.25 : 0;
      _c.setRGB(r + (1 - r) * k, g + (1 - g) * k * 0.8, b + (1 - b) * k * 0.8);
      for (const s of h.stumps) _c.lerp(BLOOD, stumpRed(i, s));
      if (i >= palmFrom)
        for (const o of h.holes) {
          const far = _v.fromBufferAttribute(p, i).distanceTo(o.at) / o.r;
          if (far < 1) _c.copy(DARK);
          else if (far < 2.4) _c.lerp(BLOOD, Math.min(1, (2.4 - far) * 1.4));
        }
      to.setXYZ(i, _c.r, _c.g, _c.b);
    }
    to.needsUpdate = true;
    mesh.position.set(...HAND_AT);
  };
  /** How big the jointed hand is drawn on the arm. Bigger hands (the grill call's trip) are bigger fingers too. */
  const sizeOf = (h: Hand) => SIZE * (h.mitt ?? mittOf(h.side))!.scale.x * (fem() ? FEM : 1);
  /** From the hand joint's space to the jointed hand's own. */
  const own = (h: Hand, v: THREE.Vector3, place: boolean) => {
    if (place) v.sub(_v.set(...HAND_AT));
    v.applyQuaternion(_q.copy(TURN[h.side]).invert());
    return place ? v.divideScalar(sizeOf(h)) : v.normalize();
  };
  const redo = (h: Hand) => {
    h.drawn.fill(NaN);
    if (h.mesh) colour(h);
  };
  const show = (h: Hand, live: boolean) => {
    if (!live && !h.mesh) return;
    if (!h.mitt) h.mitt = mittOf(h.side) ?? null;
    if (!h.mitt) return;
    if (!h.mesh) {
      h.mesh = build(h);
      colour(h);
    }
    if (h.mesh.visible === live && h.mitt.visible !== live) return;
    h.mesh.visible = live;
    if (live) h.mitt.visible = false;
  };

  return {
    step(t, want, use, body = true) {
      if (!want && on) for (const h of hands) if (h.mitt && h.mesh?.visible) h.mitt.visible = body;
      on = want;
      const dt = t - last;
      last = t;
      const k = dt < 0 || dt > 0.5 ? 1 : 1 - Math.exp(-RATE * dt);
      hands.forEach((h, i) => {
        show(h, want);
        if (!want || !h.mesh) return;
        h.mesh.scale.setScalar(sizeOf(h));
        const act = use.doing?.[i];
        const bent = use.bent[i]! > 0.7;
        const grip = use.hold ? GRIPS[use.hold] : undefined;
        let goal: ArrayLike<number>;
        if (use.hold && i) goal = grip ? fingersFor(grip) : POSES.hook;
        else if (use.both && grip) goal = otherFingers(grip);
        else if (act) goal = POSES[DOING[act] ?? 'open'];
        else if (use.wheel?.[i]) goal = fingersFor(RIM);
        else if (grip?.both && bent) goal = fingersFor(grip);
        else goal = bent ? POSES.open : POSES.loose;
        let moved = false;
        for (let j = 0; j < POSE_N; j++) {
          h.now[j]! += (goal[j]! - h.now[j]!) * k;
          if (!(Math.abs(h.now[j]! - h.drawn[j]!) < 0.012)) moved = true;
        }
        if (!moved) return;
        h.drawn.set(h.now);
        const p = h.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
        const n = h.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
        drawDigits(h.now, h.side === 'L' ? -1 : 1, p.array as Float32Array, n.array as Float32Array);
        for (const s of h.stumps) cutDigit(p.array as Float32Array, n.array as Float32Array, s);
        const verts = digitsLayout(h.side === 'L').verts * 3;
        for (const a of [p, n]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, verts);
          a.needsUpdate = true;
        }
      });
    },
    wound(side, at, r) {
      const h = hands[side === 'L' ? 0 : 1]!;
      if (h.holes.length > 11 || !mittOf(side)) return;
      const spot = own(h, new THREE.Vector3().copy(at as THREE.Vector3), true);
      h.holes.push({ at: spot, r: Math.min(HOLE, r / sizeOf(h)) });
      if (h.mesh) colour(h);
    },
    shot(side, at, dir) {
      const h = hands[side === 'L' ? 0 : 1]!;
      if (!mittOf(side)) return false;
      const o = own(h, new THREE.Vector3().copy(at as THREE.Vector3), true);
      const d = own(h, new THREE.Vector3().copy(dir as THREE.Vector3), false);
      const { verts } = digitsLayout(side === 'L');
      const p = new Float32Array(verts * 3);
      const n = new Float32Array(verts * 3);
      drawDigits(h.now, side === 'L' ? -1 : 1, p, n);
      for (const s of h.stumps) cutDigit(p, n, s);
      const s = digitHit(p, o, d);
      if (!s) return false;
      h.stumps = [...h.stumps.filter((k) => k.digit !== s.digit), s];
      redo(h);
      return true;
    },
    heal() {
      for (const h of hands) {
        if (!h.stumps.length && !h.holes.length) continue;
        h.stumps = [];
        h.holes = [];
        redo(h);
      }
    },
    dress() {
      for (const h of hands) {
        const was = h.mesh?.visible;
        h.mitt = mittOf(h.side) ?? null;
        if (!h.mesh || !h.mitt) continue;
        colour(h);
        if (was) h.mitt.visible = false;
      }
    },
    shown: () => on,
  };
}
