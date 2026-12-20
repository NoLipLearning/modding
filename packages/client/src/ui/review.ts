import { headlineFor, personnelEntries, type Review } from '@ci/sim';
import { clockStr, type Moment } from '@ci/director';
import { el } from './dom';
import { newsCard } from './news';
import { xpBlock, type XpShown } from './xp';
import { clipFormat, formatLabel, setClipFormat } from '../video/clipFormat';

export type ReviewHandlers = {
  watch(): void;
  /** Same call, a new seed (R). */
  again(): void;
  /** Same call, same seed (Shift+R); null where that makes no sense (co-op). */
  sameSeed?: (() => void) | null;
  menu(): void;
  /** Renders the best moment as a shareable clip (the C key does the same). */
  share(): void;
  /** Copies the news headline as text. */
  copyHeadline(): void;
  /** The call's best moments for the cards (plan V2), best first; missing or empty: no cards. */
  moments?: () => readonly Moment[];
  /** Clips one moment card's stretch of the call. */
  clipMoment?: (m: Moment) => void;
};
/** How this run compares with the saved best for the call. */
export type BestNote = { prev: { grade: string; score: number } | null; newBest: boolean };

/** A story call from the case board: the ending this run found and how many of the case's endings are found. */
export type CaseNote = {
  title: string;
  /** "Case closed" for a story call (the default), "Call closed" for an everyday one. */
  eyebrow?: string;
  ending: { name: string; text: string };
  isNew: boolean;
  found: string;
};

/** The department's line for each grade, stamped under it. */
export const GRADE_STAMP: Record<string, string> = {
  S: 'Commendation pending. Pending forever.',
  A: 'Textbook. Somebody check the textbook.',
  B: 'Adequate. Framed in the break room.',
  C: "Average. The department's favorite word.",
  D: 'Under review. Everything is under review.',
  F: 'Placed on paid leave. Congratulations.',
};

