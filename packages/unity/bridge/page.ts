/**
 * The few things of a web page that today's drawing code leans on, so it can run where there is no page.
 * A canvas here draws nothing: it writes down what it was asked to draw, and Unity draws it (Canvas.cs).
 */
type Host = {
  Bytes(name: string): { length: number } | null;
  Fill(name: string, to: Uint8Array): void;
  Lips(id: number, job: string, pcm: Float32Array | null, hz: number): void;
  Log(text: string): void;
};
type Any = Record<string, unknown>;
const g = globalThis as unknown as Any & { host?: Host };
const say = (...a: unknown[]) => g.host?.Log(a.map((x) => (x instanceof Error ? (x.stack ?? x.message) : String(x))).join(' ')); // prettier-ignore
g.console ??= { log: say, info: say, warn: say, error: say, debug: () => {} };

/** Seconds on the picture's own clock: a film shot slowly still has its mouths in time. */
export const clock = { now: 0 };
g.performance ??= { now: () => clock.now * 1000 };
g.setTimeout ??= () => 0;
g.clearTimeout ??= () => {};
g.setInterval ??= () => 0;
g.clearInterval ??= () => {};
g.requestAnimationFrame ??= () => 0;
g.URL ??= class {
  constructor(public href: string) {}
  static createObjectURL = () => '';
  static revokeObjectURL = () => {};
};
g.TextEncoder ??= class {
  encode = (s: string) => Uint8Array.from(unescape(encodeURIComponent(s)), (c) => c.charCodeAt(0));
};
g.TextDecoder ??= class {
  decode(b: Uint8Array) {
    let s = '';
    for (const c of b) s += String.fromCharCode(c);
    return s;
  }
};
g.Request ??= class {
  constructor(public url: string) {}
};
g.Headers ??= class {};
g.AbortController ??= class {
  signal = {};
  abort() {}
};
g.fetch = async (what: string | { url: string }) => {
  const name = (typeof what === 'string' ? what : what.url).split('/').pop()!;
  const size = g.host?.Bytes(name);
  if (!size) return { ok: false, status: 404 };
  const all = new Uint8Array(size.length);
  g.host!.Fill(name, all);
  return { ok: true, status: 200, arrayBuffer: async () => all.buffer };
};

/** The one worker used here works out the lips of a line, in an engine of its own (Rules.cs). */
const waiting = new Map<number, (e: { data: unknown }) => void>();
export const lipsDone = (id: number, track: string): void => {
  waiting.get(id)?.({ data: { id, track: JSON.parse(track) } });
  waiting.delete(id);
};
export const useWorkers = (): void => {
  g.Worker = class {
    onmessage: ((e: { data: unknown }) => void) | null = null;
    postMessage(j: { id: number; pcm?: Float32Array; hz?: number }) {
      if (typeof j.id !== 'number' || !g.host) return;
      const { pcm, hz, ...rest } = j;
      waiting.set(j.id, (e) => this.onmessage?.(e));
      g.host.Lips(j.id, JSON.stringify(rest), pcm ?? null, hz ?? 0);
    }
    terminate() {}
  };
};

