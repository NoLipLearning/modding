import { CREDITS, LEGAL, OURS } from '../credits';
import { el } from './dom';

/** Fills the Credits & legal screen (plan D9). Links open in a new tab (the player's own browser in the app). */
export function fillCredits(root: HTMLElement | null): void {
  if (!root) return;
  const list = el('ul', 'creditList');
  for (const c of CREDITS) {
    const li = el('li');
    const a = el('a', '', c.what);
    a.href = c.url;
    a.target = '_blank';
    a.rel = 'noopener';
    li.append(a, el('span', '', ` · ${c.who} · ${c.licence}`));
    list.append(li);
  }
  root.replaceChildren(
    el('h3', '', 'Made with'),
    list,
    el('p', 'note', OURS),
    el('h3', '', 'Legal'),
    ...LEGAL.map((t) => el('p', 'note', t)),
  );
}
