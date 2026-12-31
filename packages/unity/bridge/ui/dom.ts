/**
 * The part of a web page's elements that the browser game's menus use, so that its `ui/*.ts` files run unchanged.
 * Nothing is drawn here: css.ts says how things look, layout.ts where they go, and paint.ts paints them.
 */
import { download, host, Text } from './around';
import { matches, split } from './css';
import { Canvas, ORDERS } from '../page';

/** Something changed, so the page has to be laid out and painted again. */
export const page = {
  changed: true,
  focus: null as El | null,
  ring: false,
  /** Nobody has laid it out since the last change. */
  stale: true,
  /** How often it was laid out. */
  turn: 0,
  /** Lays it out; window.ts puts it here. */
  lay: () => {},
};
const touch = () => void (page.changed = page.stale = true);

export type Event = {
  type: string;
  target: El;
  currentTarget: El;
  key?: string;
  code?: string;
  relatedTarget?: El | null;
  defaultPrevented: boolean;
  stopped: boolean;
  preventDefault(): void;
  stopPropagation(): void;
};
type Hear = (e: Event) => void;
export class Words {
  parent: El | null = null;
  constructor(public data: string) {}
  get textContent(): string {
    return this.data;
  }
  set textContent(s: string) {
    if (this.data === s) return;
    this.data = s;
    touch();
  }
  remove(): void {
    this.parent?.drop(this);
  }
}
export type Node = El | Words;
type Watch = { names?: string[]; tell: () => void };

/** `moved`: what its own `transform` does to the page, as a canvas counts it. */
type Place = { x: number; y: number; w: number; h: number; moved?: Matrix };
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];
const NOWHERE: Place = { x: 0, y: 0, w: 0, h: 0 };
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const BUTTONS = new Set(['button', 'summary']);
const FIELDS = new Set(['input', 'select', 'a', 'textarea']);
/** What only the element itself hears of. */
const ALONE = new Set(['focus', 'blur', 'mouseenter', 'mouseleave', 'resize', 'load', 'error', 'ended']);
/** The field that asked the player for a file. */
let waiting: El | null = null;
/** The player picked a file with this in it. */
export function picked(text: string): void {
  if (!waiting) return;
  waiting.files = [new Text([text])];
  waiting.tell('change');
}
/** An attribute that code reads and writes as a property of the same name. */
const plain = (name: string) => ({
  get(this: El) {
    return this.getAttribute(name) ?? '';
  },
  set(this: El, v: unknown) {
    this.setAttribute(name, String(v));
  },
});
const flag = (name: string) => ({
  get(this: El) {
    return this.hasAttribute(name);
  },
  set(this: El, v: unknown) {
    this.toggleAttribute(name, !!v);
  },
});

export class El {
  parent: El | null = null;
  readonly childNodes: Node[] = [];
  readonly attrs = new Map<string, string>();
  private readonly ears = new Map<string, Set<Hear>>();
  readonly watches: Watch[] = [];
  /** What somebody typed or picked; until then the attribute counts. */
  private typed: string | null = null;
  private ticked: string | null = null;
  /** Where it was painted last, in the page's own units, and how far its inside is scrolled. */
  /** Where layout.ts put it, and at which turn; nowhere, if it had no part in the last one. */
  private at: Place & { turn: number } = { ...NOWHERE, turn: -1 };
  get box() {
    return this.at.turn === page.turn ? this.at : NOWHERE;
  }
  set box(b: Place) {
    this.at = { ...b, turn: page.turn };
  }
  /** As a browser answers it: with everything that was changed until now. */
  private get real() {
    if (page.stale) page.lay();
    return this.box;
  }
  scrollTop = 0;
  tabIndex = 0;
  /** An `input` for files: what the player picked. */
  files: { text(): Promise<string> }[] | null = null;
  declare id: string;
  declare className: string;
  declare type: string;
  declare name: string;
  declare href: string;
  declare title: string;
  declare label: string;
  declare placeholder: string;
  declare min: string;
  declare max: string;
  declare step: string;
  declare hidden: boolean;
  declare disabled: boolean;
  declare open: boolean;
  constructor(readonly tag: string) {}
  get tagName(): string {
    return this.tag.toUpperCase();
  }

