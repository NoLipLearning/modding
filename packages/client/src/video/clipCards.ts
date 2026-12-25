import { clockStr } from '@ci/director';
import { PAPER_MOTTO, type Headline } from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt, wrapLines } from '../hud/draw';
import { drawSeal, FACE_OBSCURED, SEAL_GOLD } from './overlay';

export type ClipCardInfo = {
  /** The call's name ("Traffic stop: expired plates"). */
  title: string;
  /** Place and time line from the briefing. */
  caption: string;
  clock?: string;
  /** Call time the clip starts at (for the camera timestamp). */
  at: number;
  faceBlur: boolean;
};
export type ClipEndInfo = {
  headline: Headline;
  grade: string;
  score: number;
  outcome: string;
  faceBlur: boolean;
};

/** Seconds the cards stay up. */
export const TITLE_S = 1.8;
export const END_S = 3;

const fade = (p: number, inS: number, outS: number, total: number) =>
  Math.max(0, Math.min(1, p / inS, (total - p) / outS));

/** Opening card: the call's name and the bodycam stamp. `p` is seconds into the card. */
export function drawClipTitle(ctx: CanvasRenderingContext2D, c: ClipCardInfo, p: number): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = fade(p, 0.25, 0.3, TITLE_S);
  drawSeal(ctx, W / 2, 200, 58);
  txt(ctx, 'PAID LEAVE PD', W / 2, 318, 40, '#f2f2f2', 'center', DISPLAY, '700');
  // The stamp: a red-bordered tag, slightly crooked, like a sticker on an evidence bag.
  ctx.save();
  ctx.translate(W / 2, 372);
  ctx.rotate(-0.03);
  ctx.strokeStyle = '#ff5a4f';
  ctx.lineWidth = 3;
  ctx.strokeRect(-150, -26, 300, 52);
  txt(ctx, '● BODYCAM FOOTAGE', 0, 8, 24, '#ff7a70', 'center', DISPLAY, '700');
  ctx.restore();
  const lines = wrapLines(ctx, c.title, W - 300, 38);
  lines
    .slice(0, 2)
    .forEach((l, i) => txt(ctx, l, W / 2, 462 + i * 44, 38, '#ffffff', 'center', DISPLAY, '700'));
  txt(
    ctx,
    c.caption,
    W / 2,
    462 + Math.min(2, lines.length) * 44 + 8,
    18,
    '#cfd3da',
    'center',
    '"Barlow",sans-serif',
    '500',
  );
  txt(ctx, clockStr(c.at, true, c.clock), W / 2, H - 70, 15, 'rgba(255,255,255,.55)', 'center', DISPLAY);
  if (c.faceBlur)
    txt(ctx, FACE_OBSCURED, W / 2, H - 100, 15, '#d8d8d8', 'center', '"Barlow",sans-serif', '500');
  ctx.restore();
}

/** Closing card: the headline, the grade and the game's name. */
export function drawClipEnd(ctx: CanvasRenderingContext2D, c: ClipEndInfo, p: number): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = fade(p, 0.3, 0.01, END_S);
  const x = 120;
  const w = W - 240;
  ctx.font = '700 36px Georgia,serif';
  const head = wrapLines(ctx, c.headline.headline, w - 60, 36);
  ctx.font = 'italic 22px Georgia,serif';
  const sub = wrapLines(ctx, c.headline.sub, w - 60, 22);
  const h = 96 + head.length * 44 + sub.length * 28;
  const y = 70;
  ctx.fillStyle = '#ece6d6';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1812';
  ctx.fillRect(x + 30, y + 52, w - 60, 2);
  ctx.textAlign = 'left';
  ctx.font = 'italic 700 26px Georgia,serif';
  ctx.fillText(c.headline.paper, x + 30, y + 40);
  ctx.textAlign = 'right';
  ctx.font = 'italic 15px Georgia,serif';
  ctx.fillStyle = '#5a5546';
  ctx.fillText(PAPER_MOTTO, x + w - 30, y + 40);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#1a1812';
  ctx.font = '700 36px Georgia,serif';
  head.forEach((l, i) => ctx.fillText(l, x + 30, y + 100 + i * 44));
  ctx.font = 'italic 22px Georgia,serif';
  ctx.fillStyle = '#3d3a30';
  sub.forEach((l, i) => ctx.fillText(l, x + 30, y + 104 + head.length * 44 + i * 28 - 12));
  // Grade and outcome.
  const gy = y + h + 150;
  const good = c.grade === 'S' || c.grade === 'A';
  const bad = c.grade === 'F' || c.grade === 'D';
  txt(
    ctx,
    c.grade,
    W / 2 - 150,
    gy,
    150,
    bad ? '#ff8a84' : good ? '#7fd69a' : '#f2f2f2',
    'center',
    DISPLAY,
    '700',
  );
  txt(ctx, c.outcome.toUpperCase(), W / 2 - 40, gy - 62, 28, '#f2f2f2', 'left', DISPLAY, '700');
  txt(ctx, `${c.score} / 100`, W / 2 - 40, gy - 24, 22, SEAL_GOLD, 'left', DISPLAY);
  drawSeal(ctx, 120, H - 70, 28);
  txt(ctx, 'PAID LEAVE PD', 170, H - 58, 34, '#f2f2f2', 'left', DISPLAY, '700');
  txt(ctx, 'A Paid Leave PD bodycam game', W - 60, H - 58, 16, 'rgba(255,255,255,.6)', 'right');
  if (c.faceBlur)
    txt(ctx, FACE_OBSCURED, W - 60, H - 36, 14, '#d8d8d8', 'right', '"Barlow",sans-serif', '500');
  ctx.restore();
}

