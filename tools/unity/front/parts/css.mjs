/** The style engine: how every element of the browser game's page looks, in windows of several sizes, and every selector the game asks with. */
import { old, pageData } from '../old.mjs';

/** What code in the menus asks for by hand. */
const ASKED = ['button', '#menu button', '.on', 'input[type=checkbox]', 'input[type="range"], select', '.setTab:not(.on)', ':checked', 'div > button:first-child', 'label:last-of-type', '[data-tab]', '[id^="set"]', 'h2 + *', 'p ~ button', 'li:nth-child(2n+1)', 'li:nth-child(-n + 2)', '*:empty']; // prettier-ignore
const VIEWS = [[1280, 720, 18], [1920, 1080, 16], [900, 500, 18], [600, 900, 14]]; // prettier-ignore
export async function ask() {
  const { css, dom } = await old({ page: true });
  const { body, root } = dom;
  const page = pageData();
  // Something the page does not have by itself: styles by hand, and things that are hidden or ticked.
  const all = [...body.all()];
  const hand = [];
  all.forEach((e, i) => {
    if (i % 7 === 0) hand.push([i, 'class', `${e.className} on open sel`]);
    if (i % 11 === 0)
      hand.push([i, 'style', 'margin: 1px 2em 3%; width: calc(100% - 2em); border: 2px dashed red']);
    if (i % 13 === 0) hand.push([i, 'disabled', '']);
  });
  for (const [i, k, v] of hand) all[i].setAttribute(k, v);
  const looks = [];
  for (const [w, h, rem] of VIEWS) {
    Object.assign(css.view, { w, h, rem });
    const down = (e, up) => {
      const s = css.styleOf(e, up);
      looks.push(s);
      for (const part of ['before', 'after', 'marker', 'placeholder']) looks.push(css.styleOf(e, s, part));
      for (const c of e.children) down(c, s);
    };
    down(root, null);
  }
  const SIZES = ['12px', '50%', 'min(560px, 100%)', 'calc(100% - 2em)', 'clamp(1rem, 2vw + 1em, 40px)', 'calc(8px + (100% - 16px) * 0.4)', '-3.5vh', 'max(1px, calc(10% / 3 - 1px))', 'auto', '0']; // prettier-ignore
  const sizes = SIZES.map((s) => [0, 123.4, 1000].map((x) => css.length(s, 17)(x)));
  return {
    text: JSON.stringify({ page, hand, views: VIEWS, asked: ASKED, sizes: SIZES }),
    want: {
      skipped: css.skipped,
      asked: ASKED.map((s) => all.flatMap((e, i) => (e.matches(s) ? [i] : []))),
      sizes,
      looks: looks.map((s) => s && Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)))), // prettier-ignore
    },
  };
}
