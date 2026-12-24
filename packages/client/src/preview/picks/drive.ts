// PREVIEW ONLY: Eric's picks for driving: how it feels, runaways with a style, lawns with tyre marks, slides and dents.
import {
  Actor,
  CAST,
  COP,
  NEW,
  P,
  THREE,
  applyImpulse,
  carIn,
  cartwheel,
  expr,
  heightAt,
  look,
  openSet,
  pose,
  q,
  run,
  tag,
  type Set,
} from './kit';
import { createSkidMarks } from '../../render/skidMarks';

const clamp = (x: number) => Math.max(0, Math.min(1, x));
type Key = [t: number, x: number, z: number, back?: 1];
/** A way through points in time: smooth, with the heading along it (or against it, in reverse). */
export function way(keys: Key[]) {
  const at = (t: number) => {
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1]![0]) i++;
    const p = [keys[Math.max(0, i - 1)]!, keys[i]!, keys[i + 1]!, keys[Math.min(keys.length - 1, i + 2)]!];
    const h = p[2]![0] - p[1]![0];
    const k = clamp((t - p[1]![0]) / h);
    const cr = (n: 1 | 2) => {
      // Never overshoots a stop: a car that waits must not creep back and spin round on the spot.
      const slope = (u: Key, v: Key) => (v[0] === u[0] ? 0 : (v[n] - u[n]) / (v[0] - u[0]));
      const mid = slope(p[1]!, p[2]!);
      const ease = (m: number, side: number) =>
        side * mid <= 0 ? 0 : Math.sign(mid) * Math.min(Math.abs(m), 3 * Math.abs(mid), 3 * Math.abs(side));
      const m1 = ease(slope(p[0]!, p[2]!), slope(p[0]!, p[1]!)) * h;
      const m2 = ease(slope(p[1]!, p[3]!), slope(p[2]!, p[3]!)) * h;
      const [a, b] = [k * k, k * k * k];
      return (
        (2 * b - 3 * a + 1) * p[1]![n] + (b - 2 * a + k) * m1 + (3 * a - 2 * b) * p[2]![n] + (b - a) * m2
      );
    };
    return { x: cr(1), z: cr(2), back: !!p[1]![3] };
  };
  let yaw: number | null = null;
  return (t: number) => {
    const a = at(t);
    const b = at(t + 0.03);
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d > 0.008) {
      const want = Math.atan2(b.x - a.x, b.z - a.z) + (a.back ? Math.PI : 0);
      yaw = yaw === null ? want : yaw + Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * 0.35;
    }
    return { x: a.x, z: a.z, yaw: yaw ?? 0, speed: d / 0.03 };
  };
}
const cop = { color: 0x1b2234, police: true, type: 'patrolSuv' } as const;

