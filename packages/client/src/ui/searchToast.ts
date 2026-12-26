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

/** Something picked up off the floor (sim `crew.ts`): everybody on the call sees it, and who found it. */
export function showFoundToast(text: string, by?: string): void {
  document.getElementById('searchToast')?.remove();
  const t = document.createElement('div');
  t.id = 'searchToast';
  t.className = 'searchToast found';
  t.setAttribute('role', 'status');
  const head = document.createElement('div');
  head.className = 'eyebrow';
  head.textContent = by ? `${by} found something` : 'You found something';
  const b = document.createElement('b');
  b.textContent = text;
  t.append(head, b);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 5200);
  setTimeout(() => t.remove(), 6000);
}

const HANDS = ['✊ Rock', '✋ Paper', '✌️ Scissors'];
/**
 * Rock, paper, scissors between the officers (sim `duel.ts`): what everybody held out, and who lost. `shown` goes
 * by officer, -1 for somebody who was out of it already.
 */
export function showDuelToast(
  shown: readonly number[],
  still: readonly number[],
  loser: number | undefined,
  me: number,
  names: readonly string[],
): void {
  document.getElementById('searchToast')?.remove();
  const who = (i: number): string => (i === me ? 'You' : (names[i] ?? 'Partner'));
  const t = document.createElement('div');
  t.id = 'searchToast';
  t.className = 'searchToast found duel';
  t.setAttribute('role', 'status');
  const head = document.createElement('div');
  head.className = 'eyebrow';
  head.textContent = 'Rock paper scissors';
  const ul = document.createElement('ul');
  shown.forEach((h, i) => {
    if (h < 0) return;
    const li = document.createElement('li');
    li.textContent = `${who(i)}: ${HANDS[h]}`;
    ul.append(li);
  });
  const b = document.createElement('b');
  const played = shown.filter((h) => h >= 0).length;
  b.textContent =
    loser !== undefined
      ? `${who(loser)} lost`
      : still.length < played
        ? `Still in it: ${still.map(who).join(', ')}`
        : 'Nobody wins. Again';
  t.append(head, ul, b);
  document.body.append(t);
  setTimeout(() => t.classList.add('out'), 3600);
  setTimeout(() => t.remove(), 4400);
}
