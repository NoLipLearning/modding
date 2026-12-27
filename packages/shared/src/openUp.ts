import type { FurnitureKind, Level } from './schemas';
import { seededRng } from './decor';
import { FURNITURE } from './interior';

/**
 * Makes every building in town one you can walk into (Eric, Dec 19: "make every building interior
 * enterable"). Shopfronts, motel rooms, storage units and houses that were solid boxes get an
 * inside built here from their size: walls with a real door hole (and shop windows you can see
 * through), a floor, named rooms, and furniture that fits what the place is. Houses and shops get
 * a hinged front door that opens with F like any other.
 *
 * Runs before the level is decorated, in the shared package, so the sim (collision, bullets,
 * doors) and the renderer build exactly the same thing in solo and co-op. Buildings that already
 * have a placed inside (the donut shop, the two motel rooms, the station lobby, 1180 Park Lane)
 * are left as they are.
 */

type Building = NonNullable<Level['buildings']>[number];
type Interior = NonNullable<Level['interior']>;
type Wall = Interior['walls'][number];
type Opening = NonNullable<Wall['openings']>[number];
type Floor = Interior['floors'][number];
type Room = Interior['rooms'][number];
type Furn = Interior['furniture'][number];
type Door = NonNullable<Level['doors']>[number];
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

/** Wall thickness used for the made-up insides (matches the interior kit's default). */
const T = 0.12;
const r6 = (v: number) => {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
};

/** Turn of a shopfront's local frame (local +x points out of the front), as the shop kit uses. */
export const FRONT_TURN: Record<'n' | 's' | 'e' | 'w', number> = {
  e: 0,
  n: -Math.PI / 2,
  w: Math.PI,
  s: Math.PI / 2,
};

/**
 * A building's own frame: origin `(x, z)`, turned `ry` (quarter turns only). Local +x is out of
 * the front, local z runs along it. Everything below is authored in local space and turned here.
 */
class Frame {
  readonly c: number;
  readonly s: number;
  constructor(
    readonly x: number,
    readonly z: number,
    readonly ry: number,
  ) {
    this.c = Math.round(Math.cos(ry));
    this.s = Math.round(Math.sin(ry));
  }
  p(lx: number, lz: number) {
    return { x: r6(this.x + lx * this.c + lz * this.s), z: r6(this.z - lx * this.s + lz * this.c) };
  }
  box(x0: number, x1: number, z0: number, z1: number): Box {
    const a = this.p(x0, z0);
    const b = this.p(x1, z1);
    return {
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minZ: Math.min(a.z, b.z),
      maxZ: Math.max(a.z, b.z),
    };
  }
}

/** Everything one building adds. */
type Out = {
  walls: Wall[];
  floors: Floor[];
  rooms: Room[];
  furniture: Furn[];
  doors: Door[];
};

let uid = 0;

/** A wall in local space from (x0, z0) to (x1, z1) (one coordinate shared), openings measured from the first end. */
function wall(
  f: Frame,
  out: Out,
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  color: number | undefined,
  openings: Opening[] = [],
  height?: number,
) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ok = openings
    .filter((o) => o.at >= 0.05 && o.at + o.width <= len - 0.05)
    .map((o) => ({ ...o, at: r6(o.at), width: r6(o.width) }));
  out.walls.push({
    from: f.p(x0, z0),
    to: f.p(x1, z1),
    ...(height !== undefined ? { height } : {}),
    ...(ok.length ? { openings: ok } : {}),
    ...(color !== undefined ? { color } : {}),
  });
}

/** A hinged door in a wall that runs along local z at `x`, filling [z0, z0 + w]. */
function doorAlongZ(f: Frame, out: Out, id: string, x: number, z0: number, w: number, locked = false) {
  // Closed, the panel runs along local +z, which is world (s, c); a door at rotY r lies along (cos r, -sin r).
  const rotY = r6(Math.atan2(-f.c, f.s));
  out.doors.push({
    id,
    hinge: { ...f.p(x, z0), y: 0 },
    width: w,
    rotY,
    openAngle: 1.570796,
    kind: 'door',
    ...(locked ? { locked: true } : {}),
  });
}

