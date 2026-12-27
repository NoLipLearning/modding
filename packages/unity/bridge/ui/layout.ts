/**
 * Where everything on a menu goes, worked out the way a browser does: blocks under each other, lines of words, `flex` and
 * one-column `grid`. Only what the menus use; anything else in the style sheet is reported by the check (`unknown`).
 */
import { em, length, styleOf, type Style } from './css';
import { El, Words } from './dom';

/** How wide a line is, in Unity's fonts (paint.ts sets it). */
export const ruler = {
  wide: (_font: string, s: string): number => s.length * 8,
  /** Dots of the screen for each step of the page: a line is never less than one, and never a part of one. */
  dots: 1,
};
const thin = (w: number) => (w > 0 ? Math.max(1, Math.floor(w * ruler.dots + 1e-6)) / ruler.dots : 0);
export type Mark = { x: number; y: number; w: number; h: number };
/** A bit of a line: words, all in one style. `y` is the line they stand on. */
export type Run = { text: string; x: number; y: number; w: number; s: Style; box: Box };
export type Box = {
  el: El | null;
  s: Style;
  up: Box | null;
  kids: Box[];
  /** Words, if that is all it is. */
  text?: string;
  /** Border box: beside what it is in while working, and from the corner of the page once `settle` is done. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Top, right, bottom, left. A margin of null is `auto`. */
  m: (number | null)[];
  p: number[];
  b: number[];
  /** Margins above and below, once those of what is inside have run together with them. */
  over: number;
  under: number;
  /** The line its last words stand on, from its top. */
  base: number | null;
  runs: Run[];
  /** An inline element: the pieces of it, one a line. */
  marks: Mark[];
  /** How high its inside is, for scrolling. */
  inside: number;
};
/** Things in the style sheet that this file does not know how to do. */
export const unknown = new Set<string>();

const make = (el: El | null, s: Style, up: Box | null, text?: string): Box => ({
  el, s, up, kids: [], text, x: 0, y: 0, w: 0, h: 0, m: [0, 0, 0, 0], p: [0, 0, 0, 0], b: [0, 0, 0, 0],
  over: 0, under: 0, base: null, runs: [], marks: [], inside: 0,
}); // prettier-ignore

