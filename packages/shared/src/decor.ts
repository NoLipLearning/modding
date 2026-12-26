import type { Level, Prop } from './schemas';
import { openUp, openedFootprints } from './openUp';

type Box = Level['colliders'][number];
type Aabb = Level['solids'][number];

/** Small seeded generator so the same level always gets the same dressing (sim and render agree). */
export function seededRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STOP_SIGN_MIN_ROAD = 60;
const BIN_COLORS = [0x1f3a2a, 0x24324a, 0x2c2c30, 0x3a2f1c];

/**
 * Street furniture and yard dressing for a level, placed deterministically along its sidewalks
 * and around its houses: bins, mailboxes, hydrants, utility poles, street signs, benches,
 * hedges, driveway cars, planters. Large pieces also get collision (`colliders` + `solids`), so the
 * officer and pedestrians go around them. Returns the level unchanged if it has nothing to dress.
 * Run after `placeBuildings`; the result is what both the sim and the renderer use.
 */
type Building = NonNullable<Level['buildings']>[number];
type Area = Building['area'];

/**
 * The parts of a shopfront building that are solid: the whole footprint; or, for a motel row with
 * some rooms open (`open`), each run of closed rooms; or the footprint either side of a `cut`. Rooms run along the front in the same order
 * the renderer numbers them, so room 1 is on the front's left as you face the building.
 */
export function solidParts(b: Building): Area[] {
  const a = b.area;
  const alongX = b.facing === 'n' || b.facing === 's';
  if (b.cut) {
    const [c0, c1] = [Math.min(...b.cut), Math.max(...b.cut)];
    const lo = alongX ? a.minX : a.minZ;
    const hi = alongX ? a.maxX : a.maxZ;
    const part = (p0: number, p1: number): Area =>
      alongX ? { ...a, minX: p0, maxX: p1 } : { ...a, minZ: p0, maxZ: p1 };
    return [...(c0 > lo ? [part(lo, c0)] : []), ...(c1 < hi ? [part(c1, hi)] : [])];
  }
  if (!b.open?.length || !b.rooms) return [a];
  const lo = alongX ? a.minX : a.minZ;
  const hi = alongX ? a.maxX : a.maxZ;
  const rw = (hi - lo) / b.rooms;
  // Facing n or w, room 1 sits at the high end of the axis; facing s or e, at the low end.
  const fromHi = b.facing === 'n' || b.facing === 'w';
  const span = (i: number): [number, number] =>
    fromHi ? [hi - (i + 1) * rw, hi - i * rw] : [lo + i * rw, lo + (i + 1) * rw];
  const out: Area[] = [];
  let run: [number, number] | null = null;
  const flush = () => {
    if (!run) return;
    out.push(alongX ? { ...a, minX: run[0], maxX: run[1] } : { ...a, minZ: run[0], maxZ: run[1] });
    run = null;
  };
  for (let i = 0; i < b.rooms; i++) {
    if (b.open.includes(i + 1)) {
      flush();
      continue;
    }
    const [s0, s1] = span(i);
    run = run ? [Math.min(run[0], s0), Math.max(run[1], s1)] : [s0, s1];
  }
  flush();
  return out;
}

/** Shopfront buildings block like any wall: their footprints become solids and bullet colliders. */
function withBuildings(level: Level): Level {
  // A hollow one (a shop you can walk into) gets its walls from its placed interior instead, and so
  // do the open rooms of a motel row.
  const parts = (level.buildings ?? [])
    .filter((b) => !b.hollow)
    .flatMap((b) => solidParts(b).map((area) => ({ area, h: b.h })));
  if (!parts.length) return level;
  return {
    ...level,
    solids: [...level.solids, ...parts.map((p) => ({ ...p.area }))],
    colliders: [
      ...level.colliders,
      ...parts.map(({ area: a, h }) => ({
        center: { x: (a.minX + a.maxX) / 2, y: h / 2, z: (a.minZ + a.maxZ) / 2 },
        half: { x: (a.maxX - a.minX) / 2, y: h / 2, z: (a.maxZ - a.minZ) / 2 },
        tag: 'wall',
      })),
    ],
  };
}

/**
 * The things `tools/fill-town.py` stood around town are left out while it is decorated and put back after it. One
 * more object would otherwise shift the dice, and every hedge, sign and parked car in town with them.
 */
