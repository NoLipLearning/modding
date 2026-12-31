// The old drawing code on a canvas that only writes down what it was asked (bridge/page.ts), read back as words:
// [['fillText', 'REC', 1246, 118, 0], …]. parts/FilmPen.cs does the same with the C# pen.
import { Canvas, ORDERS } from '../../../packages/unity/bridge/page.ts';

const WORDS = new Set(['fillStyle', 'strokeStyle', 'lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter', 'fillText', 'strokeText']); // prettier-ignore

/** Every letter has a width of its own, and so has every font; the C# side has the same sum. */
export function wide(font, text) {
  let sum = 0;
  for (let i = 0; i < text.length; i++) sum += ((text.charCodeAt(i) * 7919) % 13) + 4;
  return (Number(/([\d.]+)px/.exec(font)[1]) * sum) / 20 + (font.length % 5);
}

export function sheet(w, h) {
  const canvas = new Canvas();
  canvas.width = w;
  canvas.height = h;
  canvas.orders = [];
  const ctx = canvas.getContext('2d');
  ctx.measureText = (s) => ({ width: wide(ctx.font, s) });
  return { canvas, ctx };
}

/** What was asked since the last time. `names`: what to call the other canvases. */
export function orders(canvas, names = new Map()) {
  const o = canvas.orders;
  const all = [];
  for (let i = 0; i < o.length; i += 2 + o[i + 1]) {
    const name = ORDERS[o[i]];
    const a = o.slice(i + 2, i + 2 + o[i + 1]);
    if (WORDS.has(name)) a[0] = canvas.book.list[a[0]];
    if (name === 'drawImage') a[0] = names.get(a[0]) ?? 'unknown';
    all.push([name, ...a]);
  }
  canvas.orders = [];
  return all;
}

/** The same row of numbers on both sides, in place of `Math.random`. */
export function row(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
