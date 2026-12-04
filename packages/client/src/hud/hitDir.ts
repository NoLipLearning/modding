import { H, W } from '../render/renderer';

/**
 * Which side a hit came from (plan W13): a red arc at the edge of a ring around the middle of the
 * screen, pointing at whoever hurt you, fading over a second and a half.
 */
export type HitMark = { x: number; z: number; age: number };
export const HIT_MARK_S = 1.5;

/**
 * The angle from where the officer is looking to the point, in radians: 0 is dead ahead, positive
 * to the right, pi (or -pi) behind.
 */
export function hitAngle(
  o: { pos: { x: number; z: number }; yaw: number },
  at: { x: number; z: number },
): number {
  const dx = at.x - o.pos.x;
  const dz = at.z - o.pos.z;
  // Looking along (-sin yaw, -cos yaw); right is (cos yaw, -sin yaw).
  const ahead = dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw);
  const right = dx * Math.cos(o.yaw) + dz * -Math.sin(o.yaw);
  return Math.atan2(right, ahead);
}

export function drawHitDir(
  ctx: CanvasRenderingContext2D,
  o: { pos: { x: number; z: number }; yaw: number },
  marks: readonly HitMark[],
): void {
  for (const m of marks) {
    const k = 1 - m.age / HIT_MARK_S;
    if (k <= 0) continue;
    // Canvas angles run clockwise from the right; ahead is the top of the ring.
    const a = hitAngle(o, m) - Math.PI / 2;
    const r = H * 0.3;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = `rgba(255, 59, 48, ${0.85 * k})`;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, r, a - 0.34, a + 0.34);
    ctx.stroke();
    ctx.strokeStyle = `rgba(0, 0, 0, ${0.35 * k})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, r + 7, a - 0.34, a + 0.34);
    ctx.stroke();
    ctx.restore();
  }
}
