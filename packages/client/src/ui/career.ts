import { RANKS, xpProgress } from '@ci/sim';
import { foundSecrets, type SaveData } from '../saves';
import { secretsBlock } from './secrets';
import { drawLiveryPreview } from '../render/carLivery';
import { GEAR_UNLOCKS, LIVERIES, UNIFORMS, rankLabel, wearable, type Uniform } from '../cosmetics';
import { el } from './dom';

const $ = (id: string) => document.getElementById(id);

/** A bust in a uniform colourway for the locker (2D, no GPU). */
function drawUniformPreview(c: HTMLCanvasElement, u: Uniform): void {
  const x = c.getContext('2d');
  if (!x) return;
  const W = c.width;
  const H = c.height;
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#202733');
  g.addColorStop(1, '#10141b');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  const cx = W / 2;
  // Shoulders and shirt.
  x.fillStyle = u.shirt;
  x.beginPath();
  x.moveTo(cx - W * 0.3, H);
  x.quadraticCurveTo(cx - W * 0.3, H * 0.62, cx - W * 0.1, H * 0.58);
  x.lineTo(cx + W * 0.1, H * 0.58);
  x.quadraticCurveTo(cx + W * 0.3, H * 0.62, cx + W * 0.3, H);
  x.closePath();
  x.fill();
  // Collar, tie, vest edge.
  x.fillStyle = 'rgba(0,0,0,.3)';
  x.fillRect(cx - W * 0.012, H * 0.62, W * 0.024, H * 0.3);
  x.strokeStyle = u.trim;
  x.lineWidth = 2;
  x.beginPath();
  x.moveTo(cx - W * 0.1, H * 0.58);
  x.lineTo(cx, H * 0.7);
  x.lineTo(cx + W * 0.1, H * 0.58);
  x.stroke();
  // Neck and head.
  x.fillStyle = '#c59374';
  x.fillRect(cx - W * 0.04, H * 0.5, W * 0.08, H * 0.1);
  x.beginPath();
  x.ellipse(cx, H * 0.36, W * 0.085, H * 0.16, 0, 0, Math.PI * 2);
  x.fill();
  // Cap with a gold band.
  x.fillStyle = u.shirt;
  x.beginPath();
  x.ellipse(cx, H * 0.24, W * 0.1, H * 0.085, 0, Math.PI, 0);
  x.fill();
  x.fillRect(cx - W * 0.1, H * 0.24, W * 0.2, H * 0.03);
  x.fillStyle = u.trim;
  x.fillRect(cx - W * 0.1, H * 0.265, W * 0.2, H * 0.012);
  // Badge and shoulder patches.
  x.fillStyle = '#f2b61c';
  x.beginPath();
  x.arc(cx + W * 0.14, H * 0.76, W * 0.032, 0, Math.PI * 2);
  x.fill();
  for (const s of [-1, 1]) {
    x.fillStyle = u.trim;
    x.beginPath();
    x.arc(cx + s * W * 0.27, H * 0.8, W * 0.03, 0, Math.PI * 2);
    x.fill();
  }
}

type Pick = (kind: 'uniform' | 'livery', id: string) => void;

function card(
  kind: string,
  id: string,
  name: string,
  blurb: string,
  state: 'on' | 'open' | 'locked',
  lock: string,
  draw: (c: HTMLCanvasElement) => void,
  pick: () => void,
): HTMLElement {
  const b = el('button', 'lockCard');
  b.type = 'button';
  b.dataset.kind = kind;
  b.dataset.id = id;
  b.dataset.state = state;
  b.disabled = state === 'locked';
  const cv = document.createElement('canvas');
  cv.width = 240;
  cv.height = 135;
  draw(cv);
  b.append(cv, el('b', '', name), el('span', 'lc-blurb', blurb));
  b.append(
    el('span', 'lc-state', state === 'on' ? 'Equipped' : state === 'locked' ? `Locked · ${lock}` : 'Wear it'),
  );
  if (state !== 'locked') b.addEventListener('click', pick);
  return b;
}

function lockerBody(save: SaveData, pick: Pick): HTMLElement {
  const rank = xpProgress(save.career.xp).rank;
  const now = wearable(save.cosmetics, rank);
  const root = el('div', 'locker');
  const group = (title: string, note: string) => {
    const h = el('div', 'lockHead');
    h.append(el('h3', '', title), el('span', '', note));
    const grid = el('div', 'lockGrid');
    root.append(h, grid);
    return grid;
  };
  const u = group('Uniform', 'Seen in your incident videos and on your sleeves. Only you see it.');
  for (const x of UNIFORMS)
    u.append(
      card(
        'uniform',
        x.id,
        x.name,
        x.blurb,
        x.rank > rank ? 'locked' : now.uniform === x.id ? 'on' : 'open',
        rankLabel(x.rank),
        (c) => drawUniformPreview(c, x),
        () => pick('uniform', x.id),
      ),
    );
  const l = group('Patrol car', 'Livery on every patrol car you drive. Only you see it.');
  for (const x of LIVERIES)
    l.append(
      card(
        'livery',
        x.id,
        x.name,
        x.blurb,
        x.rank > rank ? 'locked' : now.livery === x.id ? 'on' : 'open',
        rankLabel(x.rank),
        (c) => drawLiveryPreview(c, x),
        () => pick('livery', x.id),
      ),
    );
  const h = el('div', 'lockHead');
  h.append(el('h3', '', 'Gear'), el('span', '', 'Ranks open the cabinet.'));
  const gear = el('ul', 'gearList');
  for (const x of GEAR_UNLOCKS) {
    const li = el('li');
    const open = x.ready && x.rank <= rank;
    li.dataset.state = open ? 'open' : x.ready ? 'locked' : 'soon';
    li.dataset.id = x.id;
    li.append(el('b', '', x.name), el('span', '', x.blurb));
    li.append(
      el(
        'em',
        '',
        open ? 'Issued' : x.ready ? `Locked · ${rankLabel(x.rank)}` : `Coming soon · ${rankLabel(x.rank)}`,
      ),
    );
    gear.append(li);
  }
  root.append(h, gear);
  return root;
}

