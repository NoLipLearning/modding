/**
 * The on-screen display. play.ts draws today's whole HUD on the canvas in web.ts; here its orders go to Unity, which
 * paints them (Assets/Scripts/Hud). Unity's side is `globalThis.hosts.hud`; without one nothing is painted.
 */
import type { Host as Display } from './front/display';
import { Book } from './page';
import { screen } from './web';

type Host = {
  /** How wide a line of text is in this font, in the drawing's own units. */
  Wide(font: string, text: string): number;
  /** One picture. `words` are new ones for the end of the list; `fresh`: the list starts over with them. */
  Picture(orders: Float64Array, words: string, fresh: boolean): void;
};
const host = () => (globalThis as unknown as { hosts?: { hud?: Host } }).hosts?.hud;

const W = 1280;
const H = 720;
screen.width = W;
screen.height = H;
// Its own list of words: clocks and fading colours make new ones all the time, and it has to be able to start over.
const book = (screen.book = new Book());
export const ctx = screen.getContext('2d') as unknown as CanvasRenderingContext2D;

const widths = new Map<string, number>();
/** Text on this canvas is as wide as Unity will paint it. */
export function measured(ctx: CanvasRenderingContext2D): void {
  const guess = ctx.measureText.bind(ctx);
  ctx.measureText = (s: string) => {
    const to = host();
    if (!to) return guess(s);
    const key = `${ctx.font}\n${s}`;
    let width = widths.get(key);
    if (width === undefined) {
      if (widths.size > 5000) widths.clear();
      widths.set(key, (width = to.Wide(ctx.font, s)));
    }
    return { width } as TextMetrics;
  };
}
measured(ctx);

let told = 0;
let fresh = true;
/** C# drew this picture's display (front/display.ts), so what is on this canvas is not it. */
export const native = { drew: false };
/** The old one was on the screen since C#'s last was. */
let others = true;
/** Before play.ts draws: an empty, see-through page. */
export const clear = (): void => {
  if (book.list.length > 4000) {
    book.empty();
    told = 0;
    fresh = true;
  }
  ctx.clearRect(0, 0, W, H);
  native.drew = false;
  screen.give = undefined;
};
/** After it: over to Unity. */
export function hand(): void {
  if (native.drew) {
    (globalThis as unknown as { hosts: { display: Display } }).hosts.display.Show(others);
    // It has the sheet's list of words for itself.
    [others, told, fresh] = [false, 0, true];
    return;
  }
  others = true;
  const to = host();
  if (!to) return;
  to.Picture(Float64Array.from(screen.orders), book.list.slice(told).join('\u0001'), fresh);
  told = book.list.length;
  fresh = false;
}
