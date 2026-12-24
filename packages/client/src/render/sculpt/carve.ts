import * as THREE from 'three';
import type { Grid } from './mesher';
import { Slot } from './palette';
import { hash32, rng, rnd, vnoise } from './sdf';

/** How deep the clothing goes, and the thin line of skin under it (rig units). */
const CLOTH_DEEP = 0.015;
const SKIN_DEEP = 0.007;
const CLOTH_SLOTS = new Set<number>([
  Slot.top,
  Slot.topDark,
  Slot.topRing,
  Slot.bottom,
  Slot.bottomSeam,
  Slot.bottomHem,
  Slot.vest,
  Slot.belt,
  Slot.shoe,
  Slot.sole,
  Slot.lace,
  Slot.hat,
  Slot.strap,
  Slot.slab,
]);
/** The untouched body under a carve: its distances and slots, and the bone that cannot be dug out. */
import { holeStyle, proTune } from '../goreStyle';
export type Layers = {
  d0: Float32Array;
  slot0: Uint8Array;
  bone(x: number, y: number, z: number): number;
  /** The chest: its bone core shows as rib bars with dark gaps, not one pale lump. */
  ribs?: boolean;
  /** How thick the cloth and skin are here, 1 as sculpted: a part drawn twice as wide needs them half as deep. */
  thin?: number;
};

/**
 * Digs a ragged sphere out of a grid: nodes inside it become outside, nodes on the new surface take
 * the colour of the layer they are in, and a band around it is blood-stained. With `layers` the body
 * comes apart in order: a frayed rim of clothing, a thin line of skin, red flesh, and a pale bone
 * core that stays whatever is dug. Everything comes from `seed`, never Math.random.
 */
