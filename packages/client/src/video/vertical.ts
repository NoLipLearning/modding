/**
 * The vertical (9:16) share clip for TikTok, Shorts and Reels. Cropping the bodycam to a phone shape
 * would cut off the timestamp, the captions and half the scene, so each frame is laid out the way
 * those apps expect: the whole 16:9 frame across the middle, a blurred, darkened copy of it filling
 * the rest, and a title above and the department line below. A pure drawing step on a 2D context.
 */

export type ClipFormat = 'landscape' | 'vertical';

/** The vertical canvas size for a source this tall: 1080x1920 from 1080p up, else 720x1280. */
export function verticalSize(srcHeight: number): { w: number; h: number } {
  return srcHeight >= 1080 ? { w: 1080, h: 1920 } : { w: 720, h: 1280 };
}

/** Where the 16:9 frame sits on the vertical canvas: full width, a little above the middle. */
export function frameRect(w: number, h: number, srcW: number, srcH: number) {
  const fh = Math.round((w * srcH) / srcW);
  const y = Math.round(h * 0.42 - fh / 2);
  return { x: 0, y, w, h: fh };
}

/** Word-wraps `text` into at most `maxLines` lines that fit `width` with the current font. */
export function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  width: number,
  maxLines: number,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(next).width <= width || !cur) cur = next;
    else {
      lines.push(cur);
      cur = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && cur) lines.push(cur);
  else if (cur && lines.length === maxLines) {
    const last = lines[maxLines - 1]!;
    lines[maxLines - 1] = last.length > 3 ? `${last.replace(/\W*\w*$/, '')}…` : last;
  }
  return lines;
}

/** Draws one vertical frame from the landscape `src` canvas. */
export function drawVertical(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource & { width: number; height: number },
  text: { title: string; footer: string },
): void {
  const { width: w, height: h } = ctx.canvas;
  ctx.save();
  ctx.fillStyle = '#05070a';
  ctx.fillRect(0, 0, w, h);
  // Background: the same frame scaled to cover, blurred and dimmed (plain dimming where filters are missing).
  const cover = Math.max(w / src.width, h / src.height);
  const cw = src.width * cover;
  const ch = src.height * cover;
  if ('filter' in ctx) ctx.filter = `blur(${Math.round(w / 40)}px) brightness(0.4)`;
  ctx.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch);
  ctx.filter = 'none';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.fillRect(0, 0, w, h);
  // The whole bodycam frame, edge to edge.
  const r = frameRect(w, h, src.width, src.height);
  ctx.drawImage(src, r.x, r.y, r.w, r.h);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.fillRect(0, r.y - 3, w, 3);
  ctx.fillRect(0, r.y + r.h, w, 3);
  // Title above, department line below.
  const pad = Math.round(w * 0.07);
  const big = Math.round(w * 0.075);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#f2a33a';
  ctx.font = `600 ${Math.round(w * 0.032)}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillText('PAID LEAVE PD · BODYCAM', w / 2, r.y - big * 3.2);
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${big}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const lines = wrapLines(ctx, text.title.toUpperCase(), w - pad * 2, 2);
  const top = r.y - big * 0.8 - (lines.length - 1) * big * 1.1;
  lines.forEach((line, i) => ctx.fillText(line, w / 2, top + i * big * 1.1));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = `500 ${Math.round(w * 0.036)}px system-ui, -apple-system, Segoe UI, Roboto, sans-serif`;
  const foot = wrapLines(ctx, text.footer, w - pad * 2, 3);
  const fy = r.y + r.h + big * 1.4;
  foot.forEach((line, i) => ctx.fillText(line, w / 2, fy + i * w * 0.05));
  ctx.restore();
}
