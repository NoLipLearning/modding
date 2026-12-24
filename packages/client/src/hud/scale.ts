/**
 * The HUD's text size (Settings > Text size: 100, 125 or 150 percent). `txt()` and the prompt
 * plates apply it themselves; code that sets `ctx.font` by hand, or spaces lines, uses `fs()`.
 */
let scale = 1;

export function setTextScale(s: number): void {
  scale = s;
}
export function textScale(): number {
  return scale;
}
/** A font size (or a line height that follows one) at the player's text size. */
export const fs = (px: number): number => Math.round(px * scale);

/** The HUD is being laid out, not drawn (`fit.ts`): anything that pops or grows gives its settled size. */
let measuring = false;
export function setMeasuring(on: boolean): void {
  measuring = on;
}
export const isMeasuring = (): boolean => measuring;
