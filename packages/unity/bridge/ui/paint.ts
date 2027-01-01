/**
 * Paints what layout.ts laid out, with the same drawing orders the on-screen display uses, so Unity needs one painter for
 * both (Assets/Scripts/Hud/Painter.cs). The things a browser draws by itself (a slider, the arrow of a list, the ring
 * round what the keyboard is on) are drawn here to look like Chrome's.
 */
import { Book, Canvas, ORDERS } from '../page';
import { em, length, split, styleOf, type Style } from './css';
import { Art, Film, page, Still, type El } from './dom';
import {
  ARROW,
  even,
  font,
  pushed,
  times,
  ruler,
  scrolls,
  spoken,
  tall,
  turned,
  wide,
  type Box,
} from './layout';

type Host = {
  Wide(font: string, text: string): number;
  /** The font the newspaper is set in on this computer. */
  readonly Paper: string;
  /** One picture. `words` are new ones for the end of its list; `fresh`: the list starts over with them. */
  Picture(orders: Float64Array, words: string, fresh: boolean): void;
  /** What lies under it, on a sheet of its own with this number. It is only sent when it is another one. */
  Under(id: number, orders: Float64Array, words: string): void;
  /** A picture in the page, painted `size` times as large; no orders: it is gone. */
  Art(id: number, orders: Float64Array | null, words: string, size: number): void;
  /** Where the films are in the pictures with this number in them, as JSON: `[film, x, y, w, h, and the part you see]`. */
  Places?(id: number, places: string): void;
};
const host = () => (globalThis as unknown as { hosts?: { menu?: Host } }).hosts?.menu;
const sheet = new Canvas();
const book = (sheet.book = new Book());
const front = sheet.getContext('2d') as unknown as CanvasRenderingContext2D;
/** The board everything hangs on, with its wide soft shadows: most of the work, and it hardly ever changes. */
const board = new Canvas();
board.book = new Book();
const back = board.getContext('2d') as unknown as CanvasRenderingContext2D;
let ctx = front;
/** The boxes that are painted on the board: those with only one thing in them, from the page down. */
const under = new Set<Box>();

const widths = new Map<string, number>();
ruler.wide = (font, s) => {
  const key = `${font}\n${s}`;
  let w = widths.get(key);
  if (w === undefined) {
    if (widths.size > 5000) widths.clear();
    widths.set(key, (w = host()?.Wide(font, s) ?? s.length * 8));
  }
  return w;
};

/** Things in the style sheet that nobody here can paint. */
export const unpainted = new Set<string>();

// ---- Colours ----
/** What `filter` does to the colours of what is being painted now, the innermost first. */
type Tint = (r: number, g: number, b: number) => [number, number, number];
let tints: Tint[] = [];
/** null: it does nothing; undefined: nobody here can do it. */
function tint(filter: string | undefined): Tint | null | undefined {
  if (!filter || filter === 'none') return null;
  const [, name, n] = /^(brightness|saturate|grayscale)\(([\d.]+)\)$/.exec(filter) ?? [];
  if (!name) return undefined;
  if (name === 'brightness') return (r, g, b) => [r * +n!, g * +n!, b * +n!];
  const keep = name === 'saturate' ? +n! : 1 - +n!;
  return (r, g, b) => {
    const grey = 0.213 * r + 0.715 * g + 0.072 * b;
    return [r, g, b].map((v) => grey + (v - grey) * keep) as [number, number, number];
  };
}
const ink = (c: string | undefined): string => {
  if (!c || c === 'transparent') return 'rgba(0,0,0,0)';
  const n = numbers(c);
  if (!n) return c;
  let rgb: [number, number, number] = [n[0]!, n[1]!, n[2]!];
  for (const t of tints) rgb = t(...rgb);
  return `rgba(${rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))))},${n[3]})`;
};
function numbers(c: string): number[] | null {
  const hex = /^#([\da-f]{3,8})$/i.exec(c)?.[1];
  if (hex) {
    const two = hex.length < 6 ? [...hex].map((x) => x + x) : hex.match(/../g)!;
    const n = two.map((x) => parseInt(x, 16));
    return [n[0]!, n[1]!, n[2]!, (n[3] ?? 255) / 255];
  }
  const all = /^rgba?\(([^)]*)\)$/
    .exec(c)?.[1]
    ?.split(/[\s,/]+/)
    .map(Number);
  if (all) return [all[0]!, all[1]!, all[2]!, all[3] ?? 1];
  if (c === 'transparent') return [0, 0, 0, 0];
  if (c === 'white') return [255, 255, 255, 1];
  if (c === 'black') return [0, 0, 0, 1];
  return null;
}
const seen = (c: string | undefined) => !!c && (numbers(c)?.[3] ?? 1) > 0;

type Rect = [x: number, y: number, w: number, h: number];
/** How many dots of the screen one step of the page is: edges sit on whole dots, as they do in a browser. */
let dots = 1;
const snap = (v: number) => Math.round(v * dots) / dots;
const whole = ([x, y, w, h]: Rect): Rect => [snap(x), snap(y), snap(x + w) - snap(x), snap(y + h) - snap(y)];

