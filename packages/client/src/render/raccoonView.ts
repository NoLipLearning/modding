import { CRITTER_POSE, CRITTER_STRIDE } from '@ci/sim';
import type { Frame } from '@ci/sim';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { LOOKS } from './raccoonMesh';
import { FINE, Mover, createRaccoonFlock, type Drawn, type MoveName } from './raccoonRig';
import type { SkinAnswer, SkinJob } from './raccoonWorker';
import { toonUnique } from './style';
import { groundY } from './terrain';

/**
 * The raccoons (sim `critters.ts`) in the call: which of the three builds each one is, where it is
 * between the rules' ten updates a second, and what its body does (`raccoonRig.ts`).
 */
const P = CRITTER_POSE;
/** Two more that no rule asks for: only the menu's film (`preview/menuFilm.ts`) uses them. */
export const SHOW_POSE = { praise: 20, bow: 21 } as const;
const KINDS = Object.values(LOOKS);
/** Room for this many of each build. */
const ROOM = 54;
const FUR = 0x8d8478;
const BACK = 0x5d554d;
const PALE = 0xe9e2d2;
const RED = 0x9c0f12;

type Piece = {
  geo: THREE.BufferGeometry;
  hex: number;
  at?: readonly [number, number, number];
  scale?: readonly [number, number, number];
  rot?: readonly [number, number, number];
  /** Another colour for what faces up. */
  top?: number;
};

/** Everything of one part in a single mesh, painted corner by corner. */
function build(pieces: Piece[]): THREE.BufferGeometry {
  const parts = pieces.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...(p.at ?? [0, 0, 0])),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...(p.rot ?? [0, 0, 0]))),
        new THREE.Vector3(...(p.scale ?? [1, 1, 1])),
      ),
    );
    g.deleteAttribute('uv');
    const n = g.attributes.normal!;
    const out = new Float32Array(n.count * 3);
    const base = new THREE.Color(p.hex);
    const top = new THREE.Color(p.top ?? p.hex);
    for (let i = 0; i < n.count; i++) (n.getY(i) > 0.45 ? top : base).toArray(out, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
    return g;
  });
  return mergeGeometries(parts, false)!;
}
const ball = (r: number, w = 12, h = 9) => new THREE.SphereGeometry(r, w, h);

/** What a shotgun leaves. */
const meatGeo = () =>
  build([
    { geo: new THREE.DodecahedronGeometry(0.12), hex: RED, scale: [1.2, 0.5, 1.4], at: [0, 0.05, -0.06] },
    {
      geo: new THREE.DodecahedronGeometry(0.07),
      hex: 0xc22a26,
      scale: [1, 0.7, 1.2],
      at: [0.09, 0.05, 0.08],
    },
    { geo: new THREE.DodecahedronGeometry(0.06), hex: 0x6e0a0d, at: [-0.1, 0.04, 0.05] },
    ...[-1, 0, 1].map((i): Piece => ({
      geo: new THREE.CylinderGeometry(0.008, 0.008, 0.13, 5),
      hex: PALE,
      at: [i * 0.045, 0.1, -0.05],
      rot: [0.5, 0, i * 0.5],
    })),
    { geo: ball(1, 9, 6), hex: FUR, top: BACK, scale: [0.12, 0.06, 0.1], at: [0, 0.05, -0.17] },
  ]);

type Seen = {
  who: Mover;
  kind: number;
  row: number;
  /** Where it is drawn, how fast that is moving, and the last thing the rules said with when they said it. */
  at: [number, number, number, number];
  v: [number, number, number, number];
  said: [number, number, number, number];
  saidV: [number, number, number, number];
  saidAt: number;
  t: number;
  pose: number;
  since: number;
  move: MoveName;
  tier: number;
  root: THREE.Matrix4;
  pass: number;
  drawn: Drawn;
};

export type RaccoonView = {
  apply(c: Frame['critters'], t: number): void;
  /** Where one of them is drawn (x, y, z, which way it faces), and what it is doing. */
  where(id: number): { at: readonly number[]; move: MoveName } | undefined;
  dispose(): void;
};