export const drive = {
  /** From the driver's seat: the same corner at the same speed. */
  feel() {
    const s = openSet();
    const car = carIn(s, cop);
    const w = way(
      [
        [0, 3, -52],
        [1, 3, -36],
        [2, 3, -18.5],
        [2.5, 2.6, -10.5],
        [3, 3.6, -5],
        [3.5, 8.5, -2.6],
        [4.3, 21, -2.6],
        [5.6, 45, -2.6],
      ].map(([t, x, z]) => [t!, x!, z!] as Key),
    );
    const marks = createSkidMarks(s.scene);
    void marks;
    // What was on the dashboard.
    const things = [
      [0xf0ece0, new THREE.CylinderGeometry(0.036, 0.028, 0.11, 12), -0.1],
      [0xf07fb4, new THREE.TorusGeometry(0.045, 0.024, 10, 18).rotateX(Math.PI / 2), 0.12],
      [0xf07fb4, new THREE.TorusGeometry(0.045, 0.024, 10, 18).rotateX(Math.PI / 2), 0.28],
      [0xffffff, new THREE.BoxGeometry(0.17, 0.004, 0.22), -0.32],
      [0xfff2a8, new THREE.BoxGeometry(0.15, 0.004, 0.1), -0.45],
    ] as const;
    const loose = things.map(([c, g, x]) => {
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c }));
      car.v.group.add(m);
      return { m, x: x as number, y: 1.06, z: 0.86, vx: 0, vy: 0, vz: 0, r: 0 };
    });
    let was = { t: 0, v: 0, yaw: Math.PI * 0 };
    let long = 0;
    let lat = 0;
    let wide = 0;
    tag(() => ({ left: NEW ? 'NEW' : 'NOW' }));
    run(
      s,
      [],
      (t, cam) => {
        const g = car.v.group;
        g.updateMatrixWorld(true);
        const v = w(t).speed;
        const k = NEW ? clamp((v - 6) / 12) : 0;
        wide += (k - wide) * 0.12;
        const j = NEW ? wide * 0.0075 + Math.min(0.012, Math.abs(lat) * 0.0009) : 0;
        const eye = new THREE.Vector3(
          0.38 + Math.sin(t * 61) * j - (NEW ? Math.max(-0.12, Math.min(0.12, lat * 0.009)) : 0),
          1.3 + Math.sin(t * 83) * j,
          -0.02 - (NEW ? long * 0.004 : 0),
        );
        const to = new THREE.Vector3(0.2, 1.12, 3);
        g.localToWorld(eye);
        g.localToWorld(to);
        cam.position.copy(eye);
        cam.up.set(0, 1, 0);
        if (NEW)
          cam.up.applyAxisAngle(
            new THREE.Vector3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)),
            Math.max(-0.08, Math.min(0.08, lat * 0.006)),
          );
        cam.fov = 58 + wide * 17;
        cam.near = 0.05;
        cam.lookAt(to);
      },
      {
        tick: (t) => {
          const n = w(t);
          const dt = 1 / 30;
          if (t > was.t) {
            const dy = Math.atan2(Math.sin(n.yaw - was.yaw), Math.cos(n.yaw - was.yaw)) / dt;
            long += ((n.speed - was.v) / dt - long) * 0.3;
            lat += (n.speed * dy - lat) * 0.3;
          }
          was = { t, v: n.speed, yaw: n.yaw };
          if (!NEW || t < 0.3) return;
          for (const [i, o] of loose.entries()) {
            const grip = o.y <= 1.061 && Math.hypot(lat, long) < 7 + i ? 1 : 0;
            if (grip) continue;
            o.vx -= lat * dt * (0.55 + i * 0.09);
            o.vz -= long * dt * 0.3;
            if (o.y <= 1.061) o.vy = 0.5 + i * 0.16;
            o.vy -= 5 * dt;
            o.x += o.vx * dt;
            o.y += o.vy * dt;
            o.z += o.vz * dt;
            o.r += 7 * dt;
            if (Math.abs(o.x) > 0.72) {
              o.x = Math.sign(o.x) * 0.72;
              o.vx *= -0.35;
            }
            if (o.z > 1.0) {
              o.z = 1.0;
              o.vz *= -0.4;
            }
            if (o.y < 0.4) o.y = 0.4;
          }
        },
        draw: (t) => {
          const n = w(t);
          car(n.x, n.z, n.yaw, t);
          for (const o of loose) {
            o.m.position.set(o.x, o.y, o.z);
            o.m.rotation.set(o.r, o.r * 0.6, o.r * 0.8);
          }
        },
      },
    );
  },
  /** Six kinds of runaway, one short chase each. ?who=0..5 */
  runner() {
    const s = openSet();
    const who = Number(q.get('who') ?? 0);
    const kinds = [
      'THE HIDER',
      'THE RAMMER',
      'THE PANICKER',
      'THE AWFUL DRIVER',
      'THE POLITE ONE',
      'THE SHOW-OFF',
    ];
    const paint = [0xc9402f, 0x4a4f58, 0xf2c230, 0x4fa3d8, 0xf4e9d2, 0x8a3fc0][who]!;
    const a = carIn(s, { color: paint, type: who === 1 ? 'pickup' : who === 3 ? 'hatch' : 'sedan' });
    const b = carIn(s, cop);
    const runs: [Key[], Key[]][] = [
      // Pulls in along the kerb between parked cars and sits still. The cruiser goes by.
      [
        [
          [0, -2.6, 24],
          [1.4, -2.6, 8],
          [2.4, -3.2, -9],
          [3.1, -5.1, -15.4],
          [3.5, -5.3, -17],
          [9, -5.3, -17.1],
        ],
        [
          [0, -2.6, 46],
          [2, -2.6, 28],
          [3.8, -2.6, 8],
          [5.4, -2.6, -12],
          [7, -2.6, -34],
          [9, -2.6, -58],
        ],
      ],
      // Stops dead, then comes back at you.
      [
        [
          [0, -2.6, 16],
          [1.2, -2.6, 2],
          [1.9, -2.6, -2.5],
          [2.3, -2.6, -2.6, 1],
          [3.3, -2.6, 5.3, 1],
          [3.7, -2.6, 6.6],
          [4.3, -2.6, 6.4],
          [5.4, -2.6, -4],
          [6.5, -2.6, -20],
        ],
        [
          [0, -2.6, 29],
          [1.4, -2.6, 16],
          [2.4, -2.6, 11.6],
          [3.3, -2.6, 11.2, 1],
          [3.7, -2.5, 12.6, 1],
          [4.3, -2.2, 14],
          [6.5, -2.2, 14],
        ],
      ],
      // All over the road.
      [
        [
          [0, -2.6, 20],
          [0.9, 2.4, 11],
          [1.8, -4.6, 2],
          [2.7, 3.6, -7],
          [3.4, -3.6, -14],
          [4.2, 2.8, -22],
          [5, -4.4, -30],
          [6, 2, -42],
        ],
        [
          [0, -2.6, 34],
          [2, -2.6, 16],
          [4, -2.6, -6],
          [6, -2.6, -27],
        ],
      ],
      // Kerb, stop, a bit of reverse, kerb.
      [
        [
          [0, -2.6, 14],
          [1.2, -5.6, 6],
          [2, -7.6, 1.6],
          [2.5, -7.7, 1.2, 1],
          [2.9, -7.4, 1.6, 1],
          [3.7, -5, 5],
          [4.2, -5, 4.9],
          [5.2, -3, -1],
          [6.5, 1.4, -11],
        ],
        [
          [0, -2.6, 28],
          [1.8, -2.6, 14],
          [2.8, -2.6, 10.8],
          [4.6, -2.6, 10.4],
          [6.5, -2.6, 0],
        ],
      ],
      // Red light. He waits for it.
      [
        [
          [0, -2.6, 24],
          [1.5, -2.6, 10.5],
          [2.1, -2.6, 8.4],
          [4.6, -2.6, 8.2],
          [5.6, -2.6, 2],
          [7, -2.6, -14],
        ],
        [
          [0, -2.6, 36],
          [1.9, -2.6, 18.5],
          [2.6, -2.6, 14.9],
          [4.9, -2.6, 14.6],
          [6, -2.6, 8.5],
          [7, -2.6, -2],
        ],
      ],
      // Round and round in the middle of the crossing.
      [
        Array.from({ length: 27 }, (_, i): Key => [
          i * 0.25,
          Math.cos(i * 0.62) * 4.1,
          Math.sin(i * 0.62) * 4.1,
        ]),
        [
          [0, -2.6, 30],
          [1.5, -2.6, 17],
          [2.3, -2.6, 13.6],
          [6.5, -2.6, 13.4],
        ],
      ],
    ];
    const [wa, wb] = [way(runs[who]![0]), way(runs[who]![1])];
    const say = [
      [[5.0, 7.4, 'Dispatch', "Fourteen, he's behind you. He's been behind you."]],
      [[2.2, 4.4, 'Officer', 'Why is he getting bigger?']],
      [[0.8, 3.2, 'Officer', 'Pick a lane. Any lane.']],
      [[2, 4.6, 'Officer', "Give him a second. He's trying."]],
      [[2.2, 5, 'Officer', "He's signaling. Fourteen, he's signaling."]],
      [[1.4, 4, 'Officer', "I'll wait. He's got to get dizzy."]],
    ][who] as [number, number, string, string][];
    const marks = createSkidMarks(s.scene);
    let trail: { x: number; z: number }[] | null = null;
    tag((t) => {
      const l = say.find((e) => t > e[0] && t < e[1]);
      return { left: kinds[who]!, ...(l ? { who: l[2], say: l[3] } : {}) };
    });
    if (who === 0)
      for (const [i, z] of [-11, -23.2].entries())
        carIn(s, { color: [0x5a7f9a, 0x6a5a48][i]!, type: 'sedan' })(-5.4, z, Math.PI, 0);
    const bin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.26, 0.9, 14),
      new THREE.MeshLambertMaterial({ color: 0x3f6a4a }),
    );
    bin.castShadow = true;
    const show = who === 2;
    if (show) s.scene.add(bin);
    run(
      s,
      [],
      (t, cam) => {
        const m = wa(t);
        const f = [
          [4, 9, 12, -8],
          [3.5, 9, 17.5, 2.4],
          [2, 10, 15, -3],
          [3.5, 9, 17, 0],
          [3.5, 9, 18, 3],
          [3, 10.5, 19, 3],
        ][who]!;
        const cz = who === 2 ? m.z : who === 0 ? 0 + Math.min(0, -(t - 1.5) * 2.2) : 2;
        look(cam, [f[0]! + 5, f[1]!, cz + f[2]!], [-1.6, 0, cz + f[3]!], 48);
      },
      {
        draw: (t) => {
          const [m, n] = [wa(t), wb(t)];
          const hit = who === 1 && t > 3.3 ? Math.max(0, 1 - (t - 3.3) * 3) : 0;
          a(m.x, m.z, m.yaw, t);
          b(n.x, n.z, n.yaw, t, true);
          b.v.group.position.y += hit * 0.22;
          b.v.group.rotation.x -= hit * 0.12;
          if (who === 3) a.v.group.rotation.z += t > 1.6 && t < 3.6 ? 0.07 : 0;
          if (who === 4 && a.v.lamps) a.v.lamps.tail.emissiveIntensity = Math.floor(t * 3) % 2 ? 3 : 0.2;
          const slide = who === 5 || who === 2 || (who === 1 && t > 1.2 && t < 2.2);
          trail = marks.track({ pos: { x: m.x, z: m.z }, yaw: m.yaw }, slide, trail);
          const k = clamp((t - 1.75) / 0.9);
          bin.position.set(-5.6 - k * 2.4, 0.45 + Math.sin(k * Math.PI) * 1.6, 0.6 - k * 4);
          bin.rotation.set(k * 5, 0, k * 4);
          s.scene.updateMatrixWorld();
        },
      },
    );
  },
  /** Across a front lawn that is checked to be clear, leaving mud. */
  lawn() {
    const s = openSet();
    const keys = JSON.parse(q.get('way') ?? '[[0,-2.6,60],[7,-2.6,20]]') as Key[];
    const cam0 = JSON.parse(q.get('cam') ?? '[12,9,40,-12,0,30]') as number[];
    const a = carIn(s, { color: 0xc9402f, type: 'pickup' });
    const b = carIn(s, cop);
    const [wa, wb] = [way(keys), way(keys)];
    const mud = createSkidMarks(s.scene);
    const mesh = s.scene.getObjectByName('skidMarks') as THREE.InstancedMesh;
    const mine = s.scene.children.filter((o) => o.name === 'skidMarks').at(-1) as THREE.InstancedMesh;
    ((mine ?? mesh).material as THREE.MeshBasicMaterial).color.set(0x3a2412);
    ((mine ?? mesh).material as THREE.MeshBasicMaterial).opacity = 0.9;
    const mats = new THREE.MeshLambertMaterial({ color: 0x4a2f18 });
    const clods = Array.from({ length: 60 }, () => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), mats);
      m.visible = false;
      s.scene.add(m);
      return { m, x: 0, y: -1, z: 0, vx: 0, vy: 0, vz: 0 };
    });
    let nth = 0;
    let trail: { x: number; z: number }[] | null = null;
    const [from, to] = JSON.parse(q.get('grass') ?? '[1,5]') as [number, number];
    tag(() => ({ left: 'NEW: over the lawn, with tyre marks' }));
    run(
      s,
      [],
      (_t, cam) =>
        look(
          cam,
          cam0.slice(0, 3) as [number, number, number],
          cam0.slice(3, 6) as [number, number, number],
          cam0[6] ?? 50,
        ),
      {
        tick: (t) => {
          const m = wa(t);
          const on = t > from && t < to;
          trail = mud.track({ pos: { x: m.x, z: m.z }, yaw: m.yaw }, on, trail);
          if (on)
            for (let i = 0; i < 2; i++) {
              const c = clods[nth++ % clods.length]!;
              const side = i ? 0.8 : -0.8;
              Object.assign(c, {
                x: m.x - Math.sin(m.yaw) * 1.5 + Math.cos(m.yaw) * side,
                y: 0.15,
                z: m.z - Math.cos(m.yaw) * 1.5 - Math.sin(m.yaw) * side,
                vx: -Math.sin(m.yaw) * 3 + Math.sin(nth * 7) * 1.2,
                vy: 3 + (nth % 5) * 0.4,
                vz: -Math.cos(m.yaw) * 3 + Math.cos(nth * 5) * 1.2,
              });
            }
          for (const c of clods) {
            c.vy -= 9.8 / 30;
            c.x += c.vx / 30;
            c.y += c.vy / 30;
            c.z += c.vz / 30;
          }
        },
        draw: (t) => {
          const m = wa(t);
          a(m.x, m.z, m.yaw, t);
          const k = wb(Math.max(0, t - 1.35));
          b(k.x, k.z, k.yaw, t, true);
          for (const c of clods) {
            c.m.visible = c.y > 0;
            c.m.position.set(c.x, c.y + heightAt(s.level, c.x, c.z), c.z);
          }
        },
      },
    );
  },
  /** Handbrake: the back end comes round, and the bin leaves a dent. */
  slide() {
    const s = openSet();
    const car = carIn(s, cop);
    const marks = createSkidMarks(s.scene);
    let trail: { x: number; z: number }[] | null = null;
    const at = (t: number) => {
      const go = Math.min(t, 1.1);
      const sl = clamp((t - 1.1) / 1.7);
      const e = 1 - (1 - sl) * (1 - sl);
      return { x: -9 + go * 11 + e * 6.2 - 3, z: 1.5 + e * 1.2, yaw: Math.PI / 2 + e * 2.75 };
    };
    let bent = false;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.27, 0.95, 16),
      new THREE.MeshLambertMaterial({ color: 0x3f6a4a }),
    );
    pole.castShadow = true;
    s.scene.add(pole);
    const T = 2.35;
    tag((t) => ({
      left: 'LATER: handbrake slide',
      ...(t > 3.6 && t < 5.6 ? { who: 'Officer', say: 'That was there before.' } : {}),
    }));
    run(
      s,
      [],
      (t, cam) => {
        const k = clamp((t - 3) / 1);
        const m = at(9);
        look(
          cam,
          [m.x - 5 + 5.6 * k, 3.4 - 1.9 * k, m.z + 7.4 - 3.3 * k],
          [m.x - 1.8 + 2.2 * k, 0.75, m.z],
          46,
        );
      },
      {
        draw: (t) => {
          const m = at(t);
          car(m.x, m.z, m.yaw, t);
          trail = marks.track({ pos: m, yaw: m.yaw }, t > 1.05 && t < 2.8, trail);
          const f = Math.max(0, t - T);
          const e = at(T);
          const px = e.x + Math.sin(e.yaw) * -1.9 + Math.cos(e.yaw) * 1.35;
          const pz = e.z + Math.cos(e.yaw) * -1.9 - Math.sin(e.yaw) * 1.35;
          const y = 0.47 + Math.max(0, 4.2 * f - 4.9 * f * f);
          pole.position.set(px + Math.min(f, 1.1) * 2.4, f > 0.86 ? 0.3 : y, pz + Math.min(f, 1.1) * 1.6);
          pole.rotation.set(f ? Math.min(f, 0.95) * 5 : 0, 0, f ? Math.min(f, 0.95) * 1.65 : 0);
          if (t > T && !bent) {
            bent = true;
            dent(
              car.v.group,
              new THREE.Vector3(0.98, 0.78, -1.5),
              0.55,
              new THREE.Vector3(-0.13, 0.02, 0.03),
            );
            for (let i = 0; i < 7; i++) {
              const sc = new THREE.Mesh(
                new THREE.BoxGeometry(0.004, 0.008, 0.2 + (i % 3) * 0.13),
                new THREE.MeshBasicMaterial({ color: i % 2 ? 0x9fb8a4 : 0xc9ccd4 }),
              );
              sc.position.set(0.985, 0.72 + i * 0.035, -1.45 + (i % 4) * 0.09);
              sc.rotation.x = 0.12;
              car.v.group.add(sc);
            }
          }
        },
      },
    );
  },
};
/** Pushes the panels in round a spot (the car's own space), with a little crumple. */
export function dent(g: THREE.Group, at: THREE.Vector3, r: number, push: THREE.Vector3) {
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  const v = new THREE.Vector3();
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
    const to = inv.clone().multiply(m.matrixWorld);
    const back = to.clone().invert();
    const geo = m.geometry.clone();
    const p = geo.getAttribute('position');
    let hit = false;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(to);
      const d = v.distanceTo(at) / r;
      if (d >= 1) continue;
      hit = true;
      const k = (1 - d * d) * (0.8 + 0.4 * Math.sin(v.y * 40 + v.z * 31));
      v.addScaledVector(push, k).applyMatrix4(back);
      p.setXYZ(i, v.x, v.y, v.z);
    }
    if (hit) {
      geo.computeVertexNormals();
      m.geometry = geo;
    }
  });
}
void [Actor, CAST, COP, P, applyImpulse, cartwheel, expr, pose] as unknown;
export type { Set };
