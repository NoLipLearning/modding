/**
 * Two counters that the browser game keeps beside its canvas, as little pieces of web page: the horde's (hordeHud.ts) and
 * the raccoons' (raccoonHud.ts). Both files run here unchanged; what they write is painted onto the display.
 */
import type { World } from '@ci/sim';
import { createHordeHud } from '../../client/src/hordeHud';
import { createRaccoonHud } from '../../client/src/raccoonHud';

/** As much of a `<div>` as those two use. */
class Note {
  style = { cssText: '', display: '' };
  inside: Note[] = [];
  innerHTML = '';
  id = '';
  #text = '';
  get textContent(): string {
    return this.#text;
  }
  set textContent(s: string) {
    this.#text = s;
    this.inside = [];
  }
  append(n: Note): void {
    this.inside.push(n);
  }
}
const all = new Note();

/** While one of the two is at work, the page makes and holds notes. */
function noting<T>(work: () => T): T {
  const doc = document as unknown as Record<string, unknown>;
  const was = Object.getOwnPropertyDescriptors(doc);
  Object.defineProperty(doc, 'createElement', {
    value: () => new Note(),
    configurable: true,
    writable: true,
  });
  Object.defineProperty(doc, 'body', { value: all, configurable: true, writable: true });
  try {
    return work();
  } finally {
    for (const k of ['createElement', 'body']) {
      if (was[k]) Object.defineProperty(doc, k, was[k]);
      else delete doc[k];
    }
  }
}

const horde = noting(() => createHordeHud(() => null));
const raccoons = noting(createRaccoonHud);

const px = (css: string, what: RegExp, or: number) => Number(what.exec(css)?.[1] ?? or);

/** One line of text, cut in two where a web page would: a note in the middle gets half the picture's width. */
function wrapped(ctx: CanvasRenderingContext2D, text: string): string[] {
  const out = [''];
  for (const word of text.split(' ')) {
    const more = `${out.at(-1)} ${word}`.trim();
    if (out.at(-1) && ctx.measureText(more).width > 640) out.push(word);
    else out[out.length - 1] = more;
  }
  return out;
}

/** Before the display is painted: what the counters say now. */
export function count(w: World | null, me: number): void {
  noting(() => (raccoons.update(w), horde.update(w, w?.t ?? 0, me)));
}

/** Over the display. */
export function paint(ctx: CanvasRenderingContext2D): void {
  for (const n of all.inside) {
    if (n.style.display !== 'block') continue;
    const css = n.style.cssText;
    const size = px(css, /(\d+)px\/[\d.]+ sans-serif/, 16);
    const tall = px(css, /px\/([\d.]+) sans-serif/, 1.3);
    const lines = n.innerHTML
      ? n.innerHTML.split('<br>').map((l) => ({ text: l.replace(/<[^>]*>/g, ''), css: l }))
      : [
          { text: n.textContent, css: '' },
          ...n.inside.map((i) => ({ text: i.textContent, css: i.style.cssText })),
        ];
    // The web page puts them over the radio's box, where neither can be read. The box ends at 108.
    let y = Math.max(112, px(css, /top:(\d+)px/, 12));
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    for (const l of lines) {
      const big = px(l.css, /font-size:(\d+)px/, size);
      ctx.font = `${px(css, /font:(\d+) /, 600)} ${big}px Barlow,sans-serif`;
      ctx.fillStyle = /color:(#\w+)/.exec(l.css)?.[1] ?? '#ffd23f';
      for (const text of wrapped(ctx, l.text)) {
        ctx.fillText(text, 640, y + (big * tall) / 2);
        y += big * tall;
      }
    }
    ctx.restore();
  }
}

/** A horde run is over: keeps the best one and says how it went. The browser shows it over the title screen. */
export const hordeResult = (w: World, me: number): string => noting(() => horde.finish(w, me));
