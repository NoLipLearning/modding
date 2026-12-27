/**
 * The window a page is in: the mouse, the keys, the list a field opens, and when to lay out and paint again. What a browser
 * does around a page, for the elements of dom.ts. Unity hands over what the player does.
 */
import { hands, held } from '../web';
import type { Canvas } from '../page';
import { host } from './around';
import { now as at, skipped, view } from './css';
import { body, El, page as state, root, send, sizes } from './dom';
import { arrange, ruler, scrolls, spoken, turned, unknown, wide, type Box } from './layout';
import { byLayer, caret, draw, lifted, THUMB, unpainted } from './paint';

// ---- The list that a field opens ----
let open: { field: El; list: El } | null = null;
function shut(): void {
  open?.list.remove();
  open = null;
}
function drop(field: El): void {
  const list = new El('div');
  list.className = 'pickList';
  const row = (o: El) => {
    const r = new El('div');
    r.className = 'pickRow';
    r.textContent = o.textContent;
    r.dataset.value = o.value;
    r.toggleAttribute('data-off', o.disabled);
    r.toggleAttribute('data-on', o.value === field.value);
    r.addEventListener('click', () => !o.disabled && take(field, o.value));
    return r;
  };
  for (const c of field.children) {
    if (c.tag !== 'optgroup') {
      list.append(row(c));
      continue;
    }
    const h = new El('div');
    h.className = 'pickHead';
    h.textContent = c.label;
    list.append(h, ...c.children.map(row));
  }
  const { x, y, w, h } = field.box;
  // Below it, or above it if there is more room.
  const [high, under] = [view.h / zoom, view.h / zoom - y - h - 8];
  const up = under < 260 && y > under;
  list.style.left = `${x}px`;
  list.style.width = `${w}px`;
  if (up) list.style.bottom = `${high - y + 2}px`;
  else list.style.top = `${y + h + 2}px`;
  list.style.setProperty('max-height', `${Math.min(420, up ? y - 8 : under)}px`);
  body.append(list);
  open = { field, list };
  lay();
  show(list.querySelector('[data-on]'));
}
function take(field: El, value: string): void {
  shut();
  if (field.value === value) return;
  field.value = value;
  field.tell('input');
  field.tell('change');
}
/** Another choice, `by` further on. */
function step(field: El, by: number): void {
  const all = field.options.filter((o) => !o.disabled);
  const to = all[Math.max(0, Math.min(all.length - 1, all.findIndex((o) => o.value === field.value) + by))];
  if (!to) return;
  if (!open) return take(field, to.value);
  const rows = open.list.querySelectorAll('.pickRow');
  const real = field.options.filter((o) => !o.disabled);
  const on = open.list.querySelector('[data-on]')?.dataset.value;
  const next =
    real[Math.max(0, Math.min(real.length - 1, real.findIndex((o) => o.value === on) + by))]!.value;
  for (const r of rows) r.toggleAttribute('data-on', r.dataset.value === next);
  lay();
  show(open.list.querySelector('[data-on]'));
}

