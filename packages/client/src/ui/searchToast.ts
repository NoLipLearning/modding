/**
 * The pat-down result card (playtest, Dec 10): what the search turned up, listed on screen for a few
 * seconds, so a search tells the player something even if they missed the officer's line.
 */
type Find = { kind: 'gun' | 'knife' | 'drugs' | 'cash' | 'junk'; text: string };

const ICON: Record<Find['kind'], string> = { gun: '🔫', knife: '🔪', drugs: '💊', cash: '💵', junk: '🗑️' };

export function showSearchToast(finds: readonly Find[]): void {
  document.getElementById('searchToast')?.remove();
  const t = document.createElement('div');
  t.id = 'searchToast';
  t.className = 'searchToast';
  t.setAttribute('role', 'status');
  const head = document.createElement('div');
  head.className = 'eyebrow';
  head.textContent = 'Pat-down result';
  t.append(head);
  const bad = finds.filter((f) => f.kind !== 'junk');
  if (!bad.length) {
    const b = document.createElement('b');
    b.textContent = 'Nothing illegal';
    t.append(b);
  }
  const ul = document.createElement('ul');
  for (const f of finds) {
    const li = document.createElement('li');
    li.className = f.kind;
    li.textContent = `${ICON[f.kind]} ${f.text}`;
    ul.append(li);
  }
  if (finds.length) t.append(ul);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 5200);
  setTimeout(() => t.remove(), 6000);
}