  // ---- Attributes ----
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  hasAttribute(name: string): boolean {
    return this.attrs.has(name);
  }
  setAttribute(name: string, v: string): void {
    if (this.attrs.get(name) === String(v)) return;
    this.attrs.set(name, String(v));
    if (name === 'style') this.wear(String(v));
    this.told(name);
  }
  removeAttribute(name: string): void {
    if (this.attrs.delete(name)) this.told(name);
  }
  toggleAttribute(name: string, on = !this.hasAttribute(name)): boolean {
    if (on) this.setAttribute(name, this.getAttribute(name) ?? '');
    else this.removeAttribute(name);
    return on;
  }
  private told(name: string): void {
    touch();
    for (const w of this.watches) if (!w.names || w.names.includes(name)) w.tell();
  }
  readonly classList = {
    list: () => this.className.split(/\s+/).filter(Boolean),
    contains: (c: string) => this.classList.list().includes(c),
    add: (...c: string[]) => void (this.className = [...new Set([...this.classList.list(), ...c])].join(' ')),
    remove: (...c: string[]) =>
      void (this.className = this.classList
        .list()
        .filter((x) => !c.includes(x))
        .join(' ')),
    toggle: (c: string, on = !this.classList.contains(c)) => {
      this.classList[on ? 'add' : 'remove'](c);
      return on;
    },
  };
  readonly dataset = new Proxy({} as Record<string, string>, {
    get: (_, k) => this.attrs.get(`data-${kebab(String(k))}`),
    set: (_, k, v) => (this.setAttribute(`data-${kebab(String(k))}`, String(v)), true),
    has: (_, k) => this.attrs.has(`data-${kebab(String(k))}`),
    deleteProperty: (_, k) => (this.removeAttribute(`data-${kebab(String(k))}`), true),
  });
  /** What code sets by hand, by its name in the style sheet. */
  readonly own = new Map<string, string>();
  readonly style = new Proxy({} as Record<string, string> & { setProperty(k: string, v: string): void }, {
    get: (_, k) => {
      if (k === 'setProperty') return (name: string, v: string) => this.dress(name, v);
      if (k === 'cssText') return [...this.own].map(([n, v]) => `${n}: ${v}`).join('; ');
      if (k === 'removeProperty') return (name: string) => this.dress(name, '');
      return this.own.get(kebab(String(k))) ?? '';
    },
    set: (_, k, v) => {
      if (k === 'cssText') this.wear(String(v));
      else this.dress(kebab(String(k)), String(v));
      return true;
    },
  });
  /** A whole `style="..."`. */
  private wear(text: string): void {
    this.own.clear();
    for (const one of split(text, /;/)) {
      const [name, ...v] = one.split(':');
      this.dress(name!.trim(), v.join(':').trim());
    }
    touch();
  }
  private dress(name: string, v: string): void {
    if ((this.own.get(name) ?? '') === v) return;
    if (v) this.own.set(name, v);
    else this.own.delete(name);
    touch();
  }

