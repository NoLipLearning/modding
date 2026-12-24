import { H, W } from '../render/renderer';
import { setMeasuring, setTextScale, textScale } from './scale';

/**
 * Room for big text. At 100 percent every part of the HUD has its own place and this does nothing.
 * At 125 and 150 percent the parts would run into each other, so they are placed one by one, the
 * most needed first: each takes the biggest text size (from the player's own down to 100 percent)
 * at which it prints over nothing already placed. A part that fits at no size stays away.
 */
type Rect = { x0: number; y0: number; x1: number; y1: number };
/** `ink`: words. `plate`: the panels behind them, which must not cover someone else's words. */
type Marks = { ink: Rect[]; plate: Rect[] };
export type Part = {
  name: string;
  /** Lower goes first and keeps its size. */
  rank: number;
  /** Draws it at the present text size; the later ways are shorter ones, tried when the first has no room. */
  ways: ((c: CanvasRenderingContext2D) => void)[];
  /** Not words (a crosshair, a glow): always drawn as it is. */
  art?: boolean;
  /** Never left out, even with no free room (it is then drawn at 100 percent). */
  must?: boolean;
};

/** Steps between the player's size and 100 percent. */
const STEPS = 6;
/** A part that had to shrink stays that size this long (s) before it grows back, so it does not flicker. */
const SETTLE_S = 1.5;
/** Space kept between words of two parts (px). */
const AIR = 2;
/** How far a panel's edge may reach into someone else's words: it is see-through there and hides nothing (px). */
const EDGE = 4;

const hit = (a: Rect, b: Rect, air = 0) =>
  a.x0 < b.x1 + air && b.x0 < a.x1 + air && a.y0 < b.y1 + air && b.y0 < a.y1 + air;
const any = (a: Rect[], b: Rect[], air?: number) => a.some((p) => b.some((q) => hit(p, q, air)));
const clash = (a: Marks, b: Marks) =>
  any(a.ink, b.ink, AIR) || any(a.plate, b.ink, -EDGE) || any(a.ink, b.plate, -EDGE);
/** Words of one part over each other: the labels of a full wheel. */
const tangled = (m: Marks) => m.ink.some((p, i) => m.ink.some((q, j) => j > i && hit(p, q, -3)));

/** A canvas that paints nothing and notes where words and panels would go. Only what the HUD uses. */
function sketch(ctx: CanvasRenderingContext2D, out: Marks): CanvasRenderingContext2D {
  let box: Rect | null = null;
  let at = { k: 1, x: 0, y: 0 };
  const stack: (typeof at)[] = [];
  const put = (r: Rect): Rect => ({
    x0: at.x + r.x0 * at.k,
    y0: at.y + r.y0 * at.k,
    x1: at.x + r.x1 * at.k,
    y1: at.y + r.y1 * at.k,
  });
  const plate = (r0: Rect) => {
    const r = put(r0);
    // A dimmed or tinted whole screen is not a panel.
    if ((r.x1 - r.x0) * (r.y1 - r.y0) < W * H * 0.5) out.plate.push(r);
  };
  const own: Record<string, unknown> = {
    save: () => {
      ctx.save();
      stack.push({ ...at });
    },
    restore: () => {
      ctx.restore();
      at = stack.pop() ?? at;
    },
    translate: (x: number, y: number) => {
      at.x += x * at.k;
      at.y += y * at.k;
    },
    scale: (k: number) => (at.k *= k),
    // An open wheel's slices are a panel too: near enough three crossed boxes in the circle.
    arc: (x: number, y: number, r: number) => {
      if (r < 100) return;
      for (const [w, h] of [
        [0.2, 0.98],
        [0.45, 0.89],
        [0.89, 0.45],
      ] as const)
        plate({ x0: x - r * w, y0: y - r * h, x1: x + r * w, y1: y + r * h });
    },
    beginPath: () => (box = null),
    roundRect: (x: number, y: number, w: number, h: number) => (box = { x0: x, y0: y, x1: x + w, y1: y + h }),
    fill: () => box && plate(box),
    fillRect: (x: number, y: number, w: number, h: number) => plate({ x0: x, y0: y, x1: x + w, y1: y + h }),
    fillText: (s: string, x: number, y: number) => {
      if (!s.trim()) return;
      const m = ctx.measureText(s);
      const size = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 16);
      const left = ctx.textAlign === 'center' ? x - m.width / 2 : ctx.textAlign === 'right' ? x - m.width : x;
      const base = ctx.textBaseline === 'middle' ? y + size * 0.35 : y;
      out.ink.push(put({ x0: left, x1: left + m.width, y0: base - size * 0.76, y1: base + size * 0.22 }));
    },
  };
  // Settings of the pen (font, alignment) are real, so measuring is right; painting is not.
  const real = new Set(['measureText', 'createRadialGradient', 'createLinearGradient']);
  return new Proxy(ctx, {
    get: (c, p: string) => {
      if (p in own) return own[p];
      const v = (c as unknown as Record<string, unknown>)[p];
      if (typeof v !== 'function') return v;
      return real.has(p) ? v.bind(c) : () => undefined;
    },
    set: (c, p: string, v) => (((c as unknown as Record<string, unknown>)[p] = v), true),
  });
}