/** Which corners of the box being painted are round, clockwise from the top left; null: all of them. */
let round: boolean[] | null = null;
function shape([x, y, w, h]: Rect, r: number): void {
  if (r > 0 && round) {
    const [a, b, c, d] = round.map((on) => (on ? Math.min(r, w / 2, h / 2) : 0)) as [
      number,
      number,
      number,
      number,
    ];
    ctx.moveTo(x + a, y);
    ctx.arcTo(x + w, y, x + w, y + h, b);
    ctx.arcTo(x + w, y + h, x, y + h, c);
    ctx.arcTo(x, y + h, x, y, d);
    ctx.arcTo(x, y, x + w, y, a);
    return ctx.closePath();
  }
  if (r > 0) ctx.roundRect(x, y, Math.max(0, w), Math.max(0, h), Math.min(r, w / 2, h / 2));
  else ctx.rect(x, y, w, h);
}
const radius = (b: Box): number => {
  const v = b.s['border-radius'];
  round = null;
  if (!v) return 0;
  const [a, bb = a, c = a, d = bb] = split(v, /\s/) as [string, string?, string?, string?];
  const all = [a, bb!, c!, d!].map((x) => length(x, em(b.s))(Math.min(b.w, b.h)));
  const most = Math.max(...all);
  if (all.some((x) => x !== most)) round = all.map((x) => x > 0);
  if (all.some((x) => x && x !== most)) unpainted.add(`border-radius: ${v}`);
  return most;
};

// ---- Backgrounds ----
type Stop = { c: string; at: number };
/** Colour stops, `line` long: those without a place are spread between the others. */
function stopsOf(parts: string[], line: number, letter: number): Stop[] {
  const out: { c: string; at: number | null }[] = [];
  for (const p of parts) {
    const [c, ...at] = split(p, /\s/);
    if (!at.length) out.push({ c: c!, at: null });
    for (const a of at) out.push({ c: c!, at: length(a, letter)(line) });
  }
  if (out[0]) out[0].at ??= 0;
  if (out.at(-1)) out.at(-1)!.at ??= line;
  for (let i = 1, last = 0; i < out.length; i++) {
    if (out[i]!.at === null) continue;
    for (let k = last + 1; k < i; k++)
      out[k]!.at = out[last]!.at! + ((out[i]!.at! - out[last]!.at!) * (k - last)) / (i - last);
    out[i]!.at = Math.max(out[i]!.at!, out[last]!.at!);
    last = i;
  }
  // To nothing means to nothing of the same colour; a canvas would go by way of black.
  return out.map((s, i) => {
    if (s.c !== 'transparent') return s as Stop;
    const near = numbers((out[i - 1] ?? out[i + 1])!.c) ?? [0, 0, 0];
    return { c: `rgba(${near.slice(0, 3)},0)`, at: s.at! };
  });
}
const SIDE: Record<string, number> = { top: 0, right: 90, bottom: 180, left: 270 };
function gradient(layer: string, b: Box, box: Rect, fill: () => void): void {
  const m = /^(repeating-)?(linear|radial)-gradient\(([^]*)\)$/.exec(layer);
  if (!m) return void unpainted.add(layer.slice(0, 40));
  const parts = split(m[3]!, /,/);
  const [x, y, w, h] = box;
  const letter = em(b.s);
  const put = (g: CanvasGradient, stops: Stop[], line: number) => {
    for (const s of stops) g.addColorStop(Math.max(0, Math.min(1, s.at / line)), ink(s.c));
    ctx.fillStyle = g;
  };
  if (m[2] === 'linear') {
    let turn = 180;
    const first = parts[0]!;
    if (/deg$/.test(first)) turn = parseFloat(parts.shift()!);
    else if (first.startsWith('to ')) turn = SIDE[parts.shift()!.slice(3)] ?? 180;
    const a = (turn * Math.PI) / 180;
    const [dx, dy] = [Math.sin(a), -Math.cos(a)];
    const line = Math.abs(w * dx) + Math.abs(h * dy);
    let stops = stopsOf(parts, line, letter);
    if (m[1]) {
      const [from, to] = [stops[0]!.at, stops.at(-1)!.at];
      const once = stops;
      stops = [];
      for (let n = Math.floor(-from / (to - from)); from + n * (to - from) < line; n++)
        for (const s of once) stops.push({ c: s.c, at: s.at + n * (to - from) });
      stops = stops.filter((s, i) => (stops[i + 1]?.at ?? 0) >= 0 && (stops[i - 1]?.at ?? 0) <= line);
    }
    const [cx, cy] = [x + w / 2, y + h / 2];
    put(
      ctx.createLinearGradient(
        cx - (dx * line) / 2,
        cy - (dy * line) / 2,
        cx + (dx * line) / 2,
        cy + (dy * line) / 2,
      ),
      stops,
      line,
    );
    return fill();
  }
  let [at, size] = [['50%', '50%'], ''];
  if (/^(circle|ellipse|[\d.]+(%|px)|at )/.test(parts[0]!)) {
    const [shape, where] = parts.shift()!.split(/\s*\bat\s+/);
    size = shape!.trim();
    if (where) at = split(where, /\s/);
  }
  const [cx, cy] = [x + length(at[0]!, letter)(w), y + length(at[1] ?? '50%', letter)(h)];
  let [rx, ry] = [Math.max(cx - x, x + w - cx), Math.max(cy - y, y + h - cy)];
  if (/^[\d.]/.test(size)) {
    const [p, q = p] = split(size, /\s/) as [string, string?];
    [rx, ry] = [length(p, letter)(w), length(q!, letter)(h)];
  } else if (size.startsWith('circle')) rx = ry = Math.hypot(rx, ry);
  else [rx, ry] = [rx * Math.SQRT2, ry * Math.SQRT2];
  ctx.save();
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  put(ctx.createRadialGradient(0, 0, 0, 0, 0, rx), stopsOf(parts, rx, letter), rx);
  ctx.fillRect(x - cx - w, ((y - cy - h) * rx) / ry, w * 3, (h * 3 * rx) / ry);
  ctx.restore();
}

