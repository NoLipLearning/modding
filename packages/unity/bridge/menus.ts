/**
 * The menus. The browser game's own page (index.html), style sheet (styles.css) and code (ui/coopPanel.ts and the rest) run
 * here unchanged, on the small stand-in for a web page in `ui/`; Unity paints the result (`globalThis.hosts.menu`) and hands
 * over the mouse and the keys. So far one screen as a trial: co-op. Unity's door is `globalThis.menus`.
 */
import { coop, lobby } from './net';
import { ring } from './web';
import { body, El, make, page as state, root, type Page } from './ui/dom';
import { now as at, skipped, use, view, type Rule } from './ui/css';
import { arrange, ruler, scrolls, spoken, unknown, wide, type Box } from './ui/layout';
import { caret, draw, THUMB, unpainted } from './ui/paint';
import { html, sheets } from 'the-page';
import { LONG_SHIFT_LENGTH, type MissionPick } from '@ci/sim';
import { CASE_INCIDENTS, incidentById, PLAY_INCIDENTS, REAL_CALLS } from '../../client/src/content';
import { hordeFound } from '../../client/src/hordeHud';
import { loadSave } from '../../client/src/saves';
import { loadSettings, saveSettings } from '../../client/src/settings';
import { bindActPicks } from '../../client/src/ui/actScene';
import { caseOpen } from '../../client/src/ui/cases';
import { bindCoopPanel, type CoopPanel } from '../../client/src/ui/coopPanel';
import { menuScale } from '../../client/src/ui/uiScale';

type Any = Record<string, unknown>;
const g = globalThis as unknown as Any;
type Host = { Copy(text: string): void; Paste(): string };
const host = () => (g.hosts as { menu?: Host } | undefined)?.menu;

