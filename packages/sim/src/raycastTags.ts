import type { Vec3 } from '@ci/shared';

/** Whether a point is in (or within `pad` of) a solid's box. */
export const pointInBox = (p: Vec3, c: { center: Vec3; half: Vec3 }, pad: number): boolean =>
  Math.abs(p.x - c.center.x) <= c.half.x + pad &&
  Math.abs(p.y - c.center.y) <= c.half.y + pad &&
  Math.abs(p.z - c.center.z) <= c.half.z + pad;