/** `turn`: the way its front looks, in local space: 0 is +z, π/2 is +x (out of the building's front). `y`: what it stands on. */
function furn(f: Frame, out: Out, kind: FurnitureKind, lx: number, lz: number, turn = 0, y = 0) {
  out.furniture.push({
    kind,
    pos: { ...f.p(lx, lz), y },
    rotY: r6(turn + f.ry),
  });
}

/** What a shop sells, from its sign: decides the floor and the furniture. */
type ShopKind = 'shop' | 'laundry' | 'food' | 'office' | 'garage' | 'restroom' | 'empty' | 'station';
function shopKind(b: Building): ShopKind {
  const s = `${b.sign ?? ''} ${b.sub ?? ''}`.toUpperCase();
  if (/RESTROOM/.test(s)) return 'restroom';
  if (/BURGER|DONUT|DINER|PIZZA|TACO/.test(s)) return 'food';
  if (/TYRE|TIRE|AUTO|GARAGE/.test(s)) return 'garage';
  if (/LEASE/.test(s)) return 'empty';
  if (/PAID LEAVE|POLICE/.test(s)) return 'station';
  if (/WASH •|LAUNDR/.test(s)) return 'laundry';
  if (
    /BAIL|LOAN|OFFICE|INSURANCE|LAW|TOWN HALL|CLINIC|UNION HALL|ARGUS|SCHOOL|PUBLIC WORKS|FIRE & EMS/.test(s)
  )
    return 'office';
  return 'shop';
}

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/**
 * Ground-floor shop windows along the front, where the shop kit paints them: [centre, width]
 * in local z. Kept in step with `building()` in the client's shop kit.
 */
export function shopWindows(W: number, door: number): number[] {
  const step = 3.2;
  const n = Math.max(1, Math.floor((W - 1.2) / step));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    let z = -((n - 1) * step) / 2 + i * step;
    if (n === 1 && door !== 0) z = door > 0 ? door - 2.0 : door + 2.0;
    if (Math.abs(z - door) < (n === 1 ? 1.9 : 2.6)) continue;
    out.push(z);
  }
  return out;
}
export const SHOP_WIN = { w: 2.6, sill: 0.7, top: 2.6 };

/**
 * One walk-in shop in a box: local front face at x = 0, back at x = -D, sides at z = ±W/2, the door
 * centred at local z `door`. Windows are cut where the shop kit paints them (unless boarded).
 */
