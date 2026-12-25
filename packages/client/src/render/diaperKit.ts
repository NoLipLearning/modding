import * as THREE from 'three';
import type { BodyFit } from './bodyFit';
import { bakedPaint, paint, PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';

/**
 * Everything for the call about the man in the adult diaper: the diaper itself (always worn over his
 * trousers), fresh or in use, the pack of eighteen, the evidence laid out in a row, the sting crew's
 * ring light and the back seat with bin bags on it.
 */
const WHITE = 0xf3f3ee;
const TAPE = 0x6fa8d8;

/**
 * The diaper is cut to the body it goes on: every spot of it is found by going in from the outside until
 * the body is there, plus the thickness of the padding. The seat is one piece on the hips; each leg hole is
 * a padded cuff that hangs from its own thigh, so it goes along when he sits, runs or falls.
 */
type State = {
  hex: number;
  /** How far the seat hangs, in metres. */
  sag: number;
  /** How far up what is in it has come through: 0 (clean) to 1. */
  dirt: number;
  /** Extra padding: the one on top of another one. */
  over: number;
};
const CLEAN: State = { hex: WHITE, sag: 0, dirt: 0, over: 0 };
const FULL: State = { hex: 0xefe8cf, sag: 0.085, dirt: 1, over: 0 };
/** The clean one on top is already losing. */
const LID: State = { hex: WHITE, sag: 0.075, dirt: 0.42, over: 0.03 };

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** Uneven, but the same on everybody. */
const mottle = (a: number, y: number): number =>
  (Math.sin(a * 3 + y * 31) + Math.sin(a * 7 - y * 47 + 1.3) + Math.sin(a * 13 + y * 90 + 4)) / 3;
const YELLOW = new THREE.Color(0xd9b84e);
const BROWN = new THREE.Color(0x6e4a1c);
const DARK = new THREE.Color(0x3a2812);
/** What gets out: greener than it looks here, or warm lamps turn it red, like blood. */
const MUCK = new THREE.Color(0x5e451a);

/** How far out the body goes at height `y` in direction `a`, or 0 where there is none. */
function reach(fit: BodyFit, a: number, y: number): number {
  const [x, z] = [Math.sin(a), Math.cos(a)];
  for (let r = 0.46; r > 0.02; r -= 0.004) if (fit.depth({ x: x * r, y, z: z * r }) < 0.002) return r;
  return 0;
}

const ROUND = 56;
/** Rows of rings, top to bottom, as one skin with its colours in the corners. */
function skin(
  rows: number,
  at: (a: number, v: number) => { r: number; y: number; dx?: number; dz?: number },
  tint: (a: number, v: number, y: number, out: THREE.Color) => void,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const c = new THREE.Color();
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= ROUND; i++) {
      const a = ((i % ROUND) / ROUND) * Math.PI * 2;
      const { r, y, dx = 0, dz = 0 } = at(a, j / rows);
      pos.push(Math.sin(a) * r + dx, y, Math.cos(a) * r + dz);
      tint(a, j / rows, y, c);
      col.push(c.r, c.g, c.b);
      if (j === rows || i === ROUND) continue;
      const n = j * (ROUND + 1) + i;
      index.push(n, n + ROUND + 1, n + 1, n + 1, n + ROUND + 1, n + ROUND + 2);
    }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // The seam at the back is one line, not an edge.
  const n = geo.attributes.normal!;
  for (let j = 0; j <= rows; j++) {
    const k = j * (ROUND + 1);
    n.setXYZ(k + ROUND, n.getX(k), n.getY(k), n.getZ(k));
  }
  return geo;
}
const mesh = (geo: THREE.BufferGeometry): THREE.Mesh => {
  const m = new THREE.Mesh(geo, bakedPaint());
  m.castShadow = m.receiveShadow = true;
  return m;
};
/** From dry through damp to what it is: `k` under 0 is clean. */
function soil(k: number, hex: number, out: THREE.Color): void {
  out.set(hex);
  if (k <= 0) return;
  out.lerp(YELLOW, smooth(0, 0.16, k) * 0.85);
  out.lerp(BROWN, smooth(0.16, 0.26, k));
  out.lerp(DARK, smooth(0.5, 0.95, k) * 0.8);
}

