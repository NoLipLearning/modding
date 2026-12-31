import { viewPass } from './viewPass';
const animals = viewPass('animals', 4096);
import { CRITTER_POSE, CRITTER_STRIDE } from '@ci/sim';
import type { Frame } from '@ci/sim';
import type { SimEvent } from '@ci/shared';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { floorFrom, onSlope } from './animalFloor';
import { Flop, type FlopPart } from './flop';
import { flopMeets } from './flopMeets';
import { LOOKS } from './raccoonMesh';
import { FINE, Mover, WOUNDS, createRaccoonFlock, type Drawn, type MoveName, type Wound } from './raccoonRig';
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
  /** Falling or lying there (`flop.ts`), and the spot on the ground its points are counted from. */
  flop?: Flop;
  from: THREE.Vector3;
  /** Getting back on its feet since then. */
  rising?: number;
};
type Hit = Extract<SimEvent, { type: 'critterHit' }>;
/** Everything that has hit one of them: the holes, the legs it can't use, and the last blow. */
type Hurt = { wounds: Wound[]; legs: { bit: number; at: number }[]; blows: Hit[] };
/** How hard each thing throws it (m/s). */
const PUSH: Record<Hit['by'], number> = {
  gun: 2.6,
  rifle: 4.4,
  shotgun: 5.2,
  beanbag: 4.6,
  taser: 0.7,
  punch: 4.2,
  car: 4.2,
};
/** How far the blood spreads round a hole. */
const BLEEDS: Record<string, number> = { head: 0.055, body: 0.075, tail: 0.042, leg: 0.045 };
const RISE_S = 0.45;

/** Where one hangs on: on somebody's chest, facing him. */
export type Perch = { x: number; y: number; z: number; yaw: number };
/** The officer this one is hanging on to, or -1. */
const heldBy = (pose: number) => (pose >= P.cling && pose < P.cling + 4 ? pose - P.cling : -1);