export function carveGrid(
  g: Grid,
  cx: number,
  cy: number,
  cz: number,
  radius: number,
  seed: number,
  layers?: Layers,
  /** How much shorter than wide the part is drawn (sy / sx): the hole is dug round as it is seen. */
  tall = 1,
): void {
  const r = rng(hash32(seed, 7));
  const nox = r() * 6.28;
  const noy = r() * 6.28;
  const noz = r() * 6.28;
  const reach = radius * 1.4 + 0.03;
  const { nx, ny, nz, cell } = g;
  const lo = (c: number, o: number, far = reach) => Math.max(0, Math.floor((c - far - o) / cell));
  const hi = (c: number, o: number, n: number, far = reach) =>
    Math.min(n - 1, Math.ceil((c + far - o) / cell));
  const up = reach / tall;
  const sd = hash32(seed, 11);
  for (let j = lo(cy, g.oy, up); j <= hi(cy, g.oy, ny, up); j++)
    for (let k = lo(cz, g.oz); k <= hi(cz, g.oz, nz); k++)
      for (let i = lo(cx, g.ox); i <= hi(cx, g.ox, nx); i++) {
        const n = (j * nz + k) * nx + i;
        const x = g.ox + i * cell;
        const y = g.oy + j * cell;
        const z = g.oz + k * cell;
        const e = Math.hypot(x - cx, (y - cy) * tall, z - cz);
        const carve = e - radius * (1 + 0.38 * vnoise(x + nox, y + noy, z + noz));
        const d = g.d[n]!;
        if (-carve > d - 0.004 && d < 0.02) {
          const q = rnd(n * 0.37 + sd * 1e-5);
          const red = q < 0.55 ? Slot.flesh : q < 0.85 ? Slot.fleshB : Slot.fleshDark;
          if (!layers) g.slot[n] = red;
          // Painted wounds: a near-black middle, so it reads as a hole from across the street.
          else if (proTune().flat && holeStyle() === 'pro' && e < radius * 0.55) g.slot[n] = Slot.fleshDark;
          else {
            const deep = -layers.d0[n]!;
            const was = layers.slot0[n]!;
            const cloth = CLOTH_SLOTS.has(was);
            const thin = layers.thin ?? 1;
            const meaty = holeStyle() !== 'now';
            if (layers.bone(x, y, z) < cell * 0.8)
              g.slot[n] =
                meaty && layers.ribs && Math.floor((y + 10) / 0.03) % 2 === 1
                  ? Slot.fleshDark
                  : q < 0.8
                    ? Slot.bone
                    : Slot.boneDark;
            else if (cloth && deep < CLOTH_DEEP * thin)
              g.slot[n] =
                holeStyle() === 'pro' && !proTune().flat && !proTune().comic
                  ? q < 0.76
                    ? Slot.fleshDark
                    : q < 0.92
                      ? Slot.rim
                      : was
                  : q < 0.3
                    ? Slot.rimDark
                    : was; // frayed cloth, soaked in places
            else if (deep < (cloth ? CLOTH_DEEP + SKIN_DEEP : SKIN_DEEP) * thin)
              g.slot[n] = cloth ? Slot.skin : was;
            else if (meaty)
              // Darker the deeper it goes, so the hole reads as a hole: bright wet meat at the lip.
              g.slot[n] =
                deep > 0.045
                  ? Slot.fleshDark
                  : deep > 0.03
                    ? q < 0.55
                      ? Slot.flesh
                      : Slot.fleshDark
                    : q < 0.6
                      ? Slot.fleshB
                      : Slot.flesh;
            else g.slot[n] = red;
          }
        } else if (holeStyle() === 'pro') {
          // A bright wet ring round the hole, then a darker soaked band: without blood on the cloth
          // round its edge a hole looks stuck on (the Left 4 Dead 2 wounds talk makes the same point).
          // A small hole has a thin ring.
          const k = proTune().ring * Math.min(1, Math.max(0.45, radius / 0.03));
          if (layers && CLOTH_SLOTS.has(layers.slot0[n]!) && !proTune().flat && !proTune().comic && d < 0) {
            const edge = carve / (k * (0.8 + 0.4 * rnd(n + sd)));
            if (edge < 0.013) g.slot[n] = Slot.fleshDark;
            else if (edge < 0.024) g.slot[n] = Slot.rim;
          } else if (carve < 0.04 * k && d < 0)
            g.slot[n] = proTune().comic
              ? carve < 0.03 * k
                ? Slot.flesh
                : Slot.fleshDark
              : carve < 0.016 * k
                ? Slot.flesh
                : carve < 0.028 * k
                  ? Slot.rim
                  : Slot.rimDark;
        } else if (carve < 0.025 && d < 0) g.slot[n] = carve < 0.012 ? Slot.rimDark : Slot.rim;
        if (-carve > d) g.d[n] = layers ? Math.min(-carve, layers.bone(x, y, z)) : -carve;
      }
}

/** A wound's place on its part (pivot space, rig units) and when it was made (seconds). */
export type Soak = {
  x: number;
  y: number;
  z: number;
  t0: number;
  /** How big the stain gets: 1 for a torn-out crater, about half for a handgun's hole. */
  size?: number;
};
/** How long a stain takes to spread, and how far it reaches at the start and at the end. */
export const SOAK_SECONDS = 10;
export const SOAK_FROM = 0.04;
export const SOAK_TO = 0.16;

/**
 * Darkens the clothing round each wound, further out the older the wound is. It only repaints the
 * colours already on the mesh (`color` freshly painted from `slots`); no geometry changes.
 */
