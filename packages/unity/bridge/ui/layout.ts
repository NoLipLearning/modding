/**
 * Where everything on a menu goes, worked out the way a browser does: blocks under each other, lines of words, `flex` and
 * `grid`. Only what the menus use; anything else in the style sheet is reported by the check (`unknown`).
 */
import { em, length, split, styleOf, type Style } from './css';
import { Art, El, page, Still, Words, type Matrix } from './dom';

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
  /** The same for its first words. */
  first: number | null;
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
  over: 0, under: 0, base: null, first: null, runs: [], marks: [], inside: 0,
}); // prettier-ignore

// ---- From elements to boxes ----
const SHOWN = ['block', 'inline', 'inline-block', 'flex', 'grid', 'list-item', 'none'];
const FIELDS = ['input', 'select', 'textarea'];
const ART = ['canvas', 'img', 'video', 'svg'];
/** Something that is an item of a `flex` or `grid`, or stands apart, is always a box of its own. */
function whole(s: Style, up: Style | undefined): Style {
  s.display ??= 'inline';
  const alone =
    s.position === 'absolute' || s.position === 'fixed' || up?.display === 'flex' || up?.display === 'grid';
  // As in a browser: from outside it is a box in the line, inside a `flex` like any other.
  if (s.display === 'inline-flex') [s.display, s['in-line']] = ['flex', 'yes'];
  if (alone) {
    delete s['in-line'];
    if (s.display.startsWith('inline')) s.display = 'block';
  }
  return s;
}
export function grow(e: El, up: Box | null): Box | null {
  const s = styleOf(e, up?.s ?? null);
  if (!s || s.display === 'none') return null;
  if (!SHOWN.includes(whole(s, up?.s).display!)) unknown.add(`display: ${s.display}`);
  const b = make(e, s, up);
  const part = (name: string) => {
    const t = styleOf(e, s, name);
    if (!t?.content || t.content === 'none' || t.display === 'none') return;
    const p = make(null, whole(t, s), b);
    const words = /^['"](.*)['"]$/
      .exec(t.content)?.[1]
      ?.replace(/\\([\da-f]{1,6}) ?/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)));
    if (words) p.kids.push(make(null, plain(t), p, words));
    b.kids.push(p);
  };
  if (FIELDS.includes(e.tag) || ART.includes(e.tag)) return b;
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
  [/^Georgia/, 0.917, 0.219, 0.481],
  [/^/, 1, 0.2, 0.51],
];
/** What stands in for the newspaper's Georgia where a computer has none: Times, which is a little smaller, with some air under the line. */
export const times = (): void => void METRICS.unshift([/^Georgia/, 0.891, 0.258, 0.459]);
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
/** How far above the line `vertical-align: 2px` puts words in it. */
function raised(b: Box, line: Box): number {
  let by = 0;
  for (let k: Box | null = b; k && k !== line; k = k.up)
    if (/^-?[\d.]+(px|em)$/.test(k.s['vertical-align'] ?? ''))
      by += length(k.s['vertical-align']!, em(k.s))(0);
  return by;
}
const slanted = (s: Style) => s['font-style'] === 'italic';
/** The newspaper has real italics; the painter knows them as a font of their own. Every other one is only pushed over. */
export const font = (s: Style): string =>
  s['font-family']!.startsWith('Georgia')
    ? `${s['font-weight']} ${em(s)}px "Newspaper${slanted(s) ? ' Italic' : ''}"`
    : `${s['font-weight']} ${em(s)}px ${s['font-family']}`;