/** Renders the review card into #review. All text goes through textContent. */
export function showReview(
  r: Review,
  h: ReviewHandlers,
  best?: BestNote,
  gain?: XpShown,
  caseNote?: CaseNote,
): void {
  dropReplay();
  const root = document.getElementById('review')!;
  root.replaceChildren();
  const card = el('div', 'card');
  const inner = el('div', 'card-inner');
  card.append(inner);

  const outcome = el('div', 'outcome');
  const left = el('div');
  left.append(
    el('div', 'eyebrow', `Call cleared · ${clockStr(r.duration, false, r.clock)} · Paid Leave PD`),
    el('h1', '', r.outcome),
  );
  left.append(el('span', `verdict v-${r.verdict.tone}`, r.verdict.text));
  const grade = el('div', 'grade', r.grade);
  grade.style.color =
    r.grade === 'F' || r.grade === 'D'
      ? '#ff8a84'
      : r.grade === 'S' || r.grade === 'A'
        ? '#7fd69a'
        : 'var(--fg)';
  grade.append(el('small', '', `${r.score} / 100`));
  // Every grade is a prize (plan W7): its own stamp and department line. F is the best one.
  const stamp = el('small', 'stamp', GRADE_STAMP[r.grade] ?? '');
  stamp.id = 'gradeStamp';
  grade.append(stamp);
  if (best?.prev || best?.newBest) {
    const text = best.newBest
      ? best.prev
        ? `New best (was ${best.prev.grade} ${best.prev.score})`
        : 'First run saved'
      : `Best ${best.prev!.grade} ${best.prev!.score}`;
    const b = el('small', `best${best.newBest ? ' pos' : ''}`, text);
    b.id = 'bestLine';
    grade.append(b);
  }
  // Dec 20 (Eric: the game punished the fun play): the letter grade no longer sits beside the headline.
  // It lives in the "By the book" details further down; the department's reaction leads instead.
  outcome.append(left);

  const stats = el('div', 'stats');
  const stat = (v: string, k: string) => {
    const d = el('div');
    d.append(el('b', '', v), el('span', '', k));
    return d;
  };
  stats.append(
    stat(
      `${Math.floor(r.duration / 60)}:${String(Math.floor(r.duration % 60)).padStart(2, '0')}`,
      'On scene',
    ),
    stat(String(r.cmds), 'Commands given'),
    stat(String(r.shots), 'Rounds fired'),
    stat(String(r.hits), 'Rounds on target'),
  );

  // Practice calls (the ride-along) pay no XP and leave nothing in the personnel file.
  const career: HTMLElement[] = [];
  const xpEl: HTMLElement[] = gain ? [xpBlock(gain)] : [];
  if (gain) {
    const entries = personnelEntries(r);
    if (entries.length) {
      const box = el('div', 'persNew');
      box.id = 'persNew';
      box.append(el('h2', '', 'Added to your personnel file'));
      const ul = el('ul', 'items');
      for (const e of entries) {
        const li = el('li');
        li.dataset.kind = e.kind;
        li.append(
          el('span', '', e.text),
          el(
            'span',
            `pts ${e.kind === 'commendation' ? 'pos' : 'neg'}`,
            e.kind === 'commendation' ? 'Commendation' : 'Complaint',
          ),
        );
        ul.append(li);
      }
      box.append(ul);
      career.push(box);
    }
  }

  const caseEl: HTMLElement[] = [];
  if (caseNote) {
    const box = el('div', 'caseClosed');
    box.id = 'caseClosed';
    box.append(
      el('div', 'eyebrow', `${caseNote.eyebrow ?? 'Case closed'} · ${caseNote.title}`),
      el('h2', '', caseNote.ending.name),
      el('p', '', caseNote.ending.text),
      el(
        'div',
        `caseCount${caseNote.isNew ? ' pos' : ''}`,
        `${caseNote.isNew ? 'New ending! ' : ''}${caseNote.found}`,
      ),
    );
    caseEl.push(box);
  }

  const truth = el('div', 'truth');
  truth.append(el('b', '', r.truth.label), document.createTextNode(` ${r.truth.text}`));

  // The Internal Affairs card (playtest Dec 10): policies broken, the consequence, and every fate.
  const iaEl: HTMLElement[] = [];
  if (r.ia) {
    const ia = r.ia;
    const box = el('div', `iaCard ia-${ia.consequence.toLowerCase().replace(/\s+/g, '-')}`);
    box.id = 'iaCard';
    box.append(el('div', 'eyebrow', 'Internal Affairs · Paid Leave PD'));
    if (ia.cover) {
      const cover = el('p', 'cover', ia.cover);
      cover.id = 'iaCover';
      box.append(cover);
    }
    box.append(el('h2', '', ia.consequence), el('p', 'memo', ia.memo));
    const v = el('ul', 'iaViolations');
    if (!ia.violations.length) v.append(el('li', 'clean', 'No policy violations found.'));
    for (const x of ia.violations) {
      const li = el('li', '');
      li.append(el('b', '', `Policy ${x.code}`), document.createTextNode(` ${x.text}`));
      v.append(li);
    }
    const f = el('ul', 'iaFates');
    for (const x of ia.fates) {
      const li = el('li', '');
      li.append(el('b', '', x.who), document.createTextNode(` ${x.fate}`));
      f.append(li);
    }
    box.append(el('div', 'eyebrow', 'Violations'), v, el('div', 'eyebrow', 'What happened next'), f);
    iaEl.push(box);
  }

  const people: HTMLElement[] = [];
  if (r.extras?.length) {
    const WORD = {
      custody: 'in custody',
      fled: 'got away',
      dead: 'deceased',
      down: 'down, EMS en route',
      loose: 'released at the scene',
    } as const;
    const p = el('div', 'truth');
    p.id = 'extraOutcomes';
    p.append(
      el('b', '', 'Also on scene'),
      document.createTextNode(` ${r.extras.map((x) => `${x.label} ${WORD[x.outcome]}`).join(' · ')}`),
    );
    people.push(p);
  }
  if (r.civilians.length) {
    const WORD = { safe: 'unhurt', left: 'got clear', hurt: 'injured', killed: 'killed' } as const;
    const p = el('div', 'truth');
    p.id = 'civOutcomes';
    p.append(
      el('b', '', 'Bystanders'),
      document.createTextNode(` ${r.civilians.map((c) => `${c.name} ${WORD[c.outcome]}`).join(' · ')}`),
    );
    people.push(p);
  }
  if (r.officers) {
    // A co-op call: each officer's own part, so a bad shot is on the one who fired it.
    const p = el('div', 'truth');
    p.id = 'officerOutcomes';
    p.append(el('b', '', 'Officers'));
    const list = el('ul', 'officers');
    for (const o of r.officers) {
      const parts = [
        `${o.cmds} ${o.cmds === 1 ? 'command' : 'commands'}`,
        `${o.shots} fired, ${o.hits} on target`,
      ];
      if (o.unjustified) parts.push(`${o.unjustified} outside policy`);
      if (o.tasers) parts.push(`${o.tasers} taser`);
      if (o.civilianHits) parts.push(`${o.civilianHits} bystander ${o.civilianHits === 1 ? 'hit' : 'hits'}`);
      if (o.down) parts.push('went down');
      const li = el('li', o.unjustified || o.civilianHits ? 'bad' : '');
      li.append(el('b', '', o.name), document.createTextNode(` ${parts.join(' · ')}`));
      list.append(li);
    }
    p.append(list);
    people.push(p);
  }

  const findings = el('div');
  findings.append(el('h2', '', 'Review findings'));
  const ul = el('ul', 'items');
  for (const [t, p] of r.items.length ? r.items : ([['No findings', 0]] as [string, number][])) {
    const li = el('li');
    li.append(
      el('span', '', t),
      el('span', `pts ${p > 0 ? 'pos' : p < 0 ? 'neg' : ''}`, p > 0 ? `+${p}` : p < 0 ? String(p) : '—'),
    );
    ul.append(li);
  }
  findings.append(ul);
  // Objectives are the call's own goals, not the grade: they stay in view, outside the details.
  const objectives = el('div');
  if (r.objectives.length) {
    objectives.append(el('h2', '', 'Objectives'));
    const ol = el('ul', 'items objectives');
    for (const o of r.objectives) {
      const li = el('li');
      li.dataset.status = o.status;
      const mark = o.status === 'done' ? '✓ Done' : o.status === 'failed' ? '✗ Failed' : 'Not done';
      li.append(
        el('span', '', o.text),
        el('span', `pts ${o.status === 'done' ? 'pos' : o.status === 'failed' ? 'neg' : ''}`, mark),
      );
      ol.append(li);
    }
    objectives.append(ol);
  }

  const actions = el('div', 'actions');
  const watch = el('button', 'btn', 'Watch incident video');
  watch.id = 'watchBtn';
  const again = el('button', 'btn2', 'Run it again ');
  again.id = 'againBtn';
  again.title = 'The same call with a new seed (R)';
  again.append(el('kbd', '', 'R'));
  const same = el('button', 'btn2', 'Retry same seed ');
  same.id = 'sameSeedBtn';
  same.title = 'Replay this exact call, same seed, to beat your grade (Shift+R)';
  same.append(el('kbd', '', 'Shift R'));
  const menu = el('button', 'btn2', 'Menu');
  menu.id = 'menuBtn';
  const share = el('button', 'btn share', 'Share clip ');
  share.id = 'shareBtn';
  share.title = 'Render the best moment of the call as a short video you can post (C)';
  share.append(el('kbd', '', 'C'));
  const copy = el('button', 'btn2', 'Copy headline');
  copy.id = 'copyHeadlineBtn';
  watch.addEventListener('click', h.watch);
  share.addEventListener('click', h.share);
  copy.addEventListener('click', () => {
    h.copyHeadline();
    copy.textContent = 'Copied';
    setTimeout(() => (copy.textContent = 'Copy headline'), 1600);
  });
  again.addEventListener('click', h.again);
  if (h.sameSeed) same.addEventListener('click', h.sameSeed);
  menu.addEventListener('click', h.menu);
  actions.append(watch, again, ...(h.sameSeed ? [same] : []), menu);
  // Right under the headline it is about, where the eye lands first.
  const shareRow = el('div', 'shareRow');
  // The clip's shape: landscape as recorded, or vertical for TikTok, Shorts and Reels.
  const fmt = el('button', 'btn2 fmt', formatLabel(clipFormat()));
  fmt.type = 'button';
  fmt.id = 'clipFormatBtn';
  fmt.title = 'Switch the share clip between landscape and vertical (for TikTok, Shorts and Reels)';
  fmt.dataset.format = clipFormat();
  fmt.addEventListener('click', () => {
    const next = clipFormat() === 'vertical' ? 'landscape' : 'vertical';
    setClipFormat(next);
    fmt.textContent = formatLabel(next);
    fmt.dataset.format = next;
  });
  shareRow.append(share, fmt, copy);
  const momentEls = momentCards(h);
  const note = el(
    'p',
    'note',
    'The incident video is rebuilt from what you just did: every position, shot and command was logged.',
  );
  // The department's own checklist: the grade, the numbers and every finding, folded away.
  const byBook = el('details', 'byBook');
  byBook.id = 'byBook';
  byBook.append(
    el('summary', '', `By the book: ${r.grade} · ${r.score} / 100 (the department's checklist)`),
    grade,
    stats,
    findings,
  );
  inner.append(
    newsCard(headlineFor(r)),
    shareRow,
    ...momentEls,
    outcome,
    ...iaEl,
    ...caseEl,
    ...xpEl,
    truth,
    ...people,
    ...(r.objectives.length ? [objectives] : []),
    byBook,
    ...career,
    actions,
    note,
  );
  root.append(card);
  root.hidden = false;
  watch.focus({ preventScroll: true });
}