const near = (a: number, b: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** As big as the rules think it is, so a shot at its edge is a hit. */
const BULK = 1.12;
/** Metres from the camera to the next skin down. */
const TIERS = [2.5, 6.5] as const;
const CLOSE_UPS = 6;
/** One lying still takes the coarsest skin from here on: a yard full of dead ones was twice the town to draw. */
const STILL = 2;

/** How one is moving when all there is to go by is a single list, as after a jump in the video. */
const going = (d: readonly number[], i: number): [number, number, number, number] => {
  const v = d[i + 5] === P.run ? 3.5 : d[i + 5] === P.walk ? 0.8 : 0;
  return [Math.sin(d[i + 4]!) * v, 0, Math.cos(d[i + 4]!) * v, 0];
};

export function createRaccoonView(scene: THREE.Object3D): RaccoonView {
  const grow = typeof Worker !== 'undefined';
  // The finer skins take a while to grow, so they are made on the side and put on when they are ready.
  const flocks = KINDS.map((k) => createRaccoonFlock(scene, k, ROOM, grow ? FINE.map(() => FINE[2]) : FINE));
  let worker: Worker | null = null;
  if (grow) {
    worker = new Worker(new URL('./raccoonWorker.ts', import.meta.url), { type: 'module' });
    let due = 0;
    worker.onmessage = ({ data }: MessageEvent<SkinAnswer>) => {
      const g = new THREE.BufferGeometry();
      g.setIndex(new THREE.BufferAttribute(data.index, 1));
      for (const [k, [a, n]] of Object.entries(data.parts))
        g.setAttribute(k, new THREE.BufferAttribute(a as Float32Array, n));
      flocks[data.id]!.wear(data.tier, g);
      if (--due) return;
      worker?.terminate();
      worker = null;
    };
    for (const tier of [1, 0] as const)
      KINDS.forEach((look, id) => {
        due++;
        worker!.postMessage({ id, tier, look, fine: FINE[tier] } satisfies SkinJob);
      });
  }
  const meatMat = toonUnique({ vertexColors: true, raw: true });
  const meat = new THREE.InstancedMesh(meatGeo(), meatMat, ROOM * KINDS.length);
  meat.count = 0;
  meat.frustumCulled = false;
  meat.receiveShadow = true;
  scene.add(meat);

  const eye = new THREE.Vector3(0, -99, 0);
  for (const f of flocks)
    for (const m of f.meshes)
      m.onBeforeRender = (_r, _s, cam) => void eye.setFromMatrixPosition(cam.matrixWorld);

  const seen = new Map<number, Seen>();
  const free = KINDS.map(() => Array.from({ length: ROOM }, (_, i) => ROOM - 1 - i));
  const lists: Drawn[][] = KINDS.map(() => []);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let pass = 0;
  let closeUps = 0;
  /** When one of them last went for somebody: from then on the rest are angry too. */
  let fight = -99;

  function draw(d: readonly number[], i: number, t: number): void {
    const id = d[i]!;
    const pose = d[i + 5]!;
    const size = Math.abs(d[i + 6]!) * BULK;
    const kind = id % KINDS.length;
    let c = seen.get(id);
    const jump =
      !c || Math.hypot(d[i + 1]! - c.said[0], d[i + 3]! - c.said[2]) > 1.6 || t < c.t || t - c.t > 0.5;
    if (!c || jump) {
      const row = c ? c.row : free[kind]!.pop();
      if (row === undefined) return;
      const here = (): Seen['at'] => [d[i + 1]!, d[i + 2]!, d[i + 3]!, d[i + 4]!];
      const who = new Mover(flocks[kind]!.joints, id + 1);
      who.quick = 9;
      const root = new THREE.Matrix4();
      c = {
        who, kind, row, at: here(), v: going(d, i), said: here(), saidV: going(d, i), saidAt: t, t, pose, since: t - 9,
        move: 'sniff', tier: 2, root, pass, drawn: { root, who, row, seed: id + 1, noTail: d[i + 6]! < 0 },
      }; // prettier-ignore
      seen.set(id, c);
      c.move = moveOf(c, pose, t);
      who.step(0.5, c.move, Math.hypot(c.v[0], c.v[2]) / size, 0, 60);
    }
    const dt = t - c.t;
    c.t = t;
    if (c.pose !== pose) {
      c.pose = pose;
      c.since = t;
    }
    const lying = pose === P.dead || pose === P.burst;
    const rest = lying && t - c.since > 2.5;
    c.drawn.still = rest && !!c.drawn.still;
    // Ten times a second the rules say where it is. In between it keeps going the way it was going.
    let news = false;
    for (let a = 0; a < 4; a++) if (d[i + 1 + a] !== c.said[a]) news = true;
    if (news) c.drawn.still = false;
    const age = t - c.saidAt;
    if (news) {
      const over = age > 0.15 ? 0.1 : Math.max(0.05, age);
      for (let a = 0; a < 4; a++) {
        const to = a === 3 ? near(c.said[a]!, d[i + 4]!) : d[i + 1 + a]!;
        c.saidV[a] = (to - c.said[a]!) / over;
        c.said[a] = d[i + 1 + a]!;
      }
      c.saidAt = t;
    } else if (age > 0.13) c.saidV.fill(0);
    const ahead = Math.min(0.13, t - c.saidAt);
    // Drawn on a stiff spring with no bounce: it can turn and stop hard, and never jumps to a new speed.
    const w = 16;
    const fade = Math.exp(-w * dt);
    for (let a = 0; a < 4; a++) {
      const to = c.said[a]! + c.saidV[a]! * ahead;
      const go = ahead < 0.13 ? c.saidV[a]! : 0;
      const off = (a === 3 ? near(to, c.at[a]!) : c.at[a]!) - (to - go * dt);
      const q0 = c.v[a]! - go + w * off;
      c.at[a] = to + (off + q0 * dt) * fade;
      c.v[a] = go + (c.v[a]! - go - w * q0 * dt) * fade;
    }
    c.at[1] = Math.max(0, c.at[1]);
    c.root.compose(
      v.set(c.at[0], c.at[1] + groundY(c.at[0], c.at[2]), c.at[2]),
      q.setFromEuler(e.set(0, c.at[3], 0)),
      s.setScalar(size),
    );
    if (pose === P.wind || pose === P.leap) fight = t;
    c.move = moveOf(c, pose, t);

    const far = Math.hypot(c.at[0] - eye.x, c.at[1] - eye.y, c.at[2] - eye.z);
    const edge = (k: 0 | 1) => (rest && k ? STILL : TIERS[k]) + (c.tier <= k ? 0.4 : 0);
    c.tier = !rest && far < edge(0) && closeUps < CLOSE_UPS ? 0 : far < edge(1) ? 1 : 2;
    if (!c.tier) closeUps++;
    const it = c.drawn;
    it.tier = c.tier;
    if (pose === P.burst) {
      it.burst = t - c.since;
      if (meat.count < meat.instanceMatrix.count) meat.setMatrixAt(meat.count++, c.root);
    } else {
      it.burst = undefined;
      it.wound = pose === P.dead ? 1 + ((id + 1) % 3) : 0;
      if (!it.still && dt > 0)
        c.who.step(
          Math.min(0.1, dt),
          c.move,
          Math.hypot(c.v[0], c.v[2]) / size,
          c.at[1] / size,
          c.tier ? 60 : 120,
        );
    }
    lists[kind]!.push(it);
    if (rest) settled.push(it);
  }
  /** Drawn once more and then left as they lie. */
  const settled: Drawn[] = [];

  function moveOf(c: Seen, pose: number, t: number): MoveName {
    if (pose === P.dead || pose === P.burst) return 'dead';
    if (pose === P.wind) return 'crouch';
    if (pose === P.leap) return 'leap';
    if (pose === P.beg) return 'beg';
    if (pose === P.eat) return 'eat';
    if (pose === SHOW_POSE.praise) return 'praise';
    if (pose === SHOW_POSE.bow) return 'bow';
    const angry = t >= fight && t - fight < 6;
    const going = c.move === 'go' || c.move === 'charge';
    if (Math.hypot(c.v[0], c.v[2]) > (going ? 0.1 : 0.2)) return angry && pose === P.run ? 'charge' : 'go';
    return angry ? 'threat' : 'sniff';
  }

  return {
    apply(c, t) {
      pass++;
      closeUps = 0;
      meat.count = 0;
      for (const l of lists) l.length = 0;
      // The ones that are gone make room first.
      const all = c ? [c.up, c.dead] : [];
      for (const list of all)
        for (let i = 0; i < list.length; i += CRITTER_STRIDE) {
          const r = seen.get(list[i]!);
          if (r) r.pass = pass;
        }
      for (const [id, r] of seen)
        if (r.pass !== pass) {
          free[r.kind]!.push(r.row);
          seen.delete(id);
        }
      if (c)
        for (const list of all)
          for (let i = 0; i + CRITTER_STRIDE <= list.length; i += CRITTER_STRIDE) draw(list, i, t);
      flocks.forEach((f, i) => f.draw(lists[i]!));
      for (const it of settled) it.still = true;
      settled.length = 0;
      meat.visible = meat.count > 0;
      meat.instanceMatrix.needsUpdate = true;
    },
    where: (id) => seen.get(id),
    dispose() {
      worker?.terminate();
      for (const f of flocks) f.dispose();
      meat.removeFromParent();
      meat.geometry.dispose();
      meat.dispose();
      meatMat.dispose();
      seen.clear();
    },
  };
}
