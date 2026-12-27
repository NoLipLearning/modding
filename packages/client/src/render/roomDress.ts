import * as THREE from 'three';
import { everyRoom, quarterTurns, type Level } from '@ci/shared';
import { Batch, BUILT_UP, tiny } from './batch';
import { ceilingOver } from './buildingDress';
import { std } from './materials';

/**
 * Dresses the insides of buildings so rooms stop looking like empty boxes: skirting boards, ceiling
 * lights, rugs and curtains in homes; wood panelling, hanging lamps, a neon sign, bottle shelves and a
 * dartboard in the bar; strip lights, posters and wall dryers in shops. Looks only: everything is
 * flat against a wall, the ceiling or the floor, so nothing here needs a collider, and it is merged
 * by material into a handful of meshes.
 */
type Wall = NonNullable<Level['interior']>['walls'][number];
type Room = NonNullable<Level['interior']>['rooms'][number];
type Run = { wall: Wall; a: number; b: number; len: number; side: 1 | -1; room: Room };
type Theme = 'home' | 'bar' | 'shop' | 'laundry';

const themeOf = (r: Room): Theme =>
  /^bar$/i.test(r.name)
    ? 'bar'
    : /laundr|spin cycle/i.test(r.name)
      ? 'laundry'
      : /store|shop|lobby|front desk|back kitchen/i.test(r.name)
        ? 'shop'
        : 'home';