function shopShell(
  f: Frame,
  out: Out,
  W: number,
  D: number,
  door: number,
  b: Building,
  name: string,
  rand: () => number,
  windows: boolean,
) {
  const kind = shopKind(b);
  const col = b.wall;
  const h = b.h;
  const fx = -T / 2;
  const bx = -D + T / 2;
  const hz = W / 2 - T / 2;
  const dw = kind === 'garage' ? 1.4 : 1.2;
  const d0 = Math.max(-hz + 0.3, Math.min(hz - 0.3 - dw, door - dw / 2));
  const front: Opening[] = [{ at: d0 + hz, width: dw, kind: 'door' }];
  if (windows && b.windows !== 'boarded')
    for (const wz of shopWindows(W, door)) {
      // Keep the actual doorway clear even when a narrow shop clamps the hinge inward.
      const clearance = Math.abs(wz - (d0 + dw / 2)) - dw / 2;
      const w = Math.min(SHOP_WIN.w, 2 * (hz - Math.abs(wz) - 0.1), 2 * (clearance - 0.11));
      if (w < 0.5) continue;
      front.push({ at: wz - w / 2 + hz, width: w, kind: 'window', sill: SHOP_WIN.sill, top: SHOP_WIN.top });
    }
  // Windows and the door must not overlap one another.
  front.sort((a, c) => a.at - c.at);
  const fronts = front.filter((o, i) => i === 0 || o.at >= front[i - 1]!.at + front[i - 1]!.width + 0.1);
  wall(f, out, fx, -hz, fx, hz, col, fronts, h);
  wall(f, out, bx, -hz, bx, hz, col, [], h);
  wall(f, out, fx, -hz, bx, -hz, col, [], h);
  wall(f, out, fx, hz, bx, hz, col, [], h);
  doorAlongZ(f, out, `shell${uid++}`, fx, d0, dw);

  // A back room behind a partition, when there is depth for one.
  const inner = { x0: -D + T, x1: -T, z0: -W / 2 + T, z1: W / 2 - T };
  const deep = D >= 6.5 && W >= 3.5;
  const px = deep ? -D * 0.66 : inner.x0;
  const backDoorZ = door > 0 ? inner.z0 + 0.4 : inner.z1 - 1.3;
  if (deep) wall(f, out, px, -hz, px, hz, 0xd2c8b4, [{ at: backDoorZ + hz, width: 0.9, kind: 'door' }]);
  const floorKind: Floor['kind'] =
    kind === 'garage' || kind === 'empty'
      ? 'concrete'
      : kind === 'office' || kind === 'station'
        ? 'carpet'
        : 'tile';
  out.floors.push({ area: f.box(inner.x0, inner.x1, inner.z0, inner.z1), kind: floorKind, shell: true });
  const id = `shell-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${uid++}`;
  const frontRoom = kind === 'restroom' ? 'Restroom' : kind === 'station' ? 'Squad room' : `${name} shop`;
  out.rooms.push({
    id,
    name: frontRoom,
    areas: [f.box(px + T / 2, inner.x1, inner.z0, inner.z1)],
    clearable: false,
  });
  if (deep)
    out.rooms.push({
      id: `${id}-back`,
      name: kind === 'food' ? 'Back kitchen' : 'Back office',
      areas: [f.box(inner.x0, px - T / 2, inner.z0, inner.z1)],
      clearable: false,
    });

  // Furniture. Keep a clear lane from the door to the back-room door.
  const away = door > 0 ? -1 : 1; // the side of the shop away from the door
  const sideZ = away * (W / 2 - T - 0.35);
  /** Against the same wall, for things turned a quarter (their width runs across the room). */
  const sideZ2 = away * (W / 2 - T - 0.62);
  /** Backs to that wall, fronts to the room. */
  const inward = away > 0 ? Math.PI : 0;
  const span = (a: number, b2: number, step: number, fn: (x: number) => void) => {
    for (let x = a; x >= b2; x -= step) fn(x);
  };
  switch (kind) {
    case 'restroom': {
      for (const z of [-(W / 2 - 0.7), W / 2 - 0.7]) furn(f, out, 'toilet', inner.x0 + 0.4, z, Math.PI / 2);
      furn(f, out, 'sink', -0.6 - T, sideZ, away > 0 ? Math.PI : 0);
      break;
    }
    case 'food':
      furn(f, out, 'counter', px + 0.9, 0, Math.PI / 2);
      span(-1.6, px + 2.4, 2.4, (x) => {
        const tz = away * (W / 2 - T - 0.85);
        furn(f, out, 'table', x, tz, Math.PI / 2);
        furn(f, out, 'chair', x + 0.65, tz, -Math.PI / 2);
        furn(f, out, 'chair', x - 0.65, tz, Math.PI / 2);
      });
      if (deep) {
        furn(f, out, 'stove', inner.x0 + 0.45, sideZ2, Math.PI / 2);
        furn(f, out, 'fridge', inner.x0 + 0.45, sideZ2 - away * 1.0, Math.PI / 2);
      }
      break;
    case 'office':
    case 'station':
      span(-1.8, px + 1.2, 2.2, (x) => {
        furn(f, out, 'table', x, sideZ - away * 0.4);
        furn(f, out, 'chair', x, sideZ - away * 1.05, Math.PI - inward);
      });
      furn(f, out, 'shelf', px + 0.3, sideZ2, Math.PI / 2);
      if (deep) furn(f, out, 'dresser', inner.x0 + 0.3, 0, Math.PI / 2);
      break;
    case 'garage':
      span(-1.0, px + 0.8, 1.3, (x) => furn(f, out, 'shelf', x, sideZ, inward));
      furn(f, out, 'counter', -1.6, -away * (W / 2 - T - 0.4), 0);
      // Workbenches along the back wall, clear of the counter end.
      for (let z = -W / 2 + 3; z < W / 2 - 2.5; z += 3.2)
        furn(f, out, 'table', inner.x0 + 0.5, z, Math.PI / 2);
      break;
    case 'laundry':
      // Washers along the partition up to the back door, an island of them on the dryers' side of the way in,
      // folding tables on the other, chairs to wait in; the dryers are in the wall (`dressRooms`).
      for (let z = -away * (W / 2 - 3.1); away * z < W / 2 - 3.6; z += away * 2.8)
        furn(f, out, 'washers', px + T / 2 + 0.37, z, Math.PI / 2);
      if (W > 12 && px < -5.5) {
        const mid = (px + inner.x1) / 2 + 0.35;
        for (const s of [1, -1])
          furn(f, out, 'washers', mid + s * 0.355, -away * (W / 4 - 0.4), (s * Math.PI) / 2);
        for (const z of [2.2, 3.65]) furn(f, out, 'table', mid, away * z, Math.PI / 2);
      }
      span(-2.2, px + 1.4, 0.9, (x) => furn(f, out, 'chair', x, away * (W / 2 - T - 0.3), inward));
      break;
    case 'empty':
      // A lonely chair and one shelf nobody took. FOR LEASE (STILL).
      furn(f, out, 'chair', -D / 2, 0, rand() * 3);
      furn(f, out, 'shelf', px + 0.3, sideZ2, Math.PI / 2);
      break;
    default: {
      // Shelves down the far wall, a counter beside the door lane, more shelves in the middle when wide.
      span(-1.0, px + 0.9, 1.25, (x) => furn(f, out, 'shelf', x, sideZ, inward));
      const lim = W / 2 - 1.4;
      furn(f, out, 'counter', -1.6, Math.max(-lim, Math.min(lim, door + away * 1.9)), 0);
      if (W > 7) span(-3.4, px + 1.4, 1.25, (x) => furn(f, out, 'shelf', x, away * (W / 4), inward));
      if (deep) {
        furn(f, out, 'shelf', inner.x0 + 0.25, sideZ2, Math.PI / 2);
        furn(f, out, 'table', (px + inner.x0) / 2, 0);
      }
    }
  }
}