const TOP = 0.112;
const LOW = -0.045;
/** What is in there pulls it down, most at the back. */
const loadOf = (sag: number, a: number): number => (sag / 0.085) * (0.45 + 0.55 * ((1 - Math.cos(a)) / 2));
/** How thick it is on the hips, from the waist (`u` 0) to where it closes underneath (1). */
const padding = ({ sag, over }: State, a: number, u: number): number => {
  // Room for his jacket at the front, where he folds when he sits.
  const room = 0.012 * Math.max(0, Math.cos(a));
  return 0.013 + room + over + 0.025 * smooth(0.03, 0.5, u) + loadOf(sag, a) * 0.03 * smooth(0.35, 1, u);
};
/** The seat: snug and gathered at the waist, padded below it, closed between the legs. */
function seat(fit: BodyFit, { hex, sag, dirt, over }: State): THREE.Mesh {
  const memo = new Map<string, number>();
  const body = (a: number, y: number) => {
    const key = `${a.toFixed(3)} ${y.toFixed(3)}`;
    let r = memo.get(key);
    if (r === undefined) memo.set(key, (r = reach(fit, a, y)));
    return r;
  };
  const END = 0.62; // the share of the rows that lies against the hips; the rest closes underneath
  const at = (a: number, v: number) => {
    const load = loadOf(sag, a);
    if (v < END) {
      const u = v / END;
      const y = TOP + (LOW - TOP) * u;
      const ruffle = 0.004 * Math.sin(a * 28) * (1 - smooth(0.04, 0.3, u));
      const rim = u < 0.07 ? 0.004 : 0;
      const pad = padding({ hex, sag, dirt, over }, a, u);
      return { r: body(a, y) + pad + ruffle + rim, y: y - load * 0.02 * u };
    }
    const u = (v - END) / (1 - END);
    const r = body(a, LOW) + 0.038 + over + load * 0.03;
    const round = Math.cos((u * Math.PI) / 2) ** 0.8;
    const lump = load * 0.013 * mottle(a, u * 0.2) * Math.sin(Math.PI * u);
    return {
      r: Math.max(0.0005, r * round + lump),
      y: LOW - load * 0.02 - (0.165 + over + sag * 1.25) * Math.sin((u * Math.PI) / 2) + lump,
      dz: -sag * 0.55 * Math.sin((u * Math.PI) / 2),
    };
  };
  return mesh(
    skin(40, at, (a, v, _y, out) => {
      const back = (1 - Math.cos(a)) / 2;
      // Up the back, as every parent knows, and up the front in the middle.
      const high = 0.36 + 0.42 * back ** 3 + 0.5 * Math.max(0, Math.cos(a)) ** 4;
      const from = 1 - dirt * high;
      soil(dirt ? (v - from) * 1.5 + 0.1 * mottle(a, v * 0.3) : 0, hex, out);
      if (v < 0.045) out.multiplyScalar(0.9); // the gathered edge
    }),
  );
}