export const pushed = (s: Style): boolean => slanted(s) && !s['font-family']!.startsWith('Georgia');
const gapOf = (s: Style) => (s['letter-spacing'] === 'normal' ? 0 : parseFloat(s['letter-spacing']!));
/** Does it have digits that should all be as wide as each other, and are not by themselves? */
export const even = (text: string, s: Style): boolean =>
  s['font-variant-numeric'] === 'tabular-nums' &&
  /\d/.test(text) &&
  !/^['"]?IBM Plex Mono/.test(s['font-family']!);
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
const inline = (b: Box) => b.text !== undefined || b.s.display!.startsWith('inline') || !!b.s['in-line'];
const isRow = (b: Box) => b.s.display === 'flex' && !b.s['flex-direction']?.startsWith('column');
const isGrid = (b: Box) => b.s.display === 'grid';
const stacked = (b: Box) => b.s.display === 'flex' && !isRow(b);
/** What has a size of its own: how wide a field is when nobody says. */
const RANGE = 129;
/** The arrow of a `summary` and the air behind it, in letters. */
export const ARROW = 1.06;
const field = (b: Box) => (b.el && (FIELDS.includes(b.el.tag) || ART.includes(b.el.tag)) ? b.el : null);
/** How big such a thing is by itself. */
function own(b: Box, e: El): [w: number, h: number] {
  if (e instanceof Art) return [e.width, e.height];
  if (e instanceof Still) return [e.naturalWidth, e.naturalHeight];
  if (e.tag === 'svg') return [300, 150];
  const t = tall(b.s);
  if (e.type === 'range') return [RANGE, 16];
  if (e.type === 'checkbox' || e.type === 'radio') return [13, 13];
  if (e.tag === 'textarea') return [182, (t.up + t.down) * Number(e.getAttribute('rows') ?? 2)];
  if (e.tag === 'select')
    return [Math.max(...e.options.map((o) => wide(o.textContent, b.s)), 0) + 20, t.up + t.down + 2];
  return [170, t.up + t.down];
}

/** The items of a `flex` or `grid`. */
const items = (b: Box) => b.kids.filter((k) => !away(k));

/** The border box at its widest (`max`: nothing breaks) or narrowest. */
function wish(b: Box, max: boolean): number {
  edges(b, 0);
  const set = b.s.width?.includes('%') ? null : said(b, 'width', 0);
  if (set !== null) return clamp(b, 'width', set, 0);
  let w = 0;
  const f = field(b);
  // Something `width: 100%` goes along with whatever room there is.
  if (f && !max && b.s.width?.includes('%')) return clamp(b, 'width', 0, 0);
  if (f) w = own(b, f)[0];
  else if (isGrid(b)) w = columns(b, places(b, tracks(b, 0)), 0, max).reduce((n, x) => n + x, -gapX(b));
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
  /** A `<br>`: the line ends here. */
  stop?: boolean;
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
    if (b.el?.tag === 'br') {
      out.push({ w: 0, box: b, space: true, glue: false, stop: true });
      space = true;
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
    if (all[i]!.stop) {
      if (now.length) end();
      else out.push({ w: 0, all: [] });
      i++;
      continue;
    }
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
  const all = pieces(run, true, room);
  let set = lines(all, room, b);
  if (b.s['text-wrap'] === 'balance' && set.length > 1) {
    // As narrow as it can be without needing another line, so that the last one is not a lonely word.
    let [least, most] = [0, room];
    while (most - least > 0.5) {
      const w = (least + most) / 2;
      if (lines(all, w, b).length > set.length) least = w;
      else most = w;
    }
    set = lines(all, most, b);
  }
  for (const l of set) {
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
        const by = raised(p.box, b);
        up = Math.max(up, t.up + by);
        down = Math.max(down, t.down - by);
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
      o.box.marks.push({
        x: o.from,
        y: line - over - raised(o.box, b),
        w: to - o.from,
        h: over + t.down + p[2]! + e[2]!,
      });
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
        const at = line - raised(p.box, b);
        if (last && last.box === p.box && last.y === at) {
          last.text += p.text;
          last.w += p.w;
        } else b.runs.push({ text: p.text, x, y: at, w: p.w, s: p.box.s, box: p.box });
      }
      x += p.w;
    }
    for (const o of open) mark(o, x);
    y = line + down;
    b.base = line;
    b.first ??= line;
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
  b.base = b.first = null;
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
    const [wide, high] = own(b, f);
    const art = ART.includes(f.tag);
    // A picture that is made wider gets higher with it.
    inside = art && wide ? (high * cw) / wide : high;
    if (!art && !['range', 'checkbox', 'radio'].includes(f.type))
      b.base = b.first = top + tall(b.s).up + (ch === null || f.tag === 'textarea' ? 0 : (ch - inside) / 2);
    // A box to tick stands on the line itself, without the air below it.
    if (f.type === 'checkbox' || f.type === 'radio') b.base = b.first = ch ?? inside;
  } else if (isGrid(b)) inside = grid(b, cw, ch, left, top);
  else if (isRow(b)) inside = row(b, cw, ch, left, top);
  else if (stacked(b))
    inside = stack(b, cw, ch, left, top, (said(b, 'height', high, 'min-') ?? 0) - upright(b));
  else inside = flow(b, cw, ch, left, top);
  b.inside = inside;
  const ratio = split(b.s['aspect-ratio'] ?? '', /[\s/]/).map(Number);
  const by = ratio[0] ? (b.w * (ratio[1] ?? 1)) / ratio[0] : null;
  b.h = clamp(b, 'height', set ?? by ?? inside + upright(b), high);
  // What a button says stands in the middle of it.
  const spare = b.h - upright(b) - inside;
  if (b.el?.tag === 'button' && spare > 0) shift(b, spare / 2);
  // Where what stands apart would be, if it says nothing about that itself.
  if (b.s.display !== 'block') for (const k of b.kids) if (away(k)) [k.x, k.y] = [left, top];
}
function shift(b: Box, dy: number): void {
  for (const k of b.kids) k.y += dy;
  const lift = (k: Box) => (k.marks.forEach((m) => (m.y += dy)), k.kids.forEach(lift));
  b.kids.filter(inline).forEach(lift);
  for (const r of b.runs) r.y += dy;
  if (b.base !== null) b.base += dy;
  if (b.first !== null) b.first += dy;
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
    if (away(k)) {
      [k.x, k.y] = [left, top + y + wait];
      continue;
    }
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
    if (k.first !== null) b.first ??= k.y + k.first;
    if (k.h) fresh = false;
    wait = k.under;
  }
  flush();
  if (openEnd) b.under = join(b.under, wait);
  else y += wait;
  return y;
}
/** A `flex` that goes down the page. `least`: how high its inside has to be, when nobody says how high it is. */
function stack(b: Box, cw: number, ch: number | null, left: number, top: number, least: number): number {
  const all = items(b);
  const gap = px(b, 'row-gap', 0);
  const how = (k: Box) => (isSet(k.s['align-self']) ? k.s['align-self']! : (b.s['align-items'] ?? 'normal'));
  const wideOf = (k: Box) =>
    k.m[1] === null || k.m[3] === null || !['stretch', 'normal'].includes(how(k)) ? fit(k, cw) : undefined;
  const base = all.map((k) => {
    edges(k, cw);
    lay(k, cw, ch, wideOf(k));
    const v = k.s['flex-basis'];
    // `flex: 1` in something as high as it likes comes to the same as its own height.
    if (ch !== null && isSet(v)) return Math.max(upright(k), length(v, em(k.s))(ch));
    return k.h;
  });
  const around = all.reduce((n, k) => n + (k.m[0] ?? 0) + (k.m[2] ?? 0), gap * Math.max(0, all.length - 1));
  const used = around + base.reduce((n, h) => n + h, 0);
  const room = Math.max(ch ?? 0, least);
  let spare = Math.max(0, room - used);
  const grow = all.map((k) => Number(k.s['flex-grow'] ?? 0));
  const shrink = all.map((k, i) =>
    scrolls(k) || k.s.overflow === 'hidden' ? Number(k.s['flex-shrink'] ?? 1) * base[i]! : 0,
  );
  const [growing, giving] = [grow, shrink].map((x) => x.reduce((n, v) => n + v, 0)) as [number, number];
  const over = ch !== null ? used - ch : 0;
  all.forEach((k, i) => {
    let h = base[i]!;
    if (spare && grow[i]) h += (spare * grow[i]!) / Math.max(1, growing);
    // Only what can scroll gets smaller than what is in it.
    if (over > 0 && shrink[i]) h -= (over * shrink[i]!) / giving;
    if (Math.abs(h - k.h) > 0.01) lay(k, cw, ch, wideOf(k), clamp(k, 'height', Math.max(h, upright(k)), ch));
  });
  if (growing) spare = Math.max(0, spare * (1 - growing));
  const autos = all.reduce((n, k) => n + (k.m[0] === null ? 1 : 0) + (k.m[2] === null ? 1 : 0), 0);
  const way = autos ? 'autos' : (b.s['justify-content'] ?? 'normal');
  const between = way === 'space-between' && all.length > 1 ? spare / (all.length - 1) : 0;
  let y = top + (way === 'center' ? spare / 2 : way.endsWith('end') ? spare : 0);
  all.forEach((k, i) => {
    const free = cw - k.w - sides(k);
    const al = how(k);
    k.x =
      left +
      (k.m[3] ?? (k.m[1] === null ? Math.max(0, free / 2) : Math.max(0, free))) +
      (k.m[1] === null || k.m[3] === null ? 0 : al === 'center' ? free / 2 : al.endsWith('end') ? free : 0);
    y += k.m[0] ?? spare / autos;
    k.y = y;
    if (k.first !== null) b.first ??= k.y + k.first;
    y += k.h + (k.m[2] ?? spare / autos) + (i < all.length - 1 ? gap + between : 0);
  });
  b.base = b.first;
  return Math.max(0, y - top);
}
/** How far under the top of its margin its first words stand. */
const rise = (k: Box) => (k.m[0] ?? 0) + (k.first ?? k.h);
/** How high things beside each other are together; and where the words of those stand that share a line. */
function level(all: [Box, string][]): [tallest: number, lead: number] {
  const lead = Math.max(0, ...all.map(([k, how]) => (how === 'baseline' ? rise(k) : 0)));
  const high = all.map(
    ([k, how]) => k.h + (k.m[0] ?? 0) + (k.m[2] ?? 0) + (how === 'baseline' ? lead - rise(k) : 0),
  );
  return [Math.max(0, ...high), lead];
}