/** A motel room (row with `rooms`): door and window in the front, a bathroom at the back. */
function motelRoom(f: Frame, out: Out, z0: number, z1: number, D: number, b: Building, n: number) {
  const col = b.wall;
  const rw = z1 - z0;
  const zc = (z0 + z1) / 2;
  const fx = -T / 2;
  const bx = -D + T / 2;
  const dz = zc - rw * 0.2;
  const wz = zc + rw * 0.22;
  const dw = 0.95;
  wall(
    f,
    out,
    fx,
    z0,
    fx,
    z1,
    col,
    [
      { at: dz - dw / 2 - z0, width: dw, kind: 'door' },
      { at: wz - 0.65 - z0, width: 1.3, kind: 'window', sill: 1.05, top: 2.05 },
    ],
    b.h,
  );
  wall(f, out, bx, z0, bx, z1, col, [], b.h);
  doorAlongZ(f, out, `motel${uid++}`, fx, dz - dw / 2, dw);
  const bath = Math.min(2.3, D * 0.32);
  const pbx = -D + bath;
  wall(f, out, pbx, z0, pbx, z1, 0xc8d4b0, [{ at: 0.3, width: 0.8, kind: 'door' }]);
  const inner = { x0: -D + T, x1: -T, z0: z0 + T / 2, z1: z1 - T / 2 };
  out.floors.push({
    area: f.box(pbx, inner.x1, inner.z0, inner.z1),
    kind: 'carpet',
    color: 0x8a6a5a,
    shell: true,
  });
  out.floors.push({ area: f.box(inner.x0, pbx, inner.z0, inner.z1), kind: 'tile', shell: true });
  const id = `shell-motel-${uid++}`;
  out.rooms.push({
    id,
    name: `Room ${n}`,
    areas: [f.box(pbx + T / 2, inner.x1, inner.z0, inner.z1)],
    clearable: false,
  });
  out.rooms.push({
    id: `${id}-bath`,
    name: `Room ${n} bathroom`,
    areas: [f.box(inner.x0, pbx - T / 2, inner.z0, inner.z1)],
    clearable: false,
  });
  // Bed against the side wall opposite the door, a TV on a dresser facing it (clear of the bathroom door).
  const bedZ = z1 - T - 1.05;
  furn(f, out, 'bed', (pbx + -T) / 2 - 0.2, bedZ, Math.PI / 2);
  const tvX = (pbx - T) / 2 - 0.2;
  furn(f, out, 'dresser', tvX, z0 + T + 0.3, 0);
  furn(f, out, 'tv', tvX, z0 + T + 0.3, 0, FURNITURE.dresser.h);
  furn(f, out, 'toilet', inner.x0 + 0.4, z1 - T - 0.5, Math.PI / 2);
  furn(f, out, 'sink', inner.x0 + 0.35, z1 - T - 1.3, Math.PI / 2);
}

