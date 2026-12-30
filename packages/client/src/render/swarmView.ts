import { dronePass as native } from './netCloth';
import * as THREE from 'three';
import type { SimEvent, Vec3 } from '@ci/shared';
import { SWARM_STRIDE, type SwarmFrame } from '@ci/sim';
import { PartKit, bakedPaint } from './partKit';
import { createPuffs } from './smokePuffs';
import { toonUnique } from './style';

/**
 * The drones over the data center: racers, bombers, the big one and what they drop, with streaks behind the
 * quick ones, a red light on the one that is about to dive, blasts, scrap, smoke from whatever has been hit, and
 * the water when the tanks are opened. Drawn from the frames alone, so the replay shows the same thing.
 */
export type SwarmTargets = readonly { at: Vec3; kind: string }[];
export type SwarmView = {
  apply(f: SwarmFrame | undefined, targets: SwarmTargets, t: number, eye: Vec3): void;
  event(e: SimEvent): void;
};
const MAX = 40;
const BITS = 160;
const DROPS = 420;
const [AIM, DIVE, FALL] = [3, 4, 6];
const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);

/** `arms` rotors on a carbon frame, nose to -z. One draw. */
function body(kind: number): THREE.BufferGeometry {
  const k = new PartKit();
  const [INK, RED, STEEL] = [0x262626, 0xc4342c, 0x8a8a8a];
  if (kind === 3) {
    // A parcel, with tape round it.
    k.box(0xb98a55, [0.62, 0.5, 0.62], [0, 0, 0]);
    k.box(0xe8dcc0, [0.64, 0.52, 0.12], [0, 0, 0]);
    k.box(RED, [0.2, 0.2, 0.2], [0, 0.32, 0]);
  } else {
    const [s, arms] = kind === 2 ? [3.1, 8] : kind === 1 ? [1.9, 6] : [1.15, 4];
    k.box(INK, [s * 0.42, s * 0.2, s * 0.8], [0, 0, 0]);
    k.box(kind === 1 ? 0xd9a62e : RED, [s * 0.3, s * 0.14, s * 0.5], [0, s * 0.15, s * 0.05]);
    k.box(STEEL, [s * 0.2, s * 0.16, s * 0.14], [0, -s * 0.02, -s * 0.45]);
    for (let i = 0; i < arms; i++) {
      const a = ((i + 0.5) / arms) * Math.PI * 2;
      const [x, z] = [Math.cos(a) * s * 0.72, Math.sin(a) * s * 0.72];
      k.box(INK, [s * 0.74, s * 0.07, s * 0.1], [x / 2, 0, z / 2], [0, -a, 0]);
      k.tube(STEEL, [s * 0.07, s * 0.08, s * 0.16], [x, s * 0.06, z], [0, 0, 0], 8);
    }
    if (kind)
      for (const x of [-1, 1]) k.box(STEEL, [s * 0.05, s * 0.4, s * 0.6], [x * s * 0.26, -s * 0.26, 0]);
    if (kind === 1) k.box(0xb98a55, [0.6, 0.42, 0.6], [0, -0.42, 0]);
    if (kind === 2) for (const z of [-0.6, 0.6]) k.box(0xb98a55, [0.8, 0.6, 0.8], [0, -0.85, z]);
  }
  const g = (k.bake('drone').children[0] as THREE.Mesh).geometry;
  return g;
}
/** The blur of its props. */
function rotors(kind: number): THREE.BufferGeometry {
  const [s, arms] = kind === 2 ? [3.1, 8] : kind === 1 ? [1.9, 6] : [1.15, 4];
  const k = new PartKit();
  for (let i = 0; i < arms; i++) {
    const a = ((i + 0.5) / arms) * Math.PI * 2;
    k.tube(
      0xffffff,
      [s * 0.3, s * 0.3, 0.012],
      [Math.cos(a) * s * 0.72, s * 0.17, Math.sin(a) * s * 0.72],
      [0, 0, 0],
      14,
    );
  }
  return (k.bake('rotors').children[0] as THREE.Mesh).geometry;
}