// ---- From elements to boxes ----
const SHOWN = ['block', 'inline', 'inline-block', 'flex', 'grid', 'list-item', 'none'];
const FIELDS = ['input', 'select'];
/** Something that is an item of a `flex` or `grid`, or stands apart, is always a box of its own. */
function whole(s: Style, up: Style | undefined): Style {
  s.display ??= 'inline';
  const alone =
    s.position === 'absolute' || s.position === 'fixed' || up?.display === 'flex' || up?.display === 'grid';
  if (alone && s.display.startsWith('inline')) s.display = 'block';
  return s;
}
export function grow(e: El, up: Box | null): Box | null {
  const s = styleOf(e, up?.s ?? null);
  if (!s || s.display === 'none') return null;
  if (!SHOWN.includes(whole(s, up?.s).display!)) unknown.add(`display: ${s.display}`);
  if (s['grid-template-columns'] && s['grid-template-columns'] !== '1fr')
    unknown.add('grid-template-columns');
  const b = make(e, s, up);
  const part = (name: string) => {
    const t = styleOf(e, s, name);
    if (!t?.content || t.content === 'none' || t.display === 'none') return;
    const p = make(null, whole(t, s), b);
    const words = /^['"](.*)['"]$/.exec(t.content)?.[1];
    if (words) p.kids.push(make(null, plain(t), p, words));
    b.kids.push(p);
  };
  if (FIELDS.includes(e.tag)) return b;
  part('before');
  for (const n of e.childNodes) {
    if (n instanceof Words) b.kids.push(make(null, plain(s), b, n.data));
    else {
      const k = grow(n, b);
      if (k) b.kids.push(k);
    }
  }
  part('after');
  if (s.display === 'flex' || s.display === 'grid') b.kids = wrapped(b);
  return b;
}
/** In a `flex` or `grid` every loose bit of text counts as if it were in an element of its own. */
function wrapped(b: Box): Box[] {
  const out: Box[] = [];
  let loose: Box | null = null;
  for (const k of b.kids) {
    if (k.text === undefined) {
      loose = null;
      out.push(k);
    } else if (loose || k.text.trim()) {
      if (!loose) out.push((loose = make(null, { ...plain(b.s), display: 'block' }, b)));
      loose.kids.push(k);
      k.up = loose;
    }
  }
  return out;
}
/** Words only have what is handed down to them. */
const NOT_HANDED = /^(display|position|width|height|(min|max)-|margin|padding|border|background|flex|transform|opacity|box-shadow|overflow|vertical-align|content|zoom|top|left|right|bottom|align|justify|row-gap|column-gap|filter|outline)/; // prettier-ignore
const plain = (s: Style): Style => Object.fromEntries(Object.entries(s).filter(([k]) => !NOT_HANDED.test(k)));

// ---- Measures ----
const METRICS: [RegExp, number, number, number][] = [
  [/^['"]?IBM Plex Mono/, 1.025, 0.275, 0.516],
  [/^/, 1, 0.2, 0.51],
];
/** Above and below the line, as a browser rounds them. */
export function tall(s: Style): { up: number; down: number; x: number } {
  const [, up, down, x] = METRICS.find(([r]) => r.test(s['font-family']!))!;
  const dot = (v: number) => Math.round(v * em(s) * ruler.dots) / ruler.dots;
  return { up: dot(up), down: dot(down), x: x * em(s) };
}
/** The same with the air a `line-height` puts around it. */
function strut(s: Style): { up: number; down: number } {
  const { up, down } = tall(s);
  const lh = s['line-height']!;
  if (lh === 'normal') return { up, down };
  const h = /^[\d.]+$/.test(lh) ? Number(lh) * em(s) : length(lh, em(s))(em(s));
  const over = up + Math.floor(((h - up - down) / 2) * ruler.dots) / ruler.dots;
  return { up: over, down: h - over };
}
export const font = (s: Style): string => `${s['font-weight']} ${em(s)}px ${s['font-family']}`;
const gapOf = (s: Style) => (s['letter-spacing'] === 'normal' ? 0 : parseFloat(s['letter-spacing']!));
/** Does it have digits that should all be as wide as each other? */
export const even = (text: string, s: Style): boolean =>
  s['font-variant-numeric'] === 'tabular-nums' && /\d/.test(text);
/** How wide such a digit is in Barlow, in letters. */
const DIGIT = 0.527;
export const wide = (text: string, s: Style): number => {
  if (!text) return 0;
  const gaps = gapOf(s) * [...text].length;
  if (!even(text, s)) return ruler.wide(font(s), text) + gaps;
  const digits = text.match(/\d/g)!.length;
  return (
    gaps + digits * DIGIT * em(s) + text.split(/\d/).reduce((n, t) => n + (t ? ruler.wide(font(s), t) : 0), 0)
  );
};
export const spoken = (text: string, s: Style): string =>
  s['text-transform'] === 'uppercase'
    ? text.toUpperCase()
    : s['text-transform'] === 'lowercase'
      ? text.toLowerCase()
      : text;

const SIDES = ['top', 'right', 'bottom', 'left'];
const px = (b: Box, name: string, whole: number) => length(b.s[name] ?? '0', em(b.s))(whole);
function edges(b: Box, whole: number): void {
  b.m = SIDES.map((x) => (b.s[`margin-${x}`] === 'auto' ? null : px(b, `margin-${x}`, whole)));
  b.p = SIDES.map((x) => px(b, `padding-${x}`, whole));
  b.b = SIDES.map((x) =>
    ['none', 'hidden', undefined].includes(b.s[`border-${x}-style`])
      ? 0
      : thin(px(b, `border-${x}-width`, 0)),
  );
}
const across = (b: Box) => b.p[1]! + b.p[3]! + b.b[1]! + b.b[3]!;
const upright = (b: Box) => b.p[0]! + b.p[2]! + b.b[0]! + b.b[2]!;
const sides = (b: Box) => (b.m[1] ?? 0) + (b.m[3] ?? 0);
const isSet = (v: string | undefined): v is string => !!v && v !== 'auto' && v !== 'none' && v !== 'normal';
/** A width or height from the style sheet, borders and all; null: it says nothing. */
function said(b: Box, name: 'width' | 'height', whole: number | null, pre = ''): number | null {
  const v = b.s[pre + name];
  if (!isSet(v) || (whole === null && v.includes('%'))) return null;
  const own = name === 'width' ? across(b) : upright(b);
  const n = length(v, em(b.s))(whole ?? 0);
  return b.s['box-sizing'] === 'border-box' ? Math.max(n, own) : n + own;
}
const clamp = (b: Box, name: 'width' | 'height', v: number, whole: number | null) =>
  Math.max(said(b, name, whole, 'min-') ?? 0, Math.min(v, said(b, name, whole, 'max-') ?? Infinity));

const away = (b: Box) => b.s.position === 'absolute' || b.s.position === 'fixed';
const inline = (b: Box) => b.text !== undefined || b.s.display!.startsWith('inline');
const isRow = (b: Box) => b.s.display === 'flex' && !b.s['flex-direction']?.startsWith('column');
const stacked = (b: Box) => b.s.display === 'grid' || (b.s.display === 'flex' && !isRow(b));
/** What has a size of its own: how wide a field is when nobody says. */
const RANGE = 129;
/** The arrow of a `summary` and the air behind it, in letters. */
export const ARROW = 1.06;
const field = (b: Box) => (b.el && FIELDS.includes(b.el.tag) ? b.el : null);

/** The items of a `flex` or `grid`. */
const items = (b: Box) => b.kids.filter((k) => !away(k));

/** The border box at its widest (`max`: nothing breaks) or narrowest. */
function wish(b: Box, max: boolean): number {
  edges(b, 0);
  const set = b.s.width?.includes('%') ? null : said(b, 'width', 0);
  if (set !== null) return clamp(b, 'width', set, 0);
  let w = 0;
  const f = field(b);
  if (f)
    w =
      f.type === 'range'
        ? RANGE
        : f.tag === 'select'
          ? Math.max(...f.options.map((o) => wide(o.textContent, b.s)), 0) + 20
          : 170;
  else if (isRow(b)) {
    const all = items(b).map((k) => wish(k, max) + sides(k));
    const gaps = Math.max(0, all.length - 1) * px(b, 'column-gap', 0);
    w = max || b.s['flex-wrap'] !== 'wrap' ? all.reduce((n, x) => n + x, gaps) : Math.max(0, ...all);
  } else if (stacked(b)) w = Math.max(0, ...items(b).map((k) => wish(k, max) + sides(k)));
  else {
    let run: Box[] = [];
    const flush = () => {
      if (run.length) w = Math.max(w, ...lines(pieces(run, max), max ? Infinity : 0, b).map((l) => l.w));
      run = [];
    };
    for (const k of b.kids) {
      if (away(k)) continue;
      if (inline(k)) run.push(k);
      else {
        flush();
        w = Math.max(w, wish(k, max) + sides(k));
      }
    }
    flush();
  }
  edges(b, 0);
  return clamp(b, 'width', w + across(b), 0);
}

// ---- Lines of words ----
type Piece = {
  w: number;
  box: Box;
  text?: string;
  space?: boolean;
  atom?: boolean;
  edge?: 1 | -1;
  glue: boolean;
  mark?: number;
};
/** Takes a run of inline boxes apart into words, spaces, whole boxes and the edges of elements. */
function pieces(run: Box[], max: boolean, whole?: number): Piece[] {
  const out: Piece[] = [];
  let space = true;
  const walk = (b: Box) => {
    const hold = b.s['white-space'] === 'nowrap' || b.s['white-space'] === 'pre';
    if (b.text !== undefined) {
      const text = spoken(b.text, b.s);
      for (const [t] of text.matchAll(/[ \t\r\n]+|[^ \t\r\n]+/g)) {
        if (!t.trim()) {
          if (!space) out.push({ w: wide(' ', b.s), box: b, text: ' ', space: true, glue: hold });
          space = true;
          continue;
        }
        space = false;
        // A line may also break after the dash in "4-letter".
        for (const [w] of hold ? [[t]] : t.matchAll(/.+?[a-z\d]-(?=[a-z])|.+/gi))
          out.push({ w: wide(w!, b.s), box: b, text: w, glue: hold });
      }
      return;
    }
    if (b.s.display === 'inline' && !field(b)) {
      edges(b, whole ?? 0);
      b.marks = [];
      out.push({ w: (b.m[3] ?? 0) + b.b[3]! + b.p[3]!, box: b, edge: 1, glue: true });
      b.kids.filter((k) => !away(k)).forEach(walk);
      out.push({ w: (b.m[1] ?? 0) + b.b[1]! + b.p[1]!, box: b, edge: -1, glue: true });
      return;
    }
    space = false;
    if (whole === undefined) out.push({ w: wish(b, max) + sides(b), box: b, atom: true, glue: hold });
    else {
      lay(b, whole, null, fit(b, whole));
      out.push({ w: b.w + sides(b), box: b, atom: true, glue: hold });
    }
  };
  run.forEach(walk);
  return out;
}
/** As wide as what is in it, but no wider than there is room. */
function fit(b: Box, whole: number): number {
  edges(b, whole);
  const set = said(b, 'width', whole);
  if (set !== null) return clamp(b, 'width', set, whole);
  const room = whole - sides(b);
  return clamp(b, 'width', Math.min(wish(b, true), Math.max(room, wish(b, false))), whole);
}
type Line = { w: number; all: Piece[] };
function lines(all: Piece[], room: number, _in: Box): Line[] {
  const out: Line[] = [];
  let now: Piece[] = [];
  let w = 0;
  const end = () => {
    // A space at the end of a line takes no room.
    let n = now.length - 1;
    while (n >= 0 && (now[n]!.space || now[n]!.edge)) {
      if (now[n]!.space) {
        w -= now[n]!.w;
        now.splice(n, 1);
      }
      n--;
    }
    if (now.length) out.push({ w, all: now });
    now = [];
    w = 0;
  };
  for (let i = 0; i < all.length;) {
    // What has to stay together: up to the next space, or the next piece a line may break before.
    let to = i + 1;
    const stuck = (p: Piece, q: Piece) =>
      p.edge === 1 ||
      q.edge === -1 ||
      (!p.space && !q.space && p.edge === -1 && !q.atom) ||
      (p.glue && q.glue && !p.edge && !q.edge) ||
      (!p.space && !p.atom && q.edge === 1) ||
      (!!p.text && !!q.text && !p.space && !q.space && p.box !== q.box);
    while (to < all.length && !all[to]!.space && stuck(all[to - 1]!, all[to]!)) to++;
    const part = all.slice(i, to);
    i = to;
    const more = part.reduce((n, p) => n + p.w, 0);
    if (part[0]!.space) {
      if (!now.some((p) => !p.edge)) continue;
    } else if (now.some((p) => !p.edge && !p.space) && w + more > room + 0.01) end();
    now.push(...part);
    w += more;
  }
  end();
  return out;
}
/** Puts a run of inline boxes in lines from `top` down. Says how high they are together. */
function write(b: Box, run: Box[], left: number, top: number, room: number): number {
  let y = top;
  const open: { box: Box; from: number }[] = [];
  for (const l of lines(pieces(run, true, room), room, b)) {
    let { up, down } = strut(b.s);
    const mid = tall(b.s).x / 2;
    for (const p of l.all) {
      if (p.atom) {
        const h = p.box.h + (p.box.m[0] ?? 0) + (p.box.m[2] ?? 0);
        const over =
          p.box.s['vertical-align'] === 'middle'
            ? h / 2 + mid
            : p.box.base === null
              ? h
              : p.box.base + (p.box.m[0] ?? 0);
        up = Math.max(up, over);
        down = Math.max(down, h - over);
        p.mark = over;
      } else {
        const t = strut(p.box.s);
        up = Math.max(up, t.up);
        down = Math.max(down, t.down);
      }
    }
    const line = y + up;
    const align = b.s['text-align'];
    let x =
      left +
      (align === 'center'
        ? Math.max(0, (room - l.w) / 2)
        : align === 'right' || align === 'end'
          ? room - l.w
          : 0);
    const mark = (o: { box: Box; from: number }, to: number) => {
      const t = tall(o.box.s);
      const { p, b: e } = o.box;
      const over = t.up + p[0]! + e[0]!;
      o.box.marks.push({ x: o.from, y: line - over, w: to - o.from, h: over + t.down + p[2]! + e[2]! });
    };
    for (const o of open) o.from = x;
    for (const p of l.all) {
      if (p.edge === 1) open.push({ box: p.box, from: x + (p.box.m[3] ?? 0) });
      if (p.edge === -1) {
        const i = open.findIndex((o) => o.box === p.box);
        if (i >= 0) mark(open.splice(i, 1)[0]!, x + p.w - (p.box.m[1] ?? 0));
      }
      if (p.atom) {
        p.box.x = x + (p.box.m[3] ?? 0);
        p.box.y = line - p.mark! + (p.box.m[0] ?? 0);
      }
      if (p.text) {
        const last = b.runs.at(-1);
        if (last && last.box === p.box && last.y === line) {
          last.text += p.text;
          last.w += p.w;
        } else b.runs.push({ text: p.text, x, y: line, w: p.w, s: p.box.s, box: p.box });
      }
      x += p.w;
    }
    for (const o of open) mark(o, x);
    y = line + down;
    b.base = line;
  }
  return y - top;
}

// ---- Boxes ----
/** Its own room for margins: those of what is inside do not run out of it. */
const walled = (b: Box) =>
  !b.up ||
  ['flex', 'grid', 'inline-block'].includes(b.s.display!) ||
  ['flex', 'grid'].includes(b.up.s.display!) ||
  away(b) ||
  (b.s.overflow ?? 'visible') !== 'visible';
const join = (a: number, b: number) => Math.max(a, b, 0) + Math.min(a, b, 0);

/** Lays out one box, with `whole` as the width of what it is in. `w` and `h`: somebody else decides them. */
export function lay(b: Box, whole: number, high: number | null, w?: number, h?: number): void {
  edges(b, whole);
  b.runs = [];
  b.base = null;
  b.w = w ?? clamp(b, 'width', said(b, 'width', whole) ?? whole - sides(b), whole);
  const left = b.b[3]! + b.p[3]!;
  const top = b.b[0]! + b.p[0]!;
  const cw = Math.max(0, b.w - across(b));
  const set = h ?? said(b, 'height', high);
  const ch = set === null ? null : Math.max(0, set - upright(b));
  [b.over, b.under] = [b.m[0] ?? 0, b.m[2] ?? 0];
  let inside: number;
  const f = field(b);
  if (f) {
    const t = tall(b.s);
    inside = f.type === 'range' ? 16 : t.up + t.down + (f.tag === 'select' ? 2 : 0);
    if (f.type !== 'range') b.base = top + t.up + (ch === null ? 0 : (ch - inside) / 2);
  } else if (isRow(b)) inside = row(b, cw, ch, left, top);
  else if (stacked(b)) inside = stack(b, cw, ch, left, top);
  else inside = flow(b, cw, ch, left, top);
  b.inside = inside;
  b.h = clamp(b, 'height', set ?? inside + upright(b), high);
  // What a button says stands in the middle of it.
  const spare = b.h - upright(b) - inside;
  if (b.el?.tag === 'button' && spare > 0) shift(b, spare / 2);
}
function shift(b: Box, dy: number): void {
  for (const k of b.kids) k.y += dy;
  const lift = (k: Box) => (k.marks.forEach((m) => (m.y += dy)), k.kids.forEach(lift));
  b.kids.filter(inline).forEach(lift);
  for (const r of b.runs) r.y += dy;
  if (b.base !== null) b.base += dy;
}
function flow(b: Box, cw: number, ch: number | null, left: number, top: number): number {
  let y = 0;
  let wait = 0;
  let fresh = true;
  const openTop = !walled(b) && !b.b[0] && !b.p[0];
  const openEnd = !walled(b) && !b.b[2] && !b.p[2] && ch === null;
  let run: Box[] = [];
  const flush = () => {
    const real = run.some((k) => k.text === undefined || k.text.trim());
    if (real) {
      y += wait;
      wait = 0;
      const arrow = b.el?.tag === 'summary' ? ARROW * em(b.s) : 0;
      const h = write(b, run, left + arrow, top + y, cw - arrow);
      if (h) fresh = false;
      y += h;
    }
    run = [];
  };
  for (const k of b.kids) {
    if (away(k)) continue;
    if (inline(k)) {
      run.push(k);
      continue;
    }
    flush();
    lay(k, cw, ch);
    if (fresh && openTop) {
      b.over = join(b.over, k.over);
      wait = 0;
    } else wait = join(wait, k.over);
    y += wait;
    const free = cw - k.w - sides(k);
    k.x = left + (k.m[3] ?? (k.m[1] === null ? Math.max(0, free / 2) : Math.max(0, free)));
    k.y = top + y;
    y += k.h;
    if (k.base !== null) b.base = k.y + k.base;
    if (k.h) fresh = false;
    wait = k.under;
  }
  flush();
  if (openEnd) b.under = join(b.under, wait);
  else y += wait;
  return y;
}
function stack(b: Box, cw: number, ch: number | null, left: number, top: number): number {
  const all = items(b);
  const gap = px(b, 'row-gap', 0);
  const across = b.s.display === 'grid' ? 'justify-items' : 'align-items';
  const highs = all.map((k) => {
    edges(k, cw);
    const loose =
      k.m[1] === null || k.m[3] === null || !['stretch', 'normal', undefined].includes(b.s[across]);
    lay(k, cw, null, loose ? fit(k, cw) : undefined);
    return k.h + k.over + k.under;
  });
  const used = highs.reduce((n, h) => n + h, 0) + gap * Math.max(0, all.length - 1);
  // The rows of a grid share what is left over.
  const more = ch !== null && b.s.display === 'grid' && all.length ? Math.max(0, ch - used) / all.length : 0;
  let y = top;
  all.forEach((k, i) => {
    const room = highs[i]! + more;
    const free = cw - k.w - sides(k);
    k.x = left + (k.m[3] ?? (k.m[1] === null ? Math.max(0, free / 2) : Math.max(0, free)));
    if (k.m[3] !== null && k.m[1] !== null && b.s[across] === 'center') k.x += free / 2;
    const spare = room - highs[i]!;
    const autos = (k.m[0] === null ? 1 : 0) + (k.m[2] === null ? 1 : 0);
    k.y =
      y +
      k.over +
      (autos
        ? k.m[0] === null
          ? spare / autos
          : 0
        : b.s['align-items'] === 'center' && b.s.display === 'grid'
          ? spare / 2
          : 0);
    if (k.base !== null) b.base ??= k.y + k.base;
    y += room + gap;
  });
  return Math.max(0, y - top - (all.length ? gap : 0));
}
function row(b: Box, cw: number, ch: number | null, left: number, top: number): number {
  const gap = px(b, 'column-gap', 0);
  type Item = { k: Box; base: number; w: number; min: number; grow: number; shrink: number };
  const all: Item[] = items(b).map((k) => {
    const narrow = wish(k, false);
    edges(k, cw);
    const v = k.s['flex-basis'];
    const own = said(k, 'width', cw);
    const base = isSet(v)
      ? length(v, em(k.s))(cw) + (k.s['box-sizing'] === 'border-box' ? 0 : across(k))
      : (own ?? wish(k, true));
    edges(k, cw);
    // Never narrower than its longest word, unless the style sheet says so.
    const min =
      isSet(k.s['min-width']) || k.s.overflow === 'hidden'
        ? (said(k, 'width', cw, 'min-') ?? across(k))
        : Math.min(own ?? Infinity, narrow);
    const w = Math.max(min, Math.min(Math.max(base, across(k)), said(k, 'width', cw, 'max-') ?? Infinity));
    return { k, base, w, min, grow: Number(k.s['flex-grow'] ?? 0), shrink: Number(k.s['flex-shrink'] ?? 1) };
  });
  const rows: Item[][] = [[]];
  let w = 0;
  for (const i of all) {
    const more = i.w + sides(i.k);
    if (b.s['flex-wrap'] === 'wrap' && rows.at(-1)!.length && w + gap + more > cw + 0.01) {
      rows.push([]);
      w = 0;
    }
    w += more + (rows.at(-1)!.length ? gap : 0);
    rows.at(-1)!.push(i);
  }
  let y = top;
  const between = px(b, 'row-gap', 0);
  for (const r of rows) {
    const gaps = gap * Math.max(0, r.length - 1);
    const room = cw - gaps - r.reduce((n, i) => n + sides(i.k), 0);
    const growing = r.reduce((n, i) => n + i.w, 0) < room;
    // Whoever hits the least it may be stays there, and the others share the rest.
    const loose = new Set(r.filter((i) => (growing ? i.grow : i.shrink) > 0));
    for (let n = 0; n <= r.length && loose.size; n++) {
      const free = room - r.reduce((n, i) => n + (loose.has(i) ? i.base : i.w), 0);
      const share = [...loose].reduce((n, i) => n + (growing ? i.grow : i.shrink * i.base), 0);
      let stuck = false;
      for (const i of [...loose]) {
        const want = i.base + (free * (growing ? i.grow : i.shrink * i.base)) / (share || 1);
        i.w = Math.max(want, i.min);
        if (want < i.min) {
          loose.delete(i);
          stuck = true;
        }
      }
      if (!stuck) break;
    }
    for (const i of r) lay(i.k, cw, ch, i.w);
    const tallest = Math.max(0, ...r.map((i) => i.k.h + (i.k.m[0] ?? 0) + (i.k.m[2] ?? 0)));
    const line = rows.length === 1 && ch !== null ? ch : tallest;
    const spare = Math.max(0, room - r.reduce((n, i) => n + i.w, 0));
    const how = b.s['justify-content'] ?? 'normal';
    let x = left + (how === 'center' ? spare / 2 : how.endsWith('end') ? spare : 0);
    const extra = how === 'space-between' && r.length > 1 ? spare / (r.length - 1) : 0;
    for (const { k, w } of r) {
      const [mt, mb] = [k.m[0] ?? 0, k.m[2] ?? 0];
      const al = isSet(k.s['align-self']) ? k.s['align-self'] : (b.s['align-items'] ?? 'normal');
      if (['normal', 'stretch'].includes(al) && !isSet(k.s.height) && k.h !== line - mt - mb)
        lay(k, cw, ch, w, line - mt - mb);
      k.x = x + (k.m[3] ?? 0);
      const free = line - k.h - mt - mb;
      k.y = y + mt + (al === 'center' ? free / 2 : al.endsWith('end') ? free : 0);
      if (k.base !== null) b.base ??= k.y + k.base;
      x += w + sides(k) + gap + extra;
    }
    y += line + between;
  }
  return all.length ? y - top - between : 0;
}

// ---- The whole page ----
/** From "beside what it is in" to "from the corner of the page", and scrolled. */
function settle(b: Box, x: number, y: number, later: Box[]): void {
  b.x += x;
  b.y += y;
  if (b.el) {
    const room = b.h - b.b[0]! - b.b[2]!;
    const most = scrolls(b) ? Math.max(0, b.inside + b.p[0]! + b.p[2]! - room) : 0;
    b.el.scrollTop = Math.max(0, Math.min(most, b.el.scrollTop));
  }
  const down = b.y - (b.el?.scrollTop ?? 0);
  for (const r of b.runs) {
    r.x += b.x;
    r.y += down;
  }
  for (const k of b.kids) {
    if (away(k)) later.push(k);
    else if (inline(k) && k.text === undefined && k.s.display === 'inline' && !field(k))
      follow(k, b.x, down, later);
    else settle(k, b.x, down, later);
  }
}
/** An element inside a line: its pieces, and whole boxes in it. */
function follow(b: Box, x: number, y: number, later: Box[]): void {
  for (const m of b.marks) {
    m.x += x;
    m.y += y;
  }
  const [m] = b.marks;
  if (m) [b.x, b.y, b.w, b.h] = [m.x, m.y, m.w, m.h];
  for (const k of b.kids) {
    if (away(k)) later.push(k);
    else if (k.s.display === 'inline' && !field(k)) follow(k, x, y, later);
    else if (k.text === undefined) settle(k, x, y, later);
  }
}
export const scrolls = (b: Box): boolean => /auto|scroll/.test(b.s['overflow-y'] ?? b.s.overflow ?? '');
/** Everything in `e`, on a page this big. */
export function arrange(e: El, wide: number, high: number): Box | null {
  const top = grow(e, null);
  if (!top) return null;
  const later: Box[] = [];
  lay(top, wide, high, wide, high);
  settle(top, 0, 0, later);
  for (let b = later.shift(); b; b = later.shift()) {
    // It hangs on the nearest thing that has a `position` or a `transform` of its own.
    let on: Box = top;
    if (b.s.position === 'absolute')
      for (let u = b.up; u; u = u.up)
        if (isSet(u.s.transform) || (u.s.position && u.s.position !== 'static')) {
          on = u;
          break;
        }
    const [x, y] = [on.x + on.b[3]!, on.y + on.b[0]!];
    const [w, h] = [on.w - on.b[1]! - on.b[3]!, on.h - on.b[0]! - on.b[2]!];
    const at = (side: string, whole: number) => (isSet(b!.s[side]) ? px(b!, side, whole) : null);
    const [t, r, d, l] = [at('top', h), at('right', w), at('bottom', h), at('left', w)];
    edges(b, w);
    const stretch = l !== null && r !== null && !isSet(b.s.width) ? w - l - r - sides(b) : undefined;
    const tallness =
      t !== null && d !== null && !isSet(b.s.height) ? h - t - d - (b.m[0] ?? 0) - (b.m[2] ?? 0) : undefined;
    lay(b, w, h, stretch ?? fit(b, w), tallness);
    b.x = l !== null ? l + (b.m[3] ?? 0) : r !== null ? w - r - b.w - (b.m[1] ?? 0) : b.p[3]!;
    b.y = t !== null ? t + (b.m[0] ?? 0) : d !== null ? h - d - b.h - (b.m[2] ?? 0) : b.p[0]!;
    settle(b, x, y, later);
  }
  const tell = (b: Box) => {
    if (b.el) b.el.box = { x: b.x, y: b.y, w: b.w, h: b.h };
    b.kids.forEach(tell);
  };
  tell(top);
  return top;
}