/** One leg hole, in the space of the thigh: a padded ring with a gathered edge. */
function cuff(fit: BodyFit, { hex, sag, dirt, over }: State, side: number): THREE.Group {
  const g = new THREE.Group();
  const END = -0.115 - sag * 0.45;
  const HIGH = -0.02;
  const wide = new Map<number, number>();
  const body = (a: number, y: number) => {
    const key = Math.round(a * 100) * 1000 + Math.round((y + 0.3) * 500);
    let r = wide.get(key);
    if (r === undefined) wide.set(key, (r = reach(fit, a, y) || 0.12));
    return r;
  };
  g.add(
    mesh(
      skin(
        26,
        (a, v) => {
          // The top is closed: it shows when the knee comes up.
          if (v < 0.3) {
            const u = v / 0.3;
            return {
              r: Math.max(0.0005, (body(a, HIGH) + 0.03 + over) * Math.sin((u * Math.PI) / 2)),
              y: HIGH + 0.07 * Math.cos((u * Math.PI) / 2),
            };
          }
          const u = Math.min(1, (v - 0.3) / 0.6);
          const y = HIGH + (END - HIGH) * u;
          const tight = smooth(0.62, 0.86, u);
          const flare = smooth(0.88, 1, u);
          const pad = (0.03 + over + sag * 0.12) * (1 - tight) + 0.009 + over * tight * 0.6;
          const ruffle = 0.006 * Math.sin(a * 20) * flare;
          // The last rows turn in, so there is no gap to look into.
          if (v > 0.9) return { r: body(a, END) + 0.006 + (1 - v) * 0.08, y: END - 0.002 };
          return { r: body(a, y) + pad + 0.012 * flare + ruffle, y };
        },
        (a, v, _y, out) => {
          // Most of it is on the inside of the leg, and at the edge, where it gets out.
          const inner = (1 - Math.sin(a) * side) / 2;
          soil(
            dirt ? dirt * (0.62 * inner + 0.5 * smooth(0.5, 0.95, v)) - 0.42 + 0.12 * mottle(a, v * 0.3) : 0,
            hex,
            out,
          );
        },
      ),
    ),
  );
  if (dirt > 0.9) g.add(...leaks(body, END + 0.012, -0.225, LEAKS[side > 0 ? 0 : 1]).children);
  return g;
}
/** And out it comes, down the trousers. `low` is where this part of the leg ends. */
function leaks(
  body: (a: number, y: number) => number,
  top: number,
  low: number,
  list: readonly (readonly [number, number, number])[],
): THREE.Group {
  const pos: number[] = [];
  const col: number[] = [];
  const index: number[] = [];
  const [LONG, WIDE] = [18, 8];
  for (const [a, len, w] of list) {
    const first = pos.length / 3;
    for (let i = 0; i <= LONG; i++) {
      const u = i / LONG;
      const y = top - len * u;
      const r = body(a, Math.max(low, y)) - 0.002;
      // One run: uneven on the way, a fat drop at the end.
      const drop = Math.sqrt(Math.max(0, 1 - ((u - 0.88) / 0.12) ** 2));
      const half = Math.max(
        0.0005,
        u > 0.88 ? w * 1.2 * drop : w * (0.75 + 0.2 * Math.sin(u * 11 + a * 5) + 0.45 * u ** 4),
      );
      const way = a + 0.05 * Math.sin(u * 7 + a * 3);
      for (let j = 0; j <= WIDE; j++) {
        const t = (j / WIDE) * 2 - 1;
        const out = r + half * (0.35 + 0.35 * u) * Math.sqrt(1 - t * t);
        const side = t * half;
        pos.push(Math.sin(way) * out + Math.cos(way) * side, y, Math.cos(way) * out - Math.sin(way) * side);
        const c = MUCK.clone().lerp(DARK, 0.25 + 0.5 * u);
        col.push(c.r, c.g, c.b);
        if (i === LONG || j === WIDE) continue;
        const n = first + i * (WIDE + 1) + j;
        index.push(n, n + WIDE + 1, n + 1, n + 1, n + WIDE + 1, n + WIDE + 2);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return new THREE.Group().add(mesh(geo));
}
/** Which way round the leg, how long and how wide: left leg, right leg. */
const LEAKS = [
  [
    [0.35, 0.1, 0.014],
    [-0.5, 0.07, 0.011],
    [2.7, 0.11, 0.016],
  ],
  [
    [-0.15, 0.115, 0.015],
    [0.75, 0.06, 0.01],
    [-2.6, 0.09, 0.014],
  ],
] as const;

/** The same three on the shins, where you see them from the door. */
const SHINS = [
  [
    [0.3, 0.13, 0.016],
    [-0.7, 0.08, 0.012],
    [2.8, 0.14, 0.018],
  ],
  [
    [-0.2, 0.09, 0.013],
    [0.6, 0.14, 0.016],
    [-2.7, 0.12, 0.016],
  ],
] as const;
const shin = (n: 0 | 1) => (fit: BodyFit) => leaks((a, y) => reach(fit, a, y) || 0.13, 0.01, -0.16, SHINS[n]);

/** One diaper: the seat and its tapes. */
function brief(fit: BodyFit, name: string, how: State): THREE.Group {
  const k = new PartKit();
  // Two tapes a side, at the front, where the wings meet.
  for (const s of [-1, 1])
    for (const y of [0.075, 0.02]) {
      const tab = new THREE.BoxGeometry(0.1, 0.036, 0.01, 8, 1, 1);
      const p = tab.attributes.position!;
      for (let i = 0; i < p.count; i++) {
        const a = s * 0.68 + p.getX(i) / 0.24;
        const u = (TOP - y) / (TOP - LOW);
        const r = reach(fit, a, y) + padding(how, a, u) + 0.005 + p.getZ(i);
        p.setXYZ(i, Math.sin(a) * r, y + p.getY(i), Math.cos(a) * r);
      }
      tab.computeVertexNormals();
      k.add(paint(TAPE, 0.3), tab, [0, 0, 0]);
    }
  const g = k.build(name);
  g.add(seat(fit, how));
  return g;
}
const legs = (how: State) =>
  [
    { on: 'thighL', make: (fit: BodyFit) => cuff(fit, how, 1) },
    { on: 'thighR', make: (fit: BodyFit) => cuff(fit, how, -1) },
  ] as const;

const PUFFS = 11;
const FLIES = 7;
const DROPS = 2;
let airMat: THREE.MeshBasicMaterial | null = null;
let flyMat: THREE.MeshBasicMaterial | null = null;
/** Seconds between two drips from the same spot, and how long one takes to the floor. */
const DRIP = 2.6;
const FALL = 0.34;
/** What it smells like, drawn: slow green puffs and a few flies. */
function smell(g: THREE.Group): THREE.Group {
  airMat ??= new THREE.MeshBasicMaterial({
    color: 0x8fc63a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  flyMat ??= new THREE.MeshBasicMaterial({ color: 0x15150f });
  for (let i = 0; i < PUFFS + FLIES; i++) {
    const fly = i >= PUFFS;
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(fly ? 0.016 : 0.07, fly ? 0 : 1),
      fly ? flyMat : airMat,
    );
    m.castShadow = m.receiveShadow = false;
    m.userData[fly ? 'fly' : 'puff'] = fly ? i - PUFFS : i / PUFFS;
    g.add(m);
  }
  for (let i = 0; i < DROPS; i++) {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6).scale(1, 1.4, 1), paint(0x3f3212, 0.1));
    d.userData.drop = i;
    g.add(d);
  }
  return g;
}
function drift(g: THREE.Group, t: number): void {
  for (const p of g.children) {
    if (p.userData.drop !== undefined) {
      const n = Number(p.userData.drop);
      const s = (t + n * 1.1) % DRIP;
      // It swells under the seat, lets go and falls.
      const f = Math.max(0, s - (DRIP - FALL)) / FALL;
      p.position.set(n ? 0.05 : -0.03, -0.33 - 0.55 * f * f, n ? 0.02 : -0.09);
      p.scale.setScalar(Math.max(0.01, smooth(0.6, DRIP - FALL, s)));
      continue;
    }
    if (p.userData.puff !== undefined) {
      const u = Number(p.userData.puff);
      const k = (t * 0.24 + u) % 1;
      const a = u * 6.3 + 0.8;
      const r = 0.44 + 0.07 * Math.sin(t * 1.7 + u * 9);
      p.position.set(Math.sin(a) * r, 0.02 + k * 1.05, Math.cos(a) * r);
      p.scale.setScalar(0.3 + 1.1 * Math.sin(Math.PI * k));
    } else if (p.userData.fly !== undefined) {
      const n = Number(p.userData.fly);
      const a = t * (3.1 + n * 0.8) + n * 2.1;
      p.position.set(
        Math.sin(a) * (0.46 + 0.05 * Math.sin(t * 5 + n)),
        0.2 + 0.2 * Math.sin(t * 2.3 + n * 2),
        Math.cos(a) * (0.46 + 0.05 * Math.cos(t * 4 + n)),
      );
    }
  }
}

export const DIAPER_WEARS = {
  /** A clean one, over the trousers. */
  diaper: { on: 'hips', make: (fit: BodyFit) => brief(fit, 'wear:diaper', CLEAN), more: legs(CLEAN) },
  /** One that has been in use: it hangs, it has come through, it runs down his legs and it drips. */
  diaperFull: {
    on: 'hips',
    make: (fit: BodyFit) => smell(brief(fit, 'wear:diaperFull', FULL)),
    more: [...legs(FULL), { on: 'shinL', make: shin(0) }, { on: 'shinR', make: shin(1) }],
    update: drift,
  },
  /** A clean one over the one in use, like a lid. */
  diaperLid: {
    on: 'hips',
    make: (fit: BodyFit) => smell(brief(fit, 'wear:diaperLid', LID)),
    more: legs(LID),
    update: drift,
  },
} as const;

/** Folded flat in three, the way they come out of the pack: as a hold it lies along +x. */
const folded = (k: PartKit, [x, y, z]: readonly [number, number, number], ry = 0, n = 0): PartKit => {
  k.box(WHITE, [0.2, 0.035, 0.13], [x, y + 0.018, z], [0, ry, 0]);
  k.box(0xe2e5e2, [0.205, 0.012, 0.1], [x, y + 0.04, z], [0, ry, 0]);
  k.box(TAPE, [0.03, 0.006, 0.09], [x, y + 0.048, z], [0, ry, 0]);
  if (n) k.box(0xf2c21a, [0.05, 0.05, 0.004], [x, y + 0.075, z + 0.03], [-0.35, ry, 0]);
  return k;
};
export const DIAPER_HOLDS = {
  diaper: () => folded(new PartKit(), [0, 0, 0]).build('hold:diaper'),
};

/** A flat brown puddle with an uneven edge, a wet yellow rim and a few bits round it. */
function splat(w: number, d: number, bits: number): PartKit {
  const k = new PartKit();
  const tinted = (geo: THREE.BufferGeometry, c: THREE.Color) => {
    const n = geo.attributes.position!.count;
    const col = Float32Array.from({ length: n * 3 }, (_, i) => c.toArray()[i % 3]!);
    return geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  const flat = (r: number, h: number, seed: number) => {
    const geo = new THREE.SphereGeometry(1, 28, 6, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = geo.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const wave = r * (1 + 0.24 * mottle(Math.atan2(p.getX(i), p.getZ(i)), seed));
      p.setXYZ(i, p.getX(i) * w * wave, p.getY(i) * h, p.getZ(i) * d * wave);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const add = (geo: THREE.BufferGeometry, c: THREE.Color, at: [number, number, number]) =>
    k.add(bakedPaint(), tinted(geo, c), at);
  add(flat(1.14, 0.005, 0.1), MUCK.clone().lerp(YELLOW, 0.3), [0, 0, 0]);
  add(flat(1, 0.014, 0.1), MUCK, [0, 0, 0]);
  add(flat(0.5, 0.024, 0.7), DARK, [w * 0.15, 0, -d * 0.1]);
  for (let i = 0; i < bits; i++) {
    const a = i * 2.4 + 0.5;
    const bit = new THREE.SphereGeometry(0.012 + 0.006 * (i % 3), 7, 5).scale(1, 0.5, 1);
    add(bit, MUCK, [Math.sin(a) * w * 1.5, 0.003, Math.cos(a) * d * 1.6]);
  }
  return k;
}

export const DIAPER_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** The pack of eighteen, torn open at the top. Put on a table with `off.y`. */
  diaperPack: () => {
    const k = new PartKit();
    k.box(0x3f86c4, [0.42, 0.3, 0.22], [0, 0.15, 0]);
    k.box(0xf4f4ef, [0.422, 0.11, 0.222], [0, 0.17, 0]);
    k.box(0x2b5f94, [0.2, 0.05, 0.224], [-0.06, 0.17, 0]);
    k.box(0xe8b020, [0.09, 0.08, 0.226], [0.13, 0.17, 0]);
    for (let i = 0; i < 5; i++)
      k.box(WHITE, [0.055, 0.06, 0.17], [-0.15 + i * 0.075, 0.315, 0], [0, 0, 0.05 * (i - 2)]);
    k.box(0x3f86c4, [0.4, 0.07, 0.01], [0, 0.33, 0.115], [0.4, 0, 0]);
    return k.build('set:diaperPack');
  },
  /** One on its own: what comes out of a pocket. */
  diaperOne: () => folded(new PartKit(), [0, 0, 0]).build('set:diaperOne'),
  /** Evidence: diapers laid out on the floor in two rows, each with its yellow number. */
  diaperRow: () => {
    const k = new PartKit();
    for (let i = 0; i < 10; i++)
      folded(k, [-0.6 + (i % 5) * 0.3, 0, i < 5 ? -0.13 : 0.13], 0.06 * Math.sin(i * 2.3), i + 1);
    return k.build('set:diaperRow');
  },
  /** The same ones after somebody has run through them. */
  diaperSpill: () => {
    const k = new PartKit();
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      const r = 0.22 + 0.075 * i;
      folded(k, [Math.sin(a) * r, 0, Math.cos(a) * r], i * 1.7);
      if (i % 2)
        k.box(
          0xf2c21a,
          [0.05, 0.004, 0.05],
          [Math.sin(a + 0.4) * r, 0.003, Math.cos(a + 0.4) * r],
          [0, i, 0],
        );
    }
    return k.build('set:diaperSpill');
  },
  /** What he leaves where he sat. */
  diaperSmear: () => splat(0.19, 0.12, 5).build('set:diaperSmear'),
  /** And what he leaves behind him on the floor. */
  diaperSplat: () => splat(0.075, 0.06, 4).build('set:diaperSplat'),
  /** The kind of light people film themselves with, on its tripod. */
  ringLight: () => {
    const k = new PartKit();
    k.add(shine(0xfff4e0, 1.7), new THREE.TorusGeometry(0.17, 0.018, 6, 24), [0, 1.42, 0]);
    k.add(paint(0x1b1c20), new THREE.TorusGeometry(0.17, 0.024, 6, 24), [0, 1.42, -0.012]);
    k.tube(0x1b1c20, [0.012, 0.014, 1.0], [0, 0.75, -0.02]);
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI / 1.5);
      k.tube(
        0x1b1c20,
        [0.01, 0.01, 0.48],
        [Math.sin(a) * 0.16, 0.18, Math.cos(a) * 0.16 - 0.02],
        [-0.72 * Math.cos(a), 0, 0.72 * Math.sin(a)],
      );
    }
    return k.build('set:ringLight');
  },
  /** Bin bags over a back seat, with the ends hanging down. */
  baggedSeat: () => {
    const k = new PartKit();
    const bag = 0x23262b;
    k.box(bag, [0.62, 0.03, 0.9], [0, 0.015, 0], [0, 0.04, 0]);
    k.box(0x2f333a, [0.5, 0.02, 0.5], [0.03, 0.035, -0.1], [0, 0.3, 0.02]);
    k.box(0x3a3f47, [0.2, 0.05, 0.12], [-0.1, 0.045, 0.25], [0, 0.8, 0.1]);
    return k.build('set:baggedSeat');
  },
};
