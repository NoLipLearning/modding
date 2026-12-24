import { ACTIONS, canBind, keyLabel, rebind, resolveKeys, type Action } from '../keys';
import type { Settings } from '../settings';

/** Writes the player's keys into every `<kbd data-act>` on the page (controls lists, pause screen). */
export function fillKeyLabels(settings: Settings): void {
  const map = resolveKeys(settings.keys);
  document.querySelectorAll<HTMLElement>('kbd[data-act]').forEach((el) => {
    const a = el.dataset.act as Action;
    if (map[a]) el.textContent = keyLabel(map[a]);
  });
}

/**
 * The "Change keys" list on the Controls screen: click an action, press a key. Esc cancels; a key
 * already used by another action swaps over; fixed keys (Esc, Tab, number keys...) are refused.
 */
export function bindRebind(settings: Settings, onChange: () => void): () => void {
  const list = document.getElementById('rebindList');
  if (!list) return () => undefined;
  let waiting: Action | null = null;
  const buttons = new Map<Action, HTMLButtonElement>();

  const render = () => {
    const map = resolveKeys(settings.keys);
    for (const [a] of ACTIONS) {
      const b = buttons.get(a)!;
      b.querySelector('kbd')!.textContent = waiting === a ? 'Press a key…' : keyLabel(map[a]);
      b.classList.toggle('waiting', waiting === a);
    }
    fillKeyLabels(settings);
  };
  for (const [a, label] of ACTIONS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rebindRow';
    b.dataset.action = a;
    const name = document.createElement('span');
    name.textContent = label;
    b.append(name, document.createElement('kbd'));
    b.addEventListener('click', () => {
      waiting = waiting === a ? null : a;
      render();
    });
    buttons.set(a, b);
  }
  list.replaceChildren(...buttons.values());

  window.addEventListener(
    'keydown',
    (e) => {
      if (!waiting) return;
      // Left the Controls screen without pressing one: the wait is over, and this key is for the game.
      if (list.closest('[hidden]')) {
        waiting = null;
        return render();
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.code !== 'Escape' && canBind(waiting, e.code)) {
        settings.keys = rebind(settings.keys, waiting, e.code);
        onChange();
      }
      waiting = null;
      render();
    },
    true,
  );
  document.getElementById('keysReset')?.addEventListener('click', () => {
    settings.keys = {};
    waiting = null;
    onChange();
    render();
  });
  render();
  return render;
}