// ---- The rest of a web page that these files lean on ----
/** Of a web address, the parts that the co-op files read and change. */
g.URL = class {
  protocol = '';
  host = '';
  pathname = '/';
  search = '';
  static createObjectURL = () => '';
  static revokeObjectURL = () => {};
  readonly searchParams = {
    set: (k: string, v: string) =>
      void (this.search += `${this.search ? '&' : '?'}${k}=${encodeURIComponent(v)}`),
  };
  constructor(text: string) {
    const m = /^([a-z]+:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?/i.exec(text);
    if (m) [this.protocol, this.host, this.pathname, this.search] = [m[1]!, m[2]!, m[3] || '/', m[4] ?? ''];
    else this.pathname = text;
  }
  get href() {
    return this.toString();
  }
  toString() {
    return this.protocol ? `${this.protocol}//${this.host}${this.pathname}${this.search}` : this.pathname;
  }
};
/** Is the co-op server up? A line to it tells the same as its own health page. Everything else is a file. */
const files = g.fetch as (what: unknown) => Promise<unknown>;
g.fetch = (what: unknown) =>
  typeof what === 'string' && what.endsWith('/health') ? lobby.answers().then((ok) => ({ ok })) : files(what);
// An invite is a link to the online game: whoever gets it can play in a browser at once.
Object.assign(g.location as Any, { protocol: 'app:', href: 'https://critical-incident.onrender.com/' });
(g.navigator as Any).clipboard ??= {
  writeText: async (s: string) => {
    if (!host()) throw new Error('nowhere to copy to');
    host()!.Copy(s);
  },
};

/** Only the microphone's bar asks for this, and there is no microphone here yet. */
g.cancelAnimationFrame ??= () => {};

// ---- The page ----
use(...(sheets as Rule[][]));
for (const n of html as Page[]) body.append(make(n));
const $ = (id: string) => root.querySelector(`#${id}`)!;
const menu = $('menu');
const front = menu.children[0]!;
menu.hidden = true;
menu.dataset.screen = 'coop';

const settings = loadSettings();
/** A story call or another one that is not on the usual list. */
let special: string | null = null;
const SPIKE_STRIP = 'spike-strip';
/** What menu.ts does for this list, which it cannot do here without all the other screens. */
function fillCalls(): void {
  const list = $('coopCallSel');
  const option = (text: string, value: string) => {
    const o = new El('option');
    o.textContent = text;
    o.setAttribute('value', value);
    return o;
  };
  const save = loadSave();
  const group = (label: string, all: El[]) => {
    const e = new El('optgroup');
    e.label = label;
    e.append(...all);
    list.append(e);
  };
  list.replaceChildren(
    ...PLAY_INCIDENTS.map((i) => option(`${String(i.mission).padStart(2, '0')} — ${i.title}`, i.id)),
  );
  group(
    'Case board (story calls)',
    CASE_INCIDENTS.map((i) => {
      const c = incidentById(i.id).case;
      const open = !!c && caseOpen(c, save);
      const o = option(`${open ? '' : '(locked) '}${i.case?.title ?? i.title}`, i.id);
      o.disabled = !open;
      return o;
    }),
  );
  group('Real Calls', REAL_CALLS.map((c) => option(c.title.split(':')[0]!, c.id))); // prettier-ignore
  group('Chase', [option('Spike Strip', SPIKE_STRIP)]);
  list.value =
    special ??
    (PLAY_INCIDENTS.some((i) => i.id === settings.mission) ? settings.mission : PLAY_INCIDENTS[0]!.id);
}
$('coopCallSel').addEventListener('change', () => {
  const id = $('coopCallSel').value;
  const usual = PLAY_INCIDENTS.some((i) => i.id === id);
  special = usual ? null : id;
  if (!usual) return;
  settings.mission = id;
  saveSettings(settings);
});

/** The picks of app.ts. */
const pick = (): MissionPick => {
  const { ragdoll } = settings;
  if (special === SPIKE_STRIP)
    return {
      incidentId: settings.mission,
      driverMode: settings.driver,
      ragdoll,
      shift: { pursuitRun: true },
    };
  return {
    incidentId: special ?? settings.mission,
    driverMode: special ? 'random' : settings.driver,
    ragdoll,
  };
};
const horde = (): MissionPick => {
  const { shift: _, ...p } = pick();
  return { ...p, horde: true, driverMode: 'comply' };
};
const mods = () => (settings.mutators.length ? { mods: settings.mutators } : {});
/** How loud each friend is, and who is muted: kept for when their voices get here. */
const loud = new Map<string, number>();
const muted = new Set<string>();
let panel: CoopPanel | null = null;
function bind(): CoopPanel {
  fillCalls();
  bindActPicks((act) => coop.start({ incidentId: 'traffic-stop', act }));
  return bindCoopPanel(coop, settings, {
    mute: (id, on) => void (on ? muted.add(id) : muted.delete(id)),
    muted: (id) => muted.has(id),
    setVolume: (id, v) => void loud.set(id, v),
    volume: (id) => loud.get(id) ?? 1,
    host: (name) => coop.host(name, pick()),
    join: (code, name) => coop.join(code, name),
    start: () => coop.start(pick()),
    startShift: () =>
      coop.start({
        ...pick(),
        shift: { ...mods(), ...(settings.longShift ? { length: LONG_SHIFT_LENGTH } : {}) },
      }),
    startRoam: () => coop.start({ ...pick(), shift: { freeRoam: true, ...mods() } }),
    startHorde: () => coop.start(horde()),
    hordeFound,
    stepIn: () => coop.stepIn(),
    leave: () => (g.coop as { leave(): void }).leave(),
    save: () => saveSettings(settings),
  });
}
/** Which of the screens' "Back" buttons was pressed, until Unity asks. */
let wants = '';
for (const b of menu.querySelectorAll('[data-go]'))
  b.addEventListener('click', () => (wants = b.dataset.go!));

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
  zoom = menuScale(settings, view.w, view.h);
  if (root.style['--ui'] !== String(zoom)) root.style.setProperty('--ui', String(zoom));
  ruler.dots = zoom * sharp;
  top = arrange(root, view.w / zoom, view.h / zoom);
}
/** The box you see at this spot: the last one painted there. */
function under(x: number, y: number): El {
  let found = body;
  const look = (b: Box) => {
    if (b.text !== undefined) return;
    const areas = b.marks.length ? b.marks : [b];
    const on = areas.some((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
    if (on && b.el) found = b.el;
    if ((b.s.overflow ?? 'visible') !== 'visible' && !on) return;
    b.kids.forEach(look);
  };
  if (top) look(top);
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
const typing = () => (state.focus?.tag === 'input' && state.focus.type === 'text' ? state.focus : null);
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
  mouse.over = over;
  state.changed = true;
  const row = over.closest('.pickRow');
  if (row && !row.disabled)
    for (const r of open?.list.querySelectorAll('.pickRow') ?? []) r.toggleAttribute('data-on', r === row);
}

const isOpen = () => !menu.hidden;
const door = {
  /** Opens a menu. So far there is only 'coop'. */
  open(name = 'coop'): void {
    if (name !== 'coop') throw new Error(`there is no ${name} screen yet`);
    fillCalls();
    front.hidden = false;
    menu.hidden = false;
    wants = '';
  },
  close(): void {
    shut();
    state.focus?.blur();
    menu.hidden = true;
    front.hidden = true;
  },
  on: isOpen,
  /** The screen that a "Back" button asked for ('home'), once. Empty: nobody pressed one. */
  wants(): string {
    const w = wants;
    wants = '';
    return w;
  },
  /** How big the window is, in the units a browser counts in; `dots`: dots of the screen for each of them. */
  size(w: number, h: number, dots = 1): void {
    if (view.w === w && view.h === h && sharp === dots) return;
    [view.w, view.h, sharp] = [w, h, dots];
    state.changed = true;
  },
  move(x: number, y: number): void {
    if (!isOpen()) return;
    [mouse.x, mouse.y] = [x / zoom, y / zoom];
    if (mouse.down) drag();
    hover();
  },
  /** The left button. */
  button(down: boolean): void {
    if (!isOpen()) return;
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
    else (e.closest('button, summary, a, label') ?? e).click();
  },
  /** The wheel; down is more than 0. */
  wheel(by: number): void {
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
  },
  /** A key by the name a browser gives it: `Enter`, `Tab`, `ArrowLeft`, `Backspace`. Letters come through `type`. */
  key(key: string, shift = false, ctrl = false): void {
    if (!isOpen()) return;
    const e = state.focus;
    const t = typing();
    if (open) {
      if (key === 'Escape' || key === 'Tab') return shut();
      if (key === 'ArrowDown' || key === 'ArrowUp') return step(open.field, key === 'ArrowDown' ? 1 : -1);
      if (key === 'Enter' || key === ' ')
        take(open.field, open.list.querySelector('[data-on]')!.dataset.value!);
      return;
    }
    if (key === 'Tab') return next(shift ? -1 : 1);
    if ((e ?? body).tell('keydown', { key, code: key }) === false) return;
    if (key === 'Escape') return front.querySelector('.back')?.click();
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
    if (isOpen() && t) edit(t, text);
  },
  /** Which arrow the mouse should be: `pointer` over something to press, `text` over a field. */
  cursor(): string {
    if (typing() && mouse.over === state.focus) return 'text';
    if (mouse.over.tag === 'input' && mouse.over.type === 'text') return 'text';
    return mouse.over.closest('button, a, summary, select, .pickRow') ? 'pointer' : 'default';
  },
  /** Once a picture while a menu is open. It gives nothing new to paint when nothing changed. */
  frame(now: number): void {
    time = now;
    ring(now);
    follow();
    if (!isOpen()) {
      if (painted) draw(null, view.w, view.h, 1, sharp);
      painted = false;
      return;
    }
    const on = (now - blink) % 1.06 < 0.53;
    if (typing() && on !== caret.shown) state.changed = true;
    caret.shown = on;
    if (!state.changed) return;
    state.changed = false;
    lay();
    hover();
    if (state.changed) lay();
    draw(top, view.w, view.h, zoom, sharp);
    state.changed = false;
    painted = true;
  },
  /** For the check: what the style sheet asked for that nobody here can do. */
  missing: (): string => JSON.stringify({ layout: [...unknown], paint: [...unpainted], rules: skipped }),
  /** For the check: where something is, in the units of the window. */
  where(sel: string): string {
    const b = root.querySelector(sel)?.box;
    return b ? JSON.stringify([b.x * zoom, b.y * zoom, b.w * zoom, b.h * zoom]) : '';
  },
};
let painted = false;
/** The lobby hears of every change in the room, and closes when the call starts. */
let was = '';
let read = '';
function follow(): void {
  panel ??= bind();
  const is = JSON.stringify([
    coop.status,
    coop.code,
    coop.isHost,
    coop.canStepIn,
    coop.players.map((p) => [p.id, p.name]),
  ]);
  if (is !== was) {
    const began = coop.status === 'playing' && !was.startsWith('["playing"');
    was = is;
    panel.refresh();
    if (began && !coop.canStepIn) door.close();
  }
  const text = lobby.text();
  if (text !== read && text) panel.status(text);
  read = text;
}
g.menus = door;
export type MenusDoor = typeof door;