export function decorateLevel(input: Level): Level {
  const filled = input.colliders.filter((c) => c.tag === 'townprop');
  const isFill = (p: Prop) => !!p.params?.['fill'];
  if (!filled.length && !input.props.some(isFill)) return dressed(input);
  const under = (s: Aabb) =>
    filled.some(
      ({ center: c, half: h }) =>
        Math.abs(s.minX - c.x + h.x) < 0.01 &&
        Math.abs(s.maxX - c.x - h.x) < 0.01 &&
        Math.abs(s.minZ - c.z + h.z) < 0.01 &&
        Math.abs(s.maxZ - c.z - h.z) < 0.01,
    );
  const out = dressed({
    ...input,
    props: input.props.filter((p) => !isFill(p)),
    colliders: input.colliders.filter((c) => c.tag !== 'townprop'),
    solids: input.solids.filter((s) => !under(s)),
  });
  return {
    ...out,
    props: [...out.props, ...input.props.filter(isFill)],
    colliders: [...out.colliders, ...filled],
    // In front: whatever was added while decorating stays at the end.
    solids: [...input.solids.filter(under), ...out.solids],
  };
}

function dressed(input: Level): Level {
  // Every building opens up first (walk-in insides); its old footprint still keeps street dressing out.
  const level = withBuildings(openUp(input));
  const surfaces = level.surfaces ?? [];
  const houses = level.props.filter((p) => p.kind === 'house');
  if (!surfaces.length && !houses.length) return level;
  const rand = seededRng(level.id);
  const between = (a: number, b: number) => a + (b - a) * rand();
  const props: Prop[] = [];
  const colliders: Box[] = [];
  const solids: Aabb[] = [];
  const roads = surfaces.filter((s) => s.kind === 'road');
  const walks = level.walks ?? [];
  // Spots that must stay open: scene points (cars, suspects, officers) and door hinges.
  const keep: { x: number; z: number; r: number }[] = [];
  for (const s of level.sites ?? []) {
    for (const p of Object.values(s.points ?? {})) keep.push({ x: p.x, z: p.z, r: 3.5 });
    for (const p of s.adds?.props ?? []) keep.push({ x: p.pos.x, z: p.pos.z, r: 3.5 });
  }
  for (const p of Object.values(level.points)) keep.push({ x: p.x, z: p.z, r: 3.5 });
  for (const d of level.doors ?? []) keep.push({ x: d.hinge.x, z: d.hinge.z, r: 1.6 });
  for (const p of level.props) if (p.kind !== 'house') keep.push({ x: p.pos.x, z: p.pos.z, r: 1.0 });
  const bays = serviceAprons(level);
  const allSolids = [
    ...level.solids,
    ...(level.sites ?? []).flatMap((s) => s.adds?.solids ?? []),
    ...openedFootprints(level),
    ...solids,
  ];

  const segDist = (px: number, pz: number, ax: number, az: number, bx: number, bz: number) => {
    const dx = bx - ax;
    const dz = bz - az;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
  };
  /** Is a (hx × hz) footprint at (x, z) clear of walls, roads, walking lines and scene points? */
  const free = (x: number, z: number, hx: number, hz: number, onRoad = false) => {
    const b = level.bounds;
    if (x - hx < b.minX + 1 || x + hx > b.maxX - 1 || z - hz < b.minZ + 1 || z + hz > b.maxZ - 1)
      return false;
    const m = 0.7;
    for (const s of allSolids)
      if (x + hx > s.minX - m && x - hx < s.maxX + m && z + hz > s.minZ - m && z - hz < s.maxZ + m)
        return false;
    if (!onRoad)
      for (const r of roads) {
        const a = r.area;
        if (x + hx > a.minX - 0.1 && x - hx < a.maxX + 0.1 && z + hz > a.minZ - 0.1 && z - hz < a.maxZ + 0.1)
          return false;
      }
    // Reserve the two service aprons through the pavement to the kerb.
    for (const a of bays)
      if (x + hx > a.minX && x - hx < a.maxX && z + hz > a.minZ && z - hz < a.maxZ) return false;
    // The last waypoint leads back to the first, just as in the traffic simulation.
    for (const w of walks)
      for (let i = 0; i < w.points.length; i++) {
        const a = w.points[i]!;
        const c = w.points[(i + 1) % w.points.length]!;
        if (segDist(x, z, a.x, a.z, c.x, c.z) < Math.max(hx, hz) + 0.85) return false;
      }
    for (const k of keep) if (Math.hypot(x - k.x, z - k.z) < k.r + Math.max(hx, hz)) return false;
    return true;
  };
  /** Is a square footprint (half size `h`) at (x, z) clear of every road? */
  const offRoad = (x: number, z: number, h: number) =>
    roads.every((r) => {
      const a = r.area;
      return !(x + h > a.minX - 0.1 && x - h < a.maxX + 0.1 && z + h > a.minZ - 0.1 && z - h < a.maxZ + 0.1);
    });
  const put = (
    type: string,
    x: number,
    z: number,
    rotY: number,
    half: { x: number; y: number; z: number } | null,
    params: Record<string, unknown> = {},
  ) => {
    props.push({ kind: 'decor', pos: { x, y: 0, z }, rotY, params: { type, ...params } });
    if (!half) return;
    // The footprint turns with the prop; only quarter turns matter for these shapes.
    const q = Math.abs(Math.sin(rotY)) > 0.7;
    const hx = q ? half.z : half.x;
    const hz = q ? half.x : half.z;
    colliders.push({ center: { x, y: half.y, z }, half: { x: hx, y: half.y, z: hz }, tag: type });
    const s = { minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz };
    solids.push(s);
    allSolids.push(s);
  };

  // --- Sidewalks: furniture along each long strip that borders a road -----------------------
  let poleLine = 0;
  let benches = 0;
  for (const s of surfaces) {
    if (s.kind !== 'concrete' && s.kind !== 'gravel') continue;
    const a = s.area;
    const w = a.maxX - a.minX;
    const d = a.maxZ - a.minZ;
    const alongZ = d >= w;
    const len = alongZ ? d : w;
    if (len < 40) continue;
    const lo = alongZ ? a.minZ : a.minX;
    const perpMin = alongZ ? a.minX : a.minZ;
    const perpMax = alongZ ? a.maxX : a.maxZ;
    const touches = (r: (typeof roads)[number]) => {
      const ra = r.area;
      const rMin = alongZ ? ra.minX : ra.minZ;
      const rMax = alongZ ? ra.maxX : ra.maxZ;
      const oLo = alongZ ? ra.minZ : ra.minX;
      const oHi = alongZ ? ra.maxZ : ra.maxX;
      const hit = oHi > lo && oLo < lo + len;
      if (hit && Math.abs(rMax - perpMin) < 0.3) return -1;
      if (hit && Math.abs(rMin - perpMax) < 0.3) return 1;
      return 0;
    };
    // Road on the strip's min side (-1) or max side (+1); the dressing goes on the far edge.
    const road = roads.find((r) => touches(r) !== 0);
    if (!road) continue;
    const side = touches(road);
    const outer =
      side < 0 ? perpMax - (s.kind === 'gravel' ? -0.6 : 0.5) : perpMin + (s.kind === 'gravel' ? -0.6 : 0.5);
    const face = side; // toward the road
    const at = (t: number, off = 0) => {
      const perp = outer - side * off;
      return alongZ ? { x: perp, z: t } : { x: t, z: perp };
    };
    const toRoad = alongZ ? (face < 0 ? -Math.PI / 2 : Math.PI / 2) : face < 0 ? Math.PI : 0;
    const along = alongZ ? 0 : Math.PI / 2;
    // Utility poles on a steady spacing, so wires can run between neighbours.
    const line = `pole${poleLine++}`;
    let pi = 0;
    for (let t = lo + 6; t < lo + len - 4; t += 34) {
      for (const j of [0, 2.5, -2.5, 5, -5]) {
        const p = at(t + j, s.kind === 'gravel' ? 0 : 0.15);
        if (!free(p.x, p.z, 0.3, 0.3)) continue;
        put('pole', p.x, p.z, along, { x: 0.15, y: 4.2, z: 0.15 }, { line, i: pi++ });
        break;
      }
    }
    if (s.kind === 'gravel') continue;
    for (let t = lo + 3; t < lo + len - 3; t += between(7, 15)) {
      const p = at(t);
      const r = rand();
      if (r < 0.34) {
        const q = at(t, 0.1);
        if (!free(q.x, q.z, 0.8, 0.5)) continue;
        const pair = rand() < 0.5;
        const c = BIN_COLORS[Math.floor(rand() * BIN_COLORS.length)]!;
        put('bin', p.x, p.z, toRoad, { x: 0.36, y: 0.5, z: 0.36 }, { color: c });
        const off = alongZ ? { x: 0, z: 0.8 } : { x: 0.8, z: 0 };
        // The recycling bin sits beside the first: only where that spot is off the road too.
        if (pair && offRoad(p.x + off.x, p.z + off.z, 0.36)) {
          put(
            'bin',
            p.x + off.x,
            p.z + off.z,
            toRoad,
            { x: 0.36, y: 0.5, z: 0.36 },
            { color: 0x1d3f6e, recycle: 1 },
          );
        }
      } else if (r < 0.58) {
        if (free(p.x, p.z, 0.3, 0.3))
          put(
            'mailbox',
            p.x,
            p.z,
            toRoad,
            { x: 0.15, y: 0.6, z: 0.25 },
            { color: [0x1c2a4a, 0x2a2a2a, 0x5a1f1a][Math.floor(rand() * 3)] },
          );
      } else if (r < 0.72) {
        if (free(p.x, p.z, 0.3, 0.3)) put('hydrant', p.x, p.z, toRoad, { x: 0.22, y: 0.4, z: 0.22 }, {});
      }
    }
    // A bus-stop bench on the longest strips, facing the road.
    if (benches < 3 && Math.abs(len) > 150) {
      const t = lo + len * (benches % 2 ? 0.62 : 0.35);
      const p = at(t, 0.05);
      if (free(p.x, p.z, 1.0, 0.8)) {
        put('bench', p.x, p.z, toRoad, { x: 0.9, y: 0.45, z: 0.4 }, {});
        const o = at(t + 1.6, 0.05);
        if (free(o.x, o.z, 0.2, 0.2))
          put('sign', o.x, o.z, toRoad, { x: 0.1, y: 1.4, z: 0.1 }, { sign: 'bus' });
      }
      benches++;
    }
  }

  // --- Intersections: a street-name blade on one corner, a stop sign on another ----------------
  const long = (r: (typeof roads)[number]) => Math.max(r.area.maxX - r.area.minX, r.area.maxZ - r.area.minZ);
  const vert = roads.filter(
    (r) =>
      r.area.maxZ - r.area.minZ >= STOP_SIGN_MIN_ROAD &&
      r.area.maxZ - r.area.minZ > r.area.maxX - r.area.minX,
  );
  const horiz = roads.filter(
    (r) =>
      r.area.maxX - r.area.minX >= STOP_SIGN_MIN_ROAD &&
      r.area.maxX - r.area.minX > r.area.maxZ - r.area.minZ,
  );
  const nameOf = (r: (typeof roads)[number]) => r.name ?? 'Route 9';
  for (const v of vert)
    for (const h of horiz) {
      const V = v.area;
      const H = h.area;
      if (long(v) < 1 || V.minZ > H.minZ || V.maxZ < H.maxZ) continue;
      // A horizontal road ending short of this street has no junction here.
      if (H.maxX < V.minX || H.minX > V.maxX) continue;
      const names = [nameOf(v), nameOf(h)];
      // Keep blades on the approach they name when a street changes name at a junction.
      // Try both verges, so a single hydrant or shop door does not erase the junction.
      const sides: number[] = [];
      if (H.maxX > V.maxX) sides.push(V.maxX + 1.7);
      if (H.minX < V.minX) sides.push(V.minX - 1.7);
      // Keep the west approach stop clear even when moving a name plate.
      const x = V.minX - 1.7,
        z = H.minZ - 1.7;
      if (H.minX < V.minX && free(x, z, 0.2, 0.2))
        put('sign', x, z, -Math.PI / 2, { x: 0.1, y: 1.4, z: 0.1 }, { sign: 'stop' });
      const corner = sides
        .flatMap((x) => [H.maxZ + 1.7, H.minZ - 1.7, H.maxZ + 3.4, H.minZ - 3.4].map((z) => ({ x, z })))
        .find((p) => free(p.x, p.z, 0.2, 0.2));
      if (corner) put('sign', corner.x, corner.z, 0, { x: 0.1, y: 1.4, z: 0.1 }, { sign: 'name', names });
    }

  // --- Yards: hedges or low fences, driveway cars, planters and a bike ---------------------------
  let cars = 0;
  for (const h of houses) {
    const prm = (h.params ?? {}) as { w?: number; d?: number };
    const hw = prm.w ?? 8;
    const hd = prm.d ?? 8;
    // Laid out in the house's own space (front +x, door 1 m toward -z of centre), then turned to
    // face its street: houses turn in quarter turns, so boxes stay boxes.
    const qc = Math.round(Math.cos(h.rotY ?? 0));
    const qs = Math.round(Math.sin(h.rotY ?? 0));
    const W = (lx: number, lz: number) => ({
      x: h.pos.x + lx * qc + lz * qs,
      z: h.pos.z - lx * qs + lz * qc,
    });
    /** World half-sizes of a local (hx, hz) box. */
    const half = (hx: number, hz: number) => (qc !== 0 ? { x: hx, z: hz } : { x: hz, z: hx });
    const fx = hw / 2; // front (+x) wall
    const doorZ = -1;
    const r = rand();
    const style = rand() < 0.5 ? 'hedge' : 'picket';
    if (r < 0.7) {
      const from = -hd / 2;
      const to = doorZ - 1.1;
      const len = to - from;
      const c = W(fx + 1.5, (from + to) / 2);
      const hh = half(0.3, len / 2);
      if (len > 1 && free(c.x, c.z, hh.x, hh.z, true))
        put('hedge', c.x, c.z, h.rotY ?? 0, { x: 0.3, y: 0.4, z: len / 2 }, { len, style });
    }
    if (cars < 6 && rand() < 0.55) {
      const { x, z } = W(fx + 3.3, 3.2);
      const hh = half(1.0, 2.5);
      if (free(x, z, hh.x, hh.z, true)) {
        const flipped = rand() < 0.5;
        const flip = (flipped ? Math.PI : 0) + (h.rotY ?? 0);
        const colors = [0x6d7480, 0x7a2a2a, 0x2a3a5a, 0x8a8576, 0x2d4a3a];
        props.push({
          kind: 'car',
          pos: { x, y: 0, z },
          rotY: flip,
          params: {
            color: colors[Math.floor(rand() * colors.length)],
            plate: `HC-${1000 + Math.floor(rand() * 8999)}`,
          },
        });
        // The car's long axis runs along the house's z; the cabin sits a little toward its back.
        const cab = W(fx + 3.3, 3.2 - 0.25 * (flipped ? -1 : 1));
        const body = half(0.92, 2.36);
        const top = half(0.8, 1.15);
        colliders.push(
          { center: { x, y: 0.62, z }, half: { x: body.x, y: 0.42, z: body.z }, tag: 'car' },
          { center: { x: cab.x, y: 1.24, z: cab.z }, half: { x: top.x, y: 0.29, z: top.z }, tag: 'car' },
        );
        const sh = half(0.95, 2.4);
        const sol = { minX: x - sh.x, maxX: x + sh.x, minZ: z - sh.z, maxZ: z + sh.z };
        solids.push(sol);
        allSolids.push(sol);
        cars++;
      }
    }
    // Small clutter has no collision.
    if (rand() < 0.8)
      props.push({
        kind: 'decor',
        pos: { ...W(fx + 0.5, doorZ - 1.0), y: 0 },
        rotY: h.rotY ?? 0,
        params: { type: 'planter' },
      });
    if (rand() < 0.5)
      props.push({
        kind: 'decor',
        pos: { ...W(fx + 0.5, doorZ + 1.0), y: 0 },
        rotY: h.rotY ?? 0,
        params: { type: 'planter' },
      });
    if (rand() < 0.35)
      props.push({
        kind: 'decor',
        pos: { ...W(fx + between(1.8, 2.6), -hd / 2 + between(0.8, 1.6)), y: 0 },
        rotY: between(0, Math.PI),
        params: { type: 'bike', color: [0xb02a2a, 0x2a6ab0, 0xd0a020][Math.floor(rand() * 3)] },
      });
  }

  if (!props.length) return level;
  return {
    ...level,
    props: [...level.props, ...props],
    colliders: [...level.colliders, ...colliders],
    solids: [...level.solids, ...solids],
  };
}

/** Frontages of the east-facing civic garages, from the doors to the nearest parallel street. */
export function serviceAprons(level: Level): Area[] {
  const aprons: Area[] = [];
  for (const b of level.buildings ?? []) {
    if (b.facing !== 'e' || (b.sign !== 'FIRE & EMS' && b.sign !== 'PUBLIC WORKS')) continue;
    const a = b.area,
      w = a.maxZ - a.minZ;
    const road = (level.surfaces ?? []).find(
      (s) =>
        s.kind === 'road' &&
        s.area.minX >= a.maxX &&
        s.area.minX - a.maxX <= 6 &&
        s.area.minZ <= a.minZ &&
        s.area.maxZ >= a.maxZ,
    );
    if (road)
      aprons.push({ minX: a.maxX, maxX: road.area.minX, minZ: a.minZ + w * 0.06, maxZ: a.minZ + w * 0.73 });
  }
  return aprons;
}