export function createSwarmView(scene: THREE.Scene): SwarmView {
  const root = new THREE.Group();
  root.name = 'swarm';
  scene.add(root);
  const many = (geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = false) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.frustumCulled = false;
    m.castShadow = shadow;
    m.count = 0;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(m);
    return m;
  };
  const glass = (color: number, opacity: number) =>
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const glow = (color: number, k: number) =>
    toonUnique({ color: 0x111111, raw: true, emissive: color, emissiveIntensity: k });
  const bodies = [0, 1, 2, 3].map((k) => many(body(k), bakedPaint(), MAX, true));
  const blurs = [0, 1, 2].map((k) => many(rotors(k), glass(0xd4d8dc, 0.3), MAX));
  const lamp = many(new THREE.SphereGeometry(1, 8, 6), glow(0xff2a1a, 2.4), MAX);
  const streak = many(
    new THREE.CylinderGeometry(0.015, 0.075, 1, 5, 1, true).rotateX(-Math.PI / 2),
    glass(0xffffff, 0.26),
    MAX,
  );
  const fire = many(new THREE.IcosahedronGeometry(1, 1), glow(0xffa028, 1.7), 90);
  const heart = many(new THREE.IcosahedronGeometry(1, 1), glow(0xfff0a0, 2.2), 30);
  const bit = many(new THREE.BoxGeometry(1, 0.25, 0.5), toonUnique({ color: 0x2c2c2c, raw: true }), BITS);
  const drop = many(new THREE.BoxGeometry(0.035, 0.035, 0.5), glass(0xbfe4f5, 0.72), DROPS);
  const smoke = createPuffs(260);
  root.add(smoke.mesh);

  type Ball = { p: THREE.Vector3; v: THREE.Vector3; r: number; age: number; life: number; hot?: true };
  type Bit = { p: THREE.Vector3; v: THREE.Vector3; r: number; age: number; spin: number; floor: number };
  let balls: Ball[] = [];
  let bits: Bit[] = [];
  const banks = new Map<number, { yaw: number; roll: number }>();
  let last = -1;
  let wisp = 0;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const q2 = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const v = new THREE.Vector3();
  const s = new THREE.Vector3();
  const eu = new THREE.Euler(0, 0, 0, 'YXZ');
  const put = (m: THREE.InstancedMesh) => m.setMatrixAt(m.count++, m4.compose(p, q, s));
  const all = [...bodies, ...blurs, lamp, streak, fire, heart, bit, drop];
  const some = () => Math.random() * 2 - 1;

  function blast(at: Vec3, size: number, dark: number): void {
    for (let i = 0; i < 6 && balls.length < 110; i++)
      balls.push({
        p: new THREE.Vector3(
          at.x + some() * size * 0.4,
          at.y + some() * size * 0.3,
          at.z + some() * size * 0.4,
        ),
        v: new THREE.Vector3(some() * size * 2.4, 1.2 + Math.random() * size * 1.6, some() * size * 2.4),
        r: size * (0.45 + Math.random() * 0.5),
        age: -i * 0.02,
        life: 0.34 + Math.random() * 0.24,
        ...(i < 2 ? { hot: true as const } : {}),
      });
    for (let i = 0; i < 7; i++)
      smoke.add(
        at.x + some() * size * 0.5,
        at.y + 0.2 + Math.random() * size * 0.5,
        at.z + some() * size * 0.5,
        {
          up: 1 + Math.random() * 2,
          vx: some() * size * 1.5,
          vz: some() * size * 1.5,
          r: size * 0.2,
          grow: size * (0.7 + Math.random() * 0.6),
          life: 1.4 + Math.random() * 1.6,
          color: i % 3 ? dark : 0x9a9a9a,
        },
      );
  }
  function scrap(at: Vec3, n: number, push: number, dir?: Vec3): void {
    for (let i = 0; i < n && bits.length < BITS; i++)
      bits.push({
        p: new THREE.Vector3(at.x, at.y, at.z),
        v: new THREE.Vector3(
          some() * push + (dir?.x ?? 0) * push,
          Math.random() * push,
          some() * push + (dir?.z ?? 0) * push,
        ),
        r: 0.1 + Math.random() * 0.22,
        age: 0,
        spin: some() * 14,
        floor: at.y > -1 ? 0.04 : -12.95,
      });
  }

  return {
    event(e) {
      if (e.type === 'swarmHit') scrap(e.p, e.dead ? 9 : 3, e.dead ? 6 : 3, e.dir);
      if (e.type === 'swarmHit' && e.dead) blast(e.p, 0.7, 0x4a4a4a);
      if (e.type !== 'swarmBoom') return;
      const big = e.kind === 2 ? 4 : e.kind === 1 ? 2.4 : 1.7;
      if (e.what === 'scrap') {
        blast(e.at, big * 0.5, 0x6a6a6a);
        scrap(e.at, 10, 4);
      } else {
        blast(e.at, e.what === 'air' ? big * 1.1 : big * 1.35, 0x3a3a3a);
        scrap(e.at, 14, 8);
      }
      // A tank gives back some of what it took.
      if (e.what === 'tank')
        for (let i = 0; i < 9; i++)
          smoke.add(e.at.x, e.at.y, e.at.z, {
            up: 2 + Math.random() * 3,
            vx: some() * 5,
            vz: some() * 5,
            r: 0.3,
            grow: 1.3,
            life: 1.6,
            color: 0xd8f0fa,
          });
    },
    apply(f, targets, t, eye) {
      const dt = t - last;
      last = t;
      if (!f || dt < 0 || dt > 1) {
        // Another call, or the replay has jumped.
        balls = [];
        bits = [];
        smoke.clear();
        banks.clear();
      }
      root.visible = !!f;
      if (!f) return;
      const step = dt < 0 || dt > 1 ? 0 : dt;
      for (const m of all) m.count = 0;
      for (let i = 0; i < f.list.length; i += SWARM_STRIDE) {
        const id = f.list[i + 0]!;
        const kind = f.list[i + 1]!;
        const x = f.list[i + 2]!;
        const y = f.list[i + 3]!;
        const z = f.list[i + 4]!;
        const vx = f.list[i + 5]!;
        const vy = f.list[i + 6]!;
        const vz = f.list[i + 7]!;
        const st = f.list[i + 8]!;
        if (bodies[kind]!.count >= MAX) continue;
        let speed: number;
        const bank = banks.get(id) ?? { yaw: Math.atan2(-vx, -vz), roll: 0 };
        if (native) {
          const b = native.data;
          b[0] = vx;
          b[1] = vy;
          b[2] = vz;
          b[3] = bank.yaw;
          b[4] = bank.roll;
          b[5] = (Math.round(t * 30) - Math.round((t - step) * 30)) / 30;
          b[6] = t;
          b[7] = id;
          b[8] = +(st === DIVE);
          b[9] = +(st === FALL);
          b[10] = kind;
          native.run(3, 11, 6);
          bank.yaw = b[0]!;
          bank.roll = b[1]!;
          speed = b[2]!;
          eu.set(b[3], b[4], b[5]);
          banks.set(id, bank);
          p.set(x, y, z);
        } else {
          const flat = Math.hypot(vx, vz);
          speed = Math.hypot(flat, vy);
          const b = bank;
          if (flat > 1) {
            const to = Math.atan2(-vx, -vz);
            const d = Math.atan2(Math.sin(to - b.yaw), Math.cos(to - b.yaw));
            const turn = d * Math.min(1, step * 9);
            b.yaw += turn;
            b.roll += (Math.max(-1.1, Math.min(1.1, d * 1.6)) - b.roll) * Math.min(1, step * 8);
          }
          banks.set(id, b);
          let nose = -Math.min(0.75, flat / 32);
          if (st === DIVE) nose = Math.atan2(vy, flat);
          p.set(x, y, z);
          if (st === FALL) eu.set(t * 5 + id, t * 13 + id, Math.sin(t * 4 + id));
          else if (kind === 3) eu.set(t * 1.7 + id, t * 2.3, 0);
          else eu.set(nose, b.yaw, b.roll);
        }
        q.setFromEuler(eu);
        s.set(1, 1, 1);
        put(bodies[kind]!);
        if (kind === 3) continue;
        if (st !== FALL) put(blurs[kind]!);
        // The light: a dot on the tail, and a big blinking one when it has picked something.
        const about = st === AIM || st === DIVE;
        const r = [0.09, 0.14, 0.24][kind]!;
        p.set(0, r, [0.36, 0.7, 1.4][kind]!).applyQuaternion(q);
        p.set(x + p.x, y + p.y, z + p.z);
        s.setScalar(about && Math.sin(t * 34) > -0.2 ? r * 3 : r);
        if (st !== FALL) put(lamp);
        else if (step && Math.random() < step * 26)
          smoke.add(x, y, z, { up: 0.6, r: 0.16, grow: 0.7 + kind * 0.4, life: 1.3, color: 0x484848 });
        if (kind === 0 && speed > 12 && st !== FALL) {
          v.set(-vx, -vy, -vz).divideScalar(speed);
          const long = speed * 0.13;
          p.set(x + v.x * (long / 2 + 0.3), y + v.y * (long / 2 + 0.3), z + v.z * (long / 2 + 0.3));
          q2.copy(q);
          q.setFromUnitVectors(AHEAD, v);
          s.set(1, 1, long);
          put(streak);
          q.copy(q2);
        }
      }
      if (banks.size > 200) banks.clear();
      q.identity();
      balls = balls.filter((b) => (b.age += step) < b.life);
      for (const b of balls) {
        if (b.age < 0) continue;
        b.p.addScaledVector(b.v, step);
        b.v.multiplyScalar(Math.exp(-4 * step));
        const k = b.age / b.life;
        s.setScalar(b.r * Math.min(1, k * 7) * (1 - k * k));
        p.copy(b.p);
        const to = b.hot ? heart : fire;
        if (to.count < (b.hot ? 30 : 90)) put(to);
      }
      bits = bits.filter((b) => (b.age += step) < 5);
      for (const b of bits) {
        b.v.y -= 14 * step;
        b.p.addScaledVector(b.v, step);
        if (b.p.y < b.floor) {
          b.p.y = b.floor;
          b.v.set(b.v.x * 0.5, Math.abs(b.v.y) * 0.3, b.v.z * 0.5);
          b.spin *= 0.5;
        }
        p.copy(b.p);
        q.setFromAxisAngle(UP, b.spin * b.age + b.r * 40);
        s.setScalar(b.r * Math.min(1, 5 - b.age));
        put(bit);
      }
      // Anything that has been hit keeps smoking; the diesels do once they run.
      wisp += step;
      if (wisp > 0.16) {
        wisp = 0;
        targets.forEach((g, i) => {
          const hits = f.hits[i] ?? 0;
          if (hits && g.kind !== 'tank' && Math.random() < 0.25 + hits * 0.2)
            smoke.add(g.at.x + some() * 1.6, g.at.y, g.at.z + some(), {
              up: 1.4,
              r: 0.24,
              grow: 1 + Math.min(1.4, hits * 0.35),
              life: 3,
              color: 0x3c3c3c,
            });
          if (f.gens && g.kind === 'generator')
            smoke.add(g.at.x + (Math.random() < 0.5 ? 0.6 : 3.4), 6.3, g.at.z, {
              up: 2.6,
              r: 0.2,
              grow: 0.95,
              life: 2.2,
              color: 0x5a5a5a,
            });
        });
      }
      if (f.deluge) {
        // Out of the tops of the tanks and over the whole roof.
        const tanks = targets.filter((g) => g.kind === 'tank');
        for (let i = 0; i < DROPS && tanks.length; i++) {
          const at = tanks[i % tanks.length]!.at;
          const h = (n: number) => {
            const w = Math.sin(i * 12.9 + n * 78.2) * 43758.5;
            return w - Math.floor(w);
          };
          const age = ((t * 0.42 + h(1)) % 1) * 2.4;
          const a = -0.55 + h(2) * 2.1;
          const out = 6 + h(3) * 17;
          const [ax, ay, az] = [Math.cos(a) * out, 11 + h(4) * 5 - 14 * age, Math.sin(a) * out];
          p.set(at.x + ax * age, at.y + 2.4 + (11 + h(4) * 5) * age - 7 * age * age, at.z + az * age);
          if (p.y < 0) continue;
          q.setFromUnitVectors(AHEAD, v.set(ax, ay, az).normalize());
          s.set(1.6, 1.6, 1.8);
          put(drop);
        }
      }
      smoke.update(step, eye);
      for (const m of all) {
        m.visible = m.count > 0;
        m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
