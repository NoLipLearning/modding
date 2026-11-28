import { clockStr } from '@ci/director';
import { W, H } from '../render/renderer';

export type Caption = { who: string; text: string; until: number };
const DISPLAY = '"Barlow Condensed",Arial,sans-serif';
const MONO = '"IBM Plex Mono",monospace';

export function txt(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'left',
  font = MONO,
  weight = '600',
): void {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.lineWidth = Math.max(2, size / 6);
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** Burned-in camera overlay: timestamp, fictional device ID, unit (on a co-op call, the officer's name). */
export function drawBodycamOverlay(
  ctx: CanvasRenderingContext2D,
  t: number,
  clock?: string,
  unit = 'UNIT 12',
  rec = true,
): void {
  txt(ctx, clockStr(t, true, clock), W - 34, 46, 22, '#f4f4f4', 'right', DISPLAY, '700');
  txt(ctx, 'CI-CAM X1  ·  SN 0412-HC', W - 34, 72, 15, '#e8e8e8', 'right', DISPLAY);
  txt(ctx, unit, W - 34, 94, 15, '#e8e8e8', 'right', DISPLAY);
  // The recording light blinks until the camera is switched off.
  if (rec && Math.floor(t * 1.4) % 2 === 0)
    txt(ctx, '● REC', W - 34, 118, 16, '#ff4a40', 'right', DISPLAY, '700');
}

/** Dashcam look: the picture re-sampled at low resolution, with faint scanlines. */
let lowCanvas: HTMLCanvasElement | null = null;
export function lowRes(ctx: CanvasRenderingContext2D): void {
  const lw = 480;
  const lh = 270;
  lowCanvas ??= Object.assign(document.createElement('canvas'), { width: lw, height: lh });
  const lc = lowCanvas.getContext('2d');
  if (!lc) return;
  lc.drawImage(ctx.canvas, 0, 0, W, H, 0, 0, lw, lh);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.filter = 'grayscale(0.55) contrast(0.9)';
  ctx.drawImage(lowCanvas, 0, 0, lw, lh, 0, 0, W, H);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.14)';
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 1);
}

/** Dashcam overlay: its own date and time stamp (top left) and unit tag, unlike the bodycam's. */
export function drawDashcamOverlay(
  ctx: CanvasRenderingContext2D,
  t: number,
  clock?: string,
  unit = 'UNIT 12',
): void {
  const [, y, mo, d, time] = /(\d+)-(\d+)-(\d+) T([\d:]+)Z/.exec(clockStr(t, true, clock)) ?? [];
  txt(ctx, `${mo}/${d}/${y}  ${time}`, W - 34, 46, 20, '#ffffff', 'right', MONO, '700');
  txt(ctx, `DASHCAM ${unit}`, W - 34, 72, 15, '#ffffff', 'right', MONO, '700');
  txt(ctx, 'FRONT · 0 MPH', W - 34, 94, 13, '#d8d8d8', 'right', MONO);
  if (Math.floor(t * 1.4) % 2 === 0) txt(ctx, '● REC', W - 34, 146, 16, '#ff4a40', 'right', MONO, '700');
}

/** One or two frames of digital garbage as the camera cuts out. */
export function drawStatic(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, W, H);
  for (let y = 0; y < H;) {
    const h = 4 + Math.random() * 26;
    const g = Math.floor(40 + Math.random() * 190);
    ctx.fillStyle = `rgba(${g},${g},${g},${0.25 + Math.random() * 0.6})`;
    ctx.fillRect(Math.random() * 60 - 30, y, W, h * 0.6);
    y += h;
  }
}

export function wrapLines(ctx: CanvasRenderingContext2D, s: string, maxW: number, size: number): string[] {
  ctx.font = `600 ${size}px "Barlow",sans-serif`;
  const lines: string[] = [];
  let cur = '';
  for (const word of s.split(' ')) {
    const t = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(t).width > maxW && cur) {
      lines.push(cur);
      cur = word;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}

const CAPTION_COLOR: Record<string, string> = {
  DRIVER: '#ffe08a',
  SUSPECT: '#ffe08a',
  DISPATCH: '#9fd0ff',
  YOU: '#ffffff',
  NOTICE: '#ffd34d',
};
/** Bystanders and anyone else named in a caption. */
const OTHER_COLOR = '#c9ecc0';

/** Caption label for a speaker: DRIVER, a bystander's name, YOU or DISPATCH. */
export function speakerName(who: string, civName?: string, suspect = 'Driver'): string {
  if (who === 'civilian') return (civName ?? 'BYSTANDER').toUpperCase();
  if (who === 'driver') return suspect.toUpperCase();
  if (who === 'dispatch') return 'DISPATCH';
  return 'YOU';
}

export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  list: readonly Caption[],
  now: number,
  bottom = H - 58,
  px = 22,
): number {
  const active = list.filter((c) => c.until > now);
  let y = bottom;
  for (let i = active.length - 1; i >= 0; i--) {
    const c = active[i]!;
    const lines = wrapLines(ctx, `${c.who}: ${c.text}`, 900, px);
    for (let j = lines.length - 1; j >= 0; j--) {
      ctx.font = `600 ${px}px "Barlow",sans-serif`;
      const w = ctx.measureText(lines[j]!).width;
      ctx.fillStyle = 'rgba(0,0,0,.62)';
      ctx.fillRect(W / 2 - w / 2 - 10, y - px, w + 20, px + 8);
      ctx.fillStyle = CAPTION_COLOR[c.who] ?? OTHER_COLOR;
      ctx.textAlign = 'center';
      ctx.fillText(lines[j]!, W / 2, y);
      y -= px + 10;
    }
  }
  return y + px + 10;
}

export { DISPLAY, MONO };
