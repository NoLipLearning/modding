/**
 * Which blood look is on show. 'now' is the game as shipped; the others are the design options
 * shown to Eric on Dec 8 (add `?gore=wet`, `?gore=comic` or `?gore=max` to the page address).
 * Picture only: nothing here touches the rules.
 */
export type GoreStyle = 'now' | 'wet' | 'comic' | 'max';

const read = (): GoreStyle => {
  try {
    if (typeof location === 'undefined') return 'now';
    const v = new URLSearchParams(location.search).get('gore');
    return v === 'wet' || v === 'comic' || v === 'max' ? v : 'now';
  } catch {
    return 'now';
  }
};
const style = read();
export const goreStyle = (): GoreStyle => style;

/** How a round marks the body: the Dec 8 hole ideas (`?hole=tunnel`, `?hole=crater`, `?hole=chunk`). */
/** 'pro' is the Dec 8 pick: small way in, blown-out way out, wounds that grow when hit again. */
export type HoleStyle = 'now' | 'tunnel' | 'crater' | 'chunk' | 'pro';
/** Versions of the pro look shown to Eric on Dec 8: `?hole=pro`, `promeaty`, `probleed`, `procomic`. */
export type ProTune = { entry: number; ring: number; stain: number; comic: boolean; flat?: boolean };
const TUNES: Record<string, ProTune> = {
  pro: { entry: 1, ring: 1, stain: 1, comic: false },
  promeaty: { entry: 1.7, ring: 1.3, stain: 1, comic: false },
  probleed: { entry: 0.8, ring: 1, stain: 1.9, comic: false },
  // Like most shooters: the body keeps its shape, the wound is a dark dot, a red ring and a stain.
  propaint: { entry: 0.5, ring: 1.5, stain: 1.7, comic: false, flat: true },
  procomic: { entry: 1.2, ring: 1.7, stain: 0.6, comic: true },
};
let tune: ProTune = TUNES.pro!;
const readHole = (): HoleStyle => {
  try {
    // Dec 8: Eric picked the pro look ("Look good now"), so it is the default. `?hole=now` is the old one.
    if (typeof location === 'undefined') return 'pro';
    const v = new URLSearchParams(location.search).get('hole') ?? 'pro';
    if (TUNES[v]) {
      tune = TUNES[v];
      return 'pro';
    }
    return v === 'tunnel' || v === 'crater' || v === 'chunk' || v === 'now' ? v : 'pro';
  } catch {
    return 'pro';
  }
};
const hole = readHole();
export const holeStyle = (): HoleStyle => hole;
export const proTune = (): ProTune => tune;
