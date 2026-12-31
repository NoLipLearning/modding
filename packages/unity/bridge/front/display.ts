/**
 * The display of a call, drawn in C# (Assets/Scripts/Front/PlayDisplay.cs) when Unity has one: everything it shows goes over at once,
 * once a picture. play.ts gets this in place of hud/hud.ts, and app.ts in place of hud/draw.ts (build/swap.mjs `display`).
 */
import { drawPlayHud as old, type HudState } from '../../../client/src/hud/hud';
import { radioStrip as oldStrip } from '../../../client/src/hud/draw';
import { textScale } from '../../../client/src/hud/scale';
import { GEAR_UNLOCKS, longGunUnlocked } from '../../../client/src/cosmetics';
import type { World } from '@ci/sim';
import { native } from '../hud';
import { ORDERS } from '../page';
import { screen } from '../web';
import { fpvFacts } from './fpvHud';
import { gearFacts } from './gearWheel';
import { hudFacts } from './hud';
import { quickFacts } from './quick';
import { wheelFacts } from './wheel';

export type Host = {
  /** Gives where the radio's strip ends, or -1 without one. */
  Draw(picture: string): number;
  /** Another number whenever the drawing is another one. */
  readonly Stamp: number;
  /** Onto the screen. `fresh`: somebody else had the sheet since. */
  Show(fresh: boolean): void;
  /** Under the page, as the picture with this number. */
  Hang(id: number, size: number): void;
  Reads(): string;
};
const host = () => (globalThis as unknown as { hosts?: { display?: Host } }).hosts?.display;

/** Everything of a picture, as `Display.Draw` reads it. */
export function displayFacts(w: World, s: HudState) {
  const { wheel, shift, fpv, ...more } = s;
  return {
    w: hudFacts(w, { shift: shift ?? null, cues: !!s.cueHints }),
    s: {
      ...more,
      ...(fpv ? { fpv: { ...fpv, f: fpvFacts(fpv.f) } } : {}),
      ...(wheel
        ? {
            wheel: {
              open: wheel.open,
              page: wheel.page,
              hover: wheel.hover,
              touched: wheel.touched,
              ...(wheel.open ? { facts: wheelFacts(w) } : {}),
              gear: {
                open: wheel.gear.open,
                hover: wheel.gear.hover,
                ...(wheel.gear.open ? { facts: gearFacts(w) } : {}),
              },
              quick: {
                lines: wheel.quick.lines,
                sel: wheel.quick.sel,
                facts: quickFacts(w, wheel.quick.lines),
              },
            },
          }
        : {}),
    },
    size: textScale(),
    // The rank itself stays inside cosmetics.ts: the highest that some gear needs and they have does for what is drawn.
    rank: Math.max(0, ...GEAR_UNLOCKS.filter((u) => longGunUnlocked(u.id)).map((u) => u.rank)),
  };
}

let strip = -1;
/** A film is handed the old display's orders: while one is made, that one draws. */
let needed = () => false;
export const unless = (is: () => boolean) => void (needed = is);

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const to = needed() ? undefined : host();
  if (!to) return old(ctx, w, s);
  strip = to.Draw(JSON.stringify(displayFacts(w, s)));
  native.drew = true;
  // Stands for it where the page looks whether what is under it has changed, and hands it over when it has.
  screen.orders = [ORDERS.indexOf('lineDashOffset'), 1, to.Stamp];
  screen.give = (id, size) => to.Hang(id, size);
}
export const radioStrip = (): { bottom: number } | null =>
  !native.drew ? oldStrip() : strip < 0 ? null : { bottom: strip };
/** Every word on it, when C# drew this picture. */
export const reads = (): string | null => (native.drew ? (host()?.Reads() ?? null) : null);