const JUNK: FurnitureKind[] = ['sofa', 'armchair', 'dresser', 'shelf', 'tv', 'table', 'bed', 'fridge'];

/** A storage unit: the roll-up door is up, and someone's whole life is stacked inside. */
function storageUnit(
  f: Frame,
  out: Out,
  z0: number,
  z1: number,
  D: number,
  b: Building,
  n: number,
  rand: () => number,
) {
  const rw = z1 - z0;
  const gap = rw - 0.6;
  const fx = -T / 2;
  const bx = -D + T / 2;
  wall(
    f,
    out,
    fx,
    z0,
    fx,
    z1,
    b.wall,
    [{ at: 0.3, width: gap, kind: 'gap', top: Math.min(2.4, b.h - 0.4) }],
    b.h,
  );
  wall(f, out, bx, z0, bx, z1, b.wall, [], b.h);
  const inner = { x0: -D + T, x1: -T, z0: z0 + T / 2, z1: z1 - T / 2 };
  out.floors.push({ area: f.box(inner.x0, inner.x1, inner.z0, inner.z1), kind: 'concrete', shell: true });
  out.rooms.push({
    id: `shell-unit-${uid++}`,
    name: `Storage unit ${n}`,
    areas: [f.box(inner.x0, inner.x1, inner.z0, inner.z1)],
    clearable: false,
  });
  // Things stacked along the back wall, one after another while they fit; the middle stays clear.
  let z = inner.z0 + 0.1;
  for (let i = 0; i < 4; i++) {
    const k = JUNK[Math.floor(rand() * JUNK.length)]!;
    const fz = FURNITURE[k];
    // Turned a quarter: its width runs along the wall, its depth out from it.
    if (z + fz.w > inner.z1 - 0.1) break;
    furn(f, out, k, inner.x0 + fz.d / 2 + 0.05, z + fz.w / 2, Math.PI / 2);
    z += fz.w + 0.15;
  }
}

