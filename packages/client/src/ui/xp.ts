import { RANKS, xpProgress } from '@ci/sim';
import { el } from './dom';

/** What a finished call or shift earned, as the review screens show it. */
export type XpShown = { xp: number; parts?: [string, number][]; from: number; to: number; total: number };

/**
 * The XP strip on a review: what the call paid, the bar filling, and (on a promotion) a stamp that
 * slams down with the new title. Text goes through textContent; motion is CSS and skipped for
 * reduced-motion players.
 */
export function xpBlock(g: XpShown): HTMLElement {
  const box = el('div', 'xpBlock');
  box.id = 'xpBlock';
  const before = xpProgress(g.total - g.xp);
  const after = xpProgress(g.total);
  const head = el('div', 'xp-head');
  head.append(el('b', 'xp-gain', `+${g.xp} XP`), el('span', '', g.to > g.from ? '' : after.title));
  box.append(head);
  const bar = el('div', 'xpBar');
  const fill = el('i');
  // The bar starts where it was and fills to where it is (a promotion fills it, then restarts).
  const startFrac = g.to > g.from ? 0 : before.frac;
  fill.style.width = `${Math.round(startFrac * 100)}%`;
  bar.append(fill);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => (fill.style.width = `${Math.round(after.frac * 100)}%`)),
  );
  box.append(bar);
  box.append(
    el(
      'div',
      'xp-next',
      after.span
        ? `${after.toNext} XP to ${RANKS[after.rank + 1]!.title}`
        : 'Top of the ladder. Nowhere left to be responsible.',
    ),
  );
  if (g.parts?.length) {
    const parts = el('ul', 'xp-parts');
    for (const [t, p] of g.parts) {
      const li = el('li');
      li.append(el('span', '', t), el('span', 'pos', `+${p}`));
      parts.append(li);
    }
    box.append(parts);
  }
  if (g.to > g.from) {
    box.classList.add('promoted');
    const stamp = el('div', 'rankStamp');
    stamp.id = 'rankStamp';
    stamp.append(
      el('small', '', 'PROMOTED.'),
      el('b', '', RANKS[g.to]!.title),
      el('em', '', 'Nobody else applied.'),
      el('em', '', RANKS[g.to]!.blurb),
    );
    box.append(stamp);
  }
  return box;
}
