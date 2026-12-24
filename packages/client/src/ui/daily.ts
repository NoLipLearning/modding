import { modById, type Grade, type ModId } from '@ci/sim';
import {
  bestStreak,
  copyText,
  currentStreak,
  dailyOf,
  gradeText,
  lastDays,
  shareLine,
  todayUtc,
} from '../daily';
import { dailyBest, dailyVsBest, type DailyRecord, type SaveData } from '../saves';
import { el } from './dom';

const WEEKDAY = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const dow = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** A grade's colour class on the last-7-days strip. */
const gradeTone = (g: Grade | undefined): string =>
  g === 'S' || g === 'A' ? 'hi' : g === 'B' || g === 'C' ? 'mid' : g ? 'lo' : '';

/** The best grade among a day's calls, for its pip on the strip. */
const topGrade = (grades: readonly Grade[]): Grade | undefined =>
  (['S', 'A', 'B', 'C', 'D', 'F'] as const).find((g) => grades.includes(g));

/** Modifier names and blurbs as a list (for the panel, the mutator picker and the start card). */
export function modList(mods: readonly ModId[], cls = 'modList'): HTMLElement {
  const ul = el('ul', cls);
  for (const id of mods) {
    const m = modById(id);
    const li = el('li');
    li.dataset.mod = id;
    li.append(el('b', '', m.name), el('span', '', m.blurb));
    ul.append(li);
  }
  return ul;
}

export type DailyHandlers = {
  /** Start today's Daily Shift (the first start of the UTC day is the official one). */
  start(): void;
};

/**
 * The Daily panel on the Career screen: today's modifiers, your result, the streak and the last
 * seven days. `refresh` redraws it from the save (and the date, which may have rolled over).
 */
export function bindDailyPanel(root: HTMLElement, h: DailyHandlers): (save: SaveData) => void {
  let copied: ReturnType<typeof setTimeout> | undefined;
  return (save) => {
    const today = todayUtc();
    const day = dailyOf(today);
    const rec = save.daily.find((d) => d.date === today);
    const dates = save.daily.map((d) => d.date);
    root.replaceChildren();
    root.dataset.date = today;

    const head = el('div', 'dp-head');
    head.append(el('b', '', 'Daily Shift'), el('span', '', today));
    root.append(head);
    root.append(
      el('p', 'dp-sub', "Everyone on shift gets today's call sheet. Two modifiers. One official run."),
    );
    root.append(modList(day.mods));

    const result = el('div', 'dp-result');
    result.id = 'dailyResult';
    if (!rec) result.append(el('span', 'dp-k', "Today's run"), el('b', '', 'Not clocked in yet'));
    else if (!rec.done)
      result.append(el('span', 'dp-k', "Today's run"), el('b', 'lo', 'Clocked out early: 0 pts'));
    else
      result.append(
        el('span', 'dp-k', 'Best today (official)'),
        el('b', 'ok', `${rec.score} pts · ${gradeText(rec.grades)}`),
      );
    // The number to beat: your best official Daily before today, and a stamp when today beat it.
    const vs = dailyVsBest(save, today);
    if (vs.newBest) result.append(el('span', 'dp-new', 'New best!'));
    root.append(result);
    if (!rec?.done && vs.prev) {
      const beat = el('div', 'dp-beat');
      beat.id = 'dailyBeat';
      beat.append(el('span', 'dp-k', 'Score to beat'), el('b', '', `${vs.prev.score} pts`));
      beat.append(el('span', 'dp-when', `your best, ${vs.prev.date}`));
      root.append(beat);
    }
    if (rec && rec.practice > 0)
      root.append(
        el(
          'div',
          'dp-practice',
          `Practice runs today: ${rec.practice} · best ${rec.practiceBest} (they don't count)`,
        ),
      );

    const streak = currentStreak(dates, today);
    const stats = el('div', 'dp-stats');
    const stat = (v: string, k: string) => {
      const d = el('div');
      d.append(el('b', '', v), el('span', '', k));
      return d;
    };
    stats.append(
      stat(String(streak), 'day streak'),
      stat(String(bestStreak(dates)), 'best streak'),
      stat(String(dailyBest(save)?.score ?? 0), 'best Daily'),
      stat(String(dates.length), 'days worked'),
    );
    root.append(stats);

    const strip = el('div', 'dp-week');
    strip.setAttribute('aria-label', 'Last 7 days');
    for (const row of lastDays(save.daily, today, 7).reverse()) {
      const pip = el('div', 'dp-day');
      const r = row.rec;
      pip.dataset.date = row.date;
      if (row.date === today) pip.classList.add('today');
      if (r?.done) pip.classList.add('done', gradeTone(topGrade(r.grades)) || 'lo');
      else if (r) pip.classList.add('dnf');
      pip.title = r
        ? `${row.date}: ${r.done ? `${r.score} pts ${gradeText(r.grades)}` : 'left early'}`
        : row.date;
      pip.append(
        el('span', 'dp-dow', WEEKDAY[dow(row.date)]!),
        el('b', '', r ? (r.done ? String(r.score) : '0') : '·'),
      );
      strip.append(pip);
    }
    root.append(strip);

    const actions = el('div', 'dp-actions');
    const start = el('button', rec ? 'btn2' : 'btn', rec ? 'Practice run' : "Start today's shift");
    start.id = 'dailyStartBtn';
    start.type = 'button';
    start.addEventListener('click', h.start);
    actions.append(start);
    if (rec?.done) {
      const copy = el('button', 'btn2', 'Copy result');
      copy.id = 'dailyCopyBtn';
      copy.type = 'button';
      const line = shareLine(rec.date, rec.mods, rec.grades, rec.score);
      copy.addEventListener('click', () => {
        void copyText(line).then((ok) => {
          copy.textContent = ok ? 'Copied' : 'Copy failed';
          clearTimeout(copied);
          copied = setTimeout(() => (copy.textContent = 'Copy result'), 1800);
        });
      });
      actions.append(copy);
    }
    root.append(actions);
    if (rec)
      root.append(el('p', 'dp-note', 'Practice runs are labelled and never replace your official result.'));
  };
}