  // ---- The tree ----
  get children(): El[] {
    return this.childNodes.filter((n): n is El => n instanceof El);
  }
  /** Only what the game writes by hand (hordeHud.ts): words, `<br>`, and tags with a `style`. */
  set innerHTML(html: string) {
    this.textContent = '';
    let into: El = this; // eslint-disable-line @typescript-eslint/no-this-alias
    for (const [bit, end, tag, says] of html.matchAll(/<(\/?)([a-z]+)([^>]*)>|[^<]+/g)) {
      if (!tag) into.append(new Words(bit.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')));
      else if (end) into = into.parent ?? this;
      else {
        const e = new El(tag);
        for (const [, k, v] of says!.matchAll(/([\w-]+)="([^"]*)"/g)) {
          if (k === 'style') e.style.cssText = v!;
          else e.setAttribute(k!, v!);
        }
        into.append(e);
        if (tag !== 'br') into = e;
      }
    }
  }
  cloneNode(deep = false): El {
    const e = new El(this.tag);
    for (const [k, v] of this.attrs) e.setAttribute(k, v);
    if (deep)
      e.append(...this.childNodes.map((n) => (n instanceof El ? n.cloneNode(true) : new Words(n.data))));
    return e;
  }
  get offsetParent(): El | null {
    return this.real.w || this.real.h ? this.parent : null;
  }
  get childElementCount(): number {
    return this.children.length;
  }
  get firstChild(): Node | null {
    return this.childNodes[0] ?? null;
  }
  get lastChild(): Node | null {
    return this.childNodes.at(-1) ?? null;
  }
  get firstElementChild(): El | null {
    return this.children[0] ?? null;
  }
  get parentElement(): El | null {
    return this.parent;
  }
  get parentNode(): El | null {
    return this.parent;
  }
  get isConnected(): boolean {
    let e: El = this; // eslint-disable-line @typescript-eslint/no-this-alias
    while (e.parent) e = e.parent;
    return e === root;
  }
  contains(n: Node | null): boolean {
    for (let e = n; e; e = e.parent) if (e === this) return true;
    return false;
  }
  private put(at: number, more: (Node | string)[]): void {
    const nodes = more.map((n) =>
      typeof n === 'string'
        ? new Words(n)
        : (n as unknown) instanceof Canvas
          ? artOf(n as unknown as Canvas)
          : n,
    );
    for (const n of nodes) {
      const i = n.parent === this ? this.childNodes.indexOf(n) : -1;
      n.remove();
      if (i >= 0 && i < at) at--;
      n.parent = this;
      this.childNodes.splice(at++, 0, n);
    }
    touch();
  }
  append(...n: (Node | string)[]): void {
    this.put(this.childNodes.length, n);
  }
  appendChild<T extends Node>(n: T): T {
    this.append(n);
    return n;
  }
  prepend(...n: (Node | string)[]): void {
    this.put(0, n);
  }
  insertBefore<T extends Node>(n: T, before: Node | null): T {
    this.put(before ? this.childNodes.indexOf(before) : this.childNodes.length, [n]);
    return n;
  }
  before(...n: (Node | string)[]): void {
    this.parent?.put(this.parent.childNodes.indexOf(this), n);
  }
  after(...n: (Node | string)[]): void {
    this.parent?.put(this.parent.childNodes.indexOf(this) + 1, n);
  }
  replaceChildren(...n: (Node | string)[]): void {
    while (this.childNodes.length) this.childNodes.at(-1)!.remove();
    this.append(...n);
  }
  drop(n: Node): void {
    const i = this.childNodes.indexOf(n);
    if (i < 0) return;
    this.childNodes.splice(i, 1);
    n.parent = null;
    touch();
  }
  remove(): void {
    this.parent?.drop(this);
  }
  get textContent(): string {
    return this.childNodes.map((n) => n.textContent).join('');
  }
  set textContent(s: string | null) {
    // The same words again, as a lobby does every two seconds, are no reason to paint.
    const only = this.childNodes.length === 1 && this.childNodes[0] instanceof Words;
    if (only && this.textContent === s) return;
    if (!this.childNodes.length && !s) return;
    this.replaceChildren(...(s ? [String(s)] : []));
  }

  // ---- Looking around ----
  matches(sel: string): boolean {
    return matches(this, sel);
  }
  closest(sel: string): El | null {
    for (let e: El | null = this; e; e = e.parent) if (e.matches(sel)) return e; // eslint-disable-line @typescript-eslint/no-this-alias
    return null;
  }
  *all(): Generator<El> {
    for (const c of this.children) {
      yield c;
      yield* c.all();
    }
  }
  querySelectorAll(sel: string): El[] {
    return [...this.all()].filter((e) => e.matches(sel));
  }
  querySelector(sel: string): El | null {
    for (const e of this.all()) if (e.matches(sel)) return e;
    return null;
  }
  get offsetWidth(): number {
    return this.real.w;
  }
  get offsetHeight(): number {
    return this.real.h;
  }
  getBoundingClientRect() {
    // The menus are drawn larger on a big screen, and a browser tells where things are on the screen.
    const z = Number(root.style['--ui']) || 1;
    const at = this.real;
    let corners = [[at.x, at.y], [at.x + at.w, at.y], [at.x, at.y + at.h], [at.x + at.w, at.y + at.h]] as [number, number][]; // prettier-ignore
    // Something that hangs askew is as large as the straight box round it.
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    for (let u: El | null = this; u; u = u.parent) {
      const m = u.box.moved;
      if (m) corners = corners.map(([p, q]) => [m[0] * p + m[2] * q + m[4], m[1] * p + m[3] * q + m[5]]);
    }
    const [xs, ys] = [corners.map((c) => c[0] * z), corners.map((c) => c[1] * z)];
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    const [w, h] = [Math.max(...xs) - x, Math.max(...ys) - y];
    return { x, y, left: x, top: y, width: w, height: h, right: x + w, bottom: y + h };
  }

  // ---- Fields ----
  get options(): El[] {
    return this.querySelectorAll('option');
  }
  get value(): string {
    if (this.tag === 'option') return this.getAttribute('value') ?? this.textContent;
    if (this.tag === 'select') {
      const o = this.options;
      const mine = o.find((x) => x.value === this.typed) ?? o.find((x) => x.hasAttribute('selected'));
      return (mine ?? o.find((x) => !x.disabled) ?? o[0])?.value ?? '';
    }
    return this.typed ?? this.getAttribute('value') ?? '';
  }
  set value(v: string) {
    if (this.tag === 'option') {
      this.setAttribute('value', String(v));
      return;
    }
    if (this.typed === String(v)) return;
    this.typed = String(v);
    touch();
  }
  get checked(): boolean {
    return (this.ticked ?? (this.hasAttribute('checked') ? 'on' : '')) === 'on';
  }
  set checked(on: boolean) {
    // Of the round ones with the same name only one can be on.
    if (on && this.type === 'radio')
      for (const e of root.querySelectorAll('input'))
        if (e !== this && e.type === 'radio' && e.name === this.name && e.checked) e.ticked = '';
    this.ticked = on ? 'on' : '';
    touch();
  }

  // ---- What happens ----
  addEventListener(type: string, f: Hear): void {
    (this.ears.get(type) ?? this.ears.set(type, new Set()).get(type)!).add(f);
  }
  removeEventListener(type: string, f: Hear): void {
    this.ears.get(type)?.delete(f);
  }
  dispatchEvent(e: { type: string } & Partial<Event>): boolean {
    return this.tell(e.type, e);
  }
  /**
   * Up through everything it is in and out to the document and the window, as a page does. False when somebody said not to
   * do the usual thing.
   */
  tell(type: string, more: Partial<Event> = {}): boolean {
    const e = {
      ...more,
      type,
      timeStamp: performance.now(),
      target: this,
      defaultPrevented: false,
      stopped: false,
      preventDefault: () => void (e.defaultPrevented = true),
      stopPropagation: () => void (e.stopped = true),
      stopImmediatePropagation: () => void (e.stopped = true),
    } as Event;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the walk up starts here
    for (let at: El | null = this; at && !e.stopped; at = at.parent) {
      e.currentTarget = at;
      for (const f of [...(at.ears.get(type) ?? [])]) f.call(at, e);
      if (ALONE.has(type)) return !e.defaultPrevented;
    }
    if (!e.stopped && this.isConnected)
      for (const to of [doc, g]) (to.dispatchEvent as ((e: Event) => void) | undefined)?.(e);
    return !e.defaultPrevented;
  }
  /** Somebody let go of the mouse button on it: a word on a button presses the button. */
  press(): void {
    const to = this.closest('button, summary, a, label, input, select');
    if (to?.disabled) return;
    this.tap(to ?? this);
  }
  click(): void {
    if (!this.disabled) this.tap(this);
  }
  /** The click itself starts at `this`; `to` is what it does something to. */
  private tap(to: El): void {
    // A tick moves before anybody hears of the click, and back if they say no.
    const was = to.checked;
    const ticks = to.tag === 'input' && (to.type === 'checkbox' || to.type === 'radio');
    if (ticks) to.checked = to.type === 'radio' || !was;
    if (!this.tell('click')) {
      if (ticks) to.checked = was;
      return;
    }
    if (ticks && to.checked !== was) {
      to.tell('input');
      to.tell('change');
    }
    if (to.tag === 'summary' && to.parent) to.parent.open = !to.parent.open;
    if (to.tag === 'input' && to.type === 'file') to.ask();
    if (to.tag === 'a' && to.hasAttribute('download')) void download(to.href, to.getAttribute('download')!);
    if (to.tag !== 'label') return;
    const name = to.getAttribute('for');
    const own = name ? root.querySelector(`#${name}`) : to.querySelector('input, select');
    // On the field itself the click has done its work already.
    if (!own || own.contains(this) || own.disabled) return;
    if (own.canFocus) own.focus();
    if (own.tag === 'input' && (own.type === 'checkbox' || own.type === 'radio')) own.click();
  }
  private ask(): void {
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    waiting = this;
    host()?.Pick?.();
  }
  get canFocus(): boolean {
    return (BUTTONS.has(this.tag) || FIELDS.has(this.tag)) && !this.disabled && this.type !== 'file';
  }
  /** A field to type in. */
  get types(): boolean {
    return this.tag === 'textarea' || (this.tag === 'input' && ['', 'text'].includes(this.type));
  }
  focus(): void {
    if (!this.canFocus || page.focus === this) return;
    page.focus?.blur();
    page.focus = this;
    touch();
    this.tell('focus');
  }
  blur(): void {
    if (page.focus !== this) return;
    page.focus = null;
    touch();
    this.tell('blur');
  }
}
for (const n of [
  'id',
  'type',
  'name',
  'download',
  'htmlFor',
  'title',
  'label',
  'placeholder',
  'min',
  'max',
  'step',
  'href',
  'target',
  'rel',
])
  Object.defineProperty(El.prototype, n, plain(n));
Object.defineProperty(El.prototype, 'className', plain('class'));
for (const n of ['hidden', 'disabled', 'open']) Object.defineProperty(El.prototype, n, flag(n));

export const root = new El('html');
export const body = root.appendChild(new El('body'));

/** A picture from a file. */
export class Still extends El {
  readonly canvas = new Canvas();
  naturalWidth = 0;
  naturalHeight = 0;
  constructor() {
    super('img');
  }
  override setAttribute(name: string, v: string): void {
    super.setAttribute(name, v);
    if (name !== 'src') return;
    const [w = 0, h = 0] = (host()?.Still?.(this.canvas.id, v) || '0 0').split(' ').map(Number);
    [this.naturalWidth, this.naturalHeight] = [w, h];
    [this.canvas.width, this.canvas.height] = [w, h];
    // MenuSheet.cs keeps the dots themselves under this number.
    this.canvas.orders.push(ORDERS.indexOf('putImageData'), 5, -this.canvas.id, w, h, 0, 0);
    void Promise.resolve().then(() => this.tell(w ? 'load' : 'error'));
  }
}
Object.defineProperty(El.prototype, 'src', plain('src'));

/** A `canvas`, or a film: something with a picture of its own. A canvas made by code gets one of these when it is put in the page. */
export class Art extends El {
  constructor(
    tag: string,
    readonly canvas = new Canvas(),
  ) {
    super(tag);
  }
  get width(): number {
    return this.canvas.width;
  }
  set width(v: number) {
    this.canvas.width = v;
  }
  get height(): number {
    return this.canvas.height;
  }
  set height(v: number) {
    this.canvas.height = v;
  }
  getContext(kind: string): unknown {
    const ctx = this.canvas.getContext(kind) as unknown as Any;
    const to = host();
    // The static between two films. Its dots go to the painter by themselves, in the place of the last ones: the 3D's
    // canvases keep every picture they ever had.
    if (to?.Dots)
      ctx.putImageData = (i: { width: number; height: number; data: Uint8ClampedArray }) => {
        const c = this.canvas;
        to.Dots!(c.id, new Uint8Array(i.data.buffer));
        c.orders.length = 0;
        c.orders.push(ORDERS.indexOf('lineDashOffset'), 1, ++dots);
        c.orders.push(ORDERS.indexOf('putImageData'), 5, -c.id, i.width, i.height, 0, 0);
        page.changed = true;
      };
    return ctx;
  }
}
let dots = 0;
const arts = new WeakMap<Canvas, Art>();
const artOf = (c: Canvas): Art => arts.get(c) ?? (arts.set(c, new Art('canvas', c)), arts.get(c)!);

/**
 * A `video`. Unity plays the file (FilmsUnity.cs) behind the page, and the page is left open where the film goes (paint.ts).
 * Where nobody plays films, whoever asks hears no, as in a browser that cannot, and shows the 3D or the still instead.
 */
export class Film extends Art {
  static readonly all = new Set<Film>();
  declare src: string;
  declare preload: string;
  declare loop: boolean;
  declare muted: boolean;
  /** Another one for every file it is given: Unity opens a player for each. */
  roll = 0;
  playing = false;
  private runs = false;
  private asked: { yes: () => void; no: (e: Error) => void }[] = [];
  constructor() {
    super('video');
  }
  override setAttribute(name: string, v: string): void {
    super.setAttribute(name, v);
    if (name !== 'src') return;
    this.stop('another film');
    this.roll = ++rolls;
    if (this.preload === 'auto') Film.all.add(this);
  }
  play(): Promise<void> {
    if (!host()?.Rolls || !this.roll) return Promise.reject(new Error('no films here'));
    Film.all.add(this);
    this.playing = true;
    if (this.runs) return Promise.resolve();
    return new Promise((yes, no) => this.asked.push({ yes, no }));
  }
  pause(): void {
    this.stop('stopped');
  }
  private stop(why: string): void {
    this.playing = this.runs = false;
    for (const a of this.asked.splice(0)) a.no(new Error(why));
  }
  /** What became of it, from Unity: `playing` (its first picture is there), `ended` or `error`. */
  hear(what: string): void {
    if (what === 'playing') {
      if (!this.playing) return;
      this.runs = true;
      for (const a of this.asked.splice(0)) a.yes();
    } else {
      this.stop(what);
      if (what === 'error') Film.all.delete(this);
    }
    this.tell(what);
  }
}
let rolls = 0;
for (const k of ['muted', 'loop', 'playsInline', 'preload']) Object.defineProperty(Film.prototype, k, { value: k === 'preload' ? '' : false, writable: true }); // prettier-ignore
let films = '';
/** Tells Unity which films there are, and which of them run, when that changed. */
export function tellFilms(): void {
  const h = host();
  if (!h?.Films) return;
  for (const f of Film.all) {
    if (f.isConnected) continue;
    f.pause();
    Film.all.delete(f);
  }
  const is = JSON.stringify(
    [...Film.all].map((f) => ({ roll: f.roll, file: f.src.replace(/^blob:/, ''), plays: f.playing, loop: f.loop, muted: f.muted })),
  );
  if (is === films) return;
  films = is;
  h.Films(is);
}
export function film(roll: number, what: string): void {
  for (const f of [...Film.all]) if (f.roll === roll) f.hear(what);
}

/** A piece of index.html as build/net.mjs writes it down: words, or [tag, attributes, what is inside]. */
export type Page = string | [string, Record<string, string>, Page[]];
export function make(p: Page): Node {
  if (typeof p === 'string') return new Words(p);
  const e =
    p[0] === 'img'
      ? new Still()
      : p[0] === 'video'
        ? new Film()
        : ART.has(p[0])
          ? new Art(p[0])
          : new El(p[0]);
  if (e instanceof Art) [e.width, e.height] = [Number(p[1].width ?? 300), Number(p[1].height ?? 150)];
  for (const [k, v] of Object.entries(p[1])) e.setAttribute(k, v);
  e.append(...p[2].map(make));
  return e;
}

// ---- Under the names the browser game knows. ----
type Any = Record<string, unknown>;
const g = globalThis as unknown as Any;
const doc = g.document as Any;
const older = doc.createElement as (tag: string) => unknown;
const ART = new Set(['canvas', 'video']);
/** Something that happens to the window as a whole. */
export const send = (type: string, more: Any = {}): void =>
  void (g.dispatchEvent as ((e: Any) => void) | undefined)?.({
    type,
    target: null,
    preventDefault() {},
    stopPropagation() {},
    ...more,
  });
Object.assign(doc, {
  documentElement: root,
  body,
  createElement: (tag: string) =>
    tag === 'canvas' ? older(tag) : tag === 'img' ? new Still() : tag === 'video' ? new Film() : new El(tag.toLowerCase()), // prettier-ignore
  createElementNS: (_: string, tag: string) => (tag === 'canvas' ? older(tag) : new El(tag)),
  createTextNode: (s: string) => new Words(s),
  getElementById: (id: string) => {
    for (const e of root.all()) if (e.getAttribute('id') === id) return e;
    return null;
  },
  querySelector: (s: string) => root.querySelector(s),
  querySelectorAll: (s: string) => root.querySelectorAll(s),
});
Object.defineProperty(doc, 'activeElement', { get: () => page.focus ?? body, configurable: true });
g.Option = function (text = '', value?: string) {
  const o = new El('option');
  o.textContent = text;
  if (value !== undefined) o.setAttribute('value', value);
  return o;
};
/** Asked in a call: is this key for a field somebody types in? */
const kind = (tag: string) => class { static [Symbol.hasInstance] = (e: unknown) => e instanceof El && e.tag === tag; }; // prettier-ignore
Object.assign(g, { HTMLInputElement: kind('input'), HTMLTextAreaElement: kind('textarea') });
g.DOMException ??= class extends Error { constructor(m = '', name = 'Error') { super(m); this.name = name; } }; // prettier-ignore
/** Only attributes: that is all the menus look at. */
g.MutationObserver = class {
  private mine: [El, Watch][] = [];
  constructor(private readonly f: () => void) {}
  observe(e: El, how: { attributeFilter?: string[] }): void {
    let soon = false;
    const w: Watch = {
      names: how.attributeFilter,
      tell: () => {
        if (soon) return;
        soon = true;
        void Promise.resolve().then(() => ((soon = false), this.f()));
      },
    };
    e.watches.push(w);
    this.mine.push([e, w]);
  }
  disconnect(): void {
    for (const [e, w] of this.mine) e.watches.splice(e.watches.indexOf(w), 1);
    this.mine = [];
  }
};
/** Is any of it on the screen? The films of the real calls ask. */
type Look = { target: El; isIntersecting: boolean };
const looked: { e: El; f: (all: Look[]) => void; is?: boolean }[] = [];
g.IntersectionObserver = class {
  constructor(private readonly f: (all: Look[]) => void) {}
  observe(e: El): void {
    looked.push({ e, f: this.f });
    page.changed = true;
  }
  disconnect(): void {
    for (let i = looked.length; i--;) if (looked[i]!.f === this.f) looked.splice(i, 1);
  }
};
const sized: { e: El; f: () => void; is: string }[] = [];
g.ResizeObserver = class {
  constructor(private readonly f: () => void) {}
  observe(e: El): void {
    sized.push({ e, f: this.f, is: '' });
  }
  disconnect(): void {
    for (let i = sized.length; i--;) if (sized[i]!.f === this.f) sized.splice(i, 1);
  }
};
/** The page was laid out: tells who asked about something that has another size now. */
export function sizes(): void {
  for (const s of [...looked]) {
    const r = s.e.getBoundingClientRect();
    const is = r.width > 0 && r.height > 0 && r.right > 0 && r.bottom > 0 && r.x < (g.innerWidth as number) && r.y < (g.innerHeight as number); // prettier-ignore
    if (is === s.is) continue;
    s.is = is;
    s.f([{ target: s.e, isIntersecting: is }]);
  }
  for (const s of [...sized]) {
    const is = `${s.e.box.w},${s.e.box.h}`;
    if (is === s.is) continue;
    s.is = is;
    s.f();
  }
}
