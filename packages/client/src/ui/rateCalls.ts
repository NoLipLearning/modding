/**
 * Rate the calls (Eric, Dec 24): play one call, the whole of it is filmed, then a score card comes up
 * and Send ships the video, the score and the comment to the developers. Opened from the developer
 * menu. What was scored is kept on this computer.
 */
import type { Incident } from '@ci/shared';
import { el } from './dom';

export type Score = { n: number; fav: boolean; text: string; at: number; sent: boolean };
export type Scores = Record<string, Score>;
const KEY = 'ci-call-scores';

export function loadScores(store: Pick<Storage, 'getItem'> | null = globalThis.localStorage ?? null): Scores {
  try {
    const v = JSON.parse(store?.getItem(KEY) ?? '{}') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Scores) : {};
  } catch {
    return {};
  }
}
function saveScores(s: Scores): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private window: the scores last until the page closes */
  }
}

/** The next call without a score, going on from this one and round to the start (null: all are scored). */
export function nextCall(ids: readonly string[], scores: Scores, after?: string): string | null {
  const from = after ? ids.indexOf(after) + 1 : 0;
  return [...ids.slice(from), ...ids.slice(0, from)].find((id) => id !== after && !scores[id]) ?? null;
}

export type Played = { id: string; score: number; fav: boolean; text: string; copy: boolean };
export type RateDeps = {
  calls: readonly Incident[];
  play(id: string): void;
  /** Sends the score with the film of the call just played, and says how that went. */
  send(p: Played): Promise<{ ok: boolean; message: string }>;
  /** Back to the list of calls. */
  list(): void;
};
export type RateUi = {
  refresh(): void;
  /** The call is over: the score card, over its review. */
  ask(id: string): void;
  hide(): void;
  readonly open: boolean;
};

const short = (i: Incident) => i.title.split(':')[0]!;
const button = (cls: string, text: string, press: () => void) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', press);
  return b;
};

export function bindRateCalls(grid: HTMLElement, card: HTMLElement, d: RateDeps): RateUi {
  let scores = loadScores();
  const ids = d.calls.map((c) => c.id);
  let after: string | undefined;

  const refresh = () => {
    const done = ids.filter((id) => scores[id]).length;
    const head = el('div', 'rateHead');
    head.append(el('p', 'rateDone', `${done} of ${ids.length} calls scored.`));
    const next = nextCall(ids, scores, after);
    if (next)
      head.append(
        button('btn', `Play the next one: ${short(d.calls[ids.indexOf(next)]!)}`, () => d.play(next)),
      );
    const cards = el('div', 'rateGrid');
    for (const c of d.calls) {
      const s = scores[c.id];
      const b = button('rateCall', '', () => d.play(c.id));
      b.dataset.rate = c.id;
      const pic = el('img');
      pic.src = `./menu/calls/${c.id}.webp`;
      pic.alt = '';
      pic.loading = 'lazy';
      pic.addEventListener('error', () => pic.remove());
      b.append(pic, el('b', '', short(c)));
      b.append(
        el(
          'span',
          s ? 'has' : '',
          s ? `${s.fav ? '★ ' : ''}${s.n} of 10${s.sent ? '' : ', not sent'}` : 'Not scored yet',
        ),
      );
      if (s?.text) b.title = s.text;
      cards.append(b);
    }
    grid.replaceChildren(head, cards);
  };

  const hide = () => {
    card.hidden = true;
    card.replaceChildren();
  };

  const ask = (id: string) => {
    const call = d.calls.find((c) => c.id === id);
    if (!call) return;
    after = id;
    const old = scores[id];
    let n = 0;
    let fav = old?.fav ?? false;
    const box = el('div', 'rateCard');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', `Score ${short(call)}`);
    const nums = el('div', 'rateNums');
    nums.setAttribute('role', 'group');
    nums.setAttribute('aria-label', 'Score, 1 to 10');
    const pick = Array.from({ length: 10 }, (_, i) =>
      button('rateNum', String(i + 1), () => {
        n = i + 1;
        pick.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
        go.forEach((b) => (b.disabled = false));
        status.textContent = '';
      }),
    );
    pick.forEach((b) => b.setAttribute('aria-pressed', 'false'));
    nums.append(...pick);
    const star = button('btn2', '', () => setFav(!fav));
    const setFav = (on: boolean) => {
      fav = on;
      star.textContent = on ? '★ One of my ten favorites' : '☆ One of my ten favorites';
      star.setAttribute('aria-pressed', String(on));
    };
    setFav(fav);
    const text = el('textarea');
    text.rows = 4;
    text.maxLength = 3000;
    text.placeholder = 'What was good? What was bad? What should happen instead?';
    text.setAttribute('aria-label', 'Comment');
    const copyBox = el('input');
    copyBox.type = 'checkbox';
    const copy = el('label', 'check');
    copy.append(copyBox, ' Also save the video to my Downloads');
    const status = el('p', 'note', 'Pick a score first.');
    status.setAttribute('role', 'status');
    let sent = false;
    const send = async (then: () => void) => {
      if (sent) return then();
      go.forEach((b) => (b.disabled = true));
      status.textContent = 'Sending the video, your score and your comment…';
      const words = text.value.trim();
      const r = await d
        .send({ id, score: n, fav, text: words, copy: copyBox.checked })
        .catch(() => ({ ok: false, message: 'It could not be sent. Your score is kept: try again.' }));
      scores = { ...scores, [id]: { n, fav, text: words, at: Date.now(), sent: r.ok } };
      saveScores(scores);
      refresh();
      if (card.hidden || !card.contains(box)) return;
      go.forEach((b) => (b.disabled = false));
      status.textContent = r.message;
      if (r.ok) {
        sent = true;
        then();
      }
    };
    const leave = () => {
      hide();
      d.list();
    };
    const go = [
      button(
        'btn',
        'Send and play the next one',
        () =>
          void send(() => {
            const next = nextCall(ids, scores, id);
            hide();
            if (next) d.play(next);
            else d.list();
          }),
      ),
      button('btn2', 'Send', () => void send(leave)),
    ];
    go.forEach((b) => (b.disabled = true));
    const row = el('div', 'rateGo');
    row.append(...go, button('btn2', 'Skip, no score', leave), button('btn2', 'See the review', hide));
    box.append(
      el('div', 'eyebrow', old ? `You gave it ${old.n} of 10 last time` : 'Rate the calls'),
      el('h2', 'screenTitle', short(call)),
      nums,
      star,
      text,
      copy,
      row,
      status,
    );
    card.replaceChildren(box);
    card.hidden = false;
    pick[0]!.focus({ preventScroll: true });
  };

  // What is typed here is for the comment only: R would play the call again, C would make a clip.
  window.addEventListener(
    'keydown',
    (e) => {
      if (card.hidden || e.code === 'F8') return;
      if (e.key === 'Tab') {
        const all = [...card.querySelectorAll<HTMLElement>('button:not(:disabled), textarea, input')];
        const at = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
      e.stopImmediatePropagation();
    },
    true,
  );
  refresh();
  return {
    refresh,
    ask,
    hide,
    get open() {
      return !card.hidden;
    },
  };
}