function background(b: Box, box: Rect, r: number): void {
  if (seen(b.s['background-color'])) {
    ctx.beginPath();
    shape(box, r);
    ctx.fillStyle = ink(b.s['background-color']);
    ctx.fill();
  }
  const pictures = b.s['background-image'];
  if (!pictures || pictures === 'none') return;
  const [x, y, w, h] = box;
  const inside: Rect = [x + b.b[3]!, y + b.b[0]!, w - b.b[1]! - b.b[3]!, h - b.b[0]! - b.b[2]!];
  // The first in the list lies on top.
  for (const layer of split(pictures, /,/).reverse()) {
    ctx.beginPath();
    shape(box, r);
    gradient(layer, b, inside, () => ctx.fill());
  }
}
function shadows(b: Box, box: Rect, r: number, inner: boolean): void {
  const v = b.s['box-shadow'];
  if (!v || v === 'none') return;
  for (const one of split(v, /,/).reverse()) {
    const all = split(one, /\s/);
    if (all.includes('inset') !== inner) continue;
    const c = all.find((x) => /^(#|rgb|transparent|white|black)/.test(x)) ?? b.s.color!;
    const [dx = 0, dy = 0, blur = 0, spread = 0] = all
      .filter((x) => /^-?[\d.]/.test(x))
      .map((x) => length(x, em(b.s))(0));
    const [x, y, w, h] = inner
      ? ([box[0] + b.b[3]!, box[1] + b.b[0]!, box[2] - b.b[1]! - b.b[3]!, box[3] - b.b[0]! - b.b[2]!] as Rect)
      : box;
    const far = blur * 2 + Math.abs(dx) + Math.abs(dy) + Math.abs(spread) + 10;
    const around: Rect = [x - far, y - far, w + far * 2, h + far * 2];
    ctx.save();
    ctx.beginPath();
    // Only outside the box, or only inside it: a box that is a little see-through does not show its own shadow.
    if (!inner) ctx.rect(...around);
    shape([x, y, w, h], inner ? Math.max(0, r - b.b[0]!) : r);
    ctx.clip('evenodd');
    ctx.shadowColor = ink(c);
    // These do not follow the page's own scale, neither in a browser nor in the painter.
    ctx.shadowBlur = blur * scale;
    ctx.shadowOffsetX = dx * scale;
    ctx.shadowOffsetY = dy * scale;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    if (inner) {
      ctx.rect(...around);
      shape([x + spread, y + spread, w - spread * 2, h - spread * 2], Math.max(0, r - b.b[0]! - spread));
      ctx.fill('evenodd');
    } else {
      shape([x - spread, y - spread, w + spread * 2, h + spread * 2], r && r + spread);
      ctx.fill();
    }
    ctx.restore();
  }
}
const SIDES = ['top', 'right', 'bottom', 'left'];
/** A broken line along each side, with a piece at both ends, in Chrome's measures. */
function dashes(b: Box, [x, y, w, h]: Rect): void {
  const [t, e, d, l] = b.b as [number, number, number, number];
  const ways = [[x, y + t / 2, x + w, y + t / 2], [x + w - e / 2, y, x + w - e / 2, y + h], [x, y + h - d / 2, x + w, y + h - d / 2], [x + l / 2, y, x + l / 2, y + h]] as Rect[]; // prettier-ignore
  ways.forEach(([p, q, u, v], i) => {
    const wide = b.b[i]!;
    if (!wide) return;
    const long = Math.hypot(u - p, v - q);
    const dash = wide * (wide >= 3 ? 2 : 3);
    const least = Math.floor((long + dash) / (dash * 2));
    const [more, less] = [(long - least * dash) / (least - 1), (long - (least + 1) * dash) / least];
    ctx.setLineDash([dash, less <= 0 || Math.abs(more - dash) < Math.abs(less - dash) ? more : less]);
    ctx.lineWidth = wide;
    ctx.strokeStyle = ink(b.s[`border-${SIDES[i]}-color`]);
    ctx.beginPath();
    ctx.moveTo(p, q);
    ctx.lineTo(u, v);
    ctx.stroke();
  });
  ctx.setLineDash([]);
}
function border(b: Box, [x, y, w, h]: Rect, r: number): void {
  const [t, e, d, l] = b.b as [number, number, number, number];
  const there = SIDES.filter((_, i) => b.b[i]);
  if (!there.length) return;
  const inks = new Set(there.map((s) => b.s[`border-${s}-color`]!));
  const kinds = new Set(there.map((s) => b.s[`border-${s}-style`]));
  if (kinds.size === 1 && kinds.has('dashed')) return dashes(b, [x, y, w, h]);
  // Two thin lines need three dots; with less, a browser draws one as well.
  const single = (k = '') => k === 'solid' || (k === 'double' && Math.max(...b.b) < 3);
  if ([...kinds].some((k) => !single(k))) unpainted.add('a border that is not solid');
  if (inks.size === 1) {
    const [c] = inks;
    if (!seen(c)) return;
    ctx.beginPath();
    shape([x, y, w, h], r);
    if (w - l - e > 0 && h - t - d > 0)
      shape([x + l, y + t, w - l - e, h - t - d], Math.max(0, r - Math.min(...b.b)));
    ctx.fillStyle = ink(c);
    ctx.fill('evenodd');
    return;
  }
  const edges: Rect[] = [[x, y, w, t], [x + w - e, y, e, h], [x, y + h - d, w, d], [x, y, l, h]]; // prettier-ignore
  SIDES.forEach((s, i) => {
    if (!b.b[i]) return;
    ctx.fillStyle = ink(b.s[`border-${s}-color`]);
    ctx.fillRect(...edges[i]!);
  });
}

// ---- Pictures ----
/** What Unity was sent last, by number, and which of those are in this picture. */
const sent = new Map<number, string>();
const used = new Set<number>();
function hang(c: Canvas, [x, y, w, h]: Rect, size = 1): void {
  if (!c.orders.length) return;
  used.add(c.id);
  // Colours are the only words that a filter changes.
  const word = (w: string) => (tints.length && numbers(w) ? ink(w) : w);
  const is = `${size};${tints.length ? ink('#c84') : ''};${c.orders.join()}`;
  if (sent.get(c.id) !== is) {
    sent.set(c.id, is);
    hung++;
    // Drawn by somebody else, who hands it over (front/display.ts).
    if (c.give) c.give(c.id, size);
    else give(c, word, size);
  }
  (ctx.drawImage as (from: unknown, ...a: number[]) => void)(c, x, y, w, h);
}
function give(c: Canvas, word: (w: string) => string, size: number): void {
  // Its own words, by the numbers it knows them by; those of the 3D's signs in between are left empty.
  const words: string[] = [];
  for (const n of new Set(c.orders)) if (c.book.list[n] !== undefined) words[n] = word(c.book.list[n]!);
  host()!.Art(c.id, Float64Array.from(c.orders), Array.from(words, (s) => s ?? '').join('\u0001'), size);
}

/** Where the films are in this picture, in parts of the whole; what is cut off around them now; and that for Unity. */
let places: number[][] = [];
let cuts: Rect[] = [];
let placed = '[]';
let place = 1;
const sheetBy = { w: 1, h: 1 };
/** The page is left open here: the film is behind it. */
function open(e: Film, b: Box, [x, y, w, h]: Rect): void {
  if (!e.roll || !ctx.globalAlpha) return;
  let [l, t, r, d] = [x, y, x + w, y + h];
  for (const [cx, cy, cw, ch] of cuts)
    [l, t, r, d] = [Math.max(l, cx), Math.max(t, cy), Math.min(r, cx + cw), Math.min(d, cy + ch)];
  if (r <= l || d <= t) return;
  ctx.save();
  ctx.beginPath();
  shape([x, y, w, h], radius(b));
  ctx.clip();
  ctx.clearRect(x, y, w, h);
  ctx.restore();
  const part = (v: number, i: number) => Math.round((v / (i % 2 ? sheetBy.h : sheetBy.w)) * 1e6) / 1e6;
  places.push([e.roll, ...[x, y, w, h, l, t, r - l, d - t].map(part)]);
}

/** A picture from a file, as large as `object-fit` makes it. */
function still(e: Still, b: Box, [x, y, w, h]: Rect): void {
  if (!e.naturalWidth) return;
  const by = [w / e.naturalWidth, h / e.naturalHeight];
  const fit = b.s['object-fit'];
  const k = fit === 'cover' ? Math.max(...by) : fit === 'contain' ? Math.min(...by) : 0;
  const [pw, ph] = k ? [e.naturalWidth * k, e.naturalHeight * k] : [w, h];
  ctx.save();
  ctx.beginPath();
  shape([x, y, w, h], radius(b));
  ctx.clip();
  hang(e.canvas, [x + (w - pw) / 2, y + (h - ph) / 2, pw, ph]);
  ctx.restore();
}
/** The lines of an `svg`: only `path`, with the few letters the game writes in one. */
function lineArt(e: El, b: Box, [x, y, w, h]: Rect): void {
  const [vx = 0, vy = 0, vw = w, vh = h] = (e.getAttribute('viewBox') ?? '').split(/[\s,]+/).filter(Boolean).map(Number); // prettier-ignore
  const k = Math.min(w / vw, h / vh);
  ctx.save();
  ctx.translate(x + (w - vw * k) / 2 - vx * k, y + (h - vh * k) / 2 - vy * k);
  ctx.scale(k, k);
  for (const p of e.children) {
    const s = styleOf(p, b.s);
    if (p.tag !== 'path' || !s) {
      unpainted.add(`svg: ${p.tag}`);
      continue;
    }
    ctx.beginPath();
    for (const [, name, all] of (p.getAttribute('d') ?? '').matchAll(/([a-z])([^a-z]*)/gi)) {
      const n = (all!.match(/-?[\d.]+/g) ?? []).map(Number) as [
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      if (name === 'M') ctx.moveTo(n[0], n[1]);
      else if (name === 'L') ctx.lineTo(n[0], n[1]);
      else if (name === 'Q') ctx.quadraticCurveTo(n[0], n[1], n[2], n[3]);
      else if (name === 'C') ctx.bezierCurveTo(...n);
      else if (name === 'Z' || name === 'z') ctx.closePath();
      else unpainted.add(`svg path: ${name}`);
    }
    const shade = /^drop-shadow\((\S+) (\S+) (\S+) (.+)\)$/.exec(s.filter ?? '');
    ctx.save();
    if (shade) {
      const [dx, dy, blur] = shade.slice(1, 4).map((v) => length(v, em(s))(0)) as [number, number, number];
      ctx.shadowColor = ink(shade[4]);
      // Here a filter counts its blur twice as wide as a shadow of a box does.
      ctx.shadowBlur = blur * 2 * scale;
      ctx.shadowOffsetX = dx * scale;
      ctx.shadowOffsetY = dy * scale;
    }
    if (s.fill && s.fill !== 'none') {
      ctx.fillStyle = ink(s.fill);
      ctx.fill();
    }
    if (s.stroke && s.stroke !== 'none') {
      ctx.strokeStyle = ink(s.stroke);
      ctx.lineWidth = parseFloat(s['stroke-width'] ?? '1');
      ctx.lineCap = (s['stroke-linecap'] ?? 'butt') as CanvasLineCap;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

// ---- Words ----
function write(text: string, s: Style, x: number, y: number, c = s.color): void {
  const shade = s['text-shadow'];
  if (shade && shade !== 'none' && c === s.color) {
    ctx.save();
    const all = split(split(shade, /,/)[0]!, /\s/);
    const [dx = 0, dy = 0, blur = 0] = all.filter((v) => /^-?[\d.]/.test(v)).map((v) => length(v, em(s))(0));
    ctx.shadowColor = ink(all.find((v) => !/^-?[\d.]/.test(v)) ?? c);
    ctx.shadowBlur = blur * scale;
    ctx.shadowOffsetX = dx * scale;
    ctx.shadowOffsetY = dy * scale;
    letters(text, s, x, y, c);
    return ctx.restore();
  }
  letters(text, s, x, y, c);
}
const SLANT = Math.tan((14 * Math.PI) / 180);
function letters(text: string, s: Style, x: number, y: number, c: string | undefined): void {
  ctx.font = font(s);
  ctx.fillStyle = ink(c);
  const line = snap(y);
  if (pushed(s)) {
    // As far over as Chrome pushes a font that has no italics.
    ctx.save();
    ctx.transform(1, 0, -SLANT, 1, line * SLANT, 0);
    letters(text, { ...s, 'font-style': 'normal' }, x, y, c);
    return ctx.restore();
  }
  const gap = s['letter-spacing'] === 'normal' ? 0 : parseFloat(s['letter-spacing']!);
  if (even(text, s)) {
    // Digits that are all as wide as each other, each in the middle of its place.
    for (const [t] of text.matchAll(/\d|\D+/g)) {
      const room = wide(t, s);
      ctx.fillText(t, x + (room - ruler.wide(font(s), t)) / 2, line);
      x += room;
    }
  } else if (!gap) ctx.fillText(text, x, line);
  else {
    // One at a time, each where it would stand in the whole word.
    const all = [...text];
    let before = '';
    all.forEach((c, i) => {
      before += c;
      if (c !== ' ')
        ctx.fillText(c, x + ruler.wide(font(s), before) - ruler.wide(font(s), c) + gap * i, line);
    });
  }
  if (s['text-decoration']?.includes('underline')) {
    ctx.fillStyle = ink(c);
    ctx.fillRect(
      snap(x),
      line + Math.max(1, Math.round(em(s) * 0.1)),
      snap(wide(text, s)),
      Math.max(1, Math.round(em(s) / 18)),
    );
  }
}

// ---- What a browser draws by itself ----
/** Where the typing goes on, in the field that has the keyboard: letters from the start. */
export const caret = { at: 0, shown: true };
function input(b: Box, [x, y, w, h]: Rect): void {
  const e = b.el!;
  const { up, down } = tall(b.s);
  const inner: Rect = [
    x + b.b[3]! + b.p[3]!,
    y + b.b[0]! + b.p[0]!,
    w - b.b[1]! - b.b[3]! - b.p[1]! - b.p[3]!,
    h - b.b[0]! - b.b[2]! - b.p[0]! - b.p[2]!,
  ];
  const line = inner[1] + (inner[3] - up - down) / 2 + up;
  const typed = spoken(e.value, b.s);
  const s = typed ? b.s : { ...b.s, color: styleOf(e, b.s, 'placeholder')?.color ?? '#757575' };
  const text = typed || spoken(e.placeholder, b.s);
  const full = wide(text, b.s);
  const mid = b.s['text-align'] === 'center';
  let from = inner[0] + (mid ? Math.max(0, (inner[2] - full) / 2) : 0);
  const has = page.focus === e;
  const at = has ? wide(typed.slice(0, caret.at), b.s) : 0;
  // A long name slides along under the place where you type.
  if (has && at > inner[2]) from -= at - inner[2] + 1;
  ctx.save();
  ctx.beginPath();
  ctx.rect(inner[0], y, inner[2] + 1, h);
  ctx.clip();
  write(text, s, from, line);
  if (has && caret.shown) {
    const x = typed || !mid ? from + at : inner[0] + inner[2] / 2;
    ctx.fillStyle = ink(b.s.color);
    ctx.fillRect(snap(x), snap(line - up), Math.max(1 / dots, 1), up + down);
  }
  ctx.restore();
}
function list(b: Box, [x, y, w, h]: Rect): void {
  const { up, down } = tall(b.s);
  const o = b.el!.options.find((o) => o.value === b.el!.value);
  const left = x + b.b[3]! + b.p[3]! + 4;
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, y, w - (left - x) - 20, h);
  ctx.clip();
  write(o?.textContent ?? '', b.s, left, y + (h - up - down) / 2 + up);
  ctx.restore();
  // The arrow.
  const [cx, cy] = [x + w - b.b[1]! - 9, y + h / 2];
  ctx.strokeStyle = ink(b.s.color);
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 4, cy - 2);
  ctx.lineTo(cx, cy + 2);
  ctx.lineTo(cx + 4, cy - 2);
  ctx.stroke();
}
export const THUMB = 16;
function slider(b: Box, [left, y, wide, h]: Rect): void {
  const [x, w] = [left + 1, wide - 2];
  const e = b.el!;
  const [min, max] = [Number(e.min || 0), Number(e.max || 100)];
  const part = Math.max(0, Math.min(1, (Number(e.value) - min) / (max - min || 1)));
  const at = x + THUMB / 2 + part * (w - THUMB);
  const mid = y + h / 2;
  const c = e.disabled ? '#5b5b5b' : (b.s['accent-color'] ?? '#99c8ff');
  const bar = (from: number, to: number, c: string) => {
    ctx.beginPath();
    shape([from, mid - 4, to - from, 8], 4);
    ctx.fillStyle = ink(c);
    ctx.fill();
  };
  bar(x, x + w, '#3b3b3b');
  ctx.beginPath();
  shape([x + 0.5, mid - 3.5, w - 1, 7], 3.5);
  ctx.strokeStyle = '#858585';
  ctx.lineWidth = 1;
  ctx.stroke();
  bar(x, at, c);
  ctx.beginPath();
  ctx.arc(at, mid, THUMB / 2, 0, Math.PI * 2);
  ctx.fillStyle = ink(c);
  ctx.fill();
}
/** A box to tick, or one of the round ones. */
function tick(b: Box, [x, y, w, h]: Rect): void {
  if (b.s.appearance === 'none') return;
  const e = b.el!;
  const round = e.type === 'radio';
  const c = e.disabled ? '#5b5b5b' : (b.s['accent-color'] ?? '#99c8ff');
  const r = round ? w / 2 : 2.5;
  ctx.beginPath();
  shape([x, y, w, h], r);
  ctx.fillStyle = ink(e.checked && !round ? c : '#3b3b3b');
  ctx.fill();
  if (!e.checked || round) {
    ctx.beginPath();
    shape([x + 0.5, y + 0.5, w - 1, h - 1], r - 0.5);
    ctx.lineWidth = 1;
    ctx.strokeStyle = ink(e.checked ? c : '#858585');
    ctx.stroke();
  }
  if (!e.checked) return;
  ctx.beginPath();
  if (round) {
    ctx.arc(x + w / 2, y + h / 2, w * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = ink(c);
    return ctx.fill();
  }
  ctx.moveTo(x + w * 0.22, y + h * 0.52);
  ctx.lineTo(x + w * 0.42, y + h * 0.72);
  ctx.lineTo(x + w * 0.79, y + h * 0.27);
  ctx.lineWidth = w * 0.15;
  ctx.strokeStyle = '#3b3b3b';
  ctx.stroke();
}
/** A field with more than one line. */
function area(b: Box, [x, y, w, h]: Rect): void {
  const e = b.el!;
  const { up, down } = tall(b.s);
  const lh = b.s['line-height'] === 'normal' ? up + down : Number(b.s['line-height']) * em(b.s) || up + down;
  const room = w - b.b[1]! - b.b[3]! - b.p[1]! - b.p[3]!;
  const left = x + b.b[3]! + b.p[3]!;
  const has = page.focus === e;
  const s = e.value ? b.s : { ...b.s, color: styleOf(e, b.s, 'placeholder')?.color ?? '#757575' };
  // Each line with where it starts in the whole text.
  const lines: [string, number][] = [];
  let from = 0;
  for (const para of (e.value || e.placeholder).split('\n')) {
    let now = '';
    let start = from;
    for (const word of para.match(/\S+\s*|\s+/g) ?? ['']) {
      if (now && wide((now + word).trimEnd(), b.s) > room) {
        lines.push([now, start]);
        start += now.length;
        now = '';
      }
      now += word;
    }
    lines.push([now, start]);
    from += para.length + 1;
  }
  const on = has ? lines.filter(([, at]) => at <= caret.at).length - 1 : 0;
  const high = h - b.b[0]! - b.b[2]! - b.p[0]! - b.p[2]!;
  const over = Math.max(0, (on + 1) * lh - high);
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y + b.b[0]!, w, h - b.b[0]! - b.b[2]!);
  ctx.clip();
  lines.forEach(([text, at], i) => {
    const line = y + b.b[0]! + b.p[0]! + i * lh + (lh - up - down) / 2 + up - over;
    write(text, s, left, line);
    if (!has || i !== on || !caret.shown) return;
    ctx.fillStyle = ink(b.s.color);
    const typed = e.value ? wide(text.slice(0, caret.at - at), b.s) : 0;
    ctx.fillRect(snap(left + typed), snap(line - up), Math.max(1 / dots, 1), up + down);
  });
  ctx.restore();
}
/** The number before a line of a list, or the little arrow of something that folds open. */
function marker(b: Box): void {
  const kind = b.s['list-style-type'];
  const line = b.y + (b.first ?? b.base ?? tall(b.s).up);
  if (kind === 'decimal') {
    const all = b.up?.el?.children.filter((e) => e.tag === 'li') ?? [];
    const text = `${all.indexOf(b.el!) + 1}. `;
    const s = { ...b.s, 'font-variant-numeric': 'tabular-nums' };
    write(text, s, b.x - wide(text, s), line);
  }
  if (kind === 'disc') {
    // As big, and as far from the words, as Chrome makes it.
    const up = Math.round(tall(b.s).up);
    const [far, size] = [Math.floor((up * 2) / 3), Math.floor((Math.floor((up * 2) / 3) + 1) / 2)];
    ctx.beginPath();
    ctx.arc(
      b.x - far - 8 + size / 2,
      line - up + Math.floor((3 * (up - far)) / 2) + size / 2,
      size / 2,
      0,
      Math.PI * 2,
    );
    ctx.fillStyle = ink(b.s.color);
    ctx.fill();
  }
}
/** The arrow of `summary`. It stands in the line, so layout.ts leaves this much room for it. */
function arrow(b: Box): void {
  const size = em(b.s) * 0.66;
  const [first] = b.runs;
  if (!first) return;
  const x = first.x - em(b.s) * ARROW;
  const y = first.y - tall(b.s).up / 2 - size / 2 + 3;
  ctx.fillStyle = ink(b.s.color);
  ctx.beginPath();
  if (b.s['list-style-type'] === 'disclosure-open') {
    ctx.moveTo(x, y + size * 0.07);
    ctx.lineTo(x + size, y + size * 0.07);
    ctx.lineTo(x + size / 2, y + size * 0.93);
  } else {
    ctx.moveTo(x + size * 0.07, y);
    ctx.lineTo(x + size * 0.93, y + size / 2);
    ctx.lineTo(x + size * 0.07, y + size);
  }
  ctx.closePath();
  ctx.fill();
}

// ---- One box, and everything in it ----
const TICKS: Record<string, (b: Box, box: Rect) => void> = {
  range: slider,
  checkbox: tick,
  radio: tick,
  file: () => {},
};
const FIELDS = ['input', 'select', 'textarea', 'canvas', 'video', 'img', 'svg'];
export const lifted = (b: Box) =>
  (b.s.position && b.s.position !== 'static') || (b.s.transform && b.s.transform !== 'none');
/** The lowest `z-index` first; the same ones in the order of the page. */
const layer = (b: Box) => Number(b.s['z-index']) || 0;
export const byLayer = (all: Box[]): Box[] => all.sort((a, b) => layer(a) - layer(b));
let scale = 1;
function dress(b: Box, rect: Rect): void {
  if (ctx === front && under.has(b)) return;
  const box = whole(rect);
  const r = radius(b);
  shadows(b, box, r, false);
  background(b, box, r);
  shadows(b, box, r, true);
  border(b, box, r);
}
function paint(b: Box): void {
  if (b.text !== undefined || b.s.visibility === 'hidden') return;
  const { opacity, filter } = b.s;
  const was = [ctx.globalAlpha, tints] as const;
  const moved = turned(b);
  if (moved) {
    ctx.save();
    ctx.transform(...moved);
  }
  if (opacity) ctx.globalAlpha = was[0] * Number(opacity);
  const own = tint(filter);
  if (own) tints = [own, ...tints];
  else if (own === undefined) unpainted.add(`filter: ${filter}`);
  // What lies behind a menu is the game, not the page.
  const behind = b.el?.tag === 'html' || b.el?.tag === 'body';
  if (b.marks.length) for (const m of b.marks) dress(b, [m.x, m.y, m.w, m.h]);
  else if (!behind && (b.s.display !== 'inline' || FIELDS.includes(b.el?.tag ?? '')))
    dress(b, [b.x, b.y, b.w, b.h]);
  const box = whole([b.x, b.y, b.w, b.h]);
  if (b.el instanceof Film) open(b.el, b, box);
  else if (b.el instanceof Art) hang(b.el.canvas, box);
  else if (b.el instanceof Still) still(b.el, b, box);
  else if (b.el?.tag === 'svg') lineArt(b.el, b, box);
  else if (b.el?.tag === 'textarea') area(b, box);
  else if (b.el?.tag === 'input') (TICKS[b.el.type] ?? input)(b, box);
  else if (b.el?.tag === 'select') list(b, box);
  else if (b.el?.tag === 'summary') arrow(b);
  else if (b.el?.tag === 'li' && b.s.display === 'list-item') marker(b);
  const cut = (b.s.overflow ?? 'visible') !== 'visible';
  if (cut) {
    ctx.save();
    ctx.beginPath();
    shape(
      [box[0] + b.b[3]!, box[1] + b.b[0]!, box[2] - b.b[1]! - b.b[3]!, box[3] - b.b[0]! - b.b[2]!],
      Math.max(0, radius(b) - b.b[0]!),
    );
    ctx.clip();
    cuts.push(box);
  }
  const kids = b.kids.filter((k) => k.text === undefined);
  // First what lies in the page, then the words, and on top what was lifted out of it.
  for (const k of kids) if (!lifted(k)) paint(k);
  const alpha = ctx.globalAlpha;
  for (const r of b.runs) {
    // An element in the line may be fainter than the line.
    let faint = 1;
    for (let u: Box | null = r.box; u && u !== b; u = u.up) faint *= Number(u.s.opacity ?? 1);
    if (faint !== 1) ctx.globalAlpha = alpha * faint;
    write(r.text, r.s, r.x, r.y);
    if (faint !== 1) ctx.globalAlpha = alpha;
  }
  for (const k of byLayer(kids.filter(lifted))) paint(k);
  if (cut) {
    cuts.pop();
    ctx.restore();
    if (scrolls(b)) bar(b, box);
  }
  if (page.ring && page.focus === b.el && b.el) ring(b, box);
  if (moved) ctx.restore();
  ctx.globalAlpha = was[0];
  tints = was[1];
}
/** A thin bar at the side of something that is longer than it can show. */
function bar(b: Box, [x, y, w, h]: Rect): void {
  const all = b.inside + b.p[0]! + b.p[2]!;
  const room = h - b.b[0]! - b.b[2]!;
  if (all <= room + 1) return;
  const long = Math.max(30, (room * room) / all);
  const at = ((b.el?.scrollTop ?? 0) / (all - room)) * (room - long);
  ctx.beginPath();
  shape([x + w - b.b[1]! - 10, y + b.b[0]! + at + 2, 7, long - 4], 3.5);
  ctx.fillStyle = 'rgba(233,235,240,0.35)';
  ctx.fill();
}
function ring(b: Box, [x, y, w, h]: Rect): void {
  const own = b.s['outline-style'];
  if (own === 'none') return;
  const wide = own ? parseFloat(b.s['outline-width']!) : 2;
  const off = own ? length(b.s['outline-offset'] ?? '0', em(b.s))(0) : 0;
  ctx.beginPath();
  const o = off + wide / 2;
  shape([x - o, y - o, w + o * 2, h + o * 2], radius(b) + o);
  ctx.strokeStyle = ink(own ? b.s['outline-color'] : '#fff');
  ctx.lineWidth = wide;
  ctx.stroke();
}

let told = 0;
let asked = false;
let fresh = true;
let boardWas = '';
let boards = 0;
let hung = 0;
function start(on: Canvas, w: number, h: number, zoom: number): void {
  if (on.width !== w || on.height !== h) {
    on.width = w;
    on.height = h;
  }
  ctx = on === board ? back : front;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.scale(zoom, zoom);
}
/**
 * One picture of `top`, on a page of `w` by `h`; null: an empty one. `zoom`: the size of the menus; `sharp`: dots of the
 * screen for each step of the page. `below`: the on-screen display, when it is seen behind the page.
 */
export function draw(
  top: Box | null,
  w: number,
  h: number,
  zoom: number,
  sharp: number,
  below?: Canvas,
): void {
  const to = host();
  if (!to) return;
  if (!asked && (asked = true) && to.Paper !== 'Georgia') times();
  scale = zoom;
  dots = zoom * sharp;
  under.clear();
  for (let b = top; b && !(b.s.transform || b.s.opacity || b.s.filter);) {
    under.add(b);
    const kids: Box[] = b.kids.filter((k) => k.text === undefined && !k.el?.classList.contains('pickList'));
    b = kids.length === 1 ? kids[0]! : null;
  }
  board.book.empty();
  start(board, w, h, zoom);
  for (const b of under) if (b.el?.tag !== 'html' && b.el?.tag !== 'body') dress(b, [b.x, b.y, b.w, b.h]);
  ctx.restore();
  const is = `${sharp};${board.orders.join()};${board.book.list.join()}`;
  if (is !== boardWas) {
    boardWas = is;
    boards++;
    to.Under(board.id, Float64Array.from(board.orders), board.book.list.join('\u0001'));
  }

  if (book.list.length > 4000) {
    book.empty();
    told = 0;
    fresh = true;
  }
  start(sheet, w, h, zoom);
  // Says nothing to the painter, but makes this picture another one when only the board has changed.
  ctx.lineDashOffset = boards;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (below) {
    const fit = Math.min(w / below.width, h / below.height);
    const [bw, bh] = [below.width * fit, below.height * fit];
    hang(below, [(w - bw) / 2, (h - bh) / 2, bw, bh], fit * sharp);
  }
  if (top)
    (ctx.drawImage as (from: unknown, x: number, y: number, w: number, h: number) => void)(board, 0, 0, w, h);
  ctx.restore();
  [places, cuts] = [[], []];
  [sheetBy.w, sheetBy.h] = [w / zoom, h / zoom];
  if (top) paint(top);
  ctx.restore();
  // A page with the same orders is not painted again, and the pictures hung in it are not in its orders: this says so.
  ctx.lineDashOffset = hung;
  // The painter asks for a canvas with this number, which there is not: so Unity knows which places go with the picture.
  if (to.Places) {
    const is = JSON.stringify(places);
    if (is !== placed) to.Places(++place, (placed = is));
    sheet.orders.push(ORDERS.indexOf('drawImage'), 5, -place, 0, 0, 1, 1);
  }
  for (const id of [...sent.keys()])
    if (!used.has(id)) {
      sent.delete(id);
      to.Art(id, null, '', 1);
    }
  used.clear();
  to.Picture(Float64Array.from(sheet.orders), book.list.slice(told).join('\u0001'), fresh);
  told = book.list.length;
  fresh = false;
}
