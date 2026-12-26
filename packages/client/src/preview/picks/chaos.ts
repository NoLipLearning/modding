// PREVIEW ONLY: the station's car park, a closed street, a chain reaction, a sign that keeps up, a hint at a secret.
import type { Level } from '@ci/shared';
import { createDrops } from '../../render/water/waterDrops';
import { createSkidMarks } from '../../render/skidMarks';
import { Actor, CAST, COP, NEW, P, THREE, carIn, cartwheel, expr, look, openSet, run, tag } from './kit';
import { way } from './drive';

type P3 = Level['props'][number];
const blk = (
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  color: number,
  more: Record<string, unknown> = {},
  rotY = 0,
) => ({ kind: 'block', pos: { x, y, z }, rotY, params: { w, h, d, color, ...more } }) as unknown as P3;
const thing = (model: string, x: number, z: number, rotY = 0, y = 0) =>
  ({ kind: 'prop', pos: { x, y, z }, rotY, params: { model } }) as unknown as P3;
const N = Math.PI;
const cop = { color: 0x1b2234, police: true, type: 'patrolSuv' } as const;
const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });

export const chaos = {
  /** Where the cruisers sleep. */
  lot() {
    const s = openSet('drunk-disorderly', 'day', (l) => {
      if (!NEW) return l;
      const inLot = (p: { x: number; z: number }) => p.x > 41 && p.x < 60 && p.z < -86 && p.z > -98.4;
      l.landmarks = l.landmarks!.filter((m) => !('at' in m && inLot(m.at as { x: number; z: number })));
      const add = (...b: P3[]) => l.props.push(...b);
      // Fresh tarmac, bays, and who they belong to.
      add(blk(50.5, 0.0, -92.2, 19, 0.03, 10.6, 0x3b3e46));
      for (let i = 0; i <= 6; i++) add(blk(42.6 + i * 2.75, 0.03, -94.9, 0.1, 0.012, 4.8, 0xf4efe0));
      const who: [string, number][] = [
        ['CHIEF', 0xffd45a],
        ["CHIEF'S BOAT", 0xffd45a],
        ['K9', 0xaef0d0],
        ['UNIT 12', 0xf4efe0],
        ['UNIT 14\n(TOWED)', 0xffb07a],
        ['EMPLOYEE OF\nTHE MONTH', 0x9fd0ff],
      ];
      who.forEach(([t, glow], i) =>
        add(
          blk(43.98 + i * 2.75, 0, -97.6, 0.06, 1.1, 0.06, 0x7d8894),
          blk(43.98 + i * 2.75, 1.1, -97.55, 1.5, 0.5, 0.05, 0x1a1b22, { text: t, glow }),
        ),
      );
      // A wall of sandbags would be too much. A hedge isn't.
      add(blk(50.5, 0, -98.3, 19, 0.75, 0.6, 0x3c8a4a), blk(60.2, 0, -92.4, 0.5, 0.75, 11, 0x3c8a4a));
      // The gate, the box, and the lamp posts.
      add(
        blk(41.4, 0, -87.2, 1.1, 1.9, 1.1, 0x2f7f86),
        blk(41.4, 1.9, -87.2, 1.4, 0.14, 1.4, 0xf4efe0),
        blk(41.98, 1.0, -87.2, 0.03, 0.55, 0.75, 0x9fd0ff),
      );
      add(blk(42.6, 0, -87, 0.28, 0.95, 0.28, 0xe8b84a));
      for (let i = 0; i < 8; i++)
        add(blk(43.0 + i * 0.6, 0.86, -87, 0.6, 0.1, 0.1, i % 2 ? 0xf4efe0 : 0xc9402f));
      for (const x of [47, 56])
        add(
          blk(x, 0, -98.0, 0.12, 4.6, 0.12, 0x2b2f3a),
          blk(x, 4.55, -97.5, 0.3, 0.1, 1.1, 0x2b2f3a),
          blk(x, 4.5, -97.3, 0.24, 0.05, 0.6, 0xfff1c8, { glow: 0xfff1c8 }),
        );
      add(
        blk(52.8, 0, -86.9, 0.1, 6.2, 0.1, 0xc9ccd4),
        blk(53.5, 5.1, -86.9, 1.35, 0.85, 0.04, 0x2c5aa0),
        blk(53.5, 5.42, -86.9, 1.36, 0.2, 0.05, 0xf4efe0),
      );
      add(
        thing('dinghy', 46.75, -94.8, 1.57, 0.42),
        blk(46.75, 0.22, -94.8, 0.9, 0.1, 2.4, 0x7d8894),
        blk(46.25, 0.04, -94.4, 0.12, 0.42, 0.42, 0x15151c),
        blk(47.25, 0.04, -94.4, 0.12, 0.42, 0.42, 0x15151c),
      );
      add(
        thing('golf_cart', 57.7, -94.8, 1.57),
        thing('traffic_cone2', 54.4, -93.4),
        thing('traffic_cone2', 55.6, -93.6),
        thing('picnic_table', 58.2, -88.4, 0.2),
        thing('recycling', 59.3, -90.6, -1.5),
      );
      return l;
    });
    for (const [x, police, color] of NEW
      ? ([
          [43.98, false, 0xe8b84a],
          [49.48, true, 0],
          [52.23, true, 0],
        ] as const)
      : ([] as const))
      carIn(s, police ? cop : { color, type: 'sedan' })(x, -94.9, 0, 0);
    tag(() => ({ left: NEW ? 'NEW: the car park' : 'NOW: the car park' }));
    run(s, [], (_t, cam) => look(cam, [39.4, 4.4, -80.5], [50.6, 0.4, -93.6], 50));
  },
  /** Main Street, with less street. */
  closed() {
    const s = openSet('drunk-disorderly', 'day', (l) => {
      for (const [x, z, r] of [
        [-4.6, 13, 0.1],
        [-1.6, 13.4, -0.1],
        [1.4, 13.2, 0.05],
        [4.5, 13, -0.12],
      ] as const)
        l.props.push(thing('sawhorse', x, z, r));
      l.props.push(
        blk(-3.1, 0, 12.4, 0.08, 1.3, 0.08, 0x7d8894),
        blk(-3.1, 1.2, 12.42, 2.1, 0.85, 0.06, 0x1a1b22, {
          text: 'ROAD CLOSED\n(ROAD GONE)',
          glow: 0xffb04a,
        }),
        thing('traffic_cone2', 5.4, 9.5),
        thing('traffic_cone2', -5.2, 9.8),
      );
      return l;
    });
    const hole = new THREE.Group();
    const shape = (r: number, k: number) => {
      const p: THREE.Vector2[] = [];
      for (let i = 0; i < 34; i++) {
        const a = (i / 34) * Math.PI * 2;
        const w = r + Math.sin(a * 5 + k) * 0.22 + Math.sin(a * 11 + k * 2) * 0.12;
        p.push(new THREE.Vector2(Math.cos(a) * w * 1.15, Math.sin(a) * w));
      }
      return new THREE.ShapeGeometry(new THREE.Shape(p)).rotateX(-Math.PI / 2);
    };
    for (const [r, y, c] of [
      [3.2, 0.03, 0x8a8f99],
      [2.95, 0.034, 0x6b4a30],
      [2.6, 0.038, 0x3a2616],
      [2.25, 0.042, 0x0d0a10],
    ] as const) {
      const m = new THREE.Mesh(shape(r, 1), new THREE.MeshBasicMaterial({ color: c }));
      m.position.y = y;
      hole.add(m);
    }
    for (let i = 0; i < 13; i++) {
      const a = i * 0.49;
      const m = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.16 + (i % 4) * 0.07, 0),
        mat(i % 2 ? 0x55585f : 0x7a5a3c),
      );
      m.position.set(Math.cos(a) * 3.75, 0.1, Math.sin(a) * 3.3);
      m.rotation.set(i, i * 2, 0);
      m.castShadow = true;
      hole.add(m);
    }
    hole.position.set(0.2, 0, 7.2);
    s.scene.add(hole);
    // Nose first: the hole takes the front half, so only the back shows.
    const car = carIn(s, cop);
    const chief = new Actor(s, COP, { x: -2.6, y: 0, z: 10.9 }, 2.6);
    const man = new Actor(s, CAST[4]!, { x: -3.6, y: 0, z: 10.6 }, 2.4);
    chief.look = man.look = { x: 0.2, z: 7, y: 0.6 };
    man.act = (t) => void (man.mouth = t < 2 ? talk(t) : 0);
    chief.act = (t) => void (chief.mouth = t > 2.2 && t < 4 ? talk(t) : 0);
    tag((t) => ({
      left: 'NEW: the street is shut today',
      ...(t < 2
        ? { who: 'Man', say: 'Is that one of yours?' }
        : t > 2.2 && t < 4
          ? { who: 'Officer', say: "It's parked." }
          : {}),
    }));
    run(s, [chief, man], (_t, cam) => look(cam, [5.6, 3.3, 14.6], [-0.6, 0.6, 7.6], 52), {
      draw: () => {
        car(0.3, 7.0, N, 0, true);
        car.v.group.rotation.x = 0.95;
        car.v.group.position.y = 0.35;
        car.v.group.position.z = 7.6;
      },
    });
  },
  /** One knock starts the next: hydrant, water, skid, fruit. */
  chain() {
    const s = openSet();
    const H = { x: 7.0, z: 10.2 };
    const hyd = new THREE.Group();
    const red = mat(0xd23a2c);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.62, 14), red);
    body.position.y = 0.31;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), red);
    cap.position.y = 0.63;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.5, 10).rotateZ(N / 2), mat(0xe8b84a));
    arm.position.y = 0.42;
    hyd.add(body, cap, arm);
    hyd.traverse((o) => (o.castShadow = true));
    s.scene.add(hyd);
    const a = carIn(s, { color: 0x4fa3d8, type: 'sedan' });
    const b = carIn(s, { color: 0xe8b84a, type: 'hatch' });
    const wa = way([
      [0, 2.6, 27],
      [0.8, 3.2, 17],
      [1.22, 5.4, 12.2],
      [1.7, 6.4, 9.6],
      [2.2, 6.7, 8.9],
      [9, 6.75, 8.8],
    ]);
    const wb = way([
      [0, -2.6, -24],
      [2.4, -2.6, 0],
      [3.0, -3.0, 6.4],
      [3.6, -4.2, 10.4],
      [4.1, -5.2, 12.6],
      [4.6, -5.5, 13.2],
      [9, -5.55, 13.3],
    ]);
    const T1 = 1.22;
    const T2 = 3.95;
    // The fruit stand.
    const stand = new THREE.Group();
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.9), mat(0x9a6a3c));
    top.position.y = 0.78;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 1.2), mat(0xc9402f));
    roof.position.y = 1.95;
    stand.add(top, roof);
    for (const [x, z] of [
      [-0.95, -0.4],
      [0.95, -0.4],
      [-0.95, 0.4],
      [0.95, 0.4],
    ] as const) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.95, 0.07), mat(0x7a4a2a));
      p.position.set(x, 0.97, z);
      stand.add(p);
    }
    for (let i = 0; i < 5; i++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.08, 1.21), mat(0xf4efe0));
      p.position.set(-0.92 + i * 0.46, 1.952, 0);
      stand.add(p);
    }
    stand.traverse((o) => (o.castShadow = true));
    s.scene.add(stand);
    const F = { x: -7.5, z: 14.2 };
    const colors = [0xf08a24, 0xd23a2c, 0x7ac143, 0xf2d230];
    const fruit = Array.from({ length: 56 }, (_, i) => {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.085, 1),
        mat(colors[Math.floor((i % 14) / 3.5)]!),
      );
      m.castShadow = true;
      s.scene.add(m);
      return {
        m,
        x: F.x - 0.84 + (i % 14) * 0.13,
        y: 0.9 + (i >= 42 ? 0.12 : 0),
        z: F.z - 0.3 + (Math.floor(i / 14) % 3) * 0.27,
        vx: 0,
        vy: 0,
        vz: 0,
      };
    });
    const seller = new Actor(s, CAST[3]!, { x: -7.5, y: 0, z: 15.4 }, N);
    const walker = new Actor(s, CAST[0]!, { x: -7.3, y: 0, z: 12.7 }, 0);
    seller.act = (t) => {
      if (t > 3.1) seller.pos.z = 15.4 + Math.min(1.1, (t - 3.1) * 1.6);
      if (t > 1.3) seller.look = { x: H.x, z: H.z };
      if (t > 2.9) seller.look = { x: -5, z: 12 };
      if (t > 2.9) seller.face ??= expr('terrified', t);
      seller.mouth = t > 5.4 && t < 7 ? talk(t) : 0;
    };
    walker.act = (t) => {
      if (walker.rd) return;
      walker.look = t > 1.2 ? { x: H.x, z: H.z, y: 1.2 } : { x: F.x, z: F.z };
      if (t > 3.95) {
        const rd = walker.limp([-1.2, 1.6, -0.3], P.footL, 3);
        cartwheel(rd, -1, 0.3, 4, 0.8);
        walker.shape = 'pain';
      }
    };
    const drops = createDrops(2600);
    s.scene.add(drops.mesh);
    const wet = new THREE.Mesh(
      new THREE.CircleGeometry(1, 40).rotateX(-N / 2),
      new THREE.MeshBasicMaterial({ color: 0x4fb4e0, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    wet.position.set(H.x - 4.6, 0.04, H.z - 0.6);
    s.scene.add(wet);
    const marks = createSkidMarks(s.scene);
    let trail: { x: number; z: number }[] | null = null;
    let last = 0;
    let seed = 9;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
    tag((t) => ({
      left: 'NEW: one thing sets off the next',
      ...(t > 1.3 && t < 2.6
        ? { right: '1. hydrant' }
        : t >= 2.6 && t < T2
          ? { right: '2. skid' }
          : t >= T2
            ? { right: '3. fruit' }
            : {}),
      ...(t > 5.4 && t < 7 ? { who: 'Seller', say: 'Those were organic!' } : {}),
    }));
    run(s, [seller, walker], (_t, cam) => look(cam, [0.8, 4.6, 24], [-1.6, 0.6, 11], 52), {
      draw: (t) => {
        const dt = Math.max(0, Math.min(0.1, t - last));
        last = t;
        const [m, n] = [wa(t), wb(t)];
        a(m.x, m.z, m.yaw, t);
        const sl = Math.max(0, Math.min(1, (t - 2.6) / 1.5));
        b(n.x, n.z, n.yaw - sl * sl * 1.3, t);
        trail = marks.track(
          { pos: { x: n.x, z: n.z }, yaw: n.yaw - sl * sl * 1.3 },
          t > 2.6 && t < 4.6,
          trail,
        );
        const f = Math.max(0, t - T1);
        const land = Math.min(f, 1.35);
        hyd.position.set(
          H.x - land * 3.4,
          Math.max(0.12, f ? 6.6 * land - 4.9 * land * land : 0) * (f ? 1 : 0),
          H.z + land * 1.6,
        );
        hyd.rotation.set(land * 5.2, 0, land * 3);
        if (f > 0)
          for (let i = 0; i < 17; i++)
            drops.throw(
              H.x + rnd() * 0.1,
              0.1,
              H.z + rnd() * 0.1,
              rnd() * 1.1 - 0.5,
              7.4 + rnd() * 0.9,
              rnd() * 1.1,
              0.075,
            );
        drops.update(dt, s.camera.position);
        const w = Math.min(4.6, f * 1.7);
        wet.visible = f > 0.25;
        wet.scale.set(w * 1.35 + 0.01, 1, w * 0.72 + 0.01);
        const g = Math.max(0, t - T2);
        stand.position.set(F.x - Math.min(0.9, g * 1.8), 0, F.z);
        stand.rotation.z = Math.min(1.45, g * g * 4.2);
        for (const [i, o] of fruit.entries()) {
          if (g > 0) {
            if (!o.vy && !o.vx && o.y > 0.5)
              Object.assign(o, {
                vx: (i % 3 ? 2.4 : -1.2) + rnd() * 1.6,
                vy: 3 + rnd() * 1.4,
                vz: 1.2 + rnd() * 2.4,
              });
            o.vy -= 9.8 * dt;
            o.x += o.vx * dt;
            o.y += o.vy * dt;
            o.z += o.vz * dt;
            if (o.y < 0.085) {
              o.y = 0.085;
              o.vy = Math.abs(o.vy) > 0.6 ? -o.vy * 0.4 : 0;
              o.vx *= 1 - 0.8 * dt;
              o.vz *= 1 - 0.8 * dt;
            }
          }
          o.m.position.set(o.x, o.y, o.z);
        }
      },
    });
  },
  /** The church sign keeps up with the shift. */
  sign() {
    const n = Number(new URLSearchParams(location.search).get('n') ?? 0);
    const text = ['THOU SHALT\nNOT STEAL', 'WHO TOOK\nTHE BELL', 'BELL IS BACK\nWE SAW YOU\nDALE'][n]!;
    const s = openSet('drunk-disorderly', 'day', (l) => {
      const sign = l.landmarks!.find((m) => m.kind === 'lettersign') as { text?: string };
      sign.text = text;
      return l;
    });
    tag(() => ({ left: ['9:10 AM', '11:45 AM', '3:20 PM'][n]! }));
    run(s, [], (_t, cam) => look(cam, [61.0, 1.7, 65.4], [61.9, 1.35, 70], 46));
  },
  /** Something that shouldn't be there, so you go and look. */
  secret() {
    const s = openSet('drunk-disorderly', 'day', (l) => l);
    const g = new THREE.Group();
    const hole = new THREE.Mesh(
      new THREE.CircleGeometry(0.44, 26).rotateX(-N / 2),
      new THREE.MeshBasicMaterial({ color: 0xffb13a }),
    );
    hole.position.y = 0.03;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.05, 8, 28).rotateX(N / 2), mat(0x3b3e46));
    rim.position.y = 0.03;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.06, 26), mat(0x55585f));
    lid.position.set(0.95, 0.05, 0.25);
    lid.castShadow = true;
    const string = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.75, 5), mat(0xf4efe0));
    string.position.y = 0.9;
    const bal = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 22, 18).scale(1, 1.18, 1),
      new THREE.MeshLambertMaterial({ color: 0xe0342c, emissive: 0x3a0606 }),
    );
    bal.position.y = 2.1;
    bal.castShadow = true;
    g.add(hole, rim, lid, string, bal);
    g.position.set(-37.4, 0, -20.4);
    s.scene.add(g);
    const glow = new THREE.PointLight(0xffb13a, 5, 5);
    glow.position.set(-37.4, 0.5, -20.4);
    s.scene.add(glow);
    tag(() => ({ left: 'NEW: something odd to go and look at' }));
    run(s, [], (_t, cam) => look(cam, [-38.6, 1.8, -13.2], [-37.6, 1.15, -20.5], 50));
  },
};
function talk(t: number) {
  return Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.4 + 0.25);
}