export function soakColors(
  color: Float32Array,
  position: Float32Array,
  slots: Float32Array,
  soaks: readonly Soak[],
  palette: Float32Array,
  now: number,
  down: THREE.Vector3Like = { x: 0, y: -1, z: 0 },
  /** As in `carveGrid`. */
  tall = 1,
  /** Gets how stained each corner is, 0 to 255, in every fourth place (`dress` in fabric.ts). */
  wet?: Uint8Array,
): number {
  const dr = palette[Slot.rimDark * 3]!;
  const dg = palette[Slot.rimDark * 3 + 1]!;
  const db = palette[Slot.rimDark * 3 + 2]!;
  const cloth = holeStyle() === 'pro' && !proTune().flat && !proTune().comic;
  // Set up the stain only once per source, not once per vertex.
  const active = soaks
    .filter((s) => s.t0 <= now)
    .map((s) => {
      const age = Math.min(1, (now - s.t0) / SOAK_SECONDS);
      const width = holeStyle() === 'pro' ? 1.6 * proTune().stain : holeStyle() !== 'now' ? 1.6 : 1;
      return {
        ...s,
        age,
        reach: (SOAK_FROM + (SOAK_TO - SOAK_FROM) * age) * width * (s.size ?? 1),
        radius: (0.072 + 0.077 * Math.sqrt(age)) * proTune().stain * (s.size ?? 1),
        length: (0.04 + 0.34 * Math.sqrt(age)) * (s.size ?? 1),
        seed: s.x * 33 + s.y * 7 + s.z * 21,
      };
    });
  let stained = 0;
  for (let i = 0, n = position.length / 3; i < n; i++) {
    if (wet) wet[i * 4 + 3] = 0;
    // Mesh vertices interpolate between two palette slots at a torn boundary.
    const base = slots[i * 3]!;
    const mixed =
      cloth &&
      (base === Slot.rim || base === Slot.rimDark || base === Slot.fleshDark) &&
      CLOTH_SLOTS.has(slots[i * 3 + 1]!);
    if (!CLOTH_SLOTS.has(base) && !mixed) continue;
    let w = 0;
    for (const s of active) {
      const { age, reach } = s;
      if (cloth) {
        const dx = position[i * 3]! - s.x,
          dy = (position[i * 3 + 1]! - s.y) * tall,
          dz = position[i * 3 + 2]! - s.z;
        const along = dx * down.x + dy * down.y + dz * down.z;
        if (along < -s.radius * 1.2 || along > s.length + 0.025) continue;
        const squared = Math.max(0, dx * dx + dy * dy + dz * dz - along * along);
        if (squared > s.radius * s.radius * 1.5) continue;
        const side = Math.sqrt(squared);
        const grain =
          0.97 +
          0.058 * Math.sin(dx * 68 + dy * 77 + dz * 51 + s.seed) +
          0.033 * Math.cos(dy * 131 - dx * 97 + dz * 64);
        const radial = Math.sqrt(squared + along * along * (along > 0 ? 0.84 : 1.6)) / (s.radius * grain);
        w = Math.max(w, Math.min(1, (1 - radial) * 1.8));
        if (along <= 0 || along > s.length) continue;
        // Uneven wick paths follow gravity in this segment's coordinates.
        const lateral = Math.abs(down.x) < 0.8 ? dx - down.x * along : dy - down.y * along;
        const flow = lateral + 0.006 * Math.sin(22 * along + s.seed) + 0.002 * Math.cos(51 * along);
        const across = Math.max(0, side - Math.abs(lateral));
        const fade = Math.max(0, 1 - across / 0.105);
        const main = 1 - Math.abs(flow) / (0.031 - (0.009 * along) / s.length);
        const branch = 1 - Math.abs(flow - 0.052 + 0.018 * along) / 0.022;
        const small = 1 - Math.abs(flow + 0.042) / 0.014;
        const band = Math.max(
          main,
          along < s.length * 0.69 ? branch * 0.88 : 0,
          along < s.length * 0.49 ? small * 0.74 : 0,
        );
        w = Math.max(w, Math.min(1, band * 1.8) * fade * Math.min(1, (s.length - along) * 85));
        continue;
      }
      // pro: the stain runs toward the ground as it spreads, whichever way the body is lying
      // (`down` is the world's down in this part's own space; below the wound counts as nearer).
      let vx = position[i * 3]! - s.x;
      let vy = (position[i * 3 + 1]! - s.y) * tall;
      let vz = position[i * 3 + 2]! - s.z;
      if (holeStyle() === 'pro') {
        const along = vx * down.x + vy * down.y + vz * down.z;
        if (along > 0) {
          const cut = along * (1 - 1 / (1 + 1.8 * age));
          vx -= down.x * cut;
          vy -= down.y * cut;
          vz -= down.z * cut;
        }
      }
      const e = Math.hypot(vx, vy, vz);
      w = Math.max(w, 1 - e / reach);
      // A thin trickle that creeps down from the wound.
      if (holeStyle() === 'pro' && proTune().flat) {
        const down = s.y - position[i * 3 + 1]!;
        const off = Math.abs(position[i * 3]! - s.x + Math.sin(down * 60) * 0.004);
        if (down > 0 && down < 0.3 * age && off < 0.011 && Math.abs(position[i * 3 + 2]! - s.z) < 0.09)
          w = Math.max(w, 0.9);
      }
    }
    if (w <= 0) continue;
    if (cloth) {
      const k = Math.min(1, w * 1.48);
      if (wet) wet[i * 4 + 3] = 255 * k;
      const red = dr * 1.5 + 0.085 * (1 - w * 0.56);
      color[i * 3] = color[i * 3]! * (1 - k) + red * k;
      color[i * 3 + 1] = color[i * 3 + 1]! * (1 - k) + dg * k;
      color[i * 3 + 2] = color[i * 3 + 2]! * (1 - k) + (db + 0.003) * k;
      stained++;
      continue;
    }
    const k = Math.min(0.85, w * 1.5);
    if (wet) wet[i * 4 + 3] = 255 * k;
    color[i * 3] = color[i * 3]! + (dr - color[i * 3]!) * k;
    color[i * 3 + 1] = color[i * 3 + 1]! + (dg - color[i * 3 + 1]!) * k;
    color[i * 3 + 2] = color[i * 3 + 2]! + (db - color[i * 3 + 2]!) * k;
    stained++;
  }
  return stained;
}

