/**
 * Community calls (plan D6): the desktop app's `calls` folder, listed under the call list. Each good
 * file gets a Play button; each broken one says why it was skipped. They play like any single call
 * but never count toward rank, bests or the Daily. Hidden in the browser (no folder there).
 */
import { checkCallFiles } from '@ci/shared';
import { CATALOG } from '../content';
import { desktop } from '../desktop';
import { el } from './dom';

export async function bindCommunity(root: HTMLElement | null, play: (id: string) => void): Promise<void> {
  const app = desktop();
  if (!root || !app?.listCalls) return;
  let files: { file: string; text: string }[] = [];
  try {
    files = await app.listCalls();
  } catch {
    files = [];
  }
  const calls = checkCallFiles(files, CATALOG);
  for (const c of calls)
    if (c.ok && !CATALOG.incidents.some((i) => i.id === c.incident.id)) CATALOG.incidents.push(c.incident);
  const list = el('ul', 'communityList');
  for (const c of calls) {
    const li = el('li');
    if (c.ok) {
      const b = el('button', 'btn2', 'Play');
      b.addEventListener('click', () => play(c.incident.id));
      li.append(b, el('span', '', ` ${c.incident.title}`));
    } else li.append(el('span', 'bad', `${c.file}: skipped. ${c.reason}`));
    list.append(li);
  }
  const open = el('button', 'btn2', 'Open the calls folder');
  open.addEventListener('click', () => app.openCallsFolder?.());
  root.replaceChildren(
    el('h3', '', 'Community calls'),
    el(
      'p',
      'note',
      calls.length
        ? 'Calls from your calls folder. They are just for fun: no rank, no bests, no Daily.'
        : 'Drop call files (.json) into your calls folder and restart the game to play them here.',
    ),
    list,
    open,
  );
  root.hidden = false;
}
