import { clockStr } from '@ci/director';
import { captionLive, captionShown } from '../audio/captionTime';
import { W, H } from '../render/renderer';
import { fs, textScale } from './scale';

/**
 * `from` and `spoken` are set for a line the game timed: when its voice started and when it stops.
 * Such a caption comes up phrase by phrase with the voice and dims once the voice is done.
 */
export type Caption = { who: string; text: string; until: number; from?: number; spoken?: number };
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
  size = fs(size);
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.lineWidth = Math.max(2, size / 6);
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

/** How big the camera stamp was drawn last: what sits under it keeps clear of its last line (REC). */
let stampAt = 1;
export const stampScale = () => stampAt;

/** Burned-in camera overlay: timestamp, fictional device ID, unit (on a co-op call, the officer's name). */
export function drawBodycamOverlay(
  ctx: CanvasRenderingContext2D,
  t: number,
  clock?: string,
  unit = 'UNIT 12',
  rec = true,
): void {
  stampAt = textScale();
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
  lc.drawImage(ctx.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height, 0, 0, lw, lh);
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

/** The K9's bodycam: the officers' stamp, with his unit and name. */
export function drawDogcamOverlay(ctx: CanvasRenderingContext2D, t: number, clock?: string): void {
  drawBodycamOverlay(ctx, t, clock, 'K9 UNIT 9  /  SGT. BISCUIT');
}

/** A shop's security camera: its stamp top right, the camera number and the shop's name (plan V6). */
export function drawSecurityOverlay(
  ctx: CanvasRenderingContext2D,
  t: number,
  clock: string | undefined,
  tag: string,
): void {
  const [, y, mo, d, time] = /(\d+)-(\d+)-(\d+) T([\d:]+)Z/.exec(clockStr(t, true, clock)) ?? [];
  txt(ctx, `CAM 02  ${tag}`, W - 34, 46, 18, '#ffffff', 'right', MONO, '700');
  txt(ctx, `${mo}/${d}/${y}  ${time}`, W - 34, 70, 16, '#e0e0e0', 'right', MONO);
  txt(ctx, 'SECURITY · NO AUDIO', W - 34, 92, 13, '#d0d0d0', 'right', MONO);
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

/**
 * The bodycam is dark mid-call: nothing to see, only the voices. Either the officer switched it off, or
 * the call skips ahead and `later` says to when and where ("10:02 AM, Quarry Road").
 */
export function drawCameraOff(ctx: CanvasRenderingContext2D, later?: string): void {
  ctx.fillStyle = '#050505';
  ctx.fillRect(0, 0, W, H);
  if (later) {
    const [time, ...where] = later.split(', ');
    txt(ctx, time!, W / 2, H / 2 - 4, 54, '#ffffff', 'center');
    txt(ctx, where.join(', '), W / 2, H / 2 + 34, 24, 'rgba(255,255,255,0.7)', 'center');
    return;
  }
  txt(ctx, 'NO VIDEO', W / 2, H / 2 - 8, 26, 'rgba(255,255,255,0.55)', 'center');
  txt(ctx, 'Camera switched off by the officer', W / 2, H / 2 + 20, 15, 'rgba(255,255,255,0.35)', 'center');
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
  'SGT. DOZER': '#ffd34d',
};
/** Bystanders and anyone else named in a caption. */
const OTHER_COLOR = '#c9ecc0';

/** Caption label for a speaker: DRIVER, a bystander's name, YOU or DISPATCH. */
export function speakerName(who: string, civName?: string, suspect = 'Driver'): string {
  if (who === 'civilian') return (civName ?? 'BYSTANDER').toUpperCase();
  if (who === 'medic') return 'MEDIC';
  if (who === 'driver') return suspect.toUpperCase();
  if (who === 'dispatch') return 'DISPATCH';
  return 'YOU';
}

/** The widest the controls list gets: big text stops growing just short of the crosshair. */
export const HELP_W = 600;

/** Where the radio strip was drawn last (null: no strip up), so what shares the top of the screen can move clear. */
let strip: { left: number; right: number; bottom: number } | null = null;
export const radioStrip = () => strip;

/**
 * The line that says how to use an open wheel: under it, or above it when tall captions reach that
 * far up and the radio leaves room there. With neither free it stays away, rather than print over words.
 */
export function wheelTip(ctx: CanvasRenderingContext2D, text: string, radius: number, capTop: number): void {
  const under = H / 2 + radius + 14 + fs(16);
  const over = H / 2 - radius - 16;
  if (under + 6 < capTop) txt(ctx, text, W / 2, under, 16, '#e8e8e8', 'center');
  else if (!strip || strip.bottom + fs(16) < over) txt(ctx, text, W / 2, over, 16, '#e8e8e8', 'center');
}

/** At most this many people's lines show at once (the newest); older ones have been read. */
const MAX_CAPTIONS = 3;

/**
 * Subtitles along the bottom, like a film: the newest few lines on one soft dark panel, the
 * speaker's name in their colour and the words in white, older lines dimmed. Returns the top of
 * the panel so other HUD parts can sit above it.
 */
export function drawCaptions(
  ctx: CanvasRenderingContext2D,
  list: readonly Caption[],
  now: number,
  bottom = H - 40,
  px = 22,
  /** Dispatch lines go to a radio strip at the top of the screen (live play) instead of the bottom. */
  radioTop = false,
  /** The key that skips the radio line, shown on its strip (live play only). */
  skipKey?: string,
): number {
  const live = list.filter((c) => c.until > now);
  // The radio has its own strip at the top, so the bottom stays for the people in front of you.
  strip = null;
  if (radioTop) drawRadio(ctx, live.filter((c) => c.who === 'DISPATCH').slice(-1), px, skipKey);
  const active = (radioTop ? live.filter((c) => c.who !== 'DISPATCH') : live).slice(-MAX_CAPTIONS);
  if (!active.length) return bottom;
  const gap = Math.round(px * 0.38);
  const lineH = px + gap;
  const maxW = Math.min(820, W * 0.62);
  ctx.font = `600 ${px}px "Barlow",sans-serif`;
  // Each caption as wrapped rows; the name only on its first row.
  const rows: { name: string; text: string; color: string; alpha: number }[] = [];
  active.forEach((c, i) => {
    const name = `${c.who}: `;
    const timed = c.from !== undefined && c.spoken !== undefined;
    const text = timed ? captionShown(c.text, now - c.from!, c.spoken! - c.from!) : c.text;
    const lines = wrapLines(ctx, `${name}${text}`, maxW, px);
    // Bright while it is being said; what was said before stays a moment, dimmed.
    const alpha = timed ? (captionLive(c.spoken!, now) ? 1 : 0.6) : i === active.length - 1 ? 1 : 0.72;
    const color = CAPTION_COLOR[c.who] ?? OTHER_COLOR;
    lines.forEach((l, j) =>
      rows.push(
        j === 0 ? { name, text: l.slice(name.length), color, alpha } : { name: '', text: l, color, alpha },
      ),
    );
  });
  const widths = rows.map((r) => {
    ctx.font = `700 ${px}px "Barlow",sans-serif`;
    const nw = ctx.measureText(r.name).width;
    ctx.font = `500 ${px}px "Barlow",sans-serif`;
    return nw + ctx.measureText(r.text).width;
  });
  const panelW = Math.max(...widths) + px * 1.4;
  const top = bottom - rows.length * lineH - gap;
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath();
  ctx.roundRect(W / 2 - panelW / 2, top, panelW, bottom - top + gap, px * 0.4);
  ctx.fill();
  ctx.textAlign = 'left';
  rows.forEach((r, i) => {
    const y = top + gap + (i + 1) * lineH - gap * 1.2;
    let x = W / 2 - widths[i]! / 2;
    ctx.globalAlpha = r.alpha;
    if (r.name) {
      ctx.font = `700 ${px}px "Barlow",sans-serif`;
      ctx.fillStyle = r.color;
      ctx.fillText(r.name, x, y);
      x += ctx.measureText(r.name).width;
    }
    ctx.font = `500 ${px}px "Barlow",sans-serif`;
    ctx.fillStyle = '#f4f4f0';
    ctx.fillText(r.text, x, y);
  });
  ctx.globalAlpha = 1;
  return top;
}

/** The latest dispatch line, top centre, styled as shoulder-radio traffic. */
export function drawRadio(
  ctx: CanvasRenderingContext2D,
  list: readonly Caption[],
  px: number,
  skipKey?: string,
): void {
  const c = list[0];
  if (!c) return;
  const size = Math.round(px * 0.8);
  const lines = wrapLines(ctx, c.text, Math.min(620, W * 0.48), size);
  const lineH = size + Math.round(size * 0.4);
  ctx.font = `500 ${size}px "Barlow",sans-serif`;
  const wide = Math.max(...lines.map((l) => ctx.measureText(l).width + size * 1.6));
  // Never narrower than its own heading with the skip key beside it. Both have a smallest size of
  // their own, so measure them: the caption's size says nothing about how wide they come out.
  const heading = 'DISPATCH · RADIO';
  const skip = skipKey ? `${skipKey}  skip` : '';
  const headPx = Math.max(14, Math.round((size * 0.62) / textScale()));
  const skipPx = Math.max(16, Math.round((size * 0.62) / textScale()));
  ctx.font = `700 ${fs(headPx)}px ${MONO}`;
  const headW = ctx.measureText(heading).width;
  ctx.font = `600 ${fs(skipPx)}px ${MONO}`;
  const skipW = skip ? ctx.measureText(skip).width + 24 : 10;
  const w = Math.max(size * 17, wide, headW + 2 * skipW);
  const top = 26;
  const h = lines.length * lineH + size * 1.9;
  strip = { left: W / 2 - w / 2, right: W / 2 + w / 2, bottom: top + h };
  ctx.fillStyle = 'rgba(6,14,24,.6)';
  ctx.beginPath();
  ctx.roundRect(W / 2 - w / 2, top, w, h, 6);
  ctx.fill();
  ctx.fillStyle = CAPTION_COLOR.DISPATCH!;
  ctx.fillRect(W / 2 - w / 2, top, 3, h);
  txt(ctx, heading, W / 2, top + size * 1.15, headPx, CAPTION_COLOR.DISPATCH!, 'center', MONO, '700');
  if (skip)
    txt(
      ctx,
      skip,
      W / 2 + w / 2 - 10,
      top + size * 1.15,
      skipPx,
      'rgba(235,244,255,.9)',
      'right',
      MONO,
      '600',
    );
  ctx.font = `500 ${size}px "Barlow",sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#dceeff';
  lines.forEach((l, i) => ctx.fillText(l, W / 2, top + size * 1.3 + (i + 1) * lineH - size * 0.2));
}

export { DISPLAY, MONO };
