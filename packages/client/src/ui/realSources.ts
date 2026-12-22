import type { Incident } from '@ci/shared';
import { el } from './dom';

/**
 * The video each Real Call was rebuilt from, for Eric's hidden developer menu only. Players must never
 * see these on the Real Calls screen: a link says who the real people are, and the calls change that on
 * purpose. They still travel inside the game's files, so take this list out before the game is sold.
 */
export const REAL_SOURCES: Readonly<Record<string, { title: string; url: string }>> = {};

/** One line per Real Call: its name, and the video behind it. */
export function showRealSources(root: HTMLElement, calls: readonly Incident[]): void {
  root.replaceChildren(
    ...calls.map((c) => {
      const src = REAL_SOURCES[c.id];
      const row = el('p', 'note', `${c.title}: `);
      if (!src) row.append(c.real?.practice ? 'made up, no video' : 'no video listed');
      else {
        const a = el('a', '', src.title);
        a.href = src.url;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        row.append(a);
      }
      return row;
    }),
  );
}
