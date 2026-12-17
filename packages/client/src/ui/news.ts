import { PAPER_MOTTO, type Headline } from '@ci/sim';
import { el } from './dom';
import { sfx } from '../audio/sfx';

/** The fake local-news clipping: masthead, headline, one-line subhead. Text only, via textContent. */
export function newsCard(h: Headline): HTMLElement {
  const card = el('div', 'news');
  card.id = 'newsCard';
  card.dataset.bucket = h.bucket;
  const mast = el('div', 'newsMast');
  mast.append(el('span', 'newsPaper', h.paper), el('span', 'newsMotto', PAPER_MOTTO));
  card.append(mast, el('div', 'newsHead', h.headline), el('div', 'newsSub', h.sub));
  // The slam: it drops in, thuds, then a stamp lands. Sounds fire from timers, so a card that is built
  // but never shown just makes no noise past the audio bus check. Reduced motion skips the animation.
  const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduce) {
    card.classList.add('slam');
    card.append(el('div', 'newsStamp', 'FILED'));
    setTimeout(() => sfx.cardSlam(), 260);
    setTimeout(() => sfx.cardStamp(), 700);
  }
  return card;
}

/** A single quoted headline, for a row of the shift report. */
export function newsLine(h: Headline): HTMLElement {
  const d = el('div', 'newsLine', h.headline);
  d.dataset.bucket = h.bucket;
  return d;
}
