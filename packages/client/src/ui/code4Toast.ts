/**
 * Code 4 on patrol (Dec 20 audit): the moment a call ends during a shift, the department covers for
 * you on the spot, with Internal Affairs' stamp, its memo and a cover story written from what you
 * actually did. Before this, a patrol call ended with nothing on screen until the shift report.
 * Shown for a few seconds over the bodycam and never blocks play.
 */
export type Code4 = { outcome: string; consequence: string; memo: string; cover?: string };

export function showCode4Toast(c: Code4): void {
  document.getElementById('code4Toast')?.remove();
  const t = document.createElement('div');
  t.id = 'code4Toast';
  t.className = `code4Toast ia-${c.consequence.toLowerCase().replace(/\s+/g, '-')}`;
  t.setAttribute('role', 'status');
  const add = (tag: string, cls: string, text: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    t.append(e);
  };
  add('div', 'eyebrow', `Code 4 · ${c.outcome}`);
  if (c.cover) add('p', 'cover', c.cover);
  add('div', 'stamp', c.consequence);
  add('p', 'memo', c.memo);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 8200);
  setTimeout(() => t.remove(), 9000);
}

/** The call is over and a card is coming up: its toasts must not cover the report, the menu or the next call. */
export function clearCallToasts(): void {
  for (const id of ['code4Toast', 'searchToast', 'secretToast']) document.getElementById(id)?.remove();
}
