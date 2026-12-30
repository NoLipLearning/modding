import { viewPass } from './viewPass';
const animals = viewPass('animals', 4096);
import type { SimEvent } from '@ci/shared';
import * as THREE from 'three';
import { CARRIED, floorFrom, layOut, onSlope, skinEnds, type Floor } from './animalFloor';
import { CARRIER, Flop, flopReader, flopSpec, type FlopPart, type FlopRest } from './flop';
import { flopMeets } from './flopMeets';
import type { dogMotion } from './k9Motion';

/**
 * What happens to the K9 when something hits him: he falls as a loose body (`flop.ts`) from the pose and
 * the speed he had, gets up again if the rules say so, and has a hole where each round went in.
 */
export type DogHit = Extract<SimEvent, { type: 'k9Hit' }>;
type V3 = [number, number, number];
/** Holes shown at once. */
export const HOLES = 8;
const PUSH: Record<DogHit['by'], number> = {
  gun: 1.9,
  rifle: 3.2,
  shotgun: 4,
  beanbag: 3.4,
  taser: 0.6,
  punch: 1.6,
  car: 8.5,
};
/** How far the blood spreads round a hole (his own lengths). */
const BLEEDS = { head: 0.055, body: 0.075, tail: 0.04, leg: 0.042 };
const SPREAD_S = 1.6;
/** From the pose he was in to the loose body, and back up again. */
const LET_GO_S = 0.16;
const RISE_S = 0.55;
/** From the middle of him to his paws: how much of a hill he feels when he stands on it. */
export const REACH_M = 0.3;

/** The two sides of a leg pair in the falling body's order: 0 and 2 are on -x, which is his right. */
const side = (l: number) => (l % 2 ? 'L' : 'R');
const kindOf = (p: FlopPart) => (p.startsWith('leg') ? 'leg' : p) as keyof typeof BLEEDS;

export function dogRest(j: Record<string, readonly number[]>): FlopRest {
  const at = (n: string) => j[n] as unknown as V3;
  const legs = (front: string, hind: string) => [0, 1, 2, 3].map((l) => at((l < 2 ? front : hind) + side(l)));
  return {
    top: legs('fa', 'ha'),
    knee: legs('fb', 'hb'),
    paw: legs('fc', 'hd'),
    neck: [0, 0.45, 0.2],
    skull: [0, 0.57, 0.34],
    skullR: 0.115,
    nose: [0, 0.5, 0.51],
    tail: [at('t0'), at('t1'), at('t2'), at('t3')],
    chest: [0, 0.36, 0.13],
    hips: [0, 0.35, -0.2],
    thick: 0.125,
    pawR: 0.036,
    tailR: 0.04,
  };
}

