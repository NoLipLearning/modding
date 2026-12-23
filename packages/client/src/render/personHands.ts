import * as THREE from 'three';
import { drawDigits, palmMesh, POSE_N, digitsLayout } from './handRig';
import { POSES, type PoseName } from './handPoses';

/**
 * Real fingers for everybody. The sculpted hand is one closed mitten; up close it is swapped for the
 * officer's jointed hand at the same size and colour, whose fingers bend: open while talking, pointing,
 * a fist, closed round whatever is held. Far away, and on a hand that has been shot, the mitten stays.
 */
export type HandUse = {
  /** What the right hand holds, by name (`gun` and `knife` too). */
  hold?: string;
  /** The gesture each hand is making (a beat's name), left then right. */
  doing?: readonly [string | null, string | null];
  /** How far each elbow is bent, 0 or more: a raised hand opens. */
  bent: readonly [number, number];
};
export type PersonHands = {
  /** Shows the fingers (or the mittens) and moves them on to time `t`. */
  step(t: number, on: boolean, use: HandUse, body?: boolean): void;
  /** That hand has been shot: the mitten with its wound stays from now on. */
  wound(side: 'L' | 'R'): void;
  heal(): void;
  /** The body was re-made or re-dressed: new mittens, new colour. */
  dress(): void;
  shown(): boolean;
};

/** What the fingers do in a gesture. Anything not here is an open, talking hand. */
const DOING: Partial<Record<string, PoseName>> = {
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
/** How the fingers close on what is held: thin flat things are pinched, trays and pads carried, the rest gripped. */
const PINCHED = [
  'pen',
  'keys',
  'licence',
  'papers',
  'envelope',
  'baggie',
  'pinchedPistol',
  'cookie',
  'receipt',
  'ticket',
  'insurance',
];
const CARRIED = ['clipboard', 'folder', 'pizzaBox', 'box', 'tray', 'book', 'notebook', 'ticketBook'];
export function gripFor(hold: string): PoseName {
  if (PINCHED.includes(hold)) return 'pinch';
  if (CARRIED.includes(hold)) return 'tray';
  return 'hook';
}

/** Size and place of the jointed hand on the arm, matched to the mitten it stands in for. */
const SIZE = 2.15 / 2.2; // for each unit of the mitten's own scale
const LIFT = -0.02;
const FEM = 0.86;
/** Fingers get there about this fast (per second). */
const RATE = 14;
const TURN = {
  L: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, Math.PI / 2, 0, 'YXZ')),
  R: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, -Math.PI / 2, 0, 'YXZ')),
};

type Hand = {
  side: 'L' | 'R';
  mesh: THREE.Mesh | null;
  mitt: THREE.Mesh | null;
  now: Float32Array;
  drawn: Float32Array;
  hurt: boolean;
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
    hurt: false,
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
    const [r, g, b] = [from.getX(0), from.getY(0), from.getZ(0)];
    const to = mesh.geometry.getAttribute('color') as THREE.BufferAttribute;
    const nails = digitsLayout(h.side === 'L').nails;
    for (let i = 0; i < to.count; i++) {
      const k = nails[i] ? 0.25 : 0;
      to.setXYZ(i, r + (1 - r) * k, g + (1 - g) * k * 0.8, b + (1 - b) * k * 0.8);
    }
    to.needsUpdate = true;
    mesh.position.set(0, LIFT, 0.01);
  };
  const show = (h: Hand, want: boolean) => {
    const live = want && !h.hurt;
    if (!live && !h.mesh) return;
    if (!h.mitt) h.mitt = mittOf(h.side) ?? null;
    if (!h.mitt) return;
    if (!h.mesh) {
      h.mesh = build(h);
      colour(h);
    }
    if (h.mesh.visible === live && h.mitt.visible !== live) return;
    h.mesh.visible = live;
    h.mitt.visible = want ? !live : h.mitt.visible;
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
        if (!want || h.hurt || !h.mesh) return;
        // Bigger hands (the grill call's trip) are bigger fingers too.
        h.mesh.scale.setScalar(SIZE * h.mitt!.scale.x * (fem() ? FEM : 1));
        const act = use.doing?.[i];
        const name: PoseName =
          i && use.hold
            ? gripFor(use.hold)
            : act
              ? (DOING[act] ?? 'open')
              : use.bent[i]! > 0.7
                ? 'open'
                : 'loose';
        const goal = POSES[name];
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
        const verts = digitsLayout(h.side === 'L').verts * 3;
        for (const a of [p, n]) {
          a.clearUpdateRanges();
          a.addUpdateRange(0, verts);
          a.needsUpdate = true;
        }
      });
    },
    wound(side) {
      const h = hands[side === 'L' ? 0 : 1]!;
      h.hurt = true;
      if (h.mesh?.visible) {
        h.mesh.visible = false;
        if (h.mitt) h.mitt.visible = true;
      }
    },
    heal() {
      for (const h of hands) h.hurt = false;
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
