// PREVIEW ONLY: the young shepherd with a skeleton. Every joint is solved each frame from where the paws must be,
// so planted feet stay put, and every change between moves is eased.
import * as THREE from 'three';
import { realDog } from './k9Dogs';
import type { Prim, V } from './k9Sculpt';

export type Move = 'stand' | 'walk' | 'trot' | 'run';
export type Want = {
  move: Move;
  sit?: boolean;
  sniff?: boolean;
  bow?: boolean;
  tilt?: number;
  look?: number;
  lookUp?: number;
  happy?: number;
  turn?: number;
};
type RigData = {
  parts: Prim[];
  torso: Prim[];
  skin: THREE.Mesh;
  cloth: THREE.Mesh[];
  head: THREE.Group;
  H: THREE.Vector3;
  nb: V;
  A: V;
  on: (t: number, u: number, x?: number) => V;
  tp: V[];
  size: number;
  x: number;
  Y: (y: number) => number;
};
const TAU = Math.PI * 2;
const v3 = (a: V) => new THREE.Vector3(...a);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const wrap1 = (x: number) => x - Math.floor(x);
/** A smooth follower with no overshoot (d = 1) or a little bounce (d < 1). */
class Spring {
  v = 0;
  constructor(
    public x: number,
    public w: number,
    public d = 1,
  ) {}
  to(t: number, dt: number) {
    this.v += (this.w * this.w * (t - this.x) - 2 * this.d * this.w * this.v) * dt;
    this.x += this.v * dt;
    return this.x;
  }
}
// Order: left front, right front, left hind, right hind. Offsets say when each paw lands in the stride.
type Gait = {
  off: number[];
  duty: number;
  stride: number;
  T: number;
  lift: number;
  low: number;
  bob: number;
  flex: number;
  nod: number;
  sway: number;
  neck: number;
};
const GAIT: Record<Exclude<Move, 'stand'>, Gait> = {
  walk: {
    off: [0.25, 0.75, 0, 0.5],
    duty: 0.63,
    stride: 0.2,
    T: 0.7,
    lift: 0.04,
    low: 0.008,
    bob: 0.005,
    flex: 0,
    nod: 0.045,
    sway: 0.075,
    neck: 0.12,
  },
  trot: {
    off: [0.5, 1, 0, 0.5],
    duty: 0.49,
    stride: 0.235,
    T: 0.45,
    lift: 0.055,
    low: 0.014,
    bob: 0.013,
    flex: 0,
    nod: 0.02,
    sway: 0.05,
    neck: 0.05,
  },
  run: {
    off: [0.62, 0.5, 0, 0.11],
    duty: 0.27,
    stride: 0.3,
    T: 0.4,
    lift: 0.07,
    low: 0.024,
    bob: 0.016,
    flex: 1,
    nod: 0.05,
    sway: 0.0,
    neck: 0.38,
  },
};
export type Rigged = {
  root: THREE.Group;
  bone: Record<string, THREE.Bone>;
  step(dt: number, want: Want): number;
  speed: number;
  down: boolean[];
};