export function dogFall(
  joints: Record<string, readonly number[]>,
  dog: ReturnType<typeof dogMotion>,
  size: number,
  skin: THREE.BufferGeometry,
) {
  const spec = flopSpec(dogRest(joints));
  const rest = Object.fromEntries(
    Object.entries(joints).map(([n, p]) => [n, new THREE.Vector3(...(p as V3))]),
  );
  const reader = flopReader(spec, rest.spine!);
  const names = Object.keys(joints);
  const ends = skinEnds(skin, 'skinIndex', 'skinWeight', names.length);
  /** Which points of the loose body carry each bone. */
  const moves = names.map((n) => {
    const l = (n[0] === 'f' ? 0 : 2) + (n.endsWith('R') ? 0 : 1);
    if (/^t\d/.test(n)) return CARRIED.tail(Math.min(2, Number(n[1])));
    if (/^[fh][a-d][LR]$/.test(n)) return n[1] === 'a' ? CARRIED.upper(l) : CARRIED.lower(l);
    if (n === 'pelvis') return CARRIED.hips;
    return n === 'spine' || n === 'chest' || n === 'neck' ? CARRIED[n] : CARRIED.head;
  });
  const laid = new Float64Array(spec.rest.length * 3);
  let floor: Floor = () => 0;
  /** The bone that holds each point while he is on his feet. */
  const holds = CARRIER.map((c) => {
    const n = Number(c.at(-1));
    if (c === 'hips') return 'pelvis';
    if (c.startsWith('knee')) return (n < 2 ? 'fb' : 'hb') + side(n);
    if (c.startsWith('paw')) return (n < 2 ? 'fc' : 'hd') + side(n);
    if (c.startsWith('tail')) return n === 1 ? 't1' : 't2';
    return c;
  });
  const turn = new THREE.Quaternion();
  const v = new THREE.Vector3();
  const u = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const ONE = new THREE.Vector3(1, 1, 1);
  const from = new THREE.Vector3();
  const place = new THREE.Matrix4();
  let flop: Flop | null = null;
  let rising: number | undefined;
  let fellAt = 0;
  /** How each bone was held compared with the loose body, faded out as he goes down. */
  const kept = new Map<string, { p: THREE.Vector3; q: THREE.Quaternion }>(
    names.map((n) => [n, { p: new THREE.Vector3(), q: new THREE.Quaternion() }]),
  );
  /** Every bone on his feet, counted from the spot he fell on. */
  const standing = new Map(names.map((n) => [n, new THREE.Matrix4()]));
  type At = { up?: number; x: number; z: number; vx: number; vz: number; yaw: number };
  function readStanding(p: At): void {
    place.compose(
      u.set(
        (p.x - from.x) / size,
        floor((p.x - from.x) / size, (p.z - from.z) / size),
        (p.z - from.z) / size,
      ),
      onSlope(q, p.x, p.z, REACH_M).multiply(turn.setFromAxisAngle(v.set(0, 1, 0), p.yaw)),
      ONE,
    );
    for (const n of names) standing.get(n)!.compose(own.get(n)!.p, own.get(n)!.q, ONE).premultiply(place);
    standing
      .get('t3')!
      .copy(standing.get('t2')!)
      .multiply(m.makeTranslation(v.copy(rest.t3!).sub(rest.t2!)));
  }
  /** `dogMotion` writes the bones; a fallen dog's bones are written here, so his standing pose is kept. */
  const own = new Map(names.map((n) => [n, { p: new THREE.Vector3(), q: new THREE.Quaternion() }]));
  const keep = () => {
    for (const n of names) {
      own.get(n)!.p.copy(dog.bone[n]!.position);
      own.get(n)!.q.copy(dog.bone[n]!.quaternion);
    }
  };
  const points = (): Float64Array => {
    const out = new Float64Array(spec.rest.length * 3);
    spec.rest.forEach((r, i) =>
      v
        .copy(r)
        .sub(rest[holds[i]!]!)
        .applyMatrix4(standing.get(holds[i]!)!)
        .toArray(out, i * 3),
    );
    // The loose body falls on flat ground; the hill is put back under it when it is drawn.
    for (let i = 0; i < out.length; i += 3) out[i + 1]! -= floor(out[i]!, out[i + 2]!);
    return out;
  };

  const bones = new Map(names.map((n) => [n, new THREE.Matrix4()]));
  const [d0, d1] = [new THREE.Vector3(), new THREE.Vector3()];
  /** How each bone has moved from where it is at rest: what the skin goes by. */
  const moved = names.map(() => new THREE.Matrix4());
  function readFallen(): void {
    layOut(flop!.p, laid, floor, ends, moves, (p) => {
      readPoints(p);
      names.forEach((n, i) =>
        moved[i]!.makeTranslation(v.copy(rest[n]!).negate()).premultiply(bones.get(n)!),
      );
      return moved;
    });
    readPoints(laid);
  }
  function readPoints(p: Float64Array): void {
    const pose = reader.read(p);
    const on = (n: string, by: THREE.Matrix4) => bones.get(n)!.copy(by).multiply(m.makeTranslation(rest[n]!));
    on('pelvis', pose.hips);
    on('spine', pose.spine);
    on('chest', pose.chest);
    on('neck', pose.neck);
    for (const n of ['head', 'ear', 'eyeL', 'eyeR']) on(n, pose.head);
    for (let l = 0; l < 4; l++) {
      const s = side(l);
      on((l < 2 ? 'fa' : 'ha') + s, pose.upper[l]!);
      for (const n of l < 2 ? ['fb', 'fc'] : ['hb', 'hc', 'hd']) on(n + s, pose.lower[l]!);
    }
    turn.setFromRotationMatrix(pose.hips);
    [9, 21, 22].forEach((a, i) => {
      d0.copy(rest['t' + (i + 1)]!)
        .sub(rest['t' + i]!)
        .normalize()
        .applyQuaternion(turn);
      d1.fromArray(p, (i ? a + 1 : 21) * 3)
        .sub(v.fromArray(p, a * 3))
        .normalize();
      turn.premultiply(q.setFromUnitVectors(d0, d1));
      bones.get('t' + i)!.compose(v, turn, ONE);
    });
    bones.get('t3')!.copy(bones.get('t2')!);
  }
  const compare = () => {
    for (const n of names) {
      const k = kept.get(n)!;
      m.copy(bones.get(n)!).invert().multiply(standing.get(n)!).decompose(k.p, k.q, u);
    }
  };
  /** `w`: 1 is the pose on his feet, 0 is the loose body. */
  function write(w: number, shut: boolean): void {
    for (const n of names) {
      const b = dog.bone[n]!;
      const k = kept.get(n)!;
      b.matrix
        .copy(bones.get(n)!)
        .multiply(m.compose(v.copy(k.p).multiplyScalar(w), q.identity().slerp(k.q, w), ONE));
      if (shut && n.startsWith('eye')) b.matrix.scale(u.set(1, 0.1, 1));
      b.matrixAutoUpdate = false;
      b.matrixWorldNeedsUpdate = true;
    }
  }
  const release = () => {
    flop = null;
    rising = undefined;
    for (const n of names) dog.bone[n]!.matrixAutoUpdate = true;
  };

  let hits: { e: DogHit; share: number }[] = [];
  let holes: { p: THREE.Vector3; r: number; at: number }[] = [];
  const blow = (e: DogHit, share: number) => flop!.hit(e.part, e.dir, PUSH[e.by] * share, e.by === 'taser');
  const uniform = { value: Array.from({ length: HOLES }, () => new THREE.Vector4()) };

  /** The spot on his skin, at rest, nearest to a place in the world. */
  function skinAt(world: THREE.Vector3 | null, e: DogHit): THREE.Vector3 {
    const pos = skin.getAttribute('position');
    const si = skin.getAttribute('skinIndex');
    const sw = skin.getAttribute('skinWeight');
    const mats = dog.skeleton.bones.map((b) =>
      new THREE.Matrix4().makeTranslation(v.copy(rest[b.name]!).negate()).premultiply(b.matrix),
    );
    const p = world
      ? world.applyMatrix4(m.copy(dog.body.matrixWorld).invert())
      : // Nobody was looking: the side the round came from, more or less.
        new THREE.Vector3(e.dir.z > 0 ? -0.15 : 0.15, 0.4, e.part === 'head' ? 0.35 : 0.05);
    let best = Infinity;
    const out = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      u.fromBufferAttribute(pos, i);
      if (world) {
        d0.set(0, 0, 0);
        for (let k = 0; k < 4; k++) {
          const w = sw.getComponent(i, k);
          if (w) d0.addScaledVector(v.copy(u).applyMatrix4(mats[si.getComponent(i, k)]!), w);
        }
      } else d0.copy(u);
      const d = d0.distanceToSquared(p);
      if (d < best) {
        best = d;
        out.copy(u);
      }
    }
    return out;
  }

  let last = NaN;
  return {
    /** True while he is drawn from here and not from his own legs. */
    get lying() {
      return !!flop;
    },
    from,
    flop: () => flop,
    holes: () => holes,
    /** Which legs he can't use, in `dogMotion`'s order (left first). */
    lame(): number {
      return hits.reduce(
        (n, { e }) =>
          e.part.startsWith('leg') && !e.dead && !e.body && e.by !== 'beanbag' && e.by !== 'taser'
            ? n | (1 << (Number(e.part[3]) ^ 1))
            : n,
        0,
      );
    },
    hit(e: DogHit): void {
      if (hits.some(({ e: h }) => h.t === e.t && h.p.x === e.p.x && h.p.y === e.p.y && h.p.z === e.p.z))
        return;
      const share = hits.at(-1)?.e.t === e.t ? 0.15 : 1;
      hits.push({ e, share });
      if (hits.length > 40) hits.shift();
      const now = Math.abs(last - e.t) < 0.4;
      if (now && flop && rising === undefined) blow(e, share);
      if (e.by !== 'gun' && e.by !== 'rifle' && e.by !== 'shotgun') return;
      if (now) dog.root.updateWorldMatrix(true, true);
      const p = skinAt(now ? new THREE.Vector3(e.p.x, e.p.y, e.p.z) : null, e);
      holes.push({ p, r: BLEEDS[kindOf(e.part)] * (e.by === 'gun' ? 1 : 1.3), at: e.t });
      if (holes.length > HOLES) holes.shift();
    },
    /** A new call, or he is not there. */
    clear(): void {
      hits = [];
      holes = [];
      if (flop) release();
    },
    /** Before his legs are moved. True: they are not to be moved this frame. */
    before(t: number, down: boolean, p: At, jump: boolean): boolean {
      if (t < last - 0.01) {
        hits = hits.filter((h) => h.e.t <= t);
        holes = holes.filter((h) => h.at <= t);
      }
      last = t;
      if (jump && flop) release();
      if (!down) {
        if (flop) rising ??= t;
        return false;
      }
      if (flop && rising === undefined) return true;
      if (!flop) {
        // The pose of the frame before; after a jump there is none, so he stands for a moment first.
        if (jump) dog.step(0.05, { move: 'stand' });
        keep();
        from.set(p.x, 0, p.z);
        floor = floorFrom({ x: p.x, z: p.z }, size);
        readStanding(p);
        flop = new Flop(spec, size, 4021, 0, flopMeets(from, size));
        flop.start(points(), [p.vx, 0, p.vz]);
        readFallen();
        compare();
        fellAt = jump ? -99 : t;
      } else fellAt = -99;
      rising = undefined;
      const near = hits.filter((h) => jump || Math.abs(h.e.t - t) < 0.3).slice(-9);
      if (near.length) for (const h of near) blow(h.e, h.share);
      else flop.hit('body', { x: Math.cos(p.yaw), y: 0, z: -Math.sin(p.yaw) }, 1.6);
      // Seen for the first time already lying there: let him land first.
      if (jump) for (let i = 0; i < 150 && !flop.asleep; i++) flop.step(1 / 30, 0, 0);
      return true;
    },
    /** After his legs were moved (or not). */
    after(t: number, dt: number, p: At, shut: boolean): void {
      uniform.value.forEach((h, i) => {
        const o = holes[i];
        const k = o ? 0.3 + 0.7 * Math.min(1, Math.max(0, t - o.at) / SPREAD_S) : 0;
        if (o) h.set(o.p.x, o.p.y, o.p.z, o.r * k);
        else h.set(0, -9, 0, 0.001);
      });
      if (!flop) return;
      if (animals) {
        animals.data.set([t - fellAt, LET_GO_S, rising === undefined ? 0 : (t - rising) / RISE_S]);
        animals.run(2, 3, 3);
      }
      let w = animals?.data[0] ?? Math.max(0, 1 - (t - fellAt) / LET_GO_S);
      if (rising !== undefined) {
        const k = (t - rising) / RISE_S;
        if (k >= 1) return release();
        keep();
        readStanding(p);
        flop.climb(points(), animals?.data[1] ?? 0.04 + 0.96 * k * k);
        w = animals?.data[2] ?? k * k * (3 - 2 * k);
      }
      flop.step(Math.min(0.1, dt), (p.x - from.x) / size, (p.z - from.z) / size, (p.up ?? 0) / size);
      readFallen();
      if (rising !== undefined) compare();
      write(w, shut);
    },
    /** Paints the holes on a material that wears his skin. */
    paint(mat: THREE.Material): void {
      mat.onBeforeCompile = (s) => {
        s.uniforms.holes = uniform;
        s.vertexShader = s.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vSkin;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSkin = position;');
        s.fragmentShader = s.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>\nvarying vec3 vSkin; uniform vec4 holes[${HOLES}];`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
            for (int i = 0; i < ${HOLES}; i++) {
              float d = length(vSkin - holes[i].xyz) / holes[i].w;
              d += .16 * sin(vSkin.x * 95. + vSkin.y * 70.) * sin(vSkin.z * 88. + vSkin.y * 50.);
              float w = max(fwidth(d), .02);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.3, .01, .014), smoothstep(1. + w, 1. - w, d));
              float n = length(vSkin - holes[i].xyz) / min(.018, holes[i].w * .42);
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.08, .003, .005), smoothstep(1.1, .9, n));
            }`,
          );
      };
      mat.customProgramCacheKey = () => 'k9-coat';
      mat.needsUpdate = true;
    },
  };
}
