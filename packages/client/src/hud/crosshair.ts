import type { World } from '@ci/sim';
import { W, H } from '../render/renderer';

/**
 * The aiming reticle in the middle of the screen: a dot with four short ticks while a weapon is out,
 * spread wider on the hip and while moving (where shots really do wander) and tight when aimed.
 * Holstered, only a faint dot stays, to show where use and talk point. White with a dark edge so it
 * reads on a bright wall and in the dark.
 */
export function crosshairGap(w: World): number {
  const o = w.officer;
  if (o.weapon === 0) return 0;
  const moving = Math.min(1, Math.hypot(o.vel.x, o.vel.z) / 2.4);
  const aimed = Math.max(0, Math.min(1, o.aimBlend));
  return 5 + (1 - aimed) * 9 + moving * 8 + o.recoil * 6;
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, w: World): void {
  const o = w.officer;
  const cx = W / 2;
  const cy = H / 2;
  ctx.save();
  ctx.lineCap = 'round';
  const dot = (r: number, a: number) => {
    ctx.fillStyle = `rgba(0,0,0,${a * 0.6})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r + 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${a})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  if (o.weapon === 0) {
    dot(1.6, 0.45);
    ctx.restore();
    return;
  }
  const gap = crosshairGap(w);
  const len = 7;
  const ticks: [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [pass, color, width] of [
    [0, 'rgba(0,0,0,.55)', 4],
    [1, o.weapon === 2 ? 'rgba(255,224,90,.95)' : 'rgba(255,255,255,.92)', 2],
  ] as const) {
    void pass;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [dx, dy] of ticks) {
      ctx.moveTo(cx + dx * gap, cy + dy * gap);
      ctx.lineTo(cx + dx * (gap + len), cy + dy * (gap + len));
    }
    ctx.stroke();
  }
  dot(1.5, 0.9);
  ctx.restore();
}
