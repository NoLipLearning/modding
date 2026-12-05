/**
 * The demo (plan D10): a cut-down build from the same code, kept ready for a store page or a
 * festival. Build it with `npm run build:demo` (VITE_DEMO=1), or add `?demo=1` to a test page.
 * It has the ride-along, three calls, the first case, the town at dusk and clips, and after the
 * third shift a "more in the full game" card.
 */
import type { Incident } from '@ci/shared';
import { AFTERMATHS } from '@ci/sim';

export const DEMO: boolean =
  import.meta.env?.VITE_DEMO === '1' ||
  (typeof location !== 'undefined' && /[?&]demo=1\b/.test(location.search));

/** The three calls: an easy funny one first (the first shift always opens on a traffic stop). */
export const DEMO_CALLS = ['traffic-stop', 'shoplifter', 'noise-complaint'];
/** The one story call on the case board. */
export const DEMO_CASES = 1;
/** After this many shifts the demo shows its closing card. */
export const DEMO_SHIFTS = 3;

/** The calls dispatch may send in the demo (plus the crash after a chase, which needs no menu). */
export function demoCalls(all: Incident[]): Incident[] {
  return all.filter((i) => DEMO_CALLS.includes(i.id) || (AFTERMATHS as readonly string[]).includes(i.id));
}

/** The card's words, with the full game's real counts. */
export function demoEndText(calls: number, cases: number): { title: string; lines: string[] } {
  return {
    title: 'That was the demo.',
    lines: [
      `The full game has ${calls} calls, ${cases} story cases on the Paid Leave PD board, and a call generator that mixes them into new ones.`,
      'Day, dusk and night shifts, rank and a Daily Shift, and co-op with friends.',
      'Your demo career carries over to the full game.',
    ],
  };
}

/** Adds the closing card above the shift report's buttons. */
export function showDemoEnd(calls: number, cases: number): void {
  const inner = document.querySelector('#review .card-inner');
  if (!inner || inner.querySelector('#demoEnd')) return;
  const t = demoEndText(calls, cases);
  const box = document.createElement('div');
  box.id = 'demoEnd';
  box.className = 'demoEnd';
  const h = document.createElement('h3');
  h.textContent = t.title;
  box.append(h);
  for (const line of t.lines) {
    const p = document.createElement('p');
    p.textContent = line;
    box.append(p);
  }
  const actions = inner.querySelector(':scope > .actions');
  if (actions) inner.insertBefore(box, actions);
  else inner.append(box);
}