/** Trilinear signed distance at a point (outside the grid counts as empty). */
export function sampleGrid(g: Grid, x: number, y: number, z: number): number {
  const fx = (x - g.ox) / g.cell;
  const fy = (y - g.oy) / g.cell;
  const fz = (z - g.oz) / g.cell;
  const i = Math.floor(fx);
  const j = Math.floor(fy);
  const k = Math.floor(fz);
  if (i < 0 || j < 0 || k < 0 || i >= g.nx - 1 || j >= g.ny - 1 || k >= g.nz - 1) return 1;
  const tx = fx - i;
  const ty = fy - j;
  const tz = fz - k;
  const at = (a: number, b: number, c: number) => g.d[((j + b) * g.nz + (k + c)) * g.nx + i + a]!;
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(at(0, 0, 0), at(1, 0, 0), tx), l(at(0, 0, 1), at(1, 0, 1), tx), tz),
    l(l(at(0, 1, 0), at(1, 1, 0), tx), l(at(0, 1, 1), at(1, 1, 1), tx), tz),
    ty,
  );
}

export function probeGrid(
  g: Grid,
  from: THREE.Vector3Like,
  dir: THREE.Vector3Like,
  maxDist: number,
): { enter: THREE.Vector3 | null; exit: THREE.Vector3 | null } {
  const step = g.cell * 0.5;
  const at = (t: number) => sampleGrid(g, from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
  const refine = (lo: number, hi: number) => {
    for (let n = 0; n < 5; n++) {
      const mid = (lo + hi) / 2;
      if (at(mid) < 0 === at(hi) < 0) hi = mid;
      else lo = mid;
    }
    return (lo + hi) / 2;
  };
  const point = (t: number) => new THREE.Vector3(from.x + dir.x * t, from.y + dir.y * t, from.z + dir.z * t);
  let enter: number | null = null;
  let prev = at(0);
  if (prev < 0) enter = 0;
  for (let t = step; t <= maxDist; t += step) {
    const d = at(t);
    if (enter === null && d < 0 && prev >= 0) enter = refine(t - step, t);
    else if (enter !== null && d >= 0 && prev < 0)
      return { enter: point(enter), exit: point(refine(t - step, t)) };
    prev = d;
  }
  return { enter: enter === null ? null : point(enter), exit: null };
}