export function rigPup(ink = 0, res = 0.0085): Rigged {
  const src = realDog('puppy', 'stand', 0, res),
    R = src.userData.rig as RigData,
    { Y, x: X } = R;
  const root = new THREE.Group(),
    body = new THREE.Group();
  body.scale.setScalar(R.size);
  root.add(body);
  // ---- joints at rest ----
  const rest: Record<string, THREE.Vector3> = {
    pelvis: v3(R.A),
    spine: v3(R.on(0.5, 0)),
    chest: v3(R.on(0.85, 0)),
    neck: v3(R.nb),
    head: R.H.clone().add(new THREE.Vector3(0, -0.045, -0.035)),
    ear: new THREE.Vector3(-0.112, 0.105, -0.02).add(R.H),
    t0: v3(R.tp[0]!),
    t1: v3(R.tp[1]!),
    t2: v3(R.tp[2]!),
  };
  const F = [Y(0.45), Y(0.3), Y(0.06)],
    B = [Y(0.46), Y(0.31), Y(0.165), 0.045];
  for (const [n, q] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    rest['fa' + n] = new THREE.Vector3(q * X * 1.02, F[0], 0.165);
    rest['fb' + n] = new THREE.Vector3(q * X * 1.12, F[1], 0.135);
    rest['fc' + n] = new THREE.Vector3(q * X * 1.1, F[2], 0.15);
    rest['ha' + n] = new THREE.Vector3(q * X, B[0], -0.2);
    rest['hb' + n] = new THREE.Vector3(q * X * 1.18, B[1], -0.15);
    rest['hc' + n] = new THREE.Vector3(q * X * 1.12, B[2], -0.262);
    rest['hd' + n] = new THREE.Vector3(q * X * 1.1, B[3], -0.24);
  }
  const names = Object.keys(rest),
    bones = names.map((n) => {
      const b = new THREE.Bone();
      b.name = n;
      body.add(b);
      return b;
    });
  const bone = Object.fromEntries(bones.map((b) => [b.name, b])) as Record<string, THREE.Bone>;
  const skeleton = new THREE.Skeleton(
    bones,
    names.map((n) => new THREE.Matrix4().makeTranslation(rest[n]!.clone().negate())),
  );
  // ---- skin: each point follows the nearest parts, softly shared at the joints ----
  const inkM = new THREE.MeshBasicMaterial({ color: 0x141a2e, side: THREE.BackSide });
  inkM.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `#include <project_vertex>\nmvPosition.xyz += normalize(transformedNormal) * ${ink.toFixed(5)}; gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  const bind = (m: THREE.Mesh, parts: Prim[], line: boolean) => {
    const g = m.geometry.clone(),
      p = g.attributes.position!,
      si: number[] = [],
      sw: number[] = [];
    for (let i = 0; i < p.count; i++) {
      const a: V = [p.getX(i), p.getY(i), p.getZ(i)],
        w = new Map<number, number>();
      const ds = parts.map((q) =>
          (/L$/.test(q.bone) && a[0] < -0.004) || (/R$/.test(q.bone) && a[0] > 0.004) ? 9 : q.d(...a),
        ),
        lo = Math.min(...ds);
      parts.forEach((q, j) => {
        const k = names.indexOf(q.bone),
          rigid = q.bone === 'head' || q.bone === 'ear';
        w.set(k, Math.max(w.get(k) ?? 0, Math.exp(-(ds[j]! - lo) * (rigid ? 170 : 85))));
      });
      const top = [...w].sort((c, d) => d[1] - c[1]).slice(0, 4),
        sum = top.reduce((c, d) => c + d[1], 0);
      for (let q = 0; q < 4; q++) {
        si.push(top[q]?.[0] ?? 0);
        sw.push((top[q]?.[1] ?? 0) / sum);
      }
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    for (const mat of line && ink ? [m.material as THREE.Material, inkM] : [m.material as THREE.Material]) {
      const o = new THREE.SkinnedMesh(g, mat);
      o.frustumCulled = false;
      o.castShadow = mat !== inkM;
      body.add(o);
      o.bind(skeleton, new THREE.Matrix4());
    }
  };
  if (ink) (R.skin.material as THREE.MeshToonMaterial).color.set(0xffffff);
  bind(R.skin, R.parts, true);
  R.cloth.forEach((c, i) => bind(c, R.torso, i === 0));
  const face = R.head;
  bone.head!.add(face);
  face.position.sub(rest.head!);
  const eyes = face.children.filter((c) => c.name === 'eye');

  // ---- state ----
  const G: Gait = { ...GAIT.walk, off: [...GAIT.walk.off] };
  const offS: Spring[] = [],
    gaitS: Partial<Record<keyof Gait, Spring>> = {};
  const w = {
    go: new Spring(0, 5.5),
    sit: new Spring(0, 5.2),
    sniff: new Spring(0, 5),
    bow: new Spring(0, 6.5),
    tilt: new Spring(0, 9, 0.75),
    look: new Spring(0, 7),
    up: new Spring(0, 7),
    happy: new Spring(0.35, 4),
    turn: new Spring(0, 5),
  };
  const earS = new Spring(0, 21, 0.28),
    earR = new Spring(0, 18, 0.3),
    headS = new Spring(0, 16, 0.6),
    tailP = [0, 1, 2].map((i) => new Spring(0, 17 - i * 3, 0.45)),
    tailY = [0, 1, 2].map((i) => new Spring(0, 24 - i * 4, 0.6));
  let ph = 0,
    t = 0,
    wag = 0,
    oldY = 0,
    vy = 0;
  const paws = [0, 1, 2, 3].map(() => ({ z: NaN, x: 0, up: new Spring(0, 14) }));
  const E = new THREE.Euler(0, 0, 0, 'YXZ'),
    quat = (p: number, y = 0, r = 0) => new THREE.Quaternion().setFromEuler(E.set(p, y, r));
  const put = (n: string, p: THREE.Vector3, q: THREE.Quaternion) => {
    bone[n]!.position.copy(p);
    bone[n]!.quaternion.copy(q);
  };
  const from = (n: string, p: THREE.Vector3, q: THREE.Quaternion, c: string) =>
    rest[c]!.clone().sub(rest[n]!).applyQuaternion(q).add(p);
  const ang = (a: THREE.Vector3, b: THREE.Vector3) => Math.atan2(b.z - a.z, b.y - a.y);
  const dist = (a: THREE.Vector3, b: THREE.Vector3) => Math.hypot(a.y - b.y, a.z - b.z);
  /** Bends a two-part limb to reach a point; returns the middle joint. */
  const reach = (P: THREE.Vector3, T: THREE.Vector3, l1: number, l2: number, side: number) => {
    // Near full reach the limb gives a little instead of snapping straight.
    const L = l1 + l2,
      far = dist(P, T) / L / 0.985,
      give = Math.min(1.2, (1 + far + Math.sqrt((1 - far) ** 2 + 0.0006)) / 2);
    l1 *= give;
    l2 *= give;
    const d = Math.min(Math.max(dist(P, T), Math.abs(l1 - l2) + 1e-3), (l1 + l2) * 0.998),
      a = ang(P, T);
    const k = a + side * Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    T.y = P.y + Math.cos(a) * d;
    T.z = P.z + Math.sin(a) * d;
    return new THREE.Vector3((P.x + T.x) / 2, P.y + Math.cos(k) * l1, P.z + Math.sin(k) * l1);
  };
  const out: Rigged = { root, bone, speed: 0, down: [], step };
  function tick(dt: number, W: Want) {
    t += dt;
    const go = w.go.to(W.move === 'stand' ? 0 : 1, dt),
      aim = W.move === 'stand' ? null : GAIT[W.move];
    for (const k of Object.keys(G) as (keyof Gait)[])
      if (k === 'off') G.off = G.off.map((o, i) => (offS[i] ??= new Spring(o, 6.5)).to(aim?.off[i] ?? o, dt));
      else G[k] = (gaitS[k] ??= new Spring(G[k], 6.5)).to(aim?.[k] ?? G[k], dt);
    const sit = w.sit.to(W.sit ? 1 : 0, dt),
      sniff = w.sniff.to(W.sniff ? 1 : 0, dt),
      bow = w.bow.to(W.bow ? 1 : 0, dt),
      tilt = w.tilt.to(W.tilt ?? 0, dt),
      look = w.look.to(W.look ?? 0, dt),
      lu = w.up.to(W.lookUp ?? 0, dt),
      happy = w.happy.to(W.happy ?? 0.35, dt),
      turn = w.turn.to(W.turn ?? 0, dt);
    const S = G.stride * go;
    ph += (dt / G.T) * mix(0.75, 1, go);
    out.speed = (S / (G.duty * G.T)) * mix(0.75, 1, go) * R.size;
    const c1 = (o = 0) => Math.cos(TAU * (ph + o)),
      c2 = (o = 0) => Math.cos(2 * TAU * (ph + o)),
      still = 1 - go;
    const breathe = Math.sin(t * 2.1) * still,
      shift = Math.sin(t * 0.7) * still * (1 - sit) * (1 - bow);
    // ---- spine ----
    const gather = c1(0.06) * G.flex * go;
    const py =
      R.A[1] -
      0.004 -
      G.low * go -
      c2(0.06) * G.bob * go * mix(1, 0.4, G.flex) +
      sit * (0.128 - R.A[1]) +
      bow * 0.012 -
      gather * 0.006;
    const pz = R.A[2] + sit * 0.06 + shift * 0.003 - bow * 0.03,
      sway = c1(0.1) * G.sway * go;
    const pPitch = -sit * 0.62 + bow * 0.3 + sniff * 0.05 - gather * 0.34,
      cPitch =
        -sit * 0.86 +
        bow * 0.62 +
        sniff * 0.3 +
        gather * 0.2 +
        breathe * 0.008 +
        (1 - G.flex) * c2(0.2) * 0.012 * go;
    const pq = quat(pPitch, sway * 0.7 - turn * 0.1, sway * 0.5),
      cq = quat(cPitch, -sway * 0.5 + turn * 0.16, -sway * 0.35),
      sq = pq.clone().slerp(cq, 0.5);
    const P = new THREE.Vector3(shift * 0.006 + sway * 0.05, py, pz),
      Sp = from('pelvis', P, pq, 'spine'),
      C = from('spine', Sp, sq, 'chest');
    put('pelvis', P, pq);
    put('spine', Sp, sq);
    put('chest', C, cq);
    // ---- neck and head: the head stays level while the body moves ----
    const ay = (C.y - oldY) / dt;
    const acc = (ay - vy) / dt;
    vy = ay;
    oldY = C.y;
    const hs = headS.to(Math.max(-1, Math.min(1, acc * 0.006)), dt);
    const N = from('chest', C, cq, 'neck'),
      nose = Math.sin(t * 3.1) * 0.12 * sniff;
    const nq = quat(
        -0.12 * (1 - go) -
          sit * 0.24 +
          G.neck * go +
          c2(0.02) * G.nod * go * 0.7 +
          sniff * 1.5 -
          bow * 0.32 -
          lu * 0.12 +
          breathe * 0.01 -
          gather * 0.1,
        look * 0.4 + turn * 0.3 + nose + tilt * 0.05,
        tilt * 0.12,
      ),
      H = from('neck', N, nq, 'head');
    const hq = quat(
      -0.02 +
        sit * 0.02 +
        sniff * (0.62 + Math.sin(t * 13) * 0.025) -
        bow * 0.22 -
        lu * 0.25 +
        hs * 0.12 +
        c2(0.1) * G.nod * go * 0.35,
      look + turn * 0.6 + nose * 2.2,
      tilt * 0.42 + sway * 0.2,
    );
    put('neck', N, nq);
    put('head', H, hq);
    const flop = earS.to(-acc * 0.012 - hs * 0.2 + G.flex * go * 0.55 + (W.sniff ? 0.15 : 0), dt),
      ro = earR.to(-tilt * 0.35 + w.look.v * 0.05, dt);
    put(
      'ear',
      from('head', H, hq, 'ear'),
      hq.clone().multiply(quat(Math.max(-0.35, Math.min(0.9, -flop * 0.8)), 0, ro)),
    );
    // ---- tail ----
    wag += dt * mix(5, 17, happy);
    let tp = from('pelvis', P, pq, 't0'),
      tq = pq.clone().multiply(quat(sit * 0.05, 0, 0));
    for (let i = 0; i < 3; i++) {
      const lift = tailP[i]!.to(
          (happy * 0.42 +
            go * 0.1 +
            G.flex * go * 0.3 +
            bow * 0.45 +
            sit * (i === 0 ? 0.25 : 0.42) -
            sniff * 0.05) *
            (i === 0 ? 1 : 0.62) +
            vy * -0.12,
          dt,
        ),
        side = tailY[i]!.to(
          Math.sin(wag - i * 0.75) * mix(0.1, 0.52, happy) * (i === 0 ? 0.8 : 0.55) - turn * 0.2 + sway * 0.8,
          dt,
        );
      tq = tq.clone().multiply(quat(lift, 0, 0));
      const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), side);
      tq.premultiply(yaw);
      // The tail rests on the floor instead of going through it.
      const seg = v3(R.tp[i + 1]!).sub(v3(R.tp[i]!)),
        base = tq.clone(),
        low = (a: number) => seg.clone().applyQuaternion(base.clone().multiply(quat(a))).y + tp.y - 0.042;
      if (low(0) < 0) {
        let a = 0,
          b = 1.6;
        for (let k = 0; k < 14; k++) {
          const m = (a + b) / 2;
          if (low(m) < 0) a = m;
          else b = m;
        }
        tq.multiply(quat(b));
      }
      put('t' + i, tp, tq);
      if (i < 2) tp = from('t' + i, tp, tq, 't' + (i + 1));
    }
    // ---- legs ----
    for (let i = 0; i < 4; i++) {
      const front = i < 2,
        n = i % 2 === 0 ? 'L' : 'R',
        q = n === 'L' ? 1 : -1,
        r0 = rest[(front ? 'fc' : 'hd') + n]!,
        f = wrap1(ph - G.off[i]!);
      let z: number,
        y = 0,
        roll: number;
      const D = G.duty;
      out.down[i] = f < D;
      if (f < D) {
        z = S * (0.5 - f / D);
        roll = Math.max(0, f / D - 0.72) * 1.5 * go;
      } else {
        const u = (f - D) / (1 - D),
          m = -S * ((1 - D) / D) * mix(0.95, 0.6, Math.min(1, Math.max(0, (0.63 - D) / 0.36))),
          h0 = 2 * u ** 3 - 3 * u * u + 1,
          h1 = -2 * u ** 3 + 3 * u * u;
        z = -S * 0.5 * h0 + S * 0.5 * h1 + m * (u ** 3 - 2 * u * u + u) + m * (u ** 3 - u * u);
        const a = Math.sin(Math.PI * u ** 0.85);
        y = a ** 1.6 * G.lift * go * (front ? 1 : 0.85);
        roll =
          (0.42 * (1 - u) ** 2 +
            Math.sin(Math.PI * Math.min(1, u * 1.15)) * (front ? 1.15 : 0.85) -
            Math.max(0, u - 0.75) * 0.9) *
          go;
      }
      // Where the paw belongs when he stands, sits or bows, with a small step whenever that spot moves.
      const home =
          r0.z +
          (front ? 0.004 : 0.01 + go * 0.02) +
          (front ? sit * -0.012 + bow * 0.15 : sit * 0.235 - bow * 0.02),
        px = r0.x * (1 + (front ? 0.06 * bow - G.flex * go * 0.25 : sit * 0.42)) + shift * 0.0;
      const st = paws[i]!;
      if (Number.isNaN(st.z)) st.z = home;
      const vz = (home - st.z) / dt;
      st.z = home;
      const hop = Math.max(
        0,
        st.up.to(Math.min(0.03, Math.abs(vz) * 0.05) * (Math.sin(t * 9 + i * 2.4) * 0.35 + 0.65), dt),
      );
      const T = new THREE.Vector3(
        px,
        r0.y + y + hop + Math.sin(Math.min(1.4, Math.max(0, roll) * 0.8)) * 0.018,
        z + home,
      );
      if (front) {
        const A = from('chest', C, cq, 'fa' + n);
        A.z += (T.z - A.z) * 0.3 * (1 - sit) * (1 - bow * 0.7);
        A.y += y * 0.12;
        const l1 = dist(rest['fa' + n]!, rest['fb' + n]!),
          l2 = dist(rest['fb' + n]!, r0),
          K = reach(A, T, l1, l2, 1);
        put('fa' + n, A, quat(ang(A, K) - ang(rest['fa' + n]!, rest['fb' + n]!)));
        put('fb' + n, K, quat(ang(K, T) - ang(rest['fb' + n]!, r0)));
        put('fc' + n, T, quat(roll + bow * 0.0));
      } else {
        const A = from('pelvis', P, pq, 'ha' + n);
        A.z += (T.z - A.z) * 0.08 * (1 - sit);
        const h0 = rest['hc' + n]!,
          l3 = dist(h0, r0),
          off = z / 0.17,
          lean =
            ang(r0, h0) +
            mix(
              -off * 0.42 * go +
                (f < D ? 0 : -Math.sin(Math.PI * ((f - D) / (1 - D))) * 0.55 * go) +
                0.05 -
                bow * 0.05,
              -1.12,
              sit,
            );
        const J = new THREE.Vector3(T.x, T.y + Math.cos(lean) * l3, T.z + Math.sin(lean) * l3),
          l1 = dist(rest['ha' + n]!, rest['hb' + n]!),
          l2 = dist(rest['hb' + n]!, h0),
          K = reach(A, J, l1, l2, -1);
        K.x += q * sit * 0.012;
        put('ha' + n, A, quat(ang(A, K) - ang(rest['ha' + n]!, rest['hb' + n]!)));
        put('hb' + n, K, quat(ang(K, J) - ang(rest['hb' + n]!, h0)));
        const a3 = ang(J, T);
        put('hc' + n, J, quat(a3 - ang(h0, r0)));
        T.set(T.x, J.y + Math.cos(a3) * l3, J.z + Math.sin(a3) * l3);
        put('hd' + n, T, quat(roll * (1 - sit)));
      }
    }
    const b = wrap1(t / 3.3) * 3.3,
      shut = Math.max(0, 1 - Math.abs(b - 1.1) / 0.09);
    for (const o of eyes) o.scale.y = 1 - 0.9 * shut;
  }
  function step(dt: number, W: Want) {
    const n = Math.max(1, Math.ceil(dt * 240));
    let d = 0;
    for (let i = 0; i < n; i++) {
      tick(dt / n, W);
      d += out.speed * (dt / n);
    }
    return d;
  }
  return out;
}
