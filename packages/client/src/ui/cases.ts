import type { CaseDef, Incident } from '@ci/shared';
import { caseUnlocked, endingsText, RANKS, type CaseStamp } from '@ci/sim';
import { casesUnlockedByDev, caseStamp, type SaveData } from '../saves';
import { el } from './dom';

export type CaseIncident = Incident & { case: CaseDef };

export type CaseDeps = {
  cases: readonly CaseIncident[];
  save(): SaveData;
  /** Starts the case as a solo call. */
  play(id: string): void;
  /** Picks the case for the co-op room and opens the co-op screen. */
  hostCoop(id: string): void;
};

const SVG = 'http://www.w3.org/2000/svg';

/** Is this case open for this save (rank, or the developer's unlock-all)? */
export const caseOpen = (c: CaseDef, s: SaveData): boolean =>
  caseUnlocked(c, s.career.xp, casesUnlockedByDev(s));

/** "3 of 6 cases open" and how many endings are found, for the title screen's note. */
export function boardNote(cases: readonly CaseIncident[], s: SaveData): string {
  const open = cases.filter((c) => caseOpen(c.case, s)).length;
  const found = cases.reduce((n, c) => n + (caseStamp(s, c.id)?.endings.length ?? 0), 0);
  const all = cases.reduce((n, c) => n + c.case.endings.length, 0);
  return `${open} of ${cases.length} cases open · ${found} of ${all} endings found`;
}

function card(c: CaseIncident, s: SaveData, d: CaseDeps, i: number): HTMLElement {
  const open = caseOpen(c.case, s);
  const stamp: CaseStamp | undefined = caseStamp(s, c.id);
  const root = el('article', `caseCard ${open ? 'open' : 'locked'}`);
  root.dataset.case = c.id;
  root.dataset.state = open ? 'open' : 'locked';
  root.style.setProperty('--tilt', `${[-1.6, 1.2, -0.8, 1.7, -1.3, 0.9][i % 6]}deg`);
  root.append(el('i', 'pin'));
  root.append(el('div', 'caseNo', `Case file ${String(c.case.slot).padStart(2, '0')}`));
  root.append(el('h3', 'caseTitle', c.case.title));
  if (!open) {
    root.append(
      el('div', 'caseLock', `LOCKED · needs rank: ${RANKS[c.case.rank]!.title}`),
      el('p', 'caseTeaser', `"${c.case.teaser}"`),
    );
    return root;
  }
  root.append(el('p', 'caseBlurb', c.case.blurb));
  const ends = el('ul', 'caseEnds');
  for (const e of c.case.endings) {
    const found = !!stamp?.endings.includes(e.id);
    const li = el('li', found ? 'found' : 'hidden', found ? e.name : '???');
    li.dataset.ending = e.id;
    if (found) li.title = e.text;
    ends.append(li);
  }
  root.append(ends, el('div', 'caseCount', endingsText(c.case, stamp)));
  if (stamp) {
    const st = el('div', 'caseStamp', stamp.grade);
    st.title = `Best ${stamp.grade}, ${stamp.score} / 100 · played ${stamp.plays}x`;
    st.dataset.grade = stamp.grade;
    root.append(st);
  }
  const row = el('div', 'caseActions');
  const play = el('button', 'btn', stamp ? 'Reopen the case' : 'Take the case');
  play.type = 'button';
  play.dataset.act = 'play';
  play.addEventListener('click', () => d.play(c.id));
  const coop = el('button', 'btn2', 'Host in co-op');
  coop.type = 'button';
  coop.dataset.act = 'coop';
  coop.addEventListener('click', () => d.hostCoop(c.id));
  row.append(play, coop);
  root.append(row);
  return root;
}

/** The case board: pinned case files on a corkboard with red string between them. */
export function bindCases(root: HTMLElement, d: CaseDeps): { refresh(): void } {
  const board = el('div', 'corkboard');
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('class', 'string');
  svg.setAttribute('aria-hidden', 'true');
  // Strings between pins on one row lie across the cards' top edge; the long ones behind the cards.
  const front = document.createElementNS(SVG, 'svg');
  front.setAttribute('class', 'string front');
  front.setAttribute('aria-hidden', 'true');
  const grid = el('div', 'caseGrid');
  board.append(svg, grid, front);
  const head = el('p', 'note');
  head.id = 'boardNote';
  root.replaceChildren(head, board);

  /** Red string from pin to pin, sagging a little. */
  function string(): void {
    const b = board.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${Math.max(1, b.width)} ${Math.max(1, b.height)}`);
    svg.replaceChildren();
    front.replaceChildren();
    front.setAttribute('viewBox', `0 0 ${Math.max(1, b.width)} ${Math.max(1, b.height)}`);
    const pins = [...grid.querySelectorAll<HTMLElement>('.pin')].map((p) => {
      const r = p.getBoundingClientRect();
      return { x: r.left + r.width / 2 - b.left, y: r.top + r.height / 2 - b.top };
    });
    for (let i = 1; i < pins.length; i++) {
      const a = pins[i - 1]!;
      const z = pins[i]!;
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute(
        'd',
        `M${a.x},${a.y} Q${(a.x + z.x) / 2},${Math.max(a.y, z.y) + (Math.abs(a.y - z.y) < 20 ? 6 : 26)} ${z.x},${z.y}`,
      );
      (Math.abs(a.y - z.y) < 20 ? front : svg).append(path);
    }
  }
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(string).observe(board);

  return {
    refresh() {
      const s = d.save();
      head.textContent = boardNote(d.cases, s);
      grid.replaceChildren(...d.cases.map((c, i) => card(c, s, d, i)));
      string();
    },
  };
}