// ---- Laying out and painting ----
let zoom = 1;
let sharp = 1;
let top: Box | null = null;
function lay(): void {
  // The game itself says how big its menus are (ui/uiScale.ts), when the window changes or the player picks.
  zoom = Number(root.style['--ui']) || 1;
  ruler.dots = zoom * sharp;
  top = arrange(root, view.w / zoom, view.h / zoom);
}
state.lay = lay;
/** The box you see at this spot: the last one painted there. */
function under(x: number, y: number): El {
  let found = body;
  const look = (b: Box, x: number, y: number) => {
    if (b.text !== undefined || b.s.visibility === 'hidden') return;
    const m = turned(b);
    if (m) {
      // Something hangs askew: where on it would this spot be, if it hung straight?
      const [p, q, n] = [x - m[4], y - m[5], m[0] * m[3] - m[1] * m[2]];
      if (!n) return;
      [x, y] = [(m[3] * p - m[2] * q) / n, (m[0] * q - m[1] * p) / n];
    }
    const areas = b.marks.length ? b.marks : [b];
    const on = areas.some((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
    if (on && b.el && b.s['pointer-events'] !== 'none') found = b.el;
    if ((b.s.overflow ?? 'visible') !== 'visible' && !on) return;
    for (const k of [...b.kids.filter((k) => !lifted(k)), ...byLayer(b.kids.filter(lifted))]) look(k, x, y);
  };
  if (top) look(top, x, y);
  return found;
}
/** Scrolls until it can be seen. */
function show(e: El | null): void {
  for (let up = e?.parent; e && up; up = up.parent) {
    const b = find(up);
    if (!b || !scrolls(b)) continue;
    const [top, end] = [b.y + b.b[0]! + 6, b.y + b.h - b.b[2]! - 6];
    if (e.box.y < top) up.scrollTop -= top - e.box.y;
    else if (e.box.y + e.box.h > end) up.scrollTop += Math.min(e.box.y + e.box.h - end, e.box.y - top);
    state.changed = true;
    lay();
  }
}
function find(e: El, b = top): Box | null {
  if (!b || b.el === e) return b;
  for (const k of b.kids) {
    const f = find(e, k);
    if (f) return f;
  }
  return null;
}
const seen = (e: El) => !!find(e);

// ---- The mouse and the keys ----
const mouse = { x: 0, y: 0, over: body as El, down: null as El | null };
at.hover = (e) => e.contains(mouse.over);
at.ring = (e) => state.ring && state.focus === e;
at.top = (e) => e === root;
at.within = (e) => e.contains(state.focus);
const typing = () => (state.focus?.types ? state.focus : null);
const slider = (e: El | null) => (e?.tag === 'input' && e.type === 'range' && !e.disabled ? e : null);
function slide(e: El, to: number): void {
  const [min, max, by] = [Number(e.min || 0), Number(e.max || 100), Number(e.step || 1)];
  const v = String(Math.max(min, Math.min(max, min + Math.round((to - min) / by) * by)));
  if (e.value === v) return;
  e.value = v;
  e.tell('input');
}
function drag(): void {
  const e = slider(mouse.down);
  if (!e) return;
  const part = (mouse.x - e.box.x - THUMB / 2) / (e.box.w - THUMB);
  slide(e, Number(e.min || 0) + part * (Number(e.max || 100) - Number(e.min || 0)));
}
/** Which letter the mouse is nearest to. */
function letterAt(e: El, x: number): number {
  const s = find(e)?.s;
  if (!s) return e.value.length;
  let [best, least] = [0, Infinity];
  for (let i = 0; i <= e.value.length; i++) {
    const far = Math.abs(where(e, i) - x);
    if (far < least) [best, least] = [i, far];
  }
  return best;
}
function where(e: El, i: number): number {
  const b = find(e)!;
  const word = (n: number) => wide(spoken(e.value.slice(0, n), b.s), b.s);
  const room = b.w - b.b[1]! - b.b[3]! - b.p[1]! - b.p[3]!;
  const left = b.x + b.b[3]! + b.p[3]!;
  return (
    left + (b.s['text-align'] === 'center' ? Math.max(0, (room - word(e.value.length)) / 2) : 0) + word(i)
  );
}
function edit(e: El, text: string, back = 0): void {
  const most = Number(e.getAttribute('maxlength') ?? Infinity);
  const [a, b] = [e.value.slice(0, Math.max(0, caret.at - back)), e.value.slice(caret.at)];
  const put = [...text].filter((c) => c >= ' ' && c !== '\u007f').join('').slice(0, Math.max(0, most - a.length - b.length)); // prettier-ignore
  if (!put && !back) return;
  e.value = a + put + b;
  caret.at = a.length + put.length;
  wake();
  e.tell('input');
}
/** The line you type at blinks, starting with there. */
let blink = 0;
let time = 0;
function wake(): void {
  blink = time;
  state.changed = true;
}
function focus(e: El, ring: boolean): void {
  if (state.focus !== e) {
    state.focus?.blur();
    e.focus();
    caret.at = e.value.length;
  }
  state.ring = ring || !!typing();
  wake();
}
function next(by: number): void {
  const all = [...body.all()].filter((e) => e.canFocus && seen(e));
  if (!all.length) return;
  const i = state.focus ? all.indexOf(state.focus) : by > 0 ? -1 : 0;
  const to = all[(i + by + all.length) % all.length]!;
  focus(to, true);
  show(to);
}
function hover(): void {
  const over = under(mouse.x, mouse.y);
  if (over === mouse.over) return;
  over.tell('mouseover', { relatedTarget: mouse.over });
  mouse.over = over;
  state.changed = true;
  const row = over.closest('.pickRow');
  if (row && !row.disabled)
    for (const r of open?.list.querySelectorAll('.pickRow') ?? []) r.toggleAttribute('data-on', r === row);
}

const NAMES: Record<string, string> = { Space: ' ', NumpadEnter: 'Enter', Backquote: '`', ShiftLeft: 'Shift', ShiftRight: 'Shift', ControlLeft: 'Control', ControlRight: 'Control' }; // prettier-ignore
/** The name of a key's sign, as a browser gives it, from the name of the key. */
const sign = (code: string, shift: boolean) => {
  const one = /^(?:Key|Digit|Numpad)([A-Z\d])$/.exec(code)?.[1];
  return one ? (shift ? one : one.toLowerCase()) : (NAMES[code] ?? code);
};
/** Where a browser would say the mouse is: on something of the page, or on the picture behind it. */
const onPage = () => mouse.over !== body && mouse.over !== root;
/** The picture on the screen has something of the page in it. */
let painted = false;

const tell = () =>
  Object.assign(globalThis, { innerWidth: view.w, innerHeight: view.h, devicePixelRatio: sharp });
tell();

export const door = {
  /** How big the window is, in the units a browser counts in; `dots`: dots of the screen for each of them. */
  size(w: number, h: number, dots = 1): void {
    if (view.w === w && view.h === h && sharp === dots) return;
    [view.w, view.h, sharp] = [w, h, dots];
    tell();
    send('resize');
    state.changed = true;
  },
  /** The mouse is there now, and came this far. While the game holds the mouse (`held`), only the way counts. */
  move(x: number, y: number, dx = 0, dy = 0): void {
    if (held()) return hands.move(dx, dy);
    [mouse.x, mouse.y] = [x / zoom, y / zoom];
    if (mouse.down) drag();
    hover();
    if (dx || dy) hands.move(dx, dy);
  },
  /** A button: 0 left, 1 middle, 2 right. */
  button(which: number, down: boolean): void {
    if (down) send('pointerdown', { button: which });
    if (held() || (!mouse.down && !onPage())) {
      if (down) {
        shut();
        state.focus?.blur();
      }
      return hands.button(which, down);
    }
    if (which) return;
    if (down) {
      const e = mouse.over;
      if (open && !open.list.contains(e)) {
        const same = open.field === e;
        shut();
        if (same) return;
      }
      mouse.down = e;
      let f: El | null = e;
      while (f && !f.canFocus) f = f.parent;
      if (f) focus(f, false);
      else state.focus?.blur();
      const t = typing();
      if (t) caret.at = letterAt(t, mouse.x);
      else if (e.tag === 'select' && !e.disabled) drop(e);
      drag();
      return;
    }
    const e = mouse.down;
    mouse.down = null;
    if (!e || !e.isConnected || !(e === mouse.over || e.contains(mouse.over) || mouse.over.contains(e)))
      return;
    if (slider(e)) e.tell('change');
    else e.press();
  },
  /** The wheel; down is more than 0. */
  wheel(by: number): void {
    if (held()) return hands.scroll(by);
    for (let e: El | null = mouse.over; e; e = e.parent) {
      const b = find(e);
      if (!b || !scrolls(b)) continue;
      const was = e.scrollTop;
      e.scrollTop += by / zoom;
      lay();
      if (e.scrollTop === was) continue;
      state.changed = true;
      return hover();
    }
    hands.scroll(by);
  },
  /** A key by the name a browser gives it: `KeyW`, `Enter`, `Tab`. What is typed also comes through `type`. */
  key(code: string, down: boolean, more: { shift?: boolean; ctrl?: boolean; repeat?: boolean } = {}): void {
    const { shift = false, ctrl = false, repeat = false } = more;
    const key = sign(code, shift);
    if (down && open) {
      if (key === 'Escape' || key === 'Tab') shut();
      else if (key === 'ArrowDown' || key === 'ArrowUp') step(open.field, key === 'ArrowDown' ? 1 : -1);
      else if (key === 'Enter' || key === ' ')
        take(open.field, open.list.querySelector('[data-on]')!.dataset.value!);
      return;
    }
    const e = state.focus;
    const says = { key, code, repeat, shiftKey: shift, ctrlKey: ctrl, metaKey: false, altKey: false };
    if (!(e ?? body).tell(down ? 'keydown' : 'keyup', says) || !down || held()) return;
    // From here on: what a browser does by itself.
    if (key === 'Tab') return next(shift ? -1 : 1);
    const t = typing();
    if (t) {
      if (key === 'Backspace' && caret.at) edit(t, '', 1);
      else if (key === 'Delete' && caret.at < t.value.length) {
        caret.at++;
        edit(t, '', 1);
      } else if (key === 'ArrowLeft') caret.at = Math.max(0, caret.at - 1);
      else if (key === 'ArrowRight') caret.at = Math.min(t.value.length, caret.at + 1);
      else if (key === 'Home') caret.at = 0;
      else if (key === 'End') caret.at = t.value.length;
      else if (key.toLowerCase() === 'v' && ctrl) edit(t, host()?.Paste() ?? '');
      return wake();
    }
    const by = { ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1, ArrowUp: -1 }[key];
    if (by && e?.tag === 'select') return step(e, by);
    const s = slider(e);
    if (by && s)
      return slide(
        s,
        Number(s.value) + (key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : by) * Number(s.step || 1),
      );
    if (key !== 'Enter' && key !== ' ') return;
    if (e?.tag === 'select') drop(e);
    else e?.click();
  },
  /** What was typed, as text. */
  type(text: string): void {
    const t = typing();
    if (t && !held()) edit(t, text);
  },
  /** Another window came to the front. */
  away: hands.away,
  /** The mouse got free without the game asking for it. */
  loose: hands.loose,
  /** Does the game hold the mouse? Then Unity hides it and keeps it in the window. */
  held,
  /** Which arrow the mouse should be: `pointer` over something to press, `text` over a field. */
  cursor(): string {
    if (mouse.over.types) return 'text';
    return mouse.over.closest('button, a, summary, select, label, .pickRow') ? 'pointer' : 'default';
  },
  /** Something of the page is on the screen, over the game's own picture. */
  shows: (): boolean => painted,
  /** For the check: what the style sheet asked for that nobody here can do. */
  missing: (): string => JSON.stringify({ layout: [...unknown], paint: [...unpainted], rules: skipped }),
  /** For the check: where something is, in the units of the window. */
  where(sel: string): string {
    const b = root.querySelector(sel)?.box;
    return b ? JSON.stringify([b.x * zoom, b.y * zoom, b.w * zoom, b.h * zoom]) : '';
  },
};
let wasBelow = '';
/**
 * Once a picture, after the game had its turn. It gives nothing new to paint when nothing changed. `below` is the on-screen
 * display: while something of the page is on the screen, both are painted on the one sheet.
 */
export function paintPage(now: number, below: Canvas): void {
  time = now;
  const on = (now - blink) % 1.06 < 0.53;
  if (typing() && on !== caret.shown) state.changed = true;
  caret.shown = on;
  const changed = state.changed;
  if (changed) {
    state.changed = false;
    lay();
    sizes();
    hover();
    if (state.changed) lay();
    state.changed = false;
    painted = !!top && top.kids.some((b) => b.kids.some((k) => k.el && k.w > 0 && k.h > 0));
  }
  const is = painted ? below.orders.join() : '';
  if (!changed && is === wasBelow) return;
  wasBelow = is;
  draw(top, view.w, view.h, zoom, sharp, painted ? below : undefined);
}