/** Words that would end up outside the picture. */
const outside = (m: Marks) => m.ink.some((r) => r.x0 < 0 || r.y0 < 0 || r.x1 > W || r.y1 > H);

type Place = { step: number; scale: number; draw: Part['ways'][number] };
type Was = { step: number; at: number };
/** Where each part stood last: how big, and when it last had to be that small. */
let last = new Map<string, Was>();

/** The first step a part may try now: the one it had to shrink to a moment ago, else its biggest. */
const startAt = (name: string, t: number): number => {
  const was = last.get(name);
  return was && t >= was.at && t - was.at < SETTLE_S ? was.step : 0;
};

/**
 * One go at placing every part with sizes from step `cap` down. Null when something that must be there
 * has no room: then the parts before it took too much, and all have to start smaller.
 */
function place(
  ctx: CanvasRenderingContext2D,
  order: readonly Part[],
  steps: readonly number[],
  cap: number,
  t: number,
): Map<Part, Place> | null {
  const placed: Marks[] = [];
  const plan = new Map<Part, Place>();
  for (const p of order) {
    const tries: Place[] = p.ways.flatMap((draw) =>
      steps.flatMap((scale, step) => (step < cap ? [] : [{ step, scale, draw }])),
    );
    const from = startAt(p.name, t);
    const settled = tries.filter((x) => x.step >= from);
    let took: Marks | null = null;
    for (const x of settled) {
      const m: Marks = { ink: [], plate: [] };
      setTextScale(x.scale);
      ctx.save();
      setMeasuring(true);
      x.draw(sketch(ctx, m));
      setMeasuring(false);
      ctx.restore();
      // One that runs into itself even at its smallest is no reason to make all the others small.
      const knot = tangled(m) && x.step < steps.length - 1;
      if (knot || outside(m) || placed.some((q) => clash(m, q))) continue;
      took = m;
      plan.set(p, x);
      break;
    }
    if (took) placed.push(took);
    else if (p.must) {
      if (cap < steps.length - 1) return null;
      plan.set(p, tries.at(-1)!);
    }
  }
  return plan;
}

/** Draws the parts, in the order given, sized so that none prints over another. `t`: the world's clock. */
export function layOut(ctx: CanvasRenderingContext2D, parts: readonly Part[], t: number): void {
  const own = textScale();
  if (own <= 1) return parts.forEach((p) => p.ways[0]!(ctx));
  const steps = Array.from({ length: STEPS + 1 }, (_, i) => own + ((1 - own) * i) / STEPS);
  const order = parts.filter((x) => !x.art).sort((a, b) => a.rank - b.rank);
  let cap = startAt('', t);
  let plan = place(ctx, order, steps, cap, t);
  while (!plan) plan = place(ctx, order, steps, ++cap, t);
  const now = new Map<string, Was>();
  const keep = (name: string, step: number) => {
    const was = last.get(name);
    if (step > 0) now.set(name, { step, at: was?.step === step && t - was.at < SETTLE_S ? was.at : t });
  };
  keep('', cap);
  for (const [p, x] of plan) keep(p.name, x.step);
  last = now;
  for (const p of parts) {
    const x = plan.get(p);
    if (!x && !p.art) continue;
    setTextScale(x?.scale ?? own);
    (x?.draw ?? p.ways[0]!)(ctx);
  }
  setTextScale(own);
}
