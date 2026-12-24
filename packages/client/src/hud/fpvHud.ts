import { FPV_PRICE, FPV_SKIP_AFTER, type Frame } from '@ci/sim';
import { H, W } from '../render/renderer';

type Fpv = NonNullable<Frame['fpv']>;
const MONO = '"Share Tech Mono","Consolas",monospace';

/** White letters with a hard black edge, as the chip on a real one burns them into the picture. */
function osd(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  px = 24,
  align: CanvasTextAlign = 'left',
  ink = '#fff',
): void {
  // prettier-ignore
  ctx.font = `700 ${px}px ${MONO}`;
  ctx.textAlign = align;
  ctx.lineWidth = px / 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}
const hash = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/** Analog video breaking up: bars that slide sideways and specks. `amt` 0 to 1. */
function snow(ctx: CanvasRenderingContext2D, t: number, amt: number): void {
  if (amt < 0.02) return;
  const seed = Math.floor(t * 24);
  const canvas = ctx.canvas;
  // Weak signal tears single lines; none at all is a grey storm.
  for (let i = 0; i < amt * 34; i++) {
    const y = hash(seed + i * 3.1) * H;
    const h = 1 + hash(seed + i * 5.7) * (4 + amt * 16);
    const v = Math.floor(120 + hash(seed + i) * 135);
    ctx.fillStyle = `rgba(${v},${v},${v},${0.12 + amt * 0.4 * hash(i + seed * 2)})`;
    ctx.fillRect(0, y, canvas.width, h);
  }
  for (let i = 0; i < amt * 700; i++) {
    const v = hash(seed * 1.3 + i) > 0.5 ? 255 : 20;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.25 + amt * 0.45})`;
    ctx.fillRect(hash(seed + i * 1.7) * W, hash(seed + i * 2.9) * H, 3 + hash(i) * 14, 2);
  }
}

/**
 * What the pilot sees over the picture: battery, height, speed, a level line, how long he has been up, nets,
 * points, and what the department has spent. `play`: it is live, so the keys are explained too.
 */
export function drawFpvHud(ctx: CanvasRenderingContext2D, f: Fpv, t: number, play: boolean): void {
  ctx.save();
  // Goggles: dark round corners.
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 1.02);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  snow(ctx, t, f.dead ? 1 : f.snow);
  const auto = f.phase === 'tour';
  const volts = (3.3 + f.battery * 0.9).toFixed(2);
  const low = f.battery < 0.2 && !auto;
  // The video has the department's name in that corner already.
  if (play) osd(ctx, 'PAID LEAVE PD AIR UNIT', 48, 58, 22);
  osd(ctx, auto ? 'AUTOPILOT' : f.phase === 'fly' ? 'MANUAL' : f.battery > 0 ? 'HOLDING' : 'LANDED, SORT OF', 48, 86, 22, 'left', auto ? '#ffd23f' : '#fff'); // prettier-ignore
  osd(ctx, `SPENT TODAY $${((f.lost + 1) * FPV_PRICE).toLocaleString('en-US')}`, W - 48, 58, 22, 'right');
  osd(ctx, `DRONES LOST ${f.lost}`, W - 48, 86, 22, 'right', f.lost ? '#ff7a5c' : '#fff');
  if (f.dead) {
    osd(ctx, 'NO SIGNAL', W / 2, H / 2, 54, 'center');
    ctx.restore();
    return;
  }
  // The level line, tilting against the picture, and the cross in the middle.
  ctx.save();
  ctx.translate(W / 2, H / 2);
  for (const [w, ink] of [
    [5, 'rgba(0,0,0,.6)'],
    [2, '#fff'],
  ] as const) {
    // prettier-ignore
    ctx.strokeStyle = ink;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.save();
    ctx.rotate(f.roll);
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(s * 70, 0);
      ctx.lineTo(s * 150, 0);
      ctx.lineTo(s * 150, 10);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  const low1 = H - 64;
  osd(ctx, `${volts}V`, 48, low1 - 30, 26, 'left', low ? '#ff5a48' : '#fff');
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(46, low1 - 18, 168, 18);
  ctx.fillStyle = low ? '#ff5a48' : '#e8f4e4';
  ctx.fillRect(49, low1 - 15, 162 * f.battery, 12);
  if (low && Math.floor(t * 3) % 2) osd(ctx, 'LAND NOW', 230, low1 - 2, 22, 'left', '#ff5a48');
  osd(ctx, `ALT ${f.pos.y.toFixed(1)}M`, W - 48, low1 - 30, 24, 'right');
  osd(ctx, `${Math.round(f.speed * 2.237)} MPH`, W - 48, low1, 24, 'right');
  if (!auto) {
    // Under the radio strip when it is up.
    osd(ctx, `${f.score} PTS`, W / 2, 122, 32, 'center');
    if (f.phase === 'fly') osd(ctx, `ITEMS LEFT ${f.left}`, W / 2, 150, 20, 'center');
    if (f.phase === 'fly') {
      // Nets loaded, drawn as little squares of mesh.
      for (let i = 0; i < 4; i++) {
        const x = 48 + i * 42;
        const y = low1 - 104;
        ctx.globalAlpha = i < f.ammo ? 1 : 0.25;
        for (const [w, ink] of [
          [5, 'rgba(0,0,0,.7)'],
          [2, '#fff'],
        ] as const) {
          // prettier-ignore
          ctx.strokeStyle = ink;
          ctx.lineWidth = w;
          ctx.beginPath();
          for (let k = 0; k <= 3; k++) {
            ctx.moveTo(x + k * 10, y);
            ctx.lineTo(x + k * 10, y + 30);
            ctx.moveTo(x, y + k * 10);
            ctx.lineTo(x + 30, y + k * 10);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      if (!f.ammo && play) osd(ctx, 'THREE CLOSE PASSES LOAD A NET', 48, low1 - 58, 16, 'left', '#ffd23f');
    }
    if (f.phase === 'fall') {
      const rows = [
        ['CLOSE PASSES', f.swipes],
        ['BEST STREAK', `X${f.best}`],
        ['NETTED', f.caught],
        ['FLIGHT COST', `$${((f.lost + 1) * FPV_PRICE).toLocaleString('en-US')}`],
      ] as const;
      rows.forEach(([k, v], i) => {
        osd(ctx, k, 48, 150 + i * 34, 24);
        osd(ctx, String(v), 330, 150 + i * 34, 24, 'right', '#ffd23f');
      });
    }
    const since = f.close ? t - f.close.at : 9;
    if (f.close && since < 1.4) {
      ctx.globalAlpha = Math.min(1, (1.4 - since) * 2.5);
      const px = 40 + 16 * Math.max(0, 1 - since * 6);
      const word = f.close.d < 0.6 ? 'WAY TOO CLOSE' : f.close.d < 1.1 ? 'TOO CLOSE' : 'CLOSE';
      osd(ctx, f.combo > 1 ? `${word}  X${Math.min(5, f.combo)}` : word, W / 2, 212, px, 'center', '#ffd23f');
      ctx.globalAlpha = 1;
    }
    const net = Math.max(-9, ...(f.netted ?? []).map((n) => n.at));
    if (t - net < 1.6) osd(ctx, f.netted!.length > 1 ? 'NETTED BOTH' : 'NETTED  +250', W / 2, 258, 40, 'center', '#8fe3ff'); // prettier-ignore
  }
  if (play && auto) {
    osd(ctx, 'IT IS FLYING ITSELF. YOU ARE NEXT.', W / 2, 124, 22, 'center');
    if (t > FPV_SKIP_AFTER + 0.5) osd(ctx, 'CLICK TO TAKE OVER NOW', W / 2, 152, 18, 'center', '#ffd23f');
  }
  ctx.restore();
}

/** The keys, for the first seconds of the player's own flight. `since`: seconds since they got it. */
export function drawFpvKeys(ctx: CanvasRenderingContext2D, since: number, move: string, up: string): void {
  if (since < 0 || since > 11) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, since * 3, (11 - since) * 1.5);
  if (since < 2.2) osd(ctx, 'YOUR TURN', W / 2, 296, 60, 'center', '#ffd23f');
  else {
    const rows = [
      `MOUSE  STEER      ${move}  FLY      SHIFT  FASTER`,
      `${up}  UP      RIGHT MOUSE  DOWN      LEFT MOUSE  NET`,
      'SWOOP CLOSE PAST THEM. NET ONE AND THE OTHER COMES BACK.',
    ];
    rows.forEach((r, i) => osd(ctx, r, W / 2, H - 236 + i * 30, 21, 'center', i === 2 ? '#ffd23f' : '#fff'));
  }
  ctx.restore();
}
