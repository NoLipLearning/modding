// PREVIEW ONLY: the courthouse, the jail and the new police station, as rooms you can stand in.
import type { Level } from '@ci/shared';
import {
  Actor,
  catalog,
  CAST,
  COP,
  THREE,
  expr,
  look,
  openSet,
  pose,
  q,
  run,
  tag,
  POSES,
  type Set,
  type V3,
} from './kit';
import { ON_COT } from '../../../../sim/src/emsPose';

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
const E = Math.PI / 2;
const W = -E;
const N = Math.PI;
type Fill = {
  w: number;
  d: number;
  h: number;
  wall: number;
  floors: unknown[];
  walls: unknown[];
  furniture: unknown[];
  props: P3[];
  lights: [number, number, number, number, string?][];
};

/** Everything in town is put away and one room is stood up instead: x 0..w, z 0..d. */
function room(f: Fill) {
  const set = openSet('drunk-disorderly', 'night', (l) => {
    const a = l as unknown as Record<string, unknown>;
    for (const k of [
      'props',
      'solids',
      'colliders',
      'doors',
      'surfaces',
      'lots',
      'buildings',
      'landmarks',
      'edges',
      'routes',
      'walks',
      'waits',
      'sounds',
      'crashTargets',
      'spikePoints',
    ])
      if (Array.isArray(a[k])) a[k] = [];
    delete a.hills;
    l.props = f.props;
    a.lights = f.lights.map(([x, y, z, intensity, color], i) => ({
      id: `r${i}`,
      kind: 'point',
      color: color ?? '#fff1d8',
      intensity: intensity * Number(q.get('li') ?? 0.75),
      range: 13,
      pos: { x, y, z },
    }));
    const c = f.wall;
    a.interior = {
      height: f.h,
      ceiling: true,
      walls: [
        { from: { x: 0, z: 0 }, to: { x: f.w, z: 0 }, color: c },
        { from: { x: 0, z: f.d }, to: { x: f.w, z: f.d }, color: c },
        { from: { x: 0, z: 0 }, to: { x: 0, z: f.d }, color: c },
        { from: { x: f.w, z: 0 }, to: { x: f.w, z: f.d }, color: c },
        ...f.walls,
      ],
      floors: f.floors,
      rooms: [],
      furniture: f.furniture,
    };
    return l;
  });
  // The street outside has painted lines that would show through this floor.
  set.scene.updateMatrixWorld(true);
  set.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const b = new THREE.Box3().setFromObject(o);
    if (b.max.y < 0.3 && (b.min.x < -1 || b.max.x > f.w + 1 || b.min.z < -1 || b.max.z > f.d + 1))
      o.visible = false;
  });
  return set;
}
const oak = 0x8a5a34;
const dark = 0x5e3b22;
const gold = 0xe8b84a;
const talk = (t: number) => Math.max(0, Math.sin(t * 17) * 0.5 + Math.sin(t * 11.3) * 0.4 + 0.25);
/** Sits somebody on something `h` high. */
const sit = (a: Actor, h: number, arms: 'lap' | 'desk' = 'lap') => {
  a.pose = pose({
    hipLx: -1.5,
    hipRx: -1.5,
    kneeL: 1.5,
    kneeR: 1.5,
    shLx: arms === 'lap' ? -0.5 : -0.9,
    shRx: arms === 'lap' ? -0.5 : -0.9,
    elL: -0.8,
    elR: -0.8,
  });
  a.pos.y = h;
  a.act = () => void 0;
};
/** A judge's robe over the body, with a white collar. */
function robe(a: Actor) {
  const black = new THREE.MeshLambertMaterial({ color: 0x15151c });
  const g = new THREE.Group();
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 0.72, 20), black);
  skirt.position.y = 0.5;
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.13, 0.2, 0.03),
    new THREE.MeshLambertMaterial({ color: 0xf6f3ea }),
  );
  collar.position.set(0, 0.97, 0.25);
  g.add(skirt, collar);
  a.v.root.add(g);
}

