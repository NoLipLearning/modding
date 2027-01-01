/* global URL */
/**
 * Boxes that fell shut: every screen of the page and the level editor, one after the other, laid out with the game's own style sheet.
 * The level editor's plan was 2 wide for a while (`place-items: initial`).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { pageData } from '../../../../packages/unity/build/page.mjs';

const levels = new URL('../../../../content/levels/', import.meta.url);

export const ask = async () => ({
  text: JSON.stringify({
    page: pageData(),
    levels: Object.fromEntries(
      readdirSync(levels).map((f) => {
        const level = JSON.parse(readFileSync(new URL(f, levels), 'utf8'));
        return [level.id, level];
      }),
    ),
  }),
  check({ plan, marks, screens, shut }) {
    const [[bw, bh], [cw, ch], [sw, sh]] = plan;
    if (bw < 1200 || bh < 500 || cw < 1200 || ch < 500 || sw < 1200 || sh < 500)
      return `the level editor's plan: ${JSON.stringify(plan)}`;
    if (marks < 100) return `only ${marks} marks on the level editor's plan`;
    if (screens < 15) return `only ${screens} screens looked at`;
    return shut.length ? `shut: ${shut.join(', ')}` : null;
  },
});
