import {
  CHASE_ENDINGS,
  computeReview,
  headlineFor,
  modNames,
  shiftAwards,
  tryNotes,
  type Shift,
} from '@ci/sim';
import type { DailyRecord } from '../saves';
import { el, mmss } from './dom';
import { newsLine } from './news';
import { shareBlock } from './daily';
import { xpBlock, type XpShown } from './xp';
import { tomorrowBlock } from './tomorrow';

export type ShiftReportHandlers = {
  watch(n: number): void;
  /** A new shift (R); for the Daily, a practice run. */
  again(): void;
  /** The same shift again, same seed (Shift+R); null for the Daily (its seed is the day's) and co-op. */
  sameSeed?: (() => void) | null;
  menu(): void;
  /** Save the shift's best moments and the awards as one video. */
  reel?(): void;
  /** Watch the shift's best moments again. */
  best?(): void;
};

const STATE = {
  offered: 'Offered',
  enRoute: 'En route',
  onScene: 'On scene',
  done: 'Cleared',
  handedOff: 'Handed off',
};

/** The end-of-shift report in #review: each call with its grade, and its incident video. */
/** The named ending one call of the shift found. */
export type ShiftEndingNote = { name: string; isNew: boolean; found: string };

export function showShiftReport(
  shift: Shift,
  h: ShiftReportHandlers,
  gain?: XpShown,
  daily?: {
    rec: Pick<DailyRecord, 'date' | 'mods' | 'grades' | 'score'>;
    practice: boolean;
    best?: { prev: Pick<DailyRecord, 'date' | 'score'> | null; newBest: boolean };
  },
  tomorrow?: readonly string[],
  endings?: ReadonlyMap<number, ShiftEndingNote>,
): void {
  const root = document.getElementById('review')!;
  root.replaceChildren();
  const card = el('div', 'card');
  const inner = el('div', 'card-inner');
  card.append(inner);
  const done = shift.calls.filter((c) => c.state === 'done' && c.result);
  const avg = done.length ? Math.round(done.reduce((a, c) => a + c.result!.score, 0) / done.length) : 0;

  const outcome = el('div', 'outcome');
  const left = el('div');
  left.append(
    el(
      'div',
      'eyebrow',
      `${shift.opts.daily ? `Daily shift ${shift.opts.daily}` : shift.opts.pursuitRun ? 'Spike Strip' : shift.opts.freeRoam ? 'Free roam' : 'Patrol shift'} · ${mmss(shift.t)} · Paid Leave PD`,
    ),
    el('h1', '', shift.endReason === 'End of shift.' ? 'Shift over' : shift.endReason.replace(/\.$/, '')),
  );
  const grade = el('div', 'grade', done.length ? String(avg) : '—');
  grade.append(el('small', '', done.length ? 'average score' : 'no calls run'));
  outcome.append(left, grade);

  if (shift.opts.mods?.length) {
    const m = el(
      'div',
      'reportMods',
      `${shift.opts.daily ? 'Modifiers' : 'Mutators'}: ${modNames(shift.opts.mods)}`,
    );
    m.id = 'reportMods';
    left.append(m);
  }

  const stats = el('div', 'stats');
  const stat = (v: string, k: string) => {
    const d = el('div');
    d.append(el('b', '', v), el('span', '', k));
    return d;
  };
  stats.append(
    stat(String(shift.calls.length), 'Calls offered'),
    stat(String(done.length), 'Calls run'),
    stat(String(shift.calls.filter((c) => c.place === 'on view').length), 'On-view stops'),
    stat(String(shift.calls.filter((c) => c.state === 'handedOff').length), 'Handed off'),
  );

  const list = el('div');
  list.append(el('h2', '', 'Calls'));
  const ul = el('ul', 'items shift-calls');
  ul.id = 'shiftCalls';
  if (!shift.calls.length) ul.append(el('li', '', 'No calls came in.'));
  for (const c of shift.calls) {
    const li = el('li');
    li.dataset.state = c.state;
    const what = el('span', '', `${c.n}. ${c.kind} · ${c.place}`);
    const right = el('span', 'pts');
    if (c.result) {
      const r = c.result;
      // Dec 20: no red marks for chaos. Only "Fired" (a partner, a medic, a killing without cause) is red.
      right.className = `pts ${r.ia?.consequence === 'Fired' ? 'neg' : 'pos'}`;
      right.textContent = `${r.outcome}${r.ia ? ` · ${r.ia.consequence}` : ''} · ${r.grade} ${r.score} `;
      if (c.recording) {
        const b = el('button', 'btn2 small', 'Video');
        b.dataset.call = String(c.n);
        b.addEventListener('click', () => h.watch(c.n));
        right.append(b);
      }
    } else right.textContent = STATE[c.state];
    li.append(what, right);
    const end = endings?.get(c.n);
    if (end) {
      const e = el(
        'div',
        `shiftEnding${end.isNew ? ' pos' : ''}`,
        `Ending: ${end.name} · ${end.isNew ? 'New! ' : ''}${end.found}`,
      );
      e.dataset.call = String(c.n);
      li.append(e);
    }
    if (c.recording) li.append(newsLine(headlineFor(computeReview(c.recording))));
    ul.append(li);
  }
  list.append(ul);
  // The Spike Strip mission: the named ending the chase earned.
  if (shift.chaseEnding) {
    const box = el('div', 'chaseEnding');
    box.id = 'chaseEnding';
    box.append(
      el('h2', '', `Ending: ${shift.chaseEnding.name}`),
      el('p', '', shift.chaseEnding.text),
      el('p', 'nd', `One of ${CHASE_ENDINGS.length} ways this can end. Run it again for another.`),
    );
    list.prepend(box);
  }
  // A crew shift ends with one silly award each (plan O9).
  const awards = shiftAwards(
    shift.calls.flatMap((c) => (c.recording ? [c.recording] : [])),
    shift.patrol.officers.map((o, i) => o.name ?? `Unit ${i + 1}`),
  );
  if (awards.length) {
    list.append(el('h2', '', 'Awards'));
    const al = el('ul', 'items shift-awards');
    al.id = 'shiftAwards';
    for (const a of awards) {
      const li = el('li');
      li.append(el('span', '', `${a.name}: ${a.award}`), el('span', 'pts', a.why));
      al.append(li);
    }
    list.append(al);
  }
  // What the patrol footage caught between calls (a roadblock tried, a strip left behind...).
  const notes = tryNotes(shift.patrol);
  if (notes.length) {
    list.append(el('h2', '', 'Also on the footage'));
    const nl = el('ul', 'items');
    nl.id = 'shiftNotes';
    for (const n of notes) nl.append(el('li', '', n));
    list.append(nl);
  }

  const actions = el('div', 'actions');
  const again = el('button', 'btn big', shift.opts.daily ? 'Practice run ' : 'One more shift ');
  again.id = 'againBtn';
  again.append(el('kbd', '', 'R'));
  const same = el('button', 'btn2', 'Retry same seed ');
  same.id = 'sameSeedBtn';
  same.append(el('kbd', '', 'Shift R'));
  const menu = el('button', 'btn2', 'Menu');
  menu.id = 'menuBtn';
  again.addEventListener('click', h.again);
  if (h.sameSeed) same.addEventListener('click', h.sameSeed);
  menu.addEventListener('click', h.menu);
  const reel = el('button', 'btn2', 'Save the clip');
  reel.id = 'reelBtn';
  reel.title = 'Save your best moments as one video, with the awards at the end';
  if (h.reel) reel.addEventListener('click', h.reel);
  const best = el('button', 'btn2', 'Best moments');
  best.id = 'bestBtn';
  best.title = 'Watch your best moments again';
  if (h.best) best.addEventListener('click', h.best);
  const hasFootage = h.reel && shift.calls.some((c) => c.recording);
  actions.append(again, ...(h.sameSeed ? [same] : []), ...(hasFootage ? [best, reel] : []), menu);
  inner.append(
    outcome,
    stats,
    // A promotion is the news of the shift: it comes before the list, where nobody has to scroll for it.
    ...(gain && gain.to > gain.from ? [xpBlock(gain)] : []),
    list,
    ...(daily ? [shareBlock(daily.rec, daily.practice, daily.best)] : []),
    ...(gain && gain.xp > 0 && gain.to <= gain.from ? [xpBlock(gain)] : []),
    ...(tomorrow?.length ? [tomorrowBlock(tomorrow)] : []),
    actions,
  );
  root.append(card);
  root.hidden = false;
  again.focus({ preventScroll: true });
}
