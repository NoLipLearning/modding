import { pose, POSES } from '@ci/sim';
import type { SimEvent } from '@ci/shared';

/**
 * Hands that really have hold of it, when it takes the whole crew (sim `heave.ts`). An officer can press the key from up to
 * three metres off, so a partner used to lift a door by waving in front of himself. Each one is drawn stepped up to
 * it now, side by side, both arms on it for as long as they hold, and along with it when it moves. Only
 * drawing: where they are in the game, and what you see through your own camera, stays as it was.
 */
type XZ = { x: number; z: number };
type Door = { hinge: XZ; rotY: number; width: number };
/** A door that has come off is on its way: 0 to 1 (`Frame.lifted`). */
type Moving = { i: number; k: number; side: number };
type Hold = { t: number; from: XZ };

/** Longest a hold lasts without the others, how long they still have it once it goes, and the step up to it (s). */
export const HOLD = {
  wait: 14.5,
  after: 2,
  door: 9,
  step: 0.35,
  far: 1.5,
  gap: 0.56,
  person: 0.86,
  rim: 0.2,
  shoved: 1.35,
  shove: 1.3,
  apart: 0.66,
} as const;

const LIFT = pose({
  shLx: -1.25,
  shLz: -0.06,
  elL: -0.12,
  shRx: -1.25,
  shRz: 0.06,
  elR: -0.12,
  spineX: 0.12,
});
const clamp01 = (k: number) => Math.max(0, Math.min(1, k));
const isLegs = (i: number) => i > 11;

export function createLiftCrew() {
  let at: (XZ & { r?: number }) | null = null;
  let done = Infinity;
  let landed = Infinity;
  const on = new Map<number, Hold>();
  const clear = () => {
    at = null;
    done = Infinity;
    landed = Infinity;
    on.clear();
  };
  return {
    note(e: SimEvent, where: (oi: number) => XZ | undefined): void {
      if (e.type !== 'heave' || !e.at) return;
      if (!at || e.n === 1 || e.t > done || Math.hypot(at.x - e.at.x, at.z - e.at.z) > 1) clear();
      at = { ...e.at };
      const oi = e.oi ?? 0;
      const from = where(oi);
      if (from) on.set(oi, { t: e.t, from: { ...from } });
      if (e.n >= e.of) done = e.t;
    },
    /** Where officer `oi`, standing at `pos`, is drawn meanwhile and how much (0 to 1) of it is this. */
    place(
      oi: number,
      pos: XZ,
      t: number,
      doors: readonly Door[] = [],
      moving: readonly Moving[] = [],
      /** When a piece of the scene last changed: something wide goes when the talk gets there, like a door. */
      shoved = -Infinity,
    ): { x: number; z: number; yaw: number; w: number } | undefined {
      const h = on.get(oi);
      if (!at || !h || t < h.t) return undefined;
      const di = doors.findIndex((d) => {
        const m = middle(d);
        return Math.hypot(m.x - at!.x, m.z - at!.z) < 1.3;
      });
      // A door comes off when the talk gets there: they have it until it stands.
      const moved = moving.find((l) => l.i === di)?.k;
      if (moved !== undefined && moved >= 1 && landed === Infinity) landed = t;
      const went = at.r !== undefined && shoved >= done ? shoved : Infinity;
      const letGo =
        at.r !== undefined
          ? Math.min(went + HOLD.shove, done + HOLD.door)
          : di < 0
            ? done + HOLD.after
            : Math.min(landed + HOLD.step, done + HOLD.door);
      const end = Math.min(letGo, Math.max(h.t + HOLD.wait, moved === undefined ? 0 : t + HOLD.step));
      const w = Math.min(1, (t - h.t) / HOLD.step, (end - t) / HOLD.step);
      if (w <= 0 || Math.hypot(pos.x - h.from.x, pos.z - h.from.z) > 1) return undefined;
      const mates = [...on.entries()];
      let x: number;
      let z: number;
      let to: XZ;
      if (di >= 0) {
        const d = doors[di]!;
        const m = middle(d);
        const along = { x: Math.cos(d.rotY), z: -Math.sin(d.rotY) };
        const out = { x: Math.sin(d.rotY), z: Math.cos(d.rotY) };
        const rel = (p: XZ) => (p.x - m.x) * along.x + (p.z - m.z) * along.z;
        const side = Math.sign((h.from.x - m.x) * out.x + (h.from.z - m.z) * out.z) || 1;
        const row = mates.map(([i, v]) => [i, rel(v.from)] as const).sort((a, b) => a[1] - b[1]);
        const n = row.findIndex(([i]) => i === oi) - (row.length - 1) / 2;
        // It goes along the wall when it is off, and they go with it.
        const k = moved ?? 0;
        const gone = Math.max(0, Math.min(1, (k - 0.3) / 0.55)) * d.width;
        const a = n * HOLD.apart + gone;
        const off = side * (HOLD.gap + 0.1 * Math.min(1, k * 3));
        x = m.x + along.x * a + out.x * off;
        z = m.z + along.z * a + out.z * off;
        to = { x: x - out.x * side, z: z - out.z * side };
      } else {
        const c = at;
        const dir = Math.atan2(h.from.x - c.x, h.from.z - c.z);
        const far = Math.hypot(h.from.x - c.x, h.from.z - c.z);
        // Two on the same side of somebody would stand in each other: they make room.
        let turn = 0;
        for (const [i, v] of mates) {
          if (i === oi) continue;
          const other = Math.atan2(v.from.x - c.x, v.from.z - c.z);
          const gap = Math.atan2(Math.sin(dir - other), Math.cos(dir - other));
          const need = 0.95 - Math.abs(gap);
          if (need > 0) turn += (need / 2) * (gap || oi - i > 0 ? Math.sign(gap || 1) : -1);
        }
        // Something wide is taken hold of at its edge, and shoved together once they all have it.
        const edge = c.r === undefined ? HOLD.person : c.r + HOLD.rim;
        const near = c.r === undefined ? edge : edge + (HOLD.shoved - edge) * clamp01((t - went) / 0.7);
        const r = far > edge + HOLD.far ? far : near;
        x = c.x + Math.sin(dir + turn) * r;
        z = c.z + Math.cos(dir + turn) * r;
        to = c;
      }
      const step = Math.hypot(x - pos.x, z - pos.z);
      const s = step > HOLD.far ? HOLD.far / step : 1;
      return {
        x: pos.x + (x - pos.x) * s * w,
        z: pos.z + (z - pos.z) * s * w,
        yaw: Math.atan2(to.x - x, to.z - z),
        w,
      };
    },
  };
}

/** When any piece of the scene last changed (s). */
export const lastMoved = (pieces: Readonly<Record<string, { t: number }>> | undefined): number =>
  Math.max(-Infinity, ...Object.values(pieces ?? {}).map((p) => p.t));

const middle = (d: Door): XZ => ({
  x: d.hinge.x + (Math.cos(d.rotY) * d.width) / 2,
  z: d.hinge.z - (Math.sin(d.rotY) * d.width) / 2,
});

/** Both arms on it, straining; the legs stay as they were. */
export function liftPose(base: readonly number[], w: number, t: number, oi: number): number[] {
  const strain = 0.035 * Math.sin(t * 23 + oi * 2);
  return (base.length ? base : POSES.idle).map((v, i) =>
    isLegs(i) ? v : v + ((LIFT[i] ?? v) + (i > 5 ? strain : 0) - v) * w,
  );
}