/** The Daily on the title screen: one line and a button. Streaks and best scores are on the Career screen. */
export function bindDailyStrip(root: HTMLElement, h: DailyHandlers): (save: SaveData) => void {
  return (save) => {
    const today = todayUtc();
    const rec = save.daily.find((d) => d.date === today);
    const text = el('div');
    const mods = dailyOf(today).mods.map((id) => modById(id).name);
    text.append(
      el('b', '', 'Daily Shift'),
      el('span', '', rec?.done ? `Today: ${rec.score} pts · ${gradeText(rec.grades)}` : mods.join(' + ')),
    );
    const start = el('button', 'btn', rec ? 'Practice' : 'Play');
    start.id = 'dailyStripBtn';
    start.type = 'button';
    start.title = "Everyone gets today's call sheet. One official run.";
    start.addEventListener('click', h.start);
    root.replaceChildren(text, start);
  };
}

/** One toggle per modifier for a normal Patrol Shift ("mutators"), bound to a list of ids. */
export function bindMutators(
  root: HTMLElement,
  get: () => ModId[],
  set: (mods: ModId[]) => void,
  all: readonly { id: ModId; name: string; blurb: string }[],
): () => void {
  const boxes = all.map((m) => {
    const label = el('label', 'mutator');
    const box = el('input');
    box.type = 'checkbox';
    box.dataset.mod = m.id;
    box.addEventListener('change', () => {
      const on = new Set(get());
      if (box.checked) on.add(m.id);
      else on.delete(m.id);
      set(all.map((x) => x.id).filter((id) => on.has(id)));
    });
    const text = el('span');
    text.append(el('b', '', m.name), el('em', '', m.blurb));
    label.append(box, text);
    root.append(label);
    return box;
  });
  return () => {
    const on = new Set(get());
    for (const b of boxes) b.checked = on.has(b.dataset.mod as ModId);
  };
}

/** The card announcing a shift's modifiers as it starts; fades out by itself. */
export function showShiftCard(
  kind: string,
  title: string,
  sub: string,
  mods: readonly ModId[],
  always = false,
): void {
  document.getElementById('shiftCard')?.remove();
  if (!mods.length && !always) return;
  const card = el('div', 'shiftCard');
  card.id = 'shiftCard';
  card.setAttribute('role', 'status');
  card.append(el('div', 'sc-kind', kind), el('div', 'sc-title', title), modList(mods, 'modList sc-list'));
  if (sub) card.append(el('div', 'sc-sub', sub));
  const skip = el('div', 'sc-skip', ' dismiss');
  skip.prepend(el('kbd', '', 'Space'));
  card.append(skip);
  document.body.append(card);
  // Space puts the card away (it is only a reminder; the call has already started).
  const away = () => {
    removeEventListener('keydown', onKey, true);
    if (!card.isConnected) return;
    card.classList.add('out');
    setTimeout(() => card.remove(), 900);
  };
  function onKey(e: KeyboardEvent): void {
    if (!card.isConnected) return removeEventListener('keydown', onKey, true);
    if (e.code === 'Space' && !e.repeat) away();
  }
  addEventListener('keydown', onKey, true);
  // A test page keeps it up: frames drawn in software take seconds, and a check should not race the fade.
  const hold = new URLSearchParams(location.search).get('test') === '1' ? 300_000 : 7500;
  setTimeout(away, hold);
}

export const hideShiftCard = (): void => document.getElementById('shiftCard')?.remove();

/** The share line and Copy button on the end-of-shift report. */
export function shareBlock(
  rec: Pick<DailyRecord, 'date' | 'mods' | 'grades' | 'score'>,
  practice: boolean,
  best?: { prev: Pick<DailyRecord, 'date' | 'score'> | null; newBest: boolean },
): HTMLElement {
  const box = el('div', 'shareBlock');
  box.id = 'shareBlock';
  const line = shareLine(rec.date, rec.mods, rec.grades, rec.score, practice);
  const text = el('code', '', line);
  text.id = 'shareLine';
  const copy = el('button', 'btn2 small', 'Copy');
  copy.id = 'shareCopyBtn';
  copy.type = 'button';
  copy.addEventListener('click', () => {
    void copyText(line).then((ok) => {
      copy.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => (copy.textContent = 'Copy'), 1800);
    });
  });
  box.append(
    el('div', 'sb-k', practice ? 'Practice run: not your official result' : 'Share your result'),
    text,
    copy,
  );
  if (!practice && best) {
    const line = best.newBest
      ? best.prev
        ? `New best Daily! ${rec.score} pts beats your ${best.prev.score} from ${best.prev.date}.`
        : `New best Daily! ${rec.score} pts. Now beat it tomorrow.`
      : best.prev
        ? `Your best Daily is still ${best.prev.score} pts (${best.prev.date}). Tomorrow, maybe.`
        : '';
    if (line) {
      const b = el('div', `sb-best${best.newBest ? ' pos' : ''}`, line);
      b.id = 'dailyBestNote';
      box.append(b);
    }
  }
  return box;
}