/** "Best moments": a card per moment with its own Clip it button (plan V2). */
function momentCards(h: ReviewHandlers): HTMLElement[] {
  const ms = h.moments?.() ?? [];
  if (!ms.length || !h.clipMoment) return [];
  const box = el('div', 'moments');
  box.id = 'bestMoments';
  box.append(el('h2', '', ms.length > 1 ? 'Best moments' : 'Best moment'));
  const row = el('div', 'momentRow');
  ms.forEach((m, i) => {
    const card = el('div', 'momentCard');
    card.dataset.start = String(m.start);
    card.append(el('span', 'momentLabel', m.label), el('span', 'momentTime', mmss(m.peak)));
    const b = el('button', 'btn2 small', 'Clip it');
    b.id = `clipMoment${i}`;
    b.title = `Make a short clip of this moment (${mmss(m.start)} to ${mmss(m.end)})`;
    b.addEventListener('click', () => h.clipMoment!(m));
    card.append(b);
    row.append(card);
  });
  box.append(row);
  return [box];
}

const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

let replayUrl: string | null = null;
function dropReplay(): void {
  document.getElementById('autoReplay')?.remove();
  if (replayUrl) URL.revokeObjectURL(replayUrl);
  replayUrl = null;
}

/**
 * Polish: the best moment's clip (rendered quietly behind the review) loops, muted, right under the
 * news card; click it for sound. Nothing happens if the review is gone or a clip is already showing.
 */
export function showAutoReplay(blob: Blob, label = 'Best moment'): void {
  const root = document.getElementById('review');
  const news = document.getElementById('newsCard');
  if (!root || root.hidden || !news || document.getElementById('autoReplay')) return;
  const box = el('div', 'autoReplay');
  box.id = 'autoReplay';
  replayUrl = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.src = replayUrl;
  v.muted = true;
  v.loop = true;
  v.autoplay = true;
  v.playsInline = true;
  v.title = 'Click for sound';
  v.addEventListener('click', () => (v.muted = !v.muted));
  box.append(el('span', 'replayTag', `● REPLAY: ${label}`), v);
  news.after(box);
  void v.play().catch(() => undefined);
}

export function hideReview(): void {
  document.getElementById('review')!.hidden = true;
}

/** Shows the review again exactly as it was (after a share clip rendered over it). */
export function revealReview(): void {
  document.getElementById('review')!.hidden = false;
  document.getElementById('watchBtn')?.focus({ preventScroll: true });
}
