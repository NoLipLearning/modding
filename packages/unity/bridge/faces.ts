/** Blurred faces in the incident video (a setting; off unless the player asks for it). */
import { ORDERS } from './page';
import { screen } from './web';
import * as hud from './hud';

// The blur reads the picture back from the canvas. Unity's picture is not on it, so the squares it would paint are taken
// off the page again and Unity makes them (`OverPicture` in Hud.hlsl).
let from = -1;
const MARK = 'rgb(1,2,3)';
hud.ctx.getImageData = (_x: number, _y: number, w: number, h: number) => {
  from = screen.orders.length;
  return { width: w, height: h, data: Uint8ClampedArray.from({ length: w * h * 4 }, (_, i) => (i % 4) + 1) } as unknown as ImageData; // prettier-ignore
};
export function blurred(): number[] | null {
  if (from < 0) return null;
  const o = screen.orders;
  const [paint, square, mark] = [ORDERS.indexOf('fillStyle'), ORDERS.indexOf('fillRect'), screen.book.word(MARK)]; // prettier-ignore
  let i = from;
  let r: number[] | null = null;
  // `fillStyle` takes three numbers and `fillRect` six.
  for (; o[i] === paint && o[i + 2] === mark && o[i + 3] === square; i += 9) {
    const [x, y, w, h] = o.slice(i + 5, i + 9) as [number, number, number, number];
    r = r
      ? [r[0]!, r[1]!, Math.max(r[2]!, x + w - r[0]!), Math.max(r[3]!, y + h - r[1]!), w]
      : [x, y, w, h, w];
  }
  o.splice(from, i - from);
  from = -1;
  return r;
}
