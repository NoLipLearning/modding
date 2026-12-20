/**
 * The beta questions (friends-beta plan, B3), added to the bottom of a review once the call or shift
 * is over (never mid-call). Each is one tap and can be skipped by just carrying on:
 * - "Did that make you laugh?" on every call review and shift report.
 * - "Play again tomorrow?" and a 1 to 10 fun score on a shift report from the player's third shift
 *   on, at most once a day.
 * Answers go out with the anonymous beta numbers (beta.ts), so they only show while that is on.
 */
import type { BetaEvent } from '../beta';
import { el } from './dom';

const ASKED_KEY = 'ci-beta-asked';

function askedToday(today: string): boolean {
  try {
    return localStorage.getItem(ASKED_KEY) === today;
  } catch {
    return false;
  }
}

function markAsked(today: string): void {
  try {
    localStorage.setItem(ASKED_KEY, today);
  } catch {
    /* private window */
  }
}

/** One row: a question and its answers; a tap answers it and says thanks. */
function row(
  question: string,
  answers: [string, () => BetaEvent][],
  send: (e: BetaEvent) => void,
  id: string,
) {
  const box = el('div', 'betaQ');
  box.id = id;
  box.append(el('span', 'q', question));
  for (const [label, ev] of answers) {
    const b = el('button', 'btn2', label);
    b.addEventListener('click', () => {
      send(ev());
      box.replaceChildren(el('span', 'q', 'Thanks, noted.'));
    });
    box.append(b);
  }
  return box;
}

/**
 * Adds the questions to the review on screen. `kind` is a single call or a whole shift; `shifts` is
 * how many shifts the player has finished (the play-again question waits for the third).
 */
export function addQuestions(
  kind: 'call' | 'shift',
  shifts: number,
  send: (e: BetaEvent) => void,
  today = new Date().toISOString().slice(0, 10),
): void {
  const inner = document.querySelector('#review .card-inner');
  if (!inner) return;
  const block = el('div', 'betaQs');
  block.id = 'betaQs';
  block.append(
    row(
      kind === 'call' ? 'Did that call make you laugh?' : 'Did anything make you laugh this shift?',
      [
        ['Yes', () => ({ type: 'laugh', answer: 'yes' })],
        ['No', () => ({ type: 'laugh', answer: 'no' })],
      ],
      send,
      'laughQ',
    ),
  );
  if (kind === 'shift' && shifts >= 3 && !askedToday(today)) {
    markAsked(today);
    block.append(
      row(
        'Would you play again tomorrow?',
        (['yes', 'maybe', 'no'] as const).map((a) => [
          a[0]!.toUpperCase() + a.slice(1),
          () => ({ type: 'again', answer: a }),
        ]),
        send,
        'againQ',
      ),
    );
  }
  // Dec 20 audit: in 41 friends' calls nobody answered once, and the fun score waited for a third
  // finished shift that almost nobody reached. It is asked after every shift now.
  if (kind === 'shift')
    block.append(
      row(
        'How much fun was it, 1 to 10?',
        Array.from({ length: 10 }, (_, i) => [String(i + 1), () => ({ type: 'fun', score: i + 1 })]),
        send,
        'funQ',
      ),
    );
  // At the very top, before the headline, where it can't be scrolled past (it used to sit at the bottom).
  block.classList.add('top');
  inner.prepend(block);
}
