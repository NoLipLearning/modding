import { SECRET_LOOK_TIME, TOWN_SECRETS, secretInView, type TownSecret } from '@ci/shared';
import { el } from './dom';

/** The secrets that count today (built ones), and how many of them are found. */
export function secretTally(found: readonly string[]): { found: number; total: number } {
  const built = TOWN_SECRETS.filter((s) => s.built);
  return { found: built.filter((s) => found.includes(s.id)).length, total: built.length };
}

/** The "Town secrets" block of the personnel file: the count, then each one by name or "???". */
export function secretsBlock(found: readonly string[]): HTMLElement {
  const box = el('div', 'persSecrets');
  const { found: n, total } = secretTally(found);
  box.append(el('h2', '', `Town secrets · ${n} / ${total} found`));
  const ul = el('ul', 'items secretList');
  ul.id = 'secretList';
  for (const s of TOWN_SECRETS.filter((x) => x.built)) {
    const li = el('li', found.includes(s.id) ? 'found' : '', found.includes(s.id) ? s.name : '???');
    li.dataset.n = String(s.n);
    ul.append(li);
  }
  box.append(ul);
  return box;
}

/**
 * Watches where the bodycam looks on the patrol map: a secret held near the middle of the view
 * from close by for a second is found. Only this player's own save changes; nothing in play does.
 */
export function createSecretWatch(found: () => readonly string[], onFound: (s: TownSecret) => void) {
  let on: string | null = null;
  let held = 0;
  return {
    update(dt: number, x: number, z: number, dx: number, dz: number): void {
      const s = secretInView(x, z, dx, dz, new Set(found()));
      if (!s || s.id !== on) {
        on = s?.id ?? null;
        held = 0;
        return;
      }
      held += dt;
      if (held >= SECRET_LOOK_TIME) {
        on = null;
        held = 0;
        onFound(s);
      }
    },
  };
}

/** A small note in the corner: "Town secret found: Regret · 4 / 14". */
export function showSecretToast(s: TownSecret, found: readonly string[]): void {
  document.getElementById('secretToast')?.remove();
  const { found: n, total } = secretTally(found);
  const t = el('div', 'secretToast');
  t.id = 'secretToast';
  t.setAttribute('role', 'status');
  t.append(el('div', 'eyebrow', 'Town secret found'), el('b', '', s.name), el('span', '', `${n} / ${total}`));
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4600);
}
