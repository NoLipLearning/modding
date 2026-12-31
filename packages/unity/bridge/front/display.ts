/**
 * The display of a call, drawn in C# (Assets/Scripts/Front/Display.cs) when Unity has one: everything it shows goes over at once,
 * once a picture. play.ts gets this in place of hud/hud.ts, and app.ts in place of hud/draw.ts (build/swap.mjs `display`).
 */
import { drawPlayHud as old, type HudState } from '../../../client/src/hud/hud';
import { radioStrip as oldStrip } from '../../../client/src/hud/draw';
import { textScale } from '../../../client/src/hud/scale';
import { GEAR_UNLOCKS, longGunUnlocked } from '../../../client/src/cosmetics';
import type { World } from '@ci/sim';
import { native } from '../hud';
import { fpvFacts } from './fpvHud';
import { gearFacts } from './gearWheel';
import { hudFacts } from './hud';
import { quickFacts } from './quick';
import { wheelFacts } from './wheel';

type Host = {
  /** `fresh`: somebody else had the sheet since. Gives where the radio's strip ends, or -1 without one. */
  Draw(picture: string, fresh: boolean): number;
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
/** The last picture C# drew, for when a page comes up over it. */
let last: Parameters<typeof old> | null = null;
/** The old display has to be there: it is painted along with the old page, and a film is handed its orders. */
let needed = () => false;
export const unless = (is: () => boolean) => void (needed = is);

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const to = needed() ? undefined : host();
  if (!to) return old(ctx, w, s);
  strip = to.Draw(JSON.stringify(displayFacts(w, s)), native.others);
  native.drew = true;
  native.others = false;
  last = [ctx, w, s];
}
/** A page came up over a picture that C# drew: the old display draws it as well. False: it did already. */
export function under(): boolean {
  if (!native.drew || !last) return false;
  native.drew = false;
  old(...last);
  last = null;
  return true;
}
export const radioStrip = (): { bottom: number } | null =>
  native.others ? oldStrip() : strip < 0 ? null : { bottom: strip };
/** Every word on it, when C# drew this picture. */
export const reads = (): string | null => (native.drew ? (host()?.Reads() ?? null) : null);
