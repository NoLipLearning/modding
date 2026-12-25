import type { Incident } from '@ci/shared';
import { el } from './dom';

/**
 * The videos each Real Call was rebuilt from, for Eric's hidden developer menu only. Players must never
 * see these on the Real Calls screen: a link says who the real people are, and the calls change that on
 * purpose. They still travel inside the game's files, so take this list out before the game is sold.
 */
export const REAL_SOURCES: Readonly<Record<string, readonly { title: string; url: string }[]>> = {
  'real-eighty-dollar-ticket': [
    {
      title: 'the whole stop, no narrator (11 min, the main source)',
      url: 'https://www.youtube.com/watch?v=7CvErhrFwuo',
    },
    { title: 'the first copy (12 min)', url: 'https://www.youtube.com/watch?v=KOtlgNG2U_o' },
    { title: 'the popular short cut (2 min)', url: 'https://www.youtube.com/watch?v=eMaJOtOu5M8' },
    { title: 'the extra ending', url: 'https://www.youtube.com/watch?v=LY_UaY1QlAM' },
  ],
  'real-ten-dollars-of-regular': [
    {
      title: 'the whole call (4 min)',
      url: 'https://www.youtube.com/watch?v=slSGkJWiEA0',
    },
  ],
  'real-raccoon-flood': [
    {
      title: 'a hundred raccoons in a yard (13 min, with a narrator)',
      url: 'https://www.youtube.com/watch?v=7Jvj9DFGjB8',
    },
  ],
  'real-drone-shoplifters': [
    {
      title: 'a hobby pilot chasing two people past a shop',
      url: 'https://www.youtube.com/watch?v=8-_dHAY3yEc',
    },
  ],
};

/** Real Calls with no video listed: left out on purpose. */
export const UNLISTED: readonly string[] = ['real-third-time-today', 'real-in-use'];

/** One line per Real Call: its name, and the video behind it. */
export function showRealSources(root: HTMLElement, calls: readonly Incident[]): void {
  root.replaceChildren(
    ...calls.map((c) => {
      const src = REAL_SOURCES[c.id];
      const row = el('p', 'note', `${c.title}: `);
      if (!src)
        row.append(
          c.real?.practice
            ? 'made up, no video'
            : UNLISTED.includes(c.id)
              ? 'left out on purpose'
              : 'no video listed',
        );
      else
        src.forEach((v, i) => {
          const a = el('a', '', v.title);
          a.href = v.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          row.append(...(i ? [', '] : []), a);
        });
      return row;
    }),
  );
}