/** The quick card before one of the shift's best moments: which one, the call's name and its grade. */
export type ReelCardInfo = {
  n: number;
  of: number;
  title: string;
  grade: string;
  label: string;
  /** On show as the shift ends: say how to skip it. */
  skip?: boolean;
};

export function drawReelCard(ctx: CanvasRenderingContext2D, c: ReelCardInfo, p: number, total: number): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = fade(p, 0.15, 0.15, total);
  txt(
    ctx,
    c.of > 1 ? `BEST MOMENTS · ${c.n} OF ${c.of}` : 'BEST MOMENT',
    W / 2,
    250,
    26,
    '#ff7a70',
    'center',
    DISPLAY,
    '700',
  );
  const lines = wrapLines(ctx, c.title, W - 300, 40);
  lines
    .slice(0, 2)
    .forEach((l, i) => txt(ctx, l, W / 2, 330 + i * 46, 40, '#ffffff', 'center', DISPLAY, '700'));
  const y = 330 + Math.min(2, lines.length) * 46 + 20;
  txt(ctx, `${c.label.toUpperCase()} · GRADE ${c.grade}`, W / 2, y, 20, SEAL_GOLD, 'center', DISPLAY);
  if (c.skip) txt(ctx, 'Space: skip to the report', W / 2, H - 60, 16, 'rgba(255,255,255,.6)', 'center');
  ctx.restore();
}

/** The reel's last card: the shift's awards (a crew) or its totals (solo). */
export type AwardsCardInfo = {
  /** "Night shift: 4 calls". */
  title: string;
  awards: { name: string; award: string; why: string }[];
  /** Shown instead of awards on a solo shift. */
  lines: string[];
  faceBlur: boolean;
};

export function drawAwardsCard(
  ctx: CanvasRenderingContext2D,
  c: AwardsCardInfo,
  p: number,
  total: number,
): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.globalAlpha = fade(p, 0.3, 0.01, total);
  drawSeal(ctx, W / 2, 110, 44);
  txt(
    ctx,
    c.awards.length ? 'END OF SHIFT AWARDS' : 'END OF SHIFT',
    W / 2,
    200,
    34,
    '#f2f2f2',
    'center',
    DISPLAY,
    '700',
  );
  txt(ctx, c.title, W / 2, 236, 18, 'rgba(255,255,255,.6)', 'center', '"Barlow",sans-serif', '500');
  let y = 300;
  for (const a of c.awards.slice(0, 4)) {
    txt(ctx, a.award.toUpperCase(), W / 2, y, 28, SEAL_GOLD, 'center', DISPLAY, '700');
    txt(ctx, `${a.name}: ${a.why}`, W / 2, y + 30, 18, '#e6e6e6', 'center', '"Barlow",sans-serif', '500');
    y += 82;
  }
  for (const l of c.lines.slice(0, 5)) {
    txt(ctx, l, W / 2, y, 24, '#e6e6e6', 'center', DISPLAY);
    y += 44;
  }
  drawSeal(ctx, 120, H - 70, 28);
  txt(ctx, 'PAID LEAVE PD', 170, H - 58, 34, '#f2f2f2', 'left', DISPLAY, '700');
  txt(ctx, 'A Paid Leave PD bodycam game', W - 60, H - 58, 16, 'rgba(255,255,255,.6)', 'right');
  if (c.faceBlur)
    txt(ctx, FACE_OBSCURED, W - 60, H - 36, 14, '#d8d8d8', 'right', '"Barlow",sans-serif', '500');
  ctx.restore();
}
