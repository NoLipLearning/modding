/** The browser game's own style sheet, worked out for the elements of dom.ts: which rules count, and what they come to. */
import type { El } from './dom';

/** One rule as build/net.mjs writes it down: its selectors, the `@media` it is in, and [name, value, !important]. */
export type Rule = [sel: string, media: string, says: [string, string, boolean][]];
export type Style = Record<string, string>;

/** Splits at `by`, but not inside brackets or quotes. */
export function split(s: string, by: RegExp): string[] {
  const out: string[] = [];
  let deep = 0;
  let quote = '';
  let now = '';
  for (const c of s) {
    if (quote) quote = c === quote ? '' : quote;
    else if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') deep++;
    else if (c === ')' || c === ']') deep--;
    if (!deep && !quote && by.test(c)) {
      if (now.trim()) out.push(now.trim());
      now = '';
    } else now += c;
  }
  if (now.trim()) out.push(now.trim());
  return out;
}

// ---- Selectors ----
type Test = (e: El) => boolean;
type Selector = { test: Test; weight: number; part: string };
/** What the mouse and the keyboard are on; window.ts keeps it. */
export const now = {
  hover: (_: El): boolean => false,
  ring: (_: El): boolean => false,
  top: (_: El): boolean => false,
  /** What the keyboard is on, or something in it. */
  within: (_: El): boolean => false,
};
const STATES: Record<string, Test> = {
  hover: (e) => now.hover(e),
  'focus-visible': (e) => now.ring(e),
  focus: (e) => now.ring(e),
  root: (e) => now.top(e),
  disabled: (e) => e.hasAttribute('disabled'),
  checked: (e) => e.checked,
  empty: (e) => !e.childNodes.length,
  'first-child': (e) => e.parent?.children[0] === e,
  'focus-within': (e) => now.within(e),
  'last-of-type': (e) => e.parent?.children.filter((k) => k.tag === e.tag).at(-1) === e,
  'last-child': (e) => e.parent?.children.at(-1) === e,
};
/** `2n`, `-n + 2`, `3`, `odd`. */
function nth(says: string): Test {
  const s = { odd: '2n+1', even: '2n' }[says] ?? says.replace(/\s/g, '');
  const m = /^(?:([+-]?\d*)n)?([+-]?\d+)?$/.exec(s);
  if (!m) throw new Error(`cannot count ${says}`);
  const a = m[1] === undefined ? 0 : /\d/.test(m[1]) ? Number(m[1]) : m[1] === '-' ? -1 : 1;
  const b = Number(m[2] ?? 0);
  return (e) => {
    const i = (e.parent?.children.indexOf(e) ?? -1) + 1 - b;
    return i + b > 0 && (a ? i % a === 0 && i / a >= 0 : i === 0);
  };
}
const PIECE =
  /^(?:([\w-]+|\*)|#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:([\^$*]?)=['"]?([^'"\]]*)['"]?)?\]|::([\w-]+)|:not\(([^]*?)\)(?![^(]*\))|:([\w-]+)(?:\(([^)]*)\))?)/;
function one(s: string): Selector {
  const tests: Test[] = [];
  let weight = 0;
  let part = '';
  while (s) {
    const m = PIECE.exec(s);
    if (!m) throw new Error(`cannot read the selector ${s}`);
    s = s.slice(m[0].length);
    const [, tag, id, cls, attr, how, is, pseudo, not, state, more] = m;
    if (tag) {
      weight += tag === '*' ? 0 : 1;
      if (tag !== '*') tests.push((e) => e.tag === tag);
    } else if (id) {
      weight += 10000;
      tests.push((e) => e.attrs.get('id') === id);
    } else if (cls) {
      weight += 100;
      tests.push((e) => e.classList.contains(cls));
    } else if (attr) {
      weight += 100;
      tests.push((e) => {
        const v = e.attrs.get(attr);
        if (v === undefined || is === undefined) return v !== undefined;
        return how === '^'
          ? v.startsWith(is)
          : how === '$'
            ? v.endsWith(is)
            : how === '*'
              ? v.includes(is)
              : v === is;
      });
    } else if (pseudo) {
      weight++;
      part = pseudo;
    } else if (not !== undefined) {
      const none = split(not, /,/).map(read);
      weight += Math.max(...none.map((n) => n.weight));
      tests.push((e) => !none.some((n) => n.test(e)));
    } else {
      const is = state === 'nth-child' ? nth(more!) : STATES[state!];
      if (!is) throw new Error(`does not know :${state}`);
      weight += 100;
      tests.push(is);
    }
  }
  return { test: (e) => tests.every((t) => t(e)), weight, part };
}
function read(sel: string): Selector {
  const steps = split(sel.replace(/\s*([>+~])\s*(?![^([]*[)\]])/g, ' $1 '), /\s/);
  let all = one(steps.shift()!);
  while (steps.length) {
    const how = '>+~'.includes(steps[0]!) ? steps.shift()! : ' ';
    const [before, last] = [all.test, one(steps.shift()!)];
    const near = (e: El): boolean => {
      if (how === '>') return !!e.parent && before(e.parent);
      if (how === ' ') {
        for (let p = e.parent; p; p = p.parent) if (before(p)) return true;
        return false;
      }
      const kin = e.parent?.children ?? [];
      const i = kin.indexOf(e);
      return how === '+' ? i > 0 && before(kin[i - 1]!) : kin.slice(0, i).some(before);
    };
    all = { test: (e) => last.test(e) && near(e), weight: all.weight + last.weight, part: last.part };
  }
  return all;
}
const known = new Map<string, Selector[]>();
export function matches(e: El, sel: string): boolean {
  let all = known.get(sel);
  if (!all) known.set(sel, (all = split(sel, /,/).map(read)));
  return all.some((s) => !s.part && s.test(e));
}

// ---- Shorthands ----
const SIDES = ['top', 'right', 'bottom', 'left'] as const;
/** One to four values, clockwise from the top. */
const four = (v: string) => {
  const [a, b = a, c = a, d = b] = split(v, /\s/) as [string, string?, string?, string?];
  return [a, b!, c!, d!];
};
const LINE = /^(none|hidden|solid|dashed|dotted|double|outset|inset)$/;
function line(name: string, v: string): [string, string][] {
  const all = split(v, /\s/);
  const kind = all.find((x) => LINE.test(x)) ?? 'none';
  const wide = all.find((x) => /^[\d.]/.test(x)) ?? '3px';
  const ink = all.find((x) => !LINE.test(x) && !/^[\d.]/.test(x)) ?? 'currentColor';
  return [
    [`${name}-width`, wide],
    [`${name}-style`, kind],
    [`${name}-color`, ink],
  ];
}
function long(name: string, v: string): [string, string][] {
  if (name === 'margin' || name === 'padding') return four(v).map((x, i) => [`${name}-${SIDES[i]}`, x]);
  if (name === 'inset') return four(v).map((x, i) => [SIDES[i]!, x]);
  const pair = /^(margin|padding)-(block|inline)$/.exec(name);
  if (pair) {
    const [a, b = a] = split(v, /\s/) as [string, string?];
    const [p, q] = pair[2] === 'block' ? ['top', 'bottom'] : ['left', 'right'];
    return [
      [`${pair[1]}-${p}`, a],
      [`${pair[1]}-${q}`, b!],
    ];
  }
  if (name === 'border') return SIDES.flatMap((s) => line(`border-${s}`, v));
  if (/^border-(top|right|bottom|left)$/.test(name) || name === 'outline') return line(name, v);
  const edge = /^border-(width|style|color)$/.exec(name);
  if (edge) return four(v).map((x, i) => [`border-${SIDES[i]}-${edge[1]}`, x]);
  if (name === 'gap') {
    const [a, b = a] = split(v, /\s/) as [string, string?];
    return [
      ['row-gap', a],
      ['column-gap', b!],
    ];
  }
  if (name === 'place-items') {
    const [a, b = a] = split(v, /\s/) as [string, string?];
    return [
      ['align-items', a],
      ['justify-items', b!],
    ];
  }
  if (name === 'flex') {
    const grow = { none: ['0', '0', 'auto'], auto: ['1', '1', 'auto'], initial: ['0', '1', 'auto'] }[v];
    const all = grow ?? split(v, /\s/);
    const size = all.find((x) => /[a-z%]/.test(x));
    const n = all.filter((x) => x !== size);
    return [
      ['flex-grow', n[0] ?? '1'],
      ['flex-shrink', n[1] ?? '1'],
      ['flex-basis', size ?? '0px'],
    ];
  }
  if (name === 'background') {
    const layers = split(v, /,/);
    const ink = layers.at(-1)!;
    const picture = /gradient\(|url\(/.test(ink);
    return [
      ['background-image', picture ? v : layers.slice(0, -1).join(', ') || 'none'],
      ['background-color', picture || ink === 'none' ? 'transparent' : ink],
    ];
  }
  if (name === 'font') {
    // `inherit`, or `italic 600 18px/1.4 Barlow, Arial`.
    const m = /^((?:[a-z]+ |\d+ )*)([\d.]+(?:px|r?em|%)|(?:clamp|min|max|calc)\([^/]*\))(?:\s*\/\s*([\d.]+[a-z%]*))?\s+([^]+)$/.exec(v); // prettier-ignore
    const [, before = v, size = v, line = v, family = v] = m ?? [];
    return [
      ['font-family', family],
      ['font-size', size],
      ['font-weight', m ? (/\d+|bold/.exec(before)?.[0].replace('bold', '700') ?? '400') : v],
      ['font-style', m ? (/italic/.exec(before)?.[0] ?? 'normal') : v],
      ['line-height', m && !m[3] ? 'normal' : line],
    ];
  }
  if (name === 'list-style')
    return [['list-style-type', split(v, /\s/).find((x) => !/^(in|out)side$/.test(x)) ?? 'disc']];
  return [[name, v]];
}

// ---- What counts for one element ----
type Ready = Selector & { order: number; says: [string, string, boolean][] };
let rules: Ready[] = [];
/** Rules nobody here can follow, by selector: for the check, so that nothing goes missing in silence. */
export const skipped: string[] = [];
/** The window, in the page's own units, and the size of a letter at the top of the page (`rem`). */
export const view = { w: 1280, h: 720, rem: 18 };
function fits(media: string): boolean {
  if (!media) return true;
  return media.split(/\band\b/).every((m) => {
    const [, name, v] = /\(\s*([\w-]+)\s*(?::\s*([^)]+))?\)/.exec(m) ?? [];
    const px = parseFloat(v ?? '');
    if (name === 'max-width') return view.w <= px;
    if (name === 'min-width') return view.w >= px;
    if (name === 'max-height') return view.h <= px;
    if (name === 'min-height') return view.h >= px;
    return name === 'hover' || (name === 'pointer' && v === 'fine');
  });
}
const media = new Map<Ready, string>();
/** How an animation ends, by its name. Nothing moves here: what a browser leaves standing like that is so at once. */
const ends = new Map<string, [string, string, boolean][]>();
export function use(...sheets: Rule[][]): void {
  rules = [];
  ends.clear();
  sheets.flat().forEach(([sel, at, says], order) => {
    if (sel.startsWith('@keyframes ')) return void ends.set(sel.slice(11), says);
    for (const s of split(sel, /,/))
      try {
        const r = { ...read(s), order, says };
        // The first sheet is what a browser does by itself, and any rule of the game wins over that.
        if (order >= sheets[0]!.length) r.weight += 1e7;
        rules.push(r);
        media.set(r, at);
      } catch (e) {
        skipped.push(`${s}: ${(e as Error).message}`);
      }
  });
  rules.sort((a, b) => a.weight - b.weight || a.order - b.order);
}
const HANDED_DOWN = [
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'letter-spacing', 'line-height', 'text-align', 'text-transform',
  'white-space', 'list-style-type', 'visibility', 'cursor', 'font-variant-numeric',
  'text-shadow', 'pointer-events',
]; // prettier-ignore
const FIRST: Style = {
  color: '#000', 'font-family': 'Barlow', 'font-size': '16px', 'font-weight': '400', 'letter-spacing': 'normal', 'line-height': 'normal',
  'text-align': 'left', 'text-transform': 'none', 'white-space': 'normal', 'list-style-type': 'disc', visibility: 'visible',
  cursor: 'auto', 'font-style': 'normal', 'font-variant-numeric': 'normal',
  'text-shadow': 'none', 'pointer-events': 'auto',
}; // prettier-ignore
const fill = (v: string, s: Style): string => {
  for (let i = 0; i < 9 && v.includes('var('); i++)
    v = v.replace(
      /var\(\s*(--[\w-]+)\s*(?:,\s*((?:[^()]|\([^()]*\))*))?\)/,
      (_, n: string, or = '') => s[n] ?? or,
    );
  return v;
};
/** How `e` looks (or its `::before` and so on), given how what it is in looks. Null: no rule makes such a part. */
export function styleOf(e: El, up: Style | null, part = ''): Style | null {
  const said: Style = {};
  const loud: Style = {};
  let any = false;
  for (const r of rules) {
    if (r.part !== part || !r.test(e) || !fits(media.get(r)!)) continue;
    any = true;
    for (const [name, v, must] of r.says) (must ? loud : said)[name] = v;
    // A later short form undoes an earlier long one, so they are taken apart in the order they come.
    for (const [name, v, must] of r.says)
      for (const [n, x] of v.includes('var(') ? [] : long(name, v)) (must ? loud : said)[n] = x;
    for (const [name, v, must] of r.says)
      if (v.includes('var('))
        for (const [n] of long(name, v)) if (n !== name) (must ? loud : said)[n] = `\u0001${name}\u0001${v}`;
  }
  if (part && !any) return null;
  if (!part) for (const [n, v] of e.own) for (const [k, x] of long(n, v)) said[k] = x;
  const run = /^(\S+) .*\b(both|forwards)\b/.exec(said.animation ?? '');
  for (const [n, v] of (run && ends.get(run[1]!)) ?? []) for (const [k, x] of long(n, v)) said[k] = x;
  Object.assign(said, loud);
  const s: Style = {};
  for (const n of HANDED_DOWN) s[n] = up?.[n] ?? FIRST[n]!;
  if (up) for (const n in up) if (n.startsWith('--')) s[n] = up[n]!;
  for (const n in said) if (n.startsWith('--')) s[n] = said[n]!;
  for (const n in said) {
    if (n.startsWith('--')) continue;
    let v = said[n]!;
    if (v[0] === '\u0001') {
      const [, from, raw] = v.split('\u0001');
      v = long(from!, fill(raw!, s)).find(([k]) => k === n)?.[1] ?? '';
    } else v = fill(v, s);
    if (v === 'inherit') v = up?.[n] ?? FIRST[n] ?? '';
    s[n] = v;
  }
  // Sizes given in letters go by the letters of what it is in.
  const was = parseFloat(up?.['font-size'] ?? '16');
  s['font-size'] = `${length(s['font-size']!, was)(was)}px`;
  if (/em$/.test(s['letter-spacing']!)) s['letter-spacing'] = `${length(s['letter-spacing']!, em(s))(0)}px`;
  for (const n in s) if (s[n] === 'currentColor') s[n] = s.color!;
  return s;
}
export const em = (s: Style): number => parseFloat(s['font-size']!);

// ---- Lengths ----
type Size = (whole: number) => number;
const lengths = new Map<string, Size>();
/** `12px`, `50%`, `min(560px, 100%)`, `calc(100% - 2em)`: how much it is, when a hundred percent is `whole`. */
export function length(s: string, letter: number): Size {
  const key = `${letter}|${view.w}|${view.h}|${s}`;
  let f = lengths.get(key);
  if (!f) lengths.set(key, (f = work(s.trim(), letter)));
  return f;
}
function work(s: string, letter: number): Size {
  const call = /^(min|max|clamp|calc|env|)\(([^]*)\)$/.exec(s);
  if (call) {
    const [, name, inside] = call;
    const all = split(inside!, /,/).map((x) => (name === 'env' ? () => 0 : sum(x, letter)));
    if (name === 'calc' || !name) return all[0]!;
    if (name === 'env') return () => 0;
    if (name === 'min') return (w) => Math.min(...all.map((f) => f(w)));
    if (name === 'max') return (w) => Math.max(...all.map((f) => f(w)));
    return (w) => Math.max(all[0]!(w), Math.min(all[1]!(w), all[2]!(w)));
  }
  const [, n, unit] = /^(-?[\d.]+(?:e-?\d+)?)(px|em|rem|%|vw|vh|fr)?$/.exec(s) ?? [];
  if (n === undefined) return () => 0;
  const v = parseFloat(n);
  if (unit === '%') return (w) => (v / 100) * w;
  const k = { em: letter, rem: view.rem, vw: view.w / 100, vh: view.h / 100 }[unit ?? ''] ?? 1;
  return () => v * k;
}
/** `100% - 16px`, `8px + (100% - 16px) * 0.4`: times and divided by go first. */
function sum(s: string, letter: number): Size {
  const parts = split(s, /\s/);
  const all: [boolean, Size][] = [[false, work(parts[0]!, letter)]];
  for (let i = 1; i + 1 < parts.length; i += 2) {
    const [how, b] = [parts[i], work(parts[i + 1]!, letter)];
    if (how === '+' || how === '-') {
      all.push([how === '-', b]);
      continue;
    }
    const a = all.at(-1)![1];
    all.at(-1)![1] = how === '*' ? (w) => a(w) * b(w) : (w) => a(w) / b(w);
  }
  if (all.length === 1) return all[0]![1];
  return (w) => all.reduce((n, [less, f]) => (less ? n - f(w) : n + f(w)), 0);
}