/** Side walls between rooms of a row: one per boundary, none next to a room with a placed inside. */
function rowWalls(f: Frame, out: Out, edges: number[], made: boolean[], D: number, color: number, h: number) {
  const fx = -T / 2;
  const bx = -D + T / 2;
  for (let i = 0; i < edges.length; i++) {
    const left = i > 0 ? made[i - 1]! : false;
    const right = i < made.length ? made[i]! : false;
    if (!left && !right) continue;
    // A room with its own placed inside has its own wall here.
    const placedLeft = i > 0 && !made[i - 1];
    const placedRight = i < made.length && !made[i];
    if (placedLeft || placedRight) continue;
    wall(f, out, fx, edges[i]!, bx, edges[i]!, color, [], h);
  }
}

/** Shopfronts, motel rows and storage rows: an inside for everything that was a solid block. */
function openBuilding(b: Building, out: Out, rand: () => number): Building {
  if (b.hollow) return b;
  const a = b.area;
  const alongX = b.facing === 'n' || b.facing === 's';
  const W = alongX ? a.maxX - a.minX : a.maxZ - a.minZ;
  const D = alongX ? a.maxZ - a.minZ : a.maxX - a.minX;
  const cx = (a.minX + a.maxX) / 2;
  const cz = (a.minZ + a.maxZ) / 2;
  const fr = {
    n: { x: cx, z: a.maxZ },
    s: { x: cx, z: a.minZ },
    e: { x: a.maxX, z: cz },
    w: { x: a.minX, z: cz },
  }[b.facing];
  const f = new Frame(fr.x, fr.z, FRONT_TURN[b.facing]);
  /** Local z for a world coordinate along the front (x for n/s fronts, z for e/w). */
  const along = (p: number) => (alongX ? f.s * (p - f.x) : f.c * (p - f.z));
  const name = titleCase(b.sign ?? 'Shop');

  if (b.rooms) {
    const n = b.rooms;
    const rw = W / n;
    const open = new Set(b.open ?? []);
    const edges: number[] = [];
    for (let i = 0; i <= n; i++) edges.push(-W / 2 + i * rw);
    const made: boolean[] = [];
    for (let i = 0; i < n; i++) {
      const placed = open.has(i + 1);
      made.push(!placed);
      if (placed) continue;
      const z0 = edges[i]!;
      const z1 = edges[i + 1]!;
      if (b.rollups) storageUnit(f, out, z0, z1, D, b, i + 1, rand);
      else motelRoom(f, out, z0, z1, D, b, i + 1);
    }
    rowWalls(f, out, edges, made, D, b.wall, b.h);
    return { ...b, open: Array.from({ length: n }, (_, i) => i + 1), shell: true };
  }

  if (b.cut) {
    // The station: the lobby slice is placed; each wing either side gets its own door.
    const [c0, c1] = [Math.min(...b.cut), Math.max(...b.cut)];
    const lo = alongX ? a.minX : a.minZ;
    const hi = alongX ? a.maxX : a.maxZ;
    for (const [p0, p1] of [
      [lo, c0],
      [c1, hi],
    ] as const) {
      if (p1 - p0 < 3) continue;
      const l0 = along(p0);
      const l1 = along(p1);
      const zc = (l0 + l1) / 2;
      const pw = Math.abs(l1 - l0);
      const g = new Frame(f.x + zc * f.s, f.z + zc * f.c, f.ry);
      shopShell(g, out, pw, D, 0, b, name, rand, false);
    }
    return { ...b, hollow: true, shell: true };
  }

  const door = b.door === undefined ? 0 : along(b.door);
  shopShell(f, out, W, D, door, b, name, rand, true);
  return { ...b, hollow: true, shell: true };
}

type HouseParams = { w?: number; d?: number; inside?: boolean; open?: boolean };