export type RaccoonView = {
  /** `on`: where one hanging on to officer `oi` sits. */
  apply(c: Frame['critters'], t: number, on?: (oi: number) => Perch | undefined): void;
  /** One of them was hit: it falls from there, and there is a hole where the round went in. */
  hit(e: SimEvent): void;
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
  const turn = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  let pass = 0;
  let was = -99;
  let closeUps = 0;
  /** When one of them last went for somebody: from then on the rest are angry too. */
  let fight = -99;
  let perch: ((oi: number) => Perch | undefined) | undefined;

  function draw(d: readonly number[], i: number, t: number): void {
    const id = d[i]!;
    const pose = d[i + 5]!;
    const size = Math.abs(d[i + 6]!) * BULK;
    const kind = id % KINDS.length;
    let c = seen.get(id);
    // One that has been lying there all along stays as it lies, however long the picture hung.
    const laid = !!c?.flop?.asleep && pose === P.dead && c.pose === pose && c.since <= t;
    const jump =
      !c ||
      Math.hypot(d[i + 1]! - c.said[0], d[i + 3]! - c.said[2]) > 1.6 ||
      (!laid && (t < c.t || t - c.t > 0.5));
    if (!c || jump) {
      const row = c ? c.row : free[kind]!.pop();
      if (row === undefined) return;
      const here = (): Seen['at'] => [d[i + 1]!, d[i + 2]!, d[i + 3]!, d[i + 4]!];
      const who = new Mover(flocks[kind]!.joints, id + 1);
      who.quick = 9;
      const root = new THREE.Matrix4();
      c = {
        who, kind, row, at: here(), v: going(d, i), said: here(), saidV: going(d, i), saidAt: t, t, pose, since: t - 9,
        move: 'sniff', tier: 2, root, pass, from: new THREE.Vector3(), drawn: { root, who, row, seed: id + 1, noTail: d[i + 6]! < 0 },
      }; // prettier-ignore
      seen.set(id, c);
      c.move = moveOf(c, pose, t);
      who.step(0.5, c.move, Math.hypot(c.v[0], c.v[2]) / size, 0, 60);
    }
    const dt = Math.max(0, t - c.t);
    c.t = t;
    if (c.pose !== pose) {
      c.pose = pose;
      c.since = t;
    }
    const lying = pose === P.dead || pose === P.down;
    // Ten times a second the rules say where it is. In between it keeps going the way it was going.
    let news = false;
    for (let a = 0; a < 4; a++) if (d[i + 1 + a] !== c.said[a]) news = true;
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
    if (animals) {
      const d = animals.data;
      d.set([dt, ahead, w]);
      d.set(c.said, 3);
      d.set(c.saidV, 7);
      d.set(c.at, 11);
      d.set(c.v, 15);
      animals.run(5, 19, 19);
      for (let i = 0; i < 4; i++) {
        c.at[i] = d[i + 11]!;
        c.v[i] = d[i + 15]!;
      }
    } else
      for (let a = 0; a < 4; a++) {
        const to = c.said[a]! + c.saidV[a]! * ahead;
        const go = ahead < 0.13 ? c.saidV[a]! : 0;
        const off = (a === 3 ? near(to, c.at[a]!) : c.at[a]!) - (to - go * dt);
        const q0 = c.v[a]! - go + w * off;
        c.at[a] = to + (off + q0 * dt) * fade;
        c.v[a] = go + (c.v[a]! - go - w * q0 * dt) * fade;
      }
    // Hanging on to somebody: wherever he is in this very picture, not where the rules last said.
    const on = heldBy(pose) >= 0 ? perch?.(heldBy(pose)) : undefined;
    if (on) {
      c.at = [on.x, on.y - groundY(on.x, on.z), on.z, on.yaw];
      c.v = [0, 0, 0, 0];
    }
    c.at[1] = Math.max(0, c.at[1]);
    stand(c, size);
    const h = hurt.get(id);
    fall(c, id, lying, size, t, jump, dt);
    const spread = !h?.wounds.length || t - h.wounds.at(-1)!.at > 1.8;
    const rest = pose === P.burst ? t - c.since > 2.5 : pose === P.dead && !!c.flop?.asleep && spread;
    c.drawn.still = rest && !!c.drawn.still;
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
      it.wounds = h?.wounds;
      it.now = t;
      it.awake = pose !== P.dead;
      c.who.hurt = h ? h.legs.reduce((n, l) => n | l.bit, 0) : 0;
      if (!lying && dt > 0)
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
  const hurt = new Map<number, Hurt>();
  const stand = (c: Seen, size: number) =>
    c.root.compose(
      v.set(c.at[0], c.at[1] + groundY(c.at[0], c.at[2]), c.at[2]),
      onSlope(q, c.at[0], c.at[2], 0.16 * size).multiply(turn.setFromEuler(e.set(0, c.at[3], 0))),
      s.setScalar(size),
    );
  /** The points its body would have on its feet, counted from `c.from`. */
  const upright = (c: Seen, size: number): Float64Array => {
    const p = flocks[c.kind]!.pointsOf({ root: c.root, who: c.who });
    for (let i = 0; i < p.length; i += 3)
      v.fromArray(p, i).applyMatrix4(c.root).sub(c.from).divideScalar(size).toArray(p, i);
    // It falls on flat ground; the hill is put back under it when it is drawn.
    for (let i = 0; i < p.length; i += 3) p[i + 1]! -= c.drawn.floor!(p[i]!, p[i + 2]!);
    return p;
  };
  const blow = (c: Seen, b: Hit, share = 1) => {
    c.flop!.hit((b.part ?? 'body') as FlopPart, b.dir, PUSH[b.by] * share, b.by === 'taser');
    c.drawn.still = false;
  };

  /** Down it goes: its own pose and speed, whatever hit it, and the ground. Up again if it is only stunned. */
  function fall(
    c: Seen,
    id: number,
    lying: boolean,
    size: number,
    t: number,
    jump: boolean,
    dt: number,
  ): void {
    const it = c.drawn;
    if (jump) c.flop = c.rising = undefined;
    if (lying && (!c.flop || c.rising !== undefined)) {
      const old = c.rising === undefined ? undefined : c.flop;
      c.rising = undefined;
      if (!old) {
        c.from.set(c.at[0], groundY(c.at[0], c.at[2]), c.at[2]);
        it.floor = floorFrom({ x: c.at[0], z: c.at[2] }, size);
        c.flop = new Flop(flocks[c.kind]!.spec, size, id * 7919 + 13, 0, flopMeets(c.from, size));
        c.flop.start(upright(c, size), [c.v[0], c.v[1], c.v[2]]);
      }
      const last = hurt.get(id)?.blows.at(-1);
      if (last && (jump || Math.abs(last.t - t) < 0.3)) blow(c, last);
      else if (jump) c.flop!.hit('body', { x: Math.sin(id * 2.4), y: 0, z: Math.cos(id * 2.4) }, 2.4);
      // Seen for the first time already lying there: let it land first.
      if (jump) for (let i = 0; i < 90 && !c.flop!.asleep; i++) c.flop!.step(1 / 30, 0, 0);
    }
    if (c.flop && !lying) {
      c.rising ??= t;
      const k = (t - c.rising) / RISE_S;
      if (k >= 1) c.flop = c.rising = undefined;
      else c.flop.climb(upright(c, size), 0.04 + 0.96 * k * k);
    }
    it.flop = c.flop?.p;
    if (!c.flop) return;
    if (dt > 0 && !jump)
      c.flop.step(
        Math.min(0.1, dt),
        (c.at[0] - c.from.x) / size,
        (c.at[2] - c.from.z) / size,
        c.at[1] / size,
      );
    c.root.compose(c.from, q.identity(), s.setScalar(size));
  }

  /** Drawn once more and then left as they lie. */
  const settled: Drawn[] = [];

  function moveOf(c: Seen, pose: number, t: number): MoveName {
    if (pose === P.dead || pose === P.burst || pose === P.down) return 'crouch';
    if (pose === P.wind) return 'crouch';
    if (pose === P.leap) return 'leap';
    if (pose === P.beg || heldBy(pose) >= 0) return 'beg';
    if (pose === P.eat) return 'eat';
    if (pose === SHOW_POSE.praise) return 'praise';
    if (pose === SHOW_POSE.bow) return 'bow';
    const angry = t >= fight && t - fight < 6;
    const going = c.move === 'go' || c.move === 'charge';
    if (Math.hypot(c.v[0], c.v[2]) > (going ? 0.1 : 0.2)) return angry && pose === P.run ? 'charge' : 'go';
    return angry ? 'threat' : 'sniff';
  }

  return {
    hit(e) {
      if (e.type !== 'critterHit') return;
      const h = hurt.get(e.n) ?? { wounds: [], legs: [], blows: [] };
      hurt.set(e.n, h);
      // Going back over the same moment (the incident video) must not make a second hole.
      if (h.blows.some((b) => b.t === e.t && b.p.x === e.p.x && b.p.y === e.p.y && b.p.z === e.p.z)) return;
      // The rest of the same shotgun shell adds a little each, not the whole kick again.
      const share = h.blows.at(-1)?.t === e.t ? 0.15 : 1;
      if (share === 1) h.blows.push(e);
      if (h.blows.length > 12) h.blows.shift();
      const part = (e.part ?? 'body') as FlopPart;
      const c = seen.get(e.n);
      const size = e.size * BULK;
      const now = !!c && Math.abs(c.t - e.t) < 0.4;
      if (now && c.flop) blow(c, e, share);
      if (c) c.drawn.still = false;
      if (part.startsWith('leg') && !e.dead) h.legs.push({ bit: 1 << Number(part[3]), at: e.t });
      if (e.by !== 'gun' && e.by !== 'rifle' && e.by !== 'shotgun') return;
      const kind = c?.kind ?? e.n % KINDS.length;
      const it: Drawn = now ? c.drawn : { root: new THREE.Matrix4().makeScale(size, size, size), who: new Mover(flocks[kind]!.joints, 1) }; // prettier-ignore
      // One nobody was looking at yet: on the side the round came from, more or less.
      const p = now ? v.set(e.p.x, e.p.y, e.p.z) : v.set(e.dir.x * -0.2, 0.2 * size, e.dir.z * -0.2);
      p.applyMatrix4(new THREE.Matrix4().copy(it.root).invert());
      const r = BLEEDS[part.startsWith('leg') ? 'leg' : part]! * (e.by === 'gun' ? 1 : 1.35);
      h.wounds.push({ p: flocks[kind]!.skinAt(it, p, part), r, at: e.t });
      if (h.wounds.length > WOUNDS) h.wounds.shift();
    },
    apply(c, t, on) {
      perch = on;
      if (!c) hurt.clear();
      else if (t < was - 0.01)
        for (const h of hurt.values()) {
          h.wounds = h.wounds.filter((x) => x.at <= t);
          h.legs = h.legs.filter((x) => x.at <= t);
          h.blows = h.blows.filter((x) => x.t <= t);
        }
      was = t;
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
