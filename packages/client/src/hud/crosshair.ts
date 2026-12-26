import { shotgunStats, type World } from '@ci/sim';
import { LENS_K } from '../render/bodycamPass';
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

/** How the picture is taken right now: degrees from top to bottom, and how much the bodycam bends it. */
export type Lens = { fov: number; fx: number };

/**
 * The shotgun's ring: as wide as its pellets spread, so whatever is inside it gets some of them, near or
 * far (Eric, Dec 26: "is there spread on the shotgun"). 0 with anything else in hand.
 */
export function shotgunRing(w: World, lens: Lens): number {
  const o = w.officer;
  if (o.weapon !== 4 || o.longGun?.id !== 'shotgun') return 0;
  const flat = shotgunStats(w).cone / Math.tan((lens.fov * Math.PI) / 360) / 2;
  // The bodycam pulls the middle of the picture up a little (`barrel` in bodycamPass.ts).
  const k = LENS_K * lens.fx;
  return ((flat * (1 + k * 0.5)) / (1 + k * flat * flat)) * H;
}

export function drawCrosshair(ctx: CanvasRenderingContext2D, w: World, lens?: Lens): void {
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
  const ring = lens ? shotgunRing(w, lens) : 0;
  const gap = ring || crosshairGap(w);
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
    if (ring) {
      ctx.beginPath();
      ctx.arc(cx, cy, ring, 0, Math.PI * 2);
      ctx.stroke();
    }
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
