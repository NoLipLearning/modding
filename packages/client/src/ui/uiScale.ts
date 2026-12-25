import type { Settings } from '../settings';

/** The least room (CSS pixels) a menu is laid out for: the size never grows past what still fits. */
const ROOM = { w: 1060, h: 660 };
/** Below this height the title screen packs its buttons closer (styles.css, `data-short`). */
const SHORT = 820;

/**
 * How big the menus are drawn. Automatic goes by the window: a laptop or a 1080p screen 100 percent,
 * a big monitor (1440p) 125, a 4K screen or TV 150. The player's own pick (Settings > Text size) wins.
 */
export function menuScale(s: Pick<Settings, 'textAuto' | 'textScale'>, w: number, h: number): number {
  const auto = h >= 1700 ? 1.5 : h >= 1200 ? 1.25 : 1;
  const fits = Math.min(w / ROOM.w, h / ROOM.h);
  return Math.max(1, Math.min(s.textAuto ? auto : s.textScale, fits));
}

let now = 1;
/** The size the menus are at now (1 = 100 percent). */
export const uiScale = (): number => now;

/** Keeps the menus at the right size for the window; call the returned function when a setting changes. */
export function bindUiScale(settings: Settings): () => void {
  const root = document.documentElement;
  const apply = () => {
    now = menuScale(settings, innerWidth, innerHeight);
    root.style.setProperty('--ui', String(now));
    root.toggleAttribute('data-short', innerHeight / now <= SHORT);
  };
  addEventListener('resize', apply);
  apply();
  return apply;
}