// ---- Grids ----
/** A column: the least it is (null: what is in it), the most (null: what is in it), and its share of what is left over. */
type Track = { min: number | null; max: number | null; share: number };
const gapX = (b: Box) => px(b, 'column-gap', 0);
function tracks(b: Box, cw: number): Track[] {
  const size = (s: string) => length(s, em(b.s))(cw);
  const read = (s: string): Track => {
    const two = /^minmax\(([^]*)\)$/.exec(s)?.[1];
    const [min, max] = two ? (split(two, /,/) as [string, string]) : [/fr$/.test(s) ? 'auto' : s, s];
    const share = /fr$/.test(max) ? parseFloat(max) : 0;
    return { min: min === 'auto' ? null : size(min), max: share || max === 'auto' ? null : size(max), share };
  };
  const says = b.s['grid-template-columns'];
  return split(says && says !== 'none' ? says : 'auto', /\s/).flatMap((s) => {
    const m = /^repeat\(([^,]+),([^]*)\)$/.exec(s);
    if (!m) return [read(s)];
    const some = split(m[2]!, /\s/).map(read);
    let n = Number(m[1]);
    if (!n) {
      // As many as there is room for; the empty ones at the end of `auto-fit` take none.
      const gap = gapX(b);
      n = Math.max(1, Math.floor((cw + gap + 0.01) / (some[0]!.min! + gap)));
      if (m[1] === 'auto-fit') n = Math.min(n, Math.max(1, items(b).length));
    }
    return Array.from({ length: n }, () => some).flat();
  });
}
type Place = { k: Box; col: number; row: number; wide: number; high: number };
type Plan = { all: Place[]; cols: Track[]; rows: number };
/** Who stands where: first those that say so, then the others in the holes, along the rows. */
function places(b: Box, cols: Track[]): Plan {
  const taken = new Set<string>();
  const n = cols.length;
  const read = (v: string | undefined, all: number): [at: number | null, long: number] => {
    if (!isSet(v)) return [null, 1];
    const [a, z = ''] = split(v, /\//) as [string, string?];
    const at = Number(a) > 0 ? Number(a) - 1 : null;
    if (z.startsWith('span')) return [at, Number(z.slice(4))];
    if (a.startsWith('span')) return [null, Number(a.slice(4))];
    return z ? [at, (Number(z) < 0 ? all + 2 + Number(z) : Number(z)) - 1 - at!] : [at, 1];
  };
  const put = (k: Box, col: number, row: number, wide: number, high: number): Place => {
    for (let x = 0; x < wide; x++) for (let y = 0; y < high; y++) taken.add(`${col + x},${row + y}`);
    return { k, col, row, wide, high };
  };
  const free = (col: number, row: number, wide: number, high: number) => {
    for (let x = 0; x < wide; x++)
      for (let y = 0; y < high; y++) if (taken.has(`${col + x},${row + y}`)) return false;
    return col + wide <= n;
  };
  const said = items(b).map((k) => ({ k, c: read(k.s['grid-column'], n), r: read(k.s['grid-row'], 1) }));
  const done = new Map<Box, Place>();
  for (const { k, c, r } of said)
    if (r[0] !== null) {
      let col = c[0] ?? 0;
      while (c[0] === null && !free(col, r[0], c[1], r[1]) && col < n) col++;
      done.set(k, put(k, col, r[0], c[1], r[1]));
    }
  let [col, row] = [0, 0];
  for (const { k, c, r } of said) {
    if (r[0] !== null) continue;
    const wide = Math.min(c[1], n);
    if (c[0] !== null) {
      if (c[0] < col) row++;
      col = c[0];
      while (!free(col, row, wide, r[1])) row++;
    } else
      while (!free(col, row, wide, r[1]))
        if (++col + wide > n) {
          col = 0;
          row++;
        }
    done.set(k, put(k, col, row, wide, r[1]));
    col += wide;
  }
  const all = [...done.values()];
  return { all, cols, rows: Math.max(0, ...all.map((p) => p.row + p.high)) };
}
/** How wide the columns are, each with the gap after it. `max` null: in `room`; else what they would like (`wish`). */
function columns(b: Box, { all, cols }: Plan, room: number, max: boolean | null): number[] {
  const gap = gapX(b);
  const need = (i: number, most: boolean) =>
    Math.max(
      0,
      ...all
        .filter((p) => p.col === i && p.wide === 1)
        .map(({ k }) => {
          edges(k, 0);
          const least = most || !(isSet(k.s['min-width']) || scrolls(k)) ? null : said(k, 'width', 0, 'min-');
          return (least ?? wish(k, most)) + (edges(k, 0), sides(k));
        }),
    );
  const least = cols.map((t, i) => t.min ?? need(i, false));
  const w = [...least];
  const most = cols.map((t, i) => (t.share ? w[i]! : Math.max(w[i]!, t.max ?? need(i, true))));
  if (max !== null) {
    if (max) {
      const unit = Math.max(
        0,
        ...cols.map((t, i) => (t.share ? Math.max(w[i]!, need(i, true)) / t.share : 0)),
      );
      cols.forEach((t, i) => (w[i] = t.share ? unit * t.share : most[i]!));
    }
    return w.map((x) => x + gap);
  }
  let left = room - gap * (cols.length - 1) - w.reduce((n, x) => n + x, 0);
  // First everybody gets what is in it, as far as there is room.
  for (let hungry = cols.map((_, i) => i).filter((i) => most[i]! > w[i]!); hungry.length && left > 0.01;) {
    const each = Math.min(left / hungry.length, ...hungry.map((i) => most[i]! - w[i]!));
    for (const i of hungry) w[i]! += each;
    left -= each * hungry.length;
    hungry = hungry.filter((i) => most[i]! - w[i]! > 0.001);
  }
  // Then the shares, but never less than what is in it.
  const sharing = new Set(cols.map((_, i) => i).filter((i) => cols[i]!.share));
  if (sharing.size) {
    for (;;) {
      const fixed = w.reduce((n, x, i) => n + (sharing.has(i) ? 0 : x), gap * (cols.length - 1));
      const unit = (room - fixed) / [...sharing].reduce((n, i) => n + cols[i]!.share, 0);
      const stuck = [...sharing].filter((i) => unit * cols[i]!.share < least[i]! - 0.001);
      if (!stuck.length) {
        for (const i of sharing) w[i] = unit * cols[i]!.share;
        break;
      }
      for (const i of stuck) {
        sharing.delete(i);
        w[i] = least[i]!;
      }
      if (!sharing.size) break;
    }
  } else if (left > 0 && !isSet(b.s['justify-content'])) {
    const loose = cols.map((_, i) => i).filter((i) => cols[i]!.max === null);
    for (const i of loose) w[i]! += left / loose.length;
  }
  return w.map((x) => x + gap);
}
function grid(b: Box, cw: number, ch: number | null, left: number, top: number): number {
  const plan = places(b, tracks(b, cw));
  const w = columns(b, plan, cw, null);
  const [gap, between] = [gapX(b), px(b, 'row-gap', 0)];
  const add = (all: number[], from: number, n: number) =>
    all.slice(from, from + n).reduce((sum, x) => sum + x, 0);
  const room = (p: Place) => add(w, p.col, p.wide) - gap;
  const how = (k: Box, way: 'align' | 'justify') =>
    isSet(k.s[`${way}-self`]) ? k.s[`${way}-self`]! : (b.s[`${way}-items`] ?? 'normal');
  const wideOf = (p: Place) => {
    const loose =
      p.k.m[1] === null || p.k.m[3] === null || !['stretch', 'normal'].includes(how(p.k, 'justify'));
    return loose ? fit(p.k, room(p)) : undefined;
  };
  for (const p of plan.all) {
    edges(p.k, room(p));
    lay(p.k, room(p), ch, wideOf(p));
  }
  const leads: number[] = [];
  const h = Array.from({ length: plan.rows }, (_, i) => {
    const mine = plan.all.filter((p) => p.row === i && p.high === 1);
    const [tallest, lead] = level(mine.map((p) => [p.k, how(p.k, 'align')]));
    leads.push(lead);
    return tallest + between;
  });
  for (const p of plan.all) {
    const more = p.k.h + (p.k.m[0] ?? 0) + (p.k.m[2] ?? 0) - (add(h, p.row, p.high) - between);
    if (p.high > 1 && more > 0) for (let i = 0; i < p.high; i++) h[p.row + i]! += more / p.high;
  }
  let used = Math.max(0, add(h, 0, h.length) - between);
  // What has a `min-height` of its own only gets the room there is, and the rest hangs out of it.
  if (ch !== null)
    for (const p of plan.all) {
      if (used <= ch || p.high > 1 || !(isSet(p.k.s['min-height']) || scrolls(p.k))) continue;
      const less = Math.min(used - ch, h[p.row]! - between - (said(p.k, 'height', ch, 'min-') ?? 0));
      if (less <= 0 || plan.all.some((o) => o !== p && o.row === p.row)) continue;
      h[p.row]! -= less;
      used -= less;
    }
  if (ch !== null && ch > used && !isSet(b.s['align-content']))
    for (let i = 0; i < h.length; i++) h[i]! += (ch - used) / h.length;
  for (const p of plan.all) {
    const { k } = p;
    const high = add(h, p.row, p.high) - between;
    const [mt, mb] = [k.m[0] ?? 0, k.m[2] ?? 0];
    const [al, ju] = [how(k, 'align'), how(k, 'justify')];
    const auto = k.m[0] === null || k.m[2] === null;
    // A picture keeps its shape, unless somebody says otherwise.
    const fills = al === 'stretch' || (al === 'normal' && !(k.el && ART.includes(k.el.tag)));
    if (!auto && fills && !isSet(k.s.height) && k.h !== high - mt - mb)
      lay(k, room(p), high, wideOf(p), high - mt - mb);
    const [fx, fy] = [room(p) - k.w - sides(k), high - k.h - mt - mb];
    const autoX = k.m[1] === null ? (k.m[3] === null ? fx / 2 : 0) : k.m[3] === null ? fx : null;
    const autoY = k.m[2] === null ? (k.m[0] === null ? fy / 2 : 0) : k.m[0] === null ? fy : null;
    k.x =
      left +
      add(w, 0, p.col) +
      (k.m[3] ?? 0) +
      (autoX ?? (ju === 'center' ? fx / 2 : ju.endsWith('end') ? fx : 0));
    k.y =
      top +
      add(h, 0, p.row) +
      mt +
      (autoY ??
        (al === 'baseline'
          ? leads[p.row]! - rise(k)
          : al === 'center'
            ? fy / 2
            : al.endsWith('end')
              ? fy
              : 0));
    if (p.row === 0 && k.first !== null) b.first ??= k.y + k.first;
  }
  b.base = b.first;
  return Math.max(0, add(h, 0, h.length) - between);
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
    const side = (k: Box) =>
      isSet(k.s['align-self']) ? k.s['align-self'] : (b.s['align-items'] ?? 'normal');
    const [tallest, lead] = level(r.map((i) => i.k).map((k) => [k, side(k)]));
    const line = rows.length === 1 && ch !== null ? ch : tallest;
    const spare = Math.max(0, room - r.reduce((n, i) => n + i.w, 0));
    const how = b.s['justify-content'] ?? 'normal';
    let x = left + (how === 'center' ? spare / 2 : how.endsWith('end') ? spare : 0);
    const autos = r.reduce((n, { k }) => n + (k.m[1] === null ? 1 : 0) + (k.m[3] === null ? 1 : 0), 0);
    if (autos) x = left;
    const extra = how === 'space-between' && r.length > 1 && !autos ? spare / (r.length - 1) : 0;
    for (const { k, w } of r) {
      const [mt, mb] = [k.m[0] ?? 0, k.m[2] ?? 0];
      const al = side(k);
      if (['normal', 'stretch'].includes(al) && !isSet(k.s.height) && k.h !== line - mt - mb)
        lay(k, cw, ch, w, line - mt - mb);
      k.x = x + (k.m[3] ?? spare / autos);
      const free = line - k.h - mt - mb;
      k.y =
        y +
        mt +
        (al === 'baseline' ? lead - rise(k) : al === 'center' ? free / 2 : al.endsWith('end') ? free : 0);
      if (k.first !== null) b.first ??= k.y + k.first;
      x = k.x + w + (k.m[1] ?? spare / autos) + gap + extra;
    }
    y += line + between;
  }
  b.base = b.first;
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
    if (away(k)) {
      k.x += b.x;
      k.y += down;
      later.push(k);
    } else if (inline(k) && k.text === undefined && k.s.display === 'inline' && !field(k))
      follow(k, b.x, down, later);
    else settle(k, b.x, down, later);
  }
}
/** What `transform` does to a box, as a canvas counts it; undefined: nothing. */
export function turned(b: Box): Matrix | undefined {
  if (!isSet(b.s.transform)) return undefined;
  let [m, n, o, p, q, r]: Matrix = [1, 0, 0, 1, b.x + b.w / 2, b.y + b.h / 2];
  const put = (a: number, c: number, d: number, e: number, x: number, y: number) =>
    void ([m, n, o, p, q, r] = [m * a + o * c, n * a + p * c, m * d + o * e, n * d + p * e, m * x + o * y + q, n * x + p * y + r]); // prettier-ignore
  const size = (v = '0', whole: number) => length(v, em(b.s))(whole);
  for (const [, name, v] of b.s.transform.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const all = split(v!, /,/);
    if (name === 'rotate') {
      const a = (parseFloat(v!) * Math.PI) / 180;
      put(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0);
    } else if (name === 'translateY') put(1, 0, 0, 1, 0, size(v, b.h));
    else if (name === 'translateX') put(1, 0, 0, 1, size(v, b.w), 0);
    else if (name === 'translate') put(1, 0, 0, 1, size(all[0], b.w), size(all[1], b.h));
    else if (name === 'scale') put(Number(all[0]), 0, 0, Number(all[1] ?? all[0]), 0, 0);
    else unknown.add(`transform: ${name}`);
  }
  put(1, 0, 0, 1, -b.x - b.w / 2, -b.y - b.h / 2);
  return [m, n, o, p, q, r];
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
    if (away(k)) {
      k.x = b.x;
      k.y = b.y;
      later.push(k);
    } else if (k.s.display === 'inline' && !field(k)) follow(k, x, y, later);
    else if (k.text === undefined) settle(k, x, y, later);
  }
}
export const scrolls = (b: Box): boolean => /auto|scroll/.test(b.s['overflow-y'] ?? b.s.overflow ?? '');
/** Everything in `e`, on a page this big. */
export function arrange(e: El, wide: number, high: number): Box | null {
  page.stale = false;
  const top = grow(e, null);
  if (!top) return null;
  page.turn++;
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
    b.x = l !== null ? l + (b.m[3] ?? 0) : r !== null ? w - r - b.w - (b.m[1] ?? 0) : b.x - x + (b.m[3] ?? 0);
    b.y = t !== null ? t + (b.m[0] ?? 0) : d !== null ? h - d - b.h - (b.m[2] ?? 0) : b.y - y + (b.m[0] ?? 0);
    settle(b, x, y, later);
  }
  // What sticks to an edge of what it scrolls in, but never leaves the box it is in.
  const move = (b: Box, dy: number) => {
    b.y += dy;
    for (const m of b.marks) m.y += dy;
    for (const r of b.runs) r.y += dy;
    b.kids.forEach((k) => move(k, dy));
  };
  const stick = (b: Box) => {
    if (b.s.position === 'sticky' && b.up) {
      let on = b.up;
      while (on.up && !scrolls(on)) on = on.up;
      const [from, to] = [on.y + on.b[0]! + on.p[0]!, on.y + on.h - on.b[2]! - on.p[2]!];
      const room = b.up.y + b.up.b[0]! + b.up.p[0]!;
      if (isSet(b.s.bottom)) {
        const by = to - px(b, 'bottom', to - from) - (b.y + b.h);
        if (by < 0) move(b, Math.max(by, Math.min(0, room - b.y)));
      } else unknown.add('position: sticky, not at the bottom');
    }
    b.kids.forEach(stick);
  };
  stick(top);
  const tell = (b: Box) => {
    if (b.el) {
      // An element in more than one line: round all of them.
      const all = b.marks.length ? b.marks : [b];
      const [x, y] = [Math.min(...all.map((m) => m.x)), Math.min(...all.map((m) => m.y))];
      const [e, d] = [Math.max(...all.map((m) => m.x + m.w)), Math.max(...all.map((m) => m.y + m.h))];
      b.el.box = { x, y, w: e - x, h: d - y, moved: turned(b) };
    }
    b.kids.forEach(tell);
  };
  tell(top);
  return top;
}