function standing(c: number, k: number): string {
  if (c + k === 0) return 'No entries yet. HR has not noticed you. Enjoy it.';
  if (k === 0) return 'Spotless. Suspiciously spotless.';
  if (c >= k * 2) return 'Model employee. A folder exists, but a small one.';
  if (c >= k) return 'Satisfactory. Mostly in the "satisfactory" sense.';
  if (k >= c * 3) return 'HR has set aside a whole drawer for you.';
  return 'Under review. The review is under review.';
}

function personnelBody(save: SaveData): HTMLElement {
  const p = xpProgress(save.career.xp);
  const c = save.career;
  const root = el('div', 'personnel');
  const rank = el('div', 'persRank');
  rank.append(
    el('div', 'eyebrow', `Rank ${p.rank + 1} of ${RANKS.length}`),
    el('h1', '', p.title),
    el('div', 'sub', RANKS[p.rank]!.blurb),
  );
  const bar = el('div', 'xpBar');
  const fill = el('i');
  fill.style.width = `${Math.round(p.frac * 100)}%`;
  bar.append(fill);
  rank.append(
    bar,
    el(
      'div',
      'xp-next',
      p.span
        ? `${c.xp} XP · ${p.toNext} to ${RANKS[p.rank + 1]!.title}`
        : `${c.xp} XP · Nowhere left to climb`,
    ),
  );
  const tally = el('div', 'tally');
  const t1 = el('div', 'good');
  t1.id = 'tallyGood';
  t1.append(el('b', '', String(save.personnel.commendations)), el('span', '', 'Commendations'));
  const t2 = el('div', 'bad');
  t2.id = 'tallyBad';
  t2.append(el('b', '', String(save.personnel.complaints)), el('span', '', 'Complaints'));
  tally.append(t1, t2);
  const stat = (v: number, k: string) => {
    const d = el('div');
    d.append(el('b', '', String(v)), el('span', '', k));
    return d;
  };
  const stats = el('div', 'stats persStats');
  stats.append(
    stat(c.calls, 'Calls run'),
    stat(c.shifts, 'Shifts'),
    stat(c.arrests, 'Arrests'),
    stat(c.shotsFired, 'Rounds fired'),
    stat(c.hits, 'On target'),
    stat(c.unjustifiedShots, 'Outside policy'),
    stat(c.suspectsKilled, 'Suspects killed'),
    stat(c.officersDown, 'Officers down'),
  );
  const log = el('div');
  log.append(el('h2', '', 'Latest entries'));
  const ul = el('ul', 'items persLog');
  ul.id = 'persLog';
  if (!save.personnel.log.length) ul.append(el('li', '', 'Nothing on file. Go do something.'));
  for (const r of save.personnel.log.slice(0, 6)) {
    const li = el('li');
    li.dataset.kind = r.kind;
    li.append(
      el('span', '', r.text),
      el(
        'span',
        `pts ${r.kind === 'commendation' ? 'pos' : 'neg'}`,
        r.kind === 'commendation' ? 'Commendation' : 'Complaint',
      ),
    );
    ul.append(li);
  }
  log.append(ul);
  root.append(
    rank,
    tally,
    el('p', 'note', standing(save.personnel.commendations, save.personnel.complaints)),
    stats,
    log,
    secretsBlock(foundSecrets(save)),
  );
  return root;
}

/** The rank strip on the title screen, the personnel file and the locker. Re-render with `refresh` after the save changes. */
export function bindCareer(get: () => SaveData, pick: Pick): { refresh(): void } {
  const refresh = () => {
    const save = get();
    const p = xpProgress(save.career.xp);
    const t = $('rankTitle');
    if (t) t.textContent = p.title;
    const x = $('rankXp');
    // Days on the job (plan W7): just a count, no penalty for days away.
    const days = save.career.days;
    if (x) x.textContent = days ? `Day ${days} on the job · ${save.career.xp} XP` : `${save.career.xp} XP`;
    const b = $('rankBar');
    if (b) b.style.width = `${Math.round(p.frac * 100)}%`;
    $('persBody')?.replaceChildren(personnelBody(save));
    $('lockBody')?.replaceChildren(lockerBody(save, pick));
  };
  refresh();
  return { refresh };
}