const views: Record<string, V3[]> = {
  court: [
    [8.9, 2.25, 10.6],
    [6.2, 1.25, 2.4],
  ],
  judge: [
    [6.9, 1.9, 5.6],
    [6.5, 1.75, 1.4],
  ],
  jail: [
    [1.2, 2.2, 10.2],
    [8.2, 0.9, 3.6],
  ],
  cell: [
    [12.9, 1.8, 5.6],
    [11.7, 0.75, 1.4],
  ],
  station: [
    [1.1, 2.35, 12.9],
    [9.6, 0.7, 4.2],
  ],
  office: [
    [9.4, 2.15, 6.8],
    [13.4, 1.05, 2.9],
  ],
};
const film = (
  s: Set,
  who: Actor[],
  view: string,
  left: string,
  lines: [number, number, string, string][] = [],
) => {
  const [from, at] = views[view]!;
  tag((t) => {
    const l = lines.find((e) => t > e[0] && t < e[1]);
    return { left, ...(l ? { who: l[2], say: l[3] } : {}) };
  });
  run(s, who, (_t, cam) => look(cam, from!, at!, Number(q.get('fov') ?? 60)));
};

export const rooms = {
  /** Municipal court: the judge, a jury of whoever was outside, and a ticket machine. */
  court() {
    const props: P3[] = [];
    const add = (...b: P3[]) => props.push(...b);
    // Panelling all the way round, with a rail on top.
    add(blk(6.5, 0, 0.08, 13, 2.3, 0.1, dark), blk(6.5, 2.3, 0.1, 13, 0.1, 0.16, oak));
    for (let i = 0; i < 9; i++) add(blk(0.95 + i * 1.39, 0.35, 0.15, 1.05, 1.7, 0.05, oak));
    for (const x of [0.08, 12.92]) add(blk(x, 0, 7, 0.1, 1.1, 14, dark), blk(x, 1.1, 7, 0.16, 0.08, 14, oak));
    // The bench: three steps up, so she looks down on everybody.
    add(blk(6.5, 0, 1.5, 5.4, 0.3, 2.9, 0x7a4a2a), blk(6.5, 0.3, 1.25, 4.6, 0.3, 2.3, 0x7a4a2a));
    add(blk(6.5, 0.6, 2.05, 3.6, 0.85, 0.35, oak), blk(6.5, 1.45, 2.05, 3.9, 0.09, 0.62, dark));
    for (const x of [-1.2, 0, 1.2]) add(blk(6.5 + x, 0.75, 2.24, 0.95, 0.5, 0.04, dark));
    add(blk(6.5, 0.85, 2.27, 1.5, 0.3, 0.03, dark, { text: 'HON. B. LENIENT', glow: 0xffe6a8 }));
    add(blk(6.5, 0.6, 0.5, 0.95, 1.75, 0.16, 0x6e1f2a), blk(6.5, 2.3, 0.5, 1.05, 0.1, 0.2, gold));
    // The motto and the seal.
    add(
      blk(6.5, 3.0, 0.14, 5.2, 0.5, 0.06, 0x1a1b22, { text: 'JUSTICE, SCHEDULE PERMITTING', glow: 0xffd98a }),
    );
    // The witness box and the clerk.
    add(
      blk(3.0, 0, 1.7, 1.5, 0.3, 1.4, 0x7a4a2a),
      blk(3.0, 0.3, 2.35, 1.5, 0.75, 0.1, oak),
      blk(2.3, 0.3, 1.7, 0.1, 0.75, 1.4, oak),
      blk(3.0, 1.05, 2.35, 1.6, 0.06, 0.2, dark),
      blk(3.0, 0.55, 2.42, 0.9, 0.24, 0.03, dark, { text: 'WITNESS', glow: 0xffe6a8 }),
    );
    // The jury: two rows on the left, the back one higher.
    add(
      blk(1.0, 0, 6.1, 0.95, 0.35, 4.4, 0x7a4a2a),
      blk(2.45, 0, 6.1, 0.1, 0.8, 4.6, oak),
      blk(2.45, 0.8, 6.1, 0.2, 0.07, 4.7, dark),
    );
    for (let i = 0; i < 5; i++)
      add(
        blk(0.8, 0.35, 4.4 + i * 0.85, 0.5, 0.42, 0.55, 0x2f6f73),
        blk(0.55, 0.35, 4.4 + i * 0.85, 0.1, 1.0, 0.55, 0x2f6f73),
        blk(1.85, 0, 4.4 + i * 0.85, 0.5, 0.42, 0.55, 0x2f6f73),
        blk(1.6, 0, 4.4 + i * 0.85, 0.1, 0.95, 0.55, 0x2f6f73),
      );
    // Two tables, a rail with a gate, and pews.
    for (const x of [5.0, 9.6]) {
      add(blk(x, 0.72, 5.7, 2.2, 0.08, 0.95, oak), blk(x, 0.1, 5.35, 2.0, 0.62, 0.06, dark));
      for (const l of [-0.95, 0.95]) add(blk(x + l, 0, 5.7, 0.12, 0.72, 0.8, dark));
      add(
        blk(x - 0.5, 0, 6.65, 0.5, 0.42, 0.5, 0x2b2f3a),
        blk(x - 0.5, 0.42, 6.88, 0.5, 0.55, 0.08, 0x2b2f3a),
        blk(x + 0.5, 0, 6.65, 0.5, 0.42, 0.5, 0x2b2f3a),
        blk(x + 0.5, 0.42, 6.88, 0.5, 0.55, 0.08, 0x2b2f3a),
      );
    }
    add(
      blk(5.0, 0.8, 5.3, 1.2, 0.2, 0.05, 0x1a1b22, { text: 'THE CITY', glow: 0x9fd0ff }),
      blk(9.6, 0.8, 5.3, 1.5, 0.2, 0.05, 0x1a1b22, { text: 'SOME GUY', glow: 0xffb07a }),
    );
    for (const [x, w] of [
      [4.55, 3.7],
      [10.3, 5.0],
    ] as const) {
      add(blk(x, 0.78, 8.1, w, 0.09, 0.16, dark));
      for (let i = 0; i <= Math.round(w / 0.3); i++)
        add(blk(x - w / 2 + i * 0.3 + 0.04, 0, 8.1, 0.07, 0.78, 0.07, oak));
    }
    for (const z of [9.3, 10.6, 11.9])
      for (const x of [3.7, 10.0])
        add(
          blk(x, 0.38, z, 3.8, 0.07, 0.5, oak),
          blk(x, 0.4, z + 0.25, 3.8, 0.6, 0.07, oak),
          blk(x - 1.85, 0, z, 0.08, 0.85, 0.56, dark),
          blk(x + 1.85, 0, z, 0.08, 0.85, 0.56, dark),
        );
    // Flags, a clock that stopped, the ticket machine.
    for (const [x, c] of [
      [4.0, 0x2c5aa0],
      [9.0, 0xb8322a],
    ] as const)
      add(
        blk(x, 0.3, 0.55, 0.05, 2.4, 0.05, gold),
        blk(x + 0.24, 1.75, 0.55, 0.46, 0.85, 0.05, c),
        blk(x + 0.24, 2.1, 0.55, 0.47, 0.13, 0.06, 0xf6f3ea),
      );
    add(blk(11.6, 2.75, 0.14, 1.9, 0.62, 0.08, 0x1a1b22, { text: 'NOW SERVING\n41', glow: 0xff5a4a }));
    add(
      blk(10.9, 0, 1.4, 0.42, 1.15, 0.36, 0xc9402f),
      blk(10.9, 1.15, 1.4, 0.5, 0.24, 0.4, 0xf4efe0),
      blk(10.9, 0.62, 1.6, 0.36, 0.22, 0.02, 0x1a1b22, { text: 'TAKE A\nNUMBER', glow: 0xfff2c0 }),
    );
    add(
      thing('water_fountain', 12.6, 3.4, W),
      thing('coffee_urn', 11.9, 1.0, 0, 0.8),
      blk(11.9, 0, 1.0, 0.8, 0.8, 0.6, dark),
    );
    const s = room({
      w: 13,
      d: 14,
      h: 3.9,
      wall: 0xe9dcc0,
      walls: [],
      furniture: [],
      props,
      floors: [
        { area: { minX: 0, maxX: 13, minZ: 0, maxZ: 8.1 }, kind: 'tile', color: '#c9b48a' },
        { area: { minX: 0, maxX: 13, minZ: 8.1, maxZ: 14 }, kind: 'carpet', color: '#7a2f3a' },
      ],
      lights: [
        [6.5, 3.4, 3.2, 26],
        [6.5, 3.4, 7.5, 24],
        [6.5, 3.4, 11.5, 20],
        [2.2, 3.2, 5, 10],
      ],
    });
    const judge = new Actor(
      s,
      { skin: 0xe0b08a, top: 0x15151c, bottom: 0x15151c, hair: 0xe4e2dc, glasses: true } as never,
      { x: 6.5, y: 0, z: 1.35 },
      0,
    );
    judge.pos.y = 0.78;
    robe(judge);
    const gavel = new THREE.Group();
    const wood = new THREE.MeshLambertMaterial({ color: 0x9a5a2c });
    gavel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 10), wood));
    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.17, 14).rotateZ(Math.PI / 2),
      wood,
    );
    head.position.y = 0.15;
    gavel.add(head);
    s.scene.add(gavel);
    judge.act = (t) => {
      const k = t > 2.6 && t < 4 ? Math.abs(Math.sin((t - 2.6) * 9)) : 0;
      judge.ease(pose({ shRx: -1.15 - k * 0.7, shRz: -0.25, elR: -0.7, shLx: -0.8, elL: -0.7 }), 18);
      judge.mouth = t < 2.4 || (t > 4.2 && t < 6) ? talk(t) : 0;
      judge.face ??= expr('unimpressed' as never, 0);
    };
    const jurors = [2, 5, 6, 3, 4].map((c, i) => {
      const a = new Actor(s, c, { x: 1.95, y: 0, z: 4.4 + i * 0.85 }, 1.1);
      sit(a, 0.02);
      a.look = { x: 6.5, z: 1.4 };
      return a;
    });
    const guy = new Actor(s, 1, { x: 9.1, y: 0, z: 6.15 }, N);
    guy.look = { x: 6.5, z: 1.4, y: 1.6 };
    const cop = new Actor(s, COP, { x: 5.4, y: 0, z: 6.15 }, N);
    cop.look = { x: 6.5, z: 1.4, y: 1.6 };
    s.scene.updateMatrixWorld();
    const all = [judge, guy, cop, ...jurors];
    const h = new THREE.Vector3();
    const old = judge.draw.bind(judge);
    judge.draw = (...a: Parameters<typeof old>) => {
      old(...a);
      s.scene.updateMatrixWorld(true);
      const hand = (judge.v.pivots as Record<string, THREE.Object3D>).handR ?? judge.v.pivots.elbowR!;
      hand.getWorldPosition(h);
      gavel.position.set(h.x, h.y + 0.1, h.z + 0.06);
      gavel.rotation.set(0.9, 0, 0);
    };
    film(s, all, q.get('cam') ?? 'court', 'NEW: the courthouse', [
      [0.2, 2.4, 'Judge', "I've got a lunch. Everybody's guilty until one."],
      [4.2, 6, 'Judge', 'Next. Who brought the fish?'],
    ]);
  },
  /** The front room as it is today. */
  lobby() {
    const s = openSet('drunk-disorderly', 'night', (l) => {
      const a = l as unknown as Record<string, unknown>;
      for (const k of [
        'props',
        'solids',
        'colliders',
        'doors',
        'surfaces',
        'lots',
        'buildings',
        'landmarks',
        'edges',
        'routes',
        'walks',
        'waits',
        'sounds',
        'crashTargets',
        'spikePoints',
      ])
        if (Array.isArray(a[k])) a[k] = [];
      delete a.hills;
      const b = catalog.levels['station-lobby'] as unknown as Record<string, unknown>;
      for (const k of ['props', 'lights', 'interior']) a[k] = structuredClone(b[k]);
      return l;
    });
    tag(() => ({ left: 'NOW: the whole station' }));
    run(s, [], (_t, cam) => look(cam, [8.9, 2.2, 8.1], [3.6, 0.9, 2.6], 62));
  },
  /** County jail: four cells, one of them premium. */
  jail() {
    const props: P3[] = [];
    const add = (...b: P3[]) => props.push(...b);
    const steel = 0x66727e;
    const cells = 4;
    const cw = 3.4;
    for (let c = 0; c < cells; c++) {
      const x0 = c * cw + 0.2;
      // Bars, two rails, and a sliding door with a lock box.
      for (let i = 0; i <= 17; i++) add(blk(x0 + i * 0.2, 0, 3.6, 0.045, 2.9, 0.045, steel));
      add(
        blk(x0 + cw / 2, 1.0, 3.6, cw, 0.08, 0.08, steel),
        blk(x0 + cw / 2, 2.1, 3.6, cw, 0.08, 0.08, steel),
        blk(x0 + 2.3, 1.05, 3.66, 0.26, 0.34, 0.12, 0xd9a72c),
      );
      if (c) add(blk(x0 - 0.1, 0, 1.8, 0.2, 3, 3.6, 0x8fa39a));
      // The bunk: a steel shelf, a thin mattress, a pillow, and one above.
      const lux = c === 3;
      if (!lux)
        for (const y of [0.42, 1.5])
          add(
            blk(x0 + 0.55, y, 1.2, 0.95, 0.07, 2.1, steel),
            blk(x0 + 0.55, y + 0.07, 1.2, 0.86, 0.12, 2.0, 0x3f6f8f),
            blk(x0 + 0.55, y + 0.19, 0.42, 0.6, 0.1, 0.34, 0xf1ead8),
          );
      if (!lux) for (const z of [0.2, 2.2]) add(blk(x0 + 1.0, 0, z, 0.06, 1.95, 0.06, steel));
      add(thing('toilet', x0 + 2.85, 0.5));
      add(
        blk(x0 + cw / 2, 3.0, 3.62, 1.3, 0.3, 0.05, 0x1a1b22, {
          text: lux ? 'PREMIUM' : `CELL ${c + 1}`,
          glow: lux ? 0xffd45a : 0xdfe8f0,
        }),
      );
      // Days counted on the wall. One of them gave up and drew a duck.
      if (c < 3)
        for (let i = 0; i < 9; i++)
          add(
            blk(x0 + 1.4 + (i % 5) * 0.1 + Math.floor(i / 5) * 0.62, 1.5, 0.12, 0.022, 0.24, 0.02, 0xf4efe0),
          );
    }
    const p0 = 3 * cw + 0.2;
    add(
      thing('gaming_chair', p0 + 1.0, 2.0, 2.4),
      thing('crt_tv', p0 + 0.8, 0.5),
      thing('floor_lamp', p0 + 0.3, 1.3),
      blk(p0 + 1.5, 0.01, 1.7, 2.4, 0.02, 2.0, 0xb8322a),
      blk(p0 + 1.5, 0.02, 1.7, 2.1, 0.02, 1.7, 0xf0c65a),
      thing('fish_tank', p0 + 2.9, 2.6, W),
    );
    // The painted line, booking, and the mugshot wall.
    add(blk(6.9, 0.005, 5.0, 13.8, 0.01, 0.12, 0xe8b84a));
    add(blk(13.72, 0.4, 8.2, 0.06, 2.1, 1.7, 0xf4efe0));
    for (let i = 0; i < 7; i++)
      add(blk(13.68, 0.7 + i * 0.25, 8.2, 0.02, i % 2 ? 0.015 : 0.035, i % 2 ? 1.0 : 1.6, 0x22262e));
    add(blk(13.68, 2.55, 8.2, 0.05, 0.3, 1.7, 0x1a1b22, { text: "SMILE. IT'S FOREVER.", glow: 0xffe6a8 }));
    // The desk.
    add(
      blk(9.4, 0, 9.3, 3.4, 0.95, 0.7, 0x2f6f73),
      blk(9.4, 0.95, 9.3, 3.6, 0.07, 0.86, oak),
      blk(9.4, 0.35, 8.93, 1.9, 0.32, 0.03, 0x1a1b22, { text: 'PLEASE RATE YOUR STAY', glow: 0xaef0d0 }),
    );
    add(
      thing('coffee_urn', 10.7, 9.3, N, 1.02),
      thing('clipboard', 9.0, 9.2, 0.3, 1.03),
      thing('breathalyzer', 8.4, 9.25, 0.5, 1.12),
    );
    add(
      blk(6.9, 2.35, 10.9, 5.2, 0.5, 0.06, 0x1a1b22, { text: 'PAID LEAVE COUNTY JAIL', glow: 0xffd98a }),
      blk(3.9, 1.3, 10.9, 1.2, 0.8, 0.05, 0xf4efe0),
    );
    add(blk(0.1, 1.35, 7.6, 0.06, 1.0, 2.0, 0x1a1b22, { text: "VISITING HOURS\nDON'T", glow: 0xffb07a }));
    const s = room({
      w: 13.8,
      d: 11,
      h: 3.4,
      wall: 0xa9bdb2,
      walls: [],
      furniture: [],
      props,
      floors: [{ area: { minX: 0, maxX: 13.8, minZ: 0, maxZ: 11 }, kind: 'tile', color: '#b9c0b8' }],
      lights: [
        [2, 3, 1.8, 7],
        [5.4, 3, 1.8, 7],
        [8.8, 3, 1.8, 7],
        [12.3, 3, 1.8, 9, '#ffd9a0'],
        [3.5, 3.1, 6.6, 18],
        [10, 3.1, 6.8, 18],
      ],
    });
    const orange = (i: number) => ({ ...CAST[i]!, top: 0xf07a22, bottom: 0xf07a22 });
    const a = new Actor(s, orange(6), { x: 1.5, y: 0, z: 3.25 }, 0);
    a.pose = pose({ shLx: -1.3, shLz: 0.15, elL: -0.9, shRx: -1.3, shRz: -0.15, elR: -0.9 });
    a.act = () => void 0;
    a.look = { x: 5.4, z: 7 };
    const b = new Actor(s, orange(3), { x: 5.0, y: 0, z: 2.6 }, 0.4);
    b.act = (t) => void (b.mouth = t < 2.4 ? talk(t) : 0);
    const c = new Actor(s, orange(1), { x: p0 + 1.0, y: 0, z: 1.95 }, 2.4);
    sit(c, 0.12);
    const guard = new Actor(s, COP, { x: 5.6, y: 0, z: 6.3 }, N);
    guard.look = { x: 5.0, z: 2.6 };
    guard.act = (t) => void (guard.mouth = t > 2.6 && t < 4.6 ? talk(t) : 0);
    const mug = new Actor(s, 2, { x: 13.2, y: 0, z: 8.2 }, W);
    mug.face = expr('proud', 0);
    film(s, [a, b, c, guard, mug], q.get('cam') ?? 'jail', 'NEW: the jail', [
      [0.2, 2.4, 'Inmate', 'How do I get the one with the TV?'],
      [2.6, 4.6, 'Guard', 'Points.'],
    ]);
  },
  /** The station: an old video store with desks in it. */
  station() {
    const props: P3[] = [];
    const add = (...b: P3[]) => props.push(...b);
    const teal = 0x2f7f86;
    // A stripe round the walls, from when it rented films.
    add(
      blk(9, 1.0, 0.08, 18, 0.16, 0.05, teal),
      blk(9, 1.22, 0.08, 18, 0.07, 0.05, gold),
      blk(0.08, 1.0, 6.75, 0.05, 0.16, 13.5, teal),
      blk(0.08, 1.22, 6.75, 0.05, 0.07, 13.5, gold),
    );
    // Desks, two by two, each its own mess.
    const desk = (x: number, z: number, r: number, i: number) => {
      const f = r ? -1 : 1;
      add(
        blk(x, 0.72, z, 1.7, 0.07, 0.85, oak),
        blk(x - 0.6, 0, z, 0.42, 0.72, 0.75, 0x6a7480),
        blk(x + 0.78, 0, z, 0.06, 0.72, 0.75, 0x6a7480),
      );
      add(
        blk(x + 0.15, 0.79, z - 0.12 * f, 0.5, 0.42, 0.4, 0xd8d0bc),
        blk(x + 0.15, 0.85, z + 0.09 * f, 0.4, 0.3, 0.02, 0x123a2c, { glow: 0x2fbf7a }),
        blk(x + 0.15, 0.79, z + 0.26 * f, 0.5, 0.03, 0.17, 0xe9e2cf),
      );
      for (let k = 0; k < 4 + i * 3; k++)
        add(
          blk(
            x - 0.55 + Math.sin(k * 2) * 0.03,
            0.79 + k * 0.022,
            z + Math.cos(k * 3) * 0.03,
            0.3,
            0.02,
            0.4,
            k % 3 ? 0xf6f1e2 : 0xe8c86a,
          ),
        );
      add(
        blk(x, 0, z + 0.85 * f, 0.5, 0.45, 0.5, 0x2b2f3a),
        blk(x, 0.45, z + 1.08 * f, 0.5, 0.55, 0.08, 0x2b2f3a),
      );
    };
    desk(4.4, 5.2, 0, 0);
    desk(4.4, 4.2, 1, 1);
    desk(8.0, 5.2, 0, 2);
    desk(8.0, 4.2, 1, 5);
    // The board: string, photos, and it all leads to the donuts.
    add(blk(6.2, 1.35, 0.1, 3.6, 1.35, 0.06, 0xb98a56), blk(6.2, 2.72, 0.12, 3.7, 0.07, 0.1, dark));
    const pins: [number, number][] = [
      [4.8, 2.3],
      [5.6, 1.7],
      [6.4, 2.35],
      [7.2, 1.65],
      [7.6, 2.3],
    ];
    pins.forEach(([x, y], i) =>
      add(
        blk(x, y - 0.17, 0.15, 0.32, 0.38, 0.02, 0xf6f1e2),
        blk(x, y - 0.1, 0.165, 0.24, 0.24, 0.02, [0x8fb7c9, 0xc98f6a, 0x9ac98f, 0xf07fb4, 0xc9b88f][i]!),
      ),
    );
    // Files, lockers, the evidence cage.
    for (let i = 0; i < 4; i++)
      add(
        blk(0.35, 0, 2.2 + i * 0.62, 0.55, 1.25, 0.55, 0x7d8894),
        blk(0.64, 0.3, 2.2 + i * 0.62, 0.02, 0.04, 0.22, 0x2b2f3a),
        blk(0.64, 0.75, 2.2 + i * 0.62, 0.02, 0.04, 0.22, 0x2b2f3a),
      );
    for (let i = 0; i < 6; i++)
      add(
        blk(0.32, 0, 7.6 + i * 0.52, 0.5, 1.95, 0.48, i === 3 ? 0xf07fb4 : teal),
        blk(0.58, 1.55, 7.6 + i * 0.52, 0.02, 0.12, 0.26, 0xf6f1e2),
      );
    for (let i = 0; i <= 14; i++)
      add(
        blk(10.6 + i * 0.2, 0, 2.6, 0.035, 2.6, 0.035, 0x66727e),
        ...(i <= 12 ? [blk(10.6, 0, 0.1 + i * 0.2, 0.035, 2.6, 0.035, 0x66727e)] : []),
      );
    add(blk(12, 2.6, 2.6, 2.9, 0.34, 0.06, 0x1a1b22, { text: 'EVIDENCE (HANDS OFF)', glow: 0xffb07a }));
    for (const y of [0.5, 1.15, 1.8]) add(blk(12.1, y, 0.4, 2.6, 0.05, 0.55, 0x9aa3ac));
    add(
      thing('evidence_bag', 11.2, 0.4, 0, 0.56),
      thing('evidence_bag', 12.0, 0.42, 1, 0.56),
      thing('donut_tower', 12.9, 0.4, 0, 0.55),
      thing('microwave', 11.4, 0.4, 0, 1.2),
      thing('evidence_markers', 12.6, 0.4, 0, 1.2),
      thing('body_bag', 12.6, 1.7, E),
      thing('spike_strip2', 11.8, 0.42, 0, 1.86),
      thing('road_flare', 11.0, 0.4, 0, 1.86),
    );
    // The chief's office, behind glass, with his name on it.
    add(
      blk(13.6, 0, 4.6, 0.12, 1.0, 5.0, teal),
      blk(13.6, 2.35, 4.6, 0.12, 1.05, 5.0, teal),
      blk(15.8, 0, 7.1, 4.4, 1.0, 0.12, teal),
      blk(15.8, 2.35, 7.1, 4.4, 1.05, 0.12, teal),
    );
    for (const z of [2.12, 3.7, 5.3, 7.05]) add(blk(13.6, 1.0, z, 0.12, 1.35, 0.1, teal));
    for (const x of [15.1, 16.6]) add(blk(x, 1.0, 7.1, 0.1, 1.35, 0.12, teal));
    add(blk(13.53, 2.5, 4.6, 0.04, 0.42, 2.6, 0x1a1b22, { text: 'CHIEF (OUT)', glow: 0xffd45a }));
    add(
      blk(15.9, 0.74, 4.4, 1.0, 0.1, 2.2, dark),
      blk(15.9, 0, 4.4, 0.8, 0.74, 2.0, oak),
      thing('gaming_chair', 17.0, 4.4, W),
      blk(17.9, 1.5, 4.4, 0.06, 1.0, 1.5, gold),
      blk(17.86, 1.58, 4.4, 0.04, 0.84, 1.34, 0x2c5aa0),
      thing('fish_tank', 14.4, 2.6),
      blk(15.9, 0.01, 4.6, 3.6, 0.02, 3.6, 0x7a2f3a),
    );
    // Front desk, bench with a cuff rail, the coffee, the drinks.
    add(
      blk(5.2, 0, 9.6, 5.0, 1.0, 0.65, teal),
      blk(5.2, 1.0, 9.6, 5.2, 0.08, 0.85, oak),
      blk(5.2, 0.35, 9.94, 2.6, 0.34, 0.03, 0x1a1b22, { text: 'TAKE A NUMBER', glow: 0xaef0d0 }),
    );
    add(
      blk(11.6, 0.38, 11.6, 3.0, 0.08, 0.5, oak),
      blk(11.6, 0.44, 11.84, 3.0, 0.5, 0.06, oak),
      blk(11.6, 1.05, 11.86, 3.2, 0.05, 0.05, 0xc9ccd4),
      blk(10.3, 0, 11.6, 0.1, 0.38, 0.45, dark),
      blk(12.9, 0, 11.6, 0.1, 0.38, 0.45, dark),
    );
    add(
      blk(10.9, 0, 8.2, 0.8, 0.85, 1.9, 0xf4efe0),
      blk(10.9, 0.85, 8.2, 0.9, 0.06, 2.0, oak),
      thing('coffee_urn', 10.9, 7.6, W, 0.91),
      thing('donut_case', 10.9, 8.5, W, 0.91),
    );
    add(
      blk(1.2, 1.45, 0.1, 1.5, 0.95, 0.05, 0xf4efe0),
      blk(1.2, 2.45, 0.12, 1.9, 0.3, 0.05, 0x1a1b22, { text: 'EMPLOYEE OF THE MONTH', glow: 0xffd98a }),
      blk(1.2, 1.62, 0.14, 1.2, 0.5, 0.03, 0x1a1b22, { text: 'VACANT\nSINCE 2014', glow: 0xf4efe0 }),
    );
    add(
      blk(9.0, 2.75, 0.12, 1.6, 0.36, 0.05, 0x1a1b22, { text: 'BE KIND · REWIND', glow: 0xf07fb4 }),
      thing('tape_stand', 2.6, 11.9, 0.4),
      thing('clipboard', 4.4, 9.6, 0.4, 1.09),
      thing('roof_coffee', 6.0, 9.6, 0, 1.08),
    );
    const s = room({
      w: 18,
      d: 13.5,
      h: 3.4,
      wall: 0xcfc4b0,
      walls: [],
      furniture: [
        { kind: 'fridge', pos: { x: 17.5, y: 0, z: 9.4 }, rotY: W, color: '#b8322a' },
        { kind: 'sofa', pos: { x: 16.6, y: 0, z: 12.7 }, rotY: N, color: '#6a6f7a' },
      ],
      props,
      floors: [
        { area: { minX: 0, maxX: 18, minZ: 0, maxZ: 9 }, kind: 'carpet', color: '#4a5f73' },
        { area: { minX: 0, maxX: 18, minZ: 9, maxZ: 13.5 }, kind: 'tile', color: '#d6d2c2' },
      ],
      lights: [
        [4, 3.1, 3.2, 18],
        [9, 3.1, 6, 18],
        [4, 3.1, 10.5, 18],
        [12, 3, 1.4, 7],
        [15.8, 3, 4.4, 14, '#ffd9a0'],
        [13, 3.1, 10.6, 18],
      ],
    });
    const c1 = new Actor(s, COP, { x: 8.0, y: 0, z: 6.0 }, N);
    sit(c1, 0.05, 'desk');
    c1.shape = 'out';
    const c2 = new Actor(s, { ...COP, skin: 0x8a5a3c, hair: 0x14100c }, { x: 5.2, y: 0, z: 8.6 }, 0);
    c2.look = { x: 6, z: 11.4 };
    c2.act = (t) => void (c2.mouth = t > 2.4 && t < 4.4 ? talk(t) : 0);
    const man = new Actor(s, 4, { x: 5.8, y: 0, z: 11.0 }, N);
    man.look = { x: 5.2, z: 8.6 };
    man.act = (t) => void (man.mouth = t < 2.2 ? talk(t) : 0);
    const held = new Actor(s, 1, { x: 11.3, y: 0, z: 11.45 }, N);
    sit(held, 0.02);
    const c3 = new Actor(s, { ...COP, hair: 0xc05a20 }, { x: 10.0, y: 0, z: 7.7 }, E);
    film(s, [c1, c2, man, held, c3], q.get('cam') ?? 'station', 'NEW: inside the station', [
      [0.2, 2.2, 'Man', "I'd like to report a theft."],
      [2.4, 4.4, 'Officer', "What'd you take?"],
    ]);
  },
};
void [ON_COT, POSES] as unknown;