/** A house: living room at the front, kitchen and bedroom at the back. Front is local +x, door at z = -1. */
function openHouse(p: Level['props'][number], out: Out, rand: () => number) {
  const prm = (p.params ?? {}) as HouseParams;
  const w = prm.w ?? 8;
  const d = prm.d ?? 8;
  const f = new Frame(p.pos.x, p.pos.z, p.rotY ?? 0);
  // Inside the siding (drawn by the house kit), so the two never fight.
  const e = 0.18;
  const fx = w / 2 - e;
  const bx = -w / 2 + e;
  const hz = d / 2 - e;
  const col = 0xd9cfbc;
  const H = 3.2;
  const door0 = -1.5;
  wall(f, out, fx, -hz, fx, hz, col, [{ at: door0 + hz, width: 1.0, kind: 'door' }], H);
  wall(f, out, bx, -hz, bx, hz, col, [], H);
  wall(f, out, fx, -hz, bx, -hz, col, [], H);
  wall(f, out, fx, hz, bx, hz, col, [], H);
  doorAlongZ(f, out, `house${uid++}`, fx, door0, 1.0);
  // Partition between the living room and the back rooms, with a hall gap and a bedroom door.
  const px = -0.4;
  const inner = { x0: bx + T / 2, x1: fx - T / 2, z0: -hz + T / 2, z1: hz - T / 2 };
  const kz = 0.4; // kitchen (z < kz) | bedroom (z > kz)
  wall(f, out, px, -hz, px, hz, col, [
    { at: 0.5, width: 1.3, kind: 'gap', top: 2.3 },
    { at: kz + 0.6 + hz, width: 0.9, kind: 'door' },
  ]);
  wall(f, out, px, kz, bx, kz, col);
  out.floors.push({ area: f.box(px, inner.x1, inner.z0, inner.z1), kind: 'wood', shell: true });
  out.floors.push({ area: f.box(inner.x0, px, inner.z0, kz), kind: 'tile', shell: true });
  out.floors.push({ area: f.box(inner.x0, px, kz, inner.z1), kind: 'carpet', shell: true });
  const id = `shell-house-${uid++}`;
  out.rooms.push({
    id,
    name: 'Living room',
    areas: [f.box(px + T / 2, inner.x1, inner.z0, inner.z1)],
    clearable: false,
  });
  out.rooms.push({
    id: `${id}-k`,
    name: 'Kitchen',
    areas: [f.box(inner.x0, px - T / 2, inner.z0, kz - T / 2)],
    clearable: false,
  });
  out.rooms.push({
    id: `${id}-b`,
    name: 'Bedroom',
    areas: [f.box(inner.x0, px - T / 2, kz + T / 2, inner.z1)],
    clearable: false,
  });
  // Living room: the TV on a dresser beside the bedroom door, the sofa under the front window looking at it, an
  // armchair by the side wall, and a table to eat at on the kitchen side.
  const tvZ = Math.min((kz + 1.5 + hz) / 2, hz - T - 0.65);
  furn(f, out, 'dresser', px + T / 2 + 0.28, tvZ, Math.PI / 2);
  furn(f, out, 'tv', px + T / 2 + 0.28, tvZ, Math.PI / 2, FURNITURE.dresser.h);
  furn(f, out, 'sofa', fx - T / 2 - 0.5, Math.min(tvZ, hz - T - 1.05), -Math.PI / 2);
  if (rand() < 0.6) furn(f, out, 'armchair', (px + fx) / 2, hz - T / 2 - 0.5, Math.PI);
  furn(f, out, 'table', fx - 1.15, -hz + T / 2 + 0.45, 0);
  furn(f, out, 'chair', fx - 1.15, -hz + T / 2 + 1.1, Math.PI);
  // Kitchen: fridge in the corner, the counter along the back wall, a small table in the middle.
  const kx = inner.x0 + 0.35;
  furn(f, out, 'fridge', kx + 0.05, -hz + T / 2 + 0.45, Math.PI / 2);
  furn(f, out, 'counter', kx, -hz + 2.2, Math.PI / 2);
  if (px - inner.x0 > 3.2) {
    const tx = (px + inner.x0) / 2 + 0.5;
    const tz = (kz - hz) / 2 + 0.3;
    furn(f, out, 'table', tx, tz, Math.PI / 2);
    furn(f, out, 'chair', tx + 0.6, tz, -Math.PI / 2);
  }
  // Bedroom: bed against the back wall, a dresser.
  furn(f, out, 'bed', inner.x0 + 1.1, Math.min(inner.z1 - 0.9, kz + 1.6), Math.PI / 2);
  if (inner.z1 - kz > 3) furn(f, out, 'dresser', px - 0.9, inner.z1 - 0.3, Math.PI);
}

