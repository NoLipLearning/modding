/**
 * The part of a web page's elements that the browser game's menus use, so that its `ui/*.ts` files run unchanged.
 * Nothing is drawn here: css.ts says how things look, layout.ts where they go, and paint.ts paints them.
 */
import { matches } from './css';

/** Something changed, so the page has to be laid out and painted again. */
export const page = { changed: true, focus: null as El | null, ring: false };
const touch = () => void (page.changed = true);

export type Event = {
  type: string;
  target: El;
  currentTarget: El;
  key?: string;
  code?: string;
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
  remove(): void {
    this.parent?.drop(this);
  }
}
export type Node = El | Words;
type Watch = { names?: string[]; tell: () => void };

const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const BUTTONS = new Set(['button', 'summary']);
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
  /** Where it was painted last, in the page's own units, and how far its inside is scrolled. */
  box = { x: 0, y: 0, w: 0, h: 0 };
  scrollTop = 0;
  declare id: string;
  declare className: string;
  declare type: string;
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
      if (k === 'removeProperty') return (name: string) => this.dress(name, '');
      return this.own.get(kebab(String(k))) ?? '';
    },
    set: (_, k, v) => (this.dress(kebab(String(k)), String(v)), true),
  });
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
    const nodes = more.map((n) => (typeof n === 'string' ? new Words(n) : n));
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
  getBoundingClientRect() {
    const { x, y, w, h } = this.box;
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
    if (this.typed === String(v)) return;
    this.typed = String(v);
    touch();
  }
  get checked(): boolean {
    return (this.typed ?? (this.hasAttribute('checked') ? 'on' : '')) === 'on';
  }
  set checked(on: boolean) {
    this.typed = on ? 'on' : '';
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
  /** Up through everything it is in, as a page does. False when somebody said not to do the usual thing. */
  tell(type: string, more: Partial<Event> = {}): boolean {
    const e = {
      ...more,
      type,
      target: this,
      defaultPrevented: false,
      stopped: false,
      preventDefault: () => void (e.defaultPrevented = true),
      stopPropagation: () => void (e.stopped = true),
    } as Event;
    // eslint-disable-next-line @typescript-eslint/no-this-alias -- the walk up starts here
    for (let at: El | null = this; at && !e.stopped; at = at.parent) {
      e.currentTarget = at;
      for (const f of [...(at.ears.get(type) ?? [])]) f.call(at, e);
    }
    return !e.defaultPrevented;
  }
  click(): void {
    if (this.disabled || !this.tell('click')) return;
    if (this.tag === 'summary' && this.parent) this.parent.open = !this.parent.open;
    if (this.tag === 'label') root.querySelector(`#${this.getAttribute('for')}`)?.focus();
  }
  get canFocus(): boolean {
    return (BUTTONS.has(this.tag) || ['input', 'select', 'a'].includes(this.tag)) && !this.disabled;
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

/** A piece of index.html as build/net.mjs writes it down: words, or [tag, attributes, what is inside]. */
export type Page = string | [string, Record<string, string>, Page[]];
export function make(p: Page): Node {
  if (typeof p === 'string') return new Words(p);
  const e = new El(p[0]);
  for (const [k, v] of Object.entries(p[1])) e.setAttribute(k, v);
  e.append(...p[2].map(make));
  return e;
}

// ---- Under the names the browser game knows. ----
type Any = Record<string, unknown>;
const g = globalThis as unknown as Any;
const doc = g.document as Any;
const older = doc.createElement as (tag: string) => unknown;
const DRAWN = new Set(['canvas', 'video', 'img', 'audio']);
Object.assign(doc, {
  documentElement: root,
  body,
  createElement: (tag: string) => (DRAWN.has(tag) ? older(tag) : new El(tag.toLowerCase())),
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
