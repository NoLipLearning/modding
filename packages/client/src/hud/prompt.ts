import { DISPLAY } from './draw';
import { fs } from './scale';

/**
 * The one look for a prompt a player must read to play: key caps and white text on a dark plate,
 * never grey on black and never under 16 px (at 100 percent text size).
 */
export type PromptItem = { key?: string; text: string };

/** "F  Open door   G  Peek   V  Kick" (the sim's hint format) as key and text pairs. */
export function parsePrompt(s: string): PromptItem[] {
  return s
    .split(/\s{3,}/)
    .filter(Boolean)
    .map((seg) => {
      const m = /^(\S{1,9}) {2}(.+)$/.exec(seg);
      return m ? { key: m[1]!, text: m[2]! } : { text: seg };
    });
}

export type PlateOpts = {
  /** Text size before the player's text scale (at least 16). */
  size?: number;
  align?: 'center' | 'left';
  /** 0-1: a slow glow on the plate's edge (the answer prompt). */
  pulse?: number;
  /** 0-1: a ring round the first key cap that runs down (time left to answer). */
  ring?: number;
  /** Text colour (white unless the prompt is a warning). */
  color?: string;
};

/** Draws the plate with `cx, cy` its centre (or left middle); returns its width. */
export function drawPrompt(
  ctx: CanvasRenderingContext2D,
  items: readonly PromptItem[],
  cx: number,
  cy: number,
  o: PlateOpts = {},
): number {
  if (!items.length) return 0;
  const size = fs(Math.max(16, o.size ?? 18));
  const pad = Math.round(size * 0.55);
  const gap = Math.round(size * 1.1);
  const capH = Math.round(size * 1.35);
  const keyFont = `700 ${Math.round(size * 0.85)}px ${DISPLAY}`;
  const textFont = `700 ${size}px ${DISPLAY}`;
  const parts = items.map((it) => {
    ctx.font = keyFont;
    const kw = it.key ? Math.max(capH, ctx.measureText(it.key).width + size * 0.7) : 0;
    ctx.font = textFont;
    const tw = ctx.measureText(it.text).width;
    return { ...it, kw, tw, w: kw + (it.key ? size * 0.45 : 0) + tw };
  });
  const width = parts.reduce((a, p) => a + p.w, 0) + gap * (parts.length - 1) + pad * 2;
  const height = capH + pad;
  const x0 = o.align === 'left' ? cx : cx - width / 2;
  const y0 = cy - height / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,.82)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, width, height, Math.round(size * 0.35));
  ctx.fill();
  if (o.pulse !== undefined) {
    ctx.strokeStyle = `rgba(255,211,77,${0.35 + 0.55 * o.pulse})`;
    ctx.lineWidth = 2 + 2 * o.pulse;
    ctx.stroke();
  }
  let x = x0 + pad;
  ctx.textBaseline = 'middle';
  parts.forEach((p, i) => {
    if (p.key) {
      const ky = cy - capH / 2;
      ctx.fillStyle = '#f2f2ee';
      ctx.beginPath();
      ctx.roundRect(x, ky, p.kw, capH, Math.round(size * 0.22));
      ctx.fill();
      ctx.font = keyFont;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#0b0d10';
      ctx.fillText(p.key, x + p.kw / 2, cy + 1);
      if (i === 0 && o.ring !== undefined) {
        const r = Math.max(p.kw, capH) / 2 + size * 0.35;
        ctx.strokeStyle = 'rgba(255,211,77,.95)';
        ctx.lineWidth = Math.max(2, size * 0.14);
        ctx.beginPath();
        ctx.arc(
          x + p.kw / 2,
          cy,
          r,
          -Math.PI / 2,
          -Math.PI / 2 + Math.max(0, Math.min(1, o.ring)) * Math.PI * 2,
        );
        ctx.stroke();
      }
      x += p.kw + size * 0.45;
    }
    ctx.font = textFont;
    ctx.textAlign = 'left';
    ctx.fillStyle = o.color ?? '#ffffff';
    ctx.fillText(p.text, x, cy + 1);
    x += p.tw + gap;
  });
  ctx.restore();
  return width;
}
