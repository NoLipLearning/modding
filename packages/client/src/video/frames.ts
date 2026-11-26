import { lerp, wrapAngle } from '@ci/shared';
import type { Frame } from '@ci/sim';

/** Index of the last frame at or before t (binary search). */
export function frameIndex(frames: readonly Frame[], t: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (frames[m]!.t <= t) lo = m;
    else hi = m - 1;
  }
  return lo;
}

const lv = (a: { x: number; y: number; z: number }, b: typeof a, k: number) => ({
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  z: lerp(a.z, b.z, k),
});

/** Interpolated frame at time t; discrete fields come from the earlier frame. */
export function frameAt(frames: readonly Frame[], t: number): Frame | null {
  if (!frames.length) return null;
  const i = frameIndex(frames, t);
  const a = frames[i]!;
  const b = frames[Math.min(i + 1, frames.length - 1)]!;
  const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
  return {
    t,
    officer: {
      ...a.officer,
      pos: lv(a.officer.pos, b.officer.pos, k),
      yaw: a.officer.yaw + wrapAngle(b.officer.yaw - a.officer.yaw) * k,
      pitch: lerp(a.officer.pitch, b.officer.pitch, k),
      aimBlend: lerp(a.officer.aimBlend, b.officer.aimBlend, k),
      recoil: lerp(a.officer.recoil, b.officer.recoil, k),
      lean: lerp(a.officer.lean ?? 0, b.officer.lean ?? 0, k),
    },
    driver: {
      ...a.driver,
      pos: lv(a.driver.pos, b.driver.pos, k),
      yaw: a.driver.yaw + wrapAngle(b.driver.yaw - a.driver.yaw) * k,
      pose: a.driver.pose.map((v, j) => lerp(v, b.driver.pose[j] ?? v, k)),
      doorAngle: lerp(a.driver.doorAngle, b.driver.doorAngle, k),
      ragdoll:
        a.driver.ragdoll && b.driver.ragdoll
          ? a.driver.ragdoll.map((v, j) => lerp(v, b.driver.ragdoll![j] ?? v, k))
          : a.driver.ragdoll,
    },
    groundGun: a.groundGun,
    doors: (a.doors ?? []).map((v, j) => lerp(v, b.doors?.[j] ?? v, k)),
    ...(a.civilians
      ? {
          civilians: a.civilians.map((c, j) => {
            const n = b.civilians?.[j];
            if (!n || n.gone !== c.gone) return c;
            return {
              ...c,
              pos: lv(c.pos, n.pos, k),
              yaw: c.yaw + wrapAngle(n.yaw - c.yaw) * k,
              pose: c.pose.map((v, q) => lerp(v, n.pose[q] ?? v, k)),
            };
          }),
        }
      : {}),
  };
}