/** Every drawing order, as numbers: which one, how many numbers follow, and those numbers. */
export const ORDERS = [
  'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'ellipse', 'rect', 'roundRect',
  'fill', 'stroke', 'clip', 'fillRect', 'strokeRect', 'clearRect', 'save', 'restore', 'translate', 'rotate', 'scale',
  'setTransform', 'fillText', 'strokeText', 'putImageData', 'drawImage', 'size',
  'fillStyle', 'strokeStyle', 'globalAlpha', 'lineWidth', 'lineCap', 'lineJoin', 'shadowColor', 'shadowBlur', 'shadowOffsetX',
  'shadowOffsetY', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter', 'arcTo', 'transform',
  'resetTransform', 'setLineDash', 'lineDashOffset', 'miterLimit',
] as const; // prettier-ignore
/** The words the orders speak of by number. Every canvas shares one list, unless it is given its own. */
export class Book {
  private known = new Map<string, number>();
  list: string[] = [];
  word(s: string): number {
    let n = this.known.get(s);
    if (n === undefined) this.known.set(s, (n = this.list.push(s) - 1));
    return n;
  }
  empty() {
    this.known.clear();
    this.list.length = 0;
  }
}
const shared = new Book();
export const words = shared.list;
export const images: Uint8ClampedArray[] = [];
class Gradient {
  stops: [number, string][] = [];
  constructor(readonly line: number[]) {}
  addColorStop(at: number, c: string) {
    this.stops.push([at, c]);
  }
}
let canvases = 0;
export class Canvas {
  readonly id = ++canvases;
  orders: number[] = [];
  book = shared;
  /** Drawn by somebody else: he hands it to the page's painter himself, as the picture with this number and so many times as large. */
  give?: (id: number, size: number) => void;
  style = {};
  private g: unknown;
  private w = 300;
  private h = 150;
  get width() {
    return this.w;
  }
  set width(v: number) {
    this.w = v;
    this.orders = [ORDERS.indexOf('size'), 2, this.w, this.h];
  }
  get height() {
    return this.h;
  }
  set height(v: number) {
    this.h = v;
    this.orders = [ORDERS.indexOf('size'), 2, this.w, this.h];
  }
  addEventListener() {}
  removeEventListener() {}
  setAttribute() {}
  getContext(kind: string) {
    return kind === '2d' ? (this.g ??= pen(this)) : null;
  }
}
function pen(canvas: Canvas) {
  const put = (name: (typeof ORDERS)[number], ...a: number[]) => canvas.orders.push(ORDERS.indexOf(name), a.length, ...a); // prettier-ignore
  const word = (s: string) => canvas.book.word(s);
  const p: Any = { canvas };
  for (const name of [
    'beginPath',
    'closePath',
    'moveTo',
    'lineTo',
    'quadraticCurveTo',
    'bezierCurveTo',
    'arc',
    'arcTo',
    'ellipse',
    'rect',
    'stroke',
    'fillRect',
    'strokeRect',
    'translate',
    'rotate',
    'scale',
    'setTransform',
    'transform',
    'resetTransform',
  ] as const)
    // prettier-ignore
    p[name] = (...a: unknown[]) => put(name, ...a.map(Number));
  // How big a sheet is on the canvas right now, for as long as only `setTransform` has had a say in it.
  let turn = [1, 0, 0, 1, 0, 0];
  let plain = true;
  p.setTransform = (...a: number[]) => {
    [turn, plain] = [a, !a[1] && !a[2] && !a[4] && !a[5]];
    put('setTransform', ...a);
  };
  for (const name of ['translate', 'rotate', 'scale', 'transform'] as const)
    p[name] = (...a: number[]) => {
      if (!past.length) plain = false;
      put(name, ...a);
    };
  p.fill = (rule?: string) => put('fill', rule === 'evenodd' ? 1 : 0);
  p.clip = (rule?: string) => put('clip', rule === 'evenodd' ? 1 : 0);
  p.roundRect = (x: number, y: number, w: number, h: number, r: number | number[] = 0) =>
    put('roundRect', x, y, w, h, typeof r === 'number' ? r : (r[0] ?? 0));
  const state: Record<string, unknown> = {
    fillStyle: '#000000', strokeStyle: '#000000', globalAlpha: 1, lineWidth: 1, lineCap: 'butt', lineJoin: 'miter',
    shadowColor: 'rgba(0,0,0,0)', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0, globalCompositeOperation: 'source-over',
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic', filter: 'none', lineDashOffset: 0, miterLimit: 10,
  }; // prettier-ignore
  const past: Record<string, unknown>[] = [];
  p.save = () => (past.push({ ...state }), put('save'));
  p.restore = () => (Object.assign(state, past.pop()), put('restore'));
  p.clearRect = (x: number, y: number, w: number, h: number) => {
    // A clean sheet: whatever nobody has drawn yet need not be drawn at all.
    const [k, , , l] = turn;
    if (
      plain &&
      x <= 0 &&
      y <= 0 &&
      w * k! >= canvas.width - 1 &&
      h * l! >= canvas.height - 1 &&
      !past.length
    ) {
      canvas.orders = [ORDERS.indexOf('size'), 2, canvas.width, canvas.height];
      put('setTransform', ...turn);
      for (const [k, v] of Object.entries(state)) set(k, v);
      return;
    }
    put('clearRect', x, y, w, h);
  };
  const set = (k: string, v: unknown) => {
    state[k] = v;
    const name = k as (typeof ORDERS)[number];
    if (v instanceof Gradient)
      put(name, -v.line.length, ...v.line, ...v.stops.flatMap(([at, c]) => [at, word(c)]));
    else put(name, typeof v === 'string' ? word(v) : Number(v));
  };
  for (const k of Object.keys(state))
    Object.defineProperty(p, k, { get: () => state[k], set: (v) => set(k, v) });
  p.setLineDash = (d: number[]) => put('setLineDash', ...d);
  p.createLinearGradient = (...a: number[]) => new Gradient(a);
  p.createRadialGradient = (...a: number[]) => new Gradient(a);
  const px = () => Number(/([\d.]+)px/.exec(state.font as string)?.[1] ?? 10);
  // Close enough for fitting a word on a sign.
  p.measureText = (s: string) => ({ width: s.length * px() * 0.5, actualBoundingBoxAscent: px() * 0.7, actualBoundingBoxDescent: px() * 0.2 }); // prettier-ignore
  p.fillText = (s: string, x: number, y: number, w = 0) => put('fillText', word(s), x, y, w);
  p.strokeText = (s: string, x: number, y: number, w = 0) => put('strokeText', word(s), x, y, w);
  p.createImageData = (w: number, h: number) => ({
    width: w,
    height: h,
    data: new Uint8ClampedArray(w * h * 4),
  });
  p.getImageData = (_x: number, _y: number, w: number, h: number) => (p.createImageData as (w: number, h: number) => object)(w, h); // prettier-ignore
  p.putImageData = (i: { width: number; height: number; data: Uint8ClampedArray }, x: number, y: number) =>
    put('putImageData', images.push(i.data) - 1, i.width, i.height, x, y);
  p.drawImage = (from: Canvas, ...a: number[]) => {
    if (from instanceof Canvas) put('drawImage', from.id, ...a);
  };
  return p;
}
g.document ??= {
  createElement: () => new Canvas(),
  createElementNS: () => new Canvas(),
  addEventListener() {},
  removeEventListener() {},
  hidden: false,
};