export function dressRooms(level: Level, root: THREE.Object3D): void {
  const interior = level.interior;
  if (!interior) return;
  const batch = new Batch();
  const mats = new Map<string, THREE.Material>();
  const M = (c: number, r = 0.85) => {
    let m = mats.get(`${c}:${r}`);
    if (!m) mats.set(`${c}:${r}`, (m = std(c, r)));
    return m;
  };
  /** Things that glow on their own (bulbs, tubes, neon): not lit, a touch under white so they don't smear. */
  const G = (c: number) => {
    let m = mats.get(`g${c}`);
    if (!m) mats.set(`g${c}`, (m = new THREE.MeshBasicMaterial({ color: c })));
    return m;
  };
  /** `far`: the plainer shape that stands in for it past FAR. */
  const put = (
    m: THREE.Material,
    g: THREE.BufferGeometry,
    x: number,
    y: number,
    z: number,
    ry = 0,
    far?: THREE.BufferGeometry,
  ) => batch.add(m, g, x, y, z, { ry, small: tiny(g), far });
  const hs = (x: number, z: number, k = 0) => {
    const v = Math.sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const rooms = everyRoom(level).filter((r) => !r.own);
  const roomAt = (x: number, z: number) =>
    rooms.find((r) => r.areas.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));

  // ---- walls: the stretches between doors, seen from each room they face ----------------------
  const runs: Run[] = [];
  for (const wall of interior.walls) {
    const len = Math.hypot(wall.to.x - wall.from.x, wall.to.z - wall.from.z);
    if (len < 0.5 || (wall.height ?? interior.height) < 2) continue;
    const cuts = [...(wall.openings ?? [])].sort((p, q) => p.at - q.at);
    let cursor = 0;
    const spans: [number, number][] = [];
    for (const o of cuts) {
      if (o.at > cursor) spans.push([cursor, o.at]);
      cursor = Math.max(cursor, o.at + o.width);
    }
    if (cursor < len) spans.push([cursor, len]);
    for (const [a, b] of spans) {
      if (b - a < 0.3) continue;
      for (const side of [1, -1] as const) {
        const p = at({ wall, a, b, len, side } as Run, (a + b) / 2, 0.4);
        const room = roomAt(p.x, p.z);
        if (room) runs.push({ wall, a, b, len, side, room });
      }
    }
  }
  /** A point `u` metres along a run's wall and `off` metres out from it into the room. */
  function at(r: Run, u: number, off: number): { x: number; z: number; ry: number } {
    const dx = (r.wall.to.x - r.wall.from.x) / r.len;
    const dz = (r.wall.to.z - r.wall.from.z) / r.len;
    return {
      x: r.wall.from.x + dx * u - dz * r.side * off,
      z: r.wall.from.z + dz * u + dx * r.side * off,
      ry: Math.atan2(-dz * r.side, dx * r.side),
    };
  }
  const T = (r: Run) => (r.wall.thick ?? 0.12) / 2;
  /** A box flat on a run's wall: centred `u` along it and `y` up, `w` wide, `h` tall, `d` proud of the wall. */
  const onWall = (
    m: THREE.Material,
    r: Run,
    u: number,
    y: number,
    w: number,
    h: number,
    d: number,
    lift = 0,
  ) => {
    const p = at(r, u, T(r) + lift + d / 2);
    // No back: it is against the wall.
    const g = new THREE.BoxGeometry(w, h, d);
    g.setIndex([...g.index!.array].slice(0, -6));
    put(m, g, p.x, y, p.z, p.ry);
  };
  const disc = (m: THREE.Material, r: Run, u: number, y: number, rad: number, d: number, lift = 0) => {
    const p = at(r, u, T(r) + lift + d / 2);
    const round = (sides: number) => new THREE.CylinderGeometry(rad, rad, d, sides).rotateX(Math.PI / 2);
    put(m, round(16), p.x, y, p.z, p.ry, round(8));
  };

  const trimOf: Record<Theme, number> = { home: 0xe6e0d2, bar: 0x2e1c12, shop: 0x4a4d52, laundry: 0x6a7480 };
  const widest = new Map<Room, Run>();
  for (const r of runs) {
    const th = themeOf(r.room);
    const w = r.b - r.a;
    const mid = (r.a + r.b) / 2;
    onWall(M(trimOf[th]), r, mid, 0.05, w, 0.1, 0.02); // skirting board
    if (th === 'bar') {
      // wood panelling to elbow height, with a rail on top
      onWall(M(0x3d2617), r, mid, 0.55, w, 0.9, 0.025, 0.001);
      onWall(M(0x24150c), r, mid, 1.02, w, 0.06, 0.045);
      for (let u = r.a + 0.45; u < r.b - 0.2; u += 0.9) onWall(M(0x2e1c12), r, u, 0.55, 0.04, 0.86, 0.035);
    }
    const best = widest.get(r.room);
    const clear = !r.wall.openings?.length;
    if (w > 2 && (!best || w + (clear ? 100 : 0) > best.b - best.a + (best.wall.openings?.length ? 0 : 100)))
      widest.set(r.room, r);
  }

  // ---- windows in homes: a rod and two curtains --------------------------------------------------
  const fabrics = [0x8c5a4a, 0x56708a, 0x7a8a5c, 0xb89a5a, 0x6a5a7a];
  for (const wall of interior.walls) {
    const len = Math.hypot(wall.to.x - wall.from.x, wall.to.z - wall.from.z);
    for (const o of wall.openings ?? []) {
      if (o.kind !== 'window') continue;
      for (const side of [1, -1] as const) {
        const r = { wall, a: o.at, b: o.at + o.width, len, side } as Run;
        const p = at(r, o.at + o.width / 2, 0.4);
        const room = roomAt(p.x, p.z);
        if (!room || themeOf(room) !== 'home') continue;
        const top = Math.min((wall.height ?? interior.height) - 0.15, (o.top ?? 2.0) + 0.14);
        const sill = o.sill ?? 0.9;
        const cloth = M(fabrics[Math.floor(hs(p.x, p.z, 3) * fabrics.length)]!, 1);
        onWall(M(0x2a2420, 0.5), r, o.at + o.width / 2, top, o.width + 0.5, 0.035, 0.035, 0.05);
        for (const e of [-1, 1]) {
          const u = o.at + o.width / 2 + e * (o.width / 2 + 0.02);
          const drop = top - (sill - 0.25);
          for (let k = 0; k < 3; k++)
            onWall(cloth, r, u + (k - 1) * 0.11, top - drop / 2, 0.12, drop, 0.05 + (k % 2) * 0.025, 0.03);
        }
      }
    }
  }

  // ---- walk-in houses: the front windows are only painted outside, so inside their curtains are drawn ----
  for (const p of level.props) {
    const prm = (p.params ?? {}) as { w?: number; open?: boolean; windows?: [number, number][] };
    if (p.kind !== 'house' || !prm.open) continue;
    const frame = { x: p.pos.x, y: 0, z: p.pos.z, ry: p.rotY ?? 0 };
    const x = (prm.w ?? 8) / 2 - 0.18 - 0.06;
    for (const [i, [wz, wy]] of (prm.windows ?? []).entries()) {
      const cloth = M(fabrics[Math.floor(hs(p.pos.x + i, p.pos.z, 4) * fabrics.length)]!, 1);
      const box = (m: THREE.Material, d: number, h: number, w: number, off: number, y: number, z: number) =>
        batch.add(m, new THREE.BoxGeometry(d, h, w), x - off - d / 2, y, z, { frame });
      box(M(0x2a2420, 0.5), 0.035, 0.035, 1.9, 0.05, wy + 0.72, wz);
      for (let k = 0; k < 14; k++)
        box(cloth, 0.05 + (k % 2) * 0.025, 1.5, 0.125, 0.03, wy - 0.04, wz - 0.78 + k * 0.12);
    }
  }

  // ---- per room: ceiling lights, rugs, and what the theme hangs on its longest wall -----------------
  const warm = G(0xf2dcae);
  const cool = G(0xdfe8ee);
  for (const room of rooms) {
    const th = themeOf(room);
    for (const a of room.areas) {
      const w = a.maxX - a.minX;
      const d = a.maxZ - a.minZ;
      const cx = (a.minX + a.maxX) / 2;
      const cz = (a.minZ + a.maxZ) / 2;
      if (Math.min(w, d) < 1.4) continue;
      const H = ceilingOver(interior, a);
      if (th === 'home') {
        const plate = (sides: number) => new THREE.CylinderGeometry(0.2, 0.23, 0.035, sides);
        const dome = (round: number, rings: number) =>
          new THREE.SphereGeometry(0.16, round, rings, 0, Math.PI * 2, Math.PI / 2).scale(1, 0.55, 1);
        put(M(0xd8d2c6, 0.6), plate(14), cx, H - 0.018, cz, 0, plate(8));
        put(warm, dome(12, 6), cx, H - 0.03, cz, 0, dome(8, 2));
        if (/living|bed|room/i.test(room.name) && !/bath/i.test(room.name) && Math.min(w, d) >= 2.8) {
          // In front of the couch where there is one, so the coffee table stands on it; else mid-room.
          const sofa = interior.furniture.find(
            (f) =>
              f.kind === 'sofa' &&
              f.pos.x > a.minX &&
              f.pos.x < a.maxX &&
              f.pos.z > a.minZ &&
              f.pos.z < a.maxZ,
          );
          const turns = quarterTurns(sofa?.rotY);
          const side = !!sofa && turns % 2 === 1;
          const rw = side ? Math.min(1.8, w * 0.42) : Math.min(2.6, w * 0.5);
          const rd = side ? Math.min(2.6, d * 0.5) : Math.min(1.8, d * 0.42);
          const inside = (v: number, lo: number, hi: number, size: number) =>
            Math.max(lo + size / 2 + 0.15, Math.min(hi - size / 2 - 0.15, v));
          const rx = sofa ? inside(sofa.pos.x + [0, 1, 0, -1][turns]!, a.minX, a.maxX, rw) : cx;
          const rz = sofa ? inside(sofa.pos.z + [1, 0, -1, 0][turns]!, a.minZ, a.maxZ, rd) : cz;
          const c = fabrics[Math.floor(hs(cx, cz, 5) * fabrics.length)]!;
          put(M(0xd9cfb8, 1), new THREE.BoxGeometry(rw, 0.012, rd), rx, 0.008, rz);
          put(M(c, 1), new THREE.BoxGeometry(rw - 0.22, 0.012, rd - 0.22), rx, 0.011, rz);
          put(M(0xd9cfb8, 1), new THREE.BoxGeometry(rw - 0.6, 0.012, rd - 0.6), rx, 0.014, rz);
        }
      } else if (th === 'bar') {
        // hanging lamps in two rows down the room
        const along = w >= d;
        const n = Math.max(2, Math.round((along ? w : d) / 3.6));
        for (let i = 0; i < n; i++)
          for (const row of [-1, 1]) {
            const u = ((i + 0.5) / n - 0.5) * (along ? w : d);
            const v = row * (along ? d : w) * 0.22;
            const x = cx + (along ? u : v);
            const z = cz + (along ? v : u);
            put(M(0x1c1814, 0.6), new THREE.CylinderGeometry(0.008, 0.008, 0.7, 5), x, H - 0.35, z);
            put(M(0x234a3c, 0.5), new THREE.CylinderGeometry(0.07, 0.24, 0.2, 14), x, H - 0.78, z);
            put(warm, new THREE.SphereGeometry(0.06, 10, 8), x, H - 0.84, z);
          }
      } else {
        // strip lights in rows
        const along = w >= d;
        const n = Math.max(1, Math.round((along ? w : d) / 3.2));
        const rows = Math.max(1, Math.round((along ? d : w) / 4));
        for (let i = 0; i < n; i++)
          for (let j = 0; j < rows; j++) {
            const u = ((i + 0.5) / n - 0.5) * (along ? w : d);
            const v = ((j + 0.5) / rows - 0.5) * (along ? d : w);
            const x = cx + (along ? u : v);
            const z = cz + (along ? v : u);
            const ry = along ? 0 : Math.PI / 2;
            put(M(0xc9ccd0, 0.5), new THREE.BoxGeometry(1.5, 0.05, 0.22), x, H - 0.025, z, ry);
            put(cool, new THREE.BoxGeometry(1.4, 0.03, 0.1), x, H - 0.06, z, ry);
          }
      }
    }
    const r = widest.get(room);
    if (!r) continue;
    const mid = (r.a + r.b) / 2;
    const w = r.b - r.a;
    if (th === 'bar') {
      // a neon sign: a frame of tube with a wave through it
      const pink = G(0xf06a9a);
      const teal = G(0x58d6cf);
      onWall(M(0x15110f, 0.6), r, mid, 2.15, 1.9, 0.8, 0.03);
      for (const [dy, ww, hh] of [
        [0.33, 1.7, 0.04],
        [-0.33, 1.7, 0.04],
      ] as const)
        onWall(pink, r, mid, 2.15 + dy, ww, hh, 0.035, 0.03);
      for (const e of [-1, 1]) onWall(pink, r, mid + e * 0.85, 2.15, 0.04, 0.7, 0.035, 0.03);
      for (let k = 0; k < 9; k++)
        onWall(teal, r, mid - 0.6 + k * 0.15, 2.15 + Math.sin(k * 1.1) * 0.12, 0.13, 0.04, 0.035, 0.03);
      // bottle shelves to one side
      if (w > 6) {
        const bottles = [0x2f6a3a, 0x8a4a1c, 0xd8d2c0, 0x3a5a8a, 0x8a1f2a, 0xc79a3a];
        const su = mid - Math.min(3.2, w / 2 - 1.3);
        for (const y of [1.35, 1.75, 2.15]) {
          onWall(M(0x24150c), r, su, y, 1.8, 0.04, 0.2);
          for (let k = 0; k < 9; k++) {
            const hgt = 0.2 + hs(k, y, 1) * 0.1;
            const p = at(r, su - 0.76 + k * 0.19, T(r) + 0.1);
            const c = bottles[Math.floor(hs(k, y, 2) * bottles.length)]!;
            put(M(c, 0.3), new THREE.CylinderGeometry(0.032, 0.036, hgt, 8), p.x, y + 0.02 + hgt / 2, p.z);
            put(M(c, 0.3), new THREE.CylinderGeometry(0.012, 0.014, 0.08, 6), p.x, y + 0.06 + hgt, p.z);
          }
        }
        // a dartboard and framed photos to the other
        const du = mid + Math.min(3.2, w / 2 - 1.3);
        disc(M(0x1a1512), r, du, 1.72, 0.27, 0.03);
        disc(M(0xd9cfb8), r, du, 1.72, 0.22, 0.034);
        disc(M(0x8a1f2a), r, du, 1.72, 0.15, 0.038);
        disc(M(0xd9cfb8), r, du, 1.72, 0.08, 0.042);
        disc(M(0x2f6a3a), r, du, 1.72, 0.03, 0.046);
        for (const [k, dx] of [1.0, 1.6].entries()) {
          onWall(M(0x24150c), r, du - dx - 0.6, 1.75 + k * 0.1, 0.42, 0.52, 0.03);
          onWall(M(k ? 0x8a7a5a : 0x5a6a7a, 1), r, du - dx - 0.6, 1.75 + k * 0.1, 0.34, 0.44, 0.035);
        }
      }
    } else if (th === 'shop' || th === 'laundry') {
      // posters in a row, and a notice board
      const cols = [0xc8433a, 0x2f6fa8, 0xe0b23a, 0x3a8a5a, 0xd8d2c4];
      const n = Math.min(4, Math.floor((w - 1) / 1.1));
      const start = th === 'laundry' ? r.a + 0.9 : mid - ((n - 1) * 1.1) / 2;
      if (th === 'shop')
        // A wall without openings has framed pictures at its middle (`interiorClutter`): keep either side of them.
        for (const [k, u] of (r.wall.openings?.length
          ? Array.from({ length: n }, (_, k) => start + k * 1.1)
          : [-1.6, 1.6, -2.7, 2.7].filter((o) => Math.abs(o) + 0.4 < w / 2).map((o) => mid + o)
        ).entries()) {
          const c = cols[Math.floor(hs(mid, k, 1) * cols.length)]!;
          onWall(M(0xf0ece2, 1), r, u, 1.75, 0.62, 0.86, 0.012);
          onWall(M(c, 1), r, u, 1.86, 0.52, 0.5, 0.016);
          onWall(M(0x2a2a2e, 1), r, u, 1.45, 0.44, 0.06, 0.016);
        }
      if (th === 'laundry') {
        // dryers built into the wall, two high, with round glass doors
        const count = Math.min(14, Math.floor((w - 2.4) / 0.82));
        const u0 = mid - ((count - 1) * 0.82) / 2 + 0.6;
        onWall(M(0xc9ccd0, 0.45), r, u0 + ((count - 1) * 0.82) / 2, 1.2, count * 0.82 + 0.1, 1.9, 0.07);
        for (let k = 0; k < count; k++)
          for (const y of [0.78, 1.66]) {
            disc(M(0x8f959c, 0.35), r, u0 + k * 0.82, y, 0.3, 0.03, 0.07);
            disc(M(0x16202a, 0.15), r, u0 + k * 0.82, y, 0.23, 0.034, 0.07);
            onWall(M(0x2a2a2e), r, u0 + k * 0.82, y + 0.39, 0.5, 0.07, 0.02, 0.07);
          }
        // a cork board with notices
        onWall(M(0x9a7448, 1), r, r.a + 0.75, 1.6, 0.9, 0.65, 0.025);
        for (let k = 0; k < 5; k++)
          onWall(
            M(cols[k]!, 1),
            r,
            r.a + 0.45 + (k % 3) * 0.28,
            1.45 + Math.floor(k / 3) * 0.3,
            0.2,
            0.24,
            0.03,
          );
      }
    }
  }

  batch.flush(root, false, BUILT_UP);
}