/**
 * The level with every solid building opened up. Returns it unchanged when it has nothing to open.
 * Solids and colliders that were a house's footprint are taken out (its walls stand in for them).
 */
export function openUp(input: Level): Level {
  const houses = input.props.filter(
    (p) => p.kind === 'house' && !(p.params as HouseParams | undefined)?.inside,
  );
  const buildings = input.buildings ?? [];
  if (!houses.length && !buildings.some((b) => !b.hollow)) return input;
  uid = 0;
  const rand = seededRng(`${input.id}:open`);
  const out: Out = { walls: [], floors: [], rooms: [], furniture: [], doors: [] };
  const newBuildings = buildings.map((b) => openBuilding(b, out, rand));
  const footprints: Box[] = [];
  const props = input.props.map((p) => {
    if (p.kind !== 'house' || (p.params as HouseParams | undefined)?.inside) return p;
    openHouse(p, out, rand);
    footprints.push(houseFootprint(p));
    return { ...p, params: { ...p.params, open: true } };
  });
  const same = (a: Box, b: Box) =>
    Math.abs(a.minX - b.minX) < 0.05 &&
    Math.abs(a.maxX - b.maxX) < 0.05 &&
    Math.abs(a.minZ - b.minZ) < 0.05 &&
    Math.abs(a.maxZ - b.maxZ) < 0.05;
  const solids = input.solids.filter((s) => !footprints.some((fp) => same(s, fp)));
  const colliders = input.colliders.filter((c) => {
    if (c.tag !== 'house') return true;
    const bx = {
      minX: c.center.x - c.half.x,
      maxX: c.center.x + c.half.x,
      minZ: c.center.z - c.half.z,
      maxZ: c.center.z + c.half.z,
    };
    return !footprints.some((fp) => same(bx, fp));
  });
  const inside: Interior = input.interior ?? {
    height: 3.2,
    ceiling: true,
    walls: [],
    floors: [],
    rooms: [],
    furniture: [],
  };
  return {
    ...input,
    solids,
    colliders,
    props,
    buildings: newBuildings,
    doors: [...(input.doors ?? []), ...out.doors],
    interior: {
      ...inside,
      walls: [...inside.walls, ...out.walls],
      floors: [...inside.floors, ...out.floors],
      rooms: [...inside.rooms, ...out.rooms],
      furniture: [...inside.furniture, ...out.furniture],
    },
  };
}

/** A house's footprint on the map (houses turn in quarter turns, so it stays a box). */
export function houseFootprint(p: Level['props'][number]): Box {
  const prm = (p.params ?? {}) as HouseParams;
  const f = new Frame(p.pos.x, p.pos.z, p.rotY ?? 0);
  const w = prm.w ?? 8;
  const d = prm.d ?? 8;
  return f.box(-w / 2, w / 2, -d / 2, d / 2);
}

/** Every opened building's footprint: what stays off-limits to street dressing (bins, hedges). */
export function openedFootprints(level: Level): Box[] {
  return [
    ...(level.buildings ?? []).filter((b) => b.shell).map((b) => b.area),
    ...level.props
      .filter((p) => p.kind === 'house' && (p.params as HouseParams | undefined)?.open)
      .map(houseFootprint),
  ];
}
