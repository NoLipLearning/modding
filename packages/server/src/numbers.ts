/**
 * Eric's page (friends-beta plan, B7): `GET /numbers` shows the beta numbers the server keeps (see
 * stats.ts) as one plain page that reads well on a phone: players, shifts, where people stopped,
 * the laugh and play-again answers, the fun score and the open bug reports. With NUMBERS_KEY set on
 * the server, the page needs `?key=` with that value.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Day, Totals } from './stats';

export type OpenReport = { number: number; title: string; url: string };

const QUIT_WORDS: Record<string, string> = {
  menu: 'On the menu',
  ride: 'In the ride-along',
  shift: 'On patrol in a shift',
  call: 'In the middle of a call',
  review: 'On a review or video',
  settings: 'In Settings',
  other: 'Somewhere else',
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** All the days added together (players counted once each). */
export function sumDays(days: Day[]): Day {
  const out: Day = { players: [], counts: {}, fun: { sum: 0, n: 0 } };
  const seen = new Set<string>();
  for (const d of days) {
    for (const p of d.players) seen.add(p);
    for (const [k, n] of Object.entries(d.counts)) out.counts[k] = (out.counts[k] ?? 0) + n;
    out.fun.sum += d.fun.sum;
    out.fun.n += d.fun.n;
  }
  out.players = [...seen];
  return out;
}

function bars(rows: [string, number][]): string {
  const max = Math.max(1, ...rows.map(([, n]) => n));
  return rows
    .map(
      ([label, n]) =>
        `<div class="bar"><span>${esc(label)}</span><i style="width:${Math.round((n / max) * 100)}%"></i><b>${n}</b></div>`,
    )
    .join('');
}

function answers(c: Record<string, number>, type: string): string {
  const yes = c[`${type}:yes`] ?? 0;
  const maybe = c[`${type}:maybe`] ?? 0;
  const no = c[`${type}:no`] ?? 0;
  const all = yes + maybe + no;
  if (!all) return '<p class="none">No answers yet.</p>';
  const pct = (n: number) => `${Math.round((n / all) * 100)}%`;
  return bars([
    [`Yes (${pct(yes)})`, yes],
    ...(type === 'again' ? ([[`Maybe (${pct(maybe)})`, maybe]] as [string, number][]) : []),
    [`No (${pct(no)})`, no],
  ]);
}

/** The page itself. `since` (a YYYY-MM-DD day) limits it to a wave. */
export function numbersPage(totals: Totals, reports: OpenReport[] | null, since?: string): string {
  const days = Object.entries(totals.days)
    .filter(([d]) => !since || d >= since)
    .sort(([a], [b]) => a.localeCompare(b));
  const all = sumDays(days.map(([, d]) => d));
  const c = all.counts;
  const n = (k: string) => c[k] ?? 0;
  const startedShifts = n('start:shift') + n('start:daily');
  const quits = Object.entries(QUIT_WORDS)
    .map(([k, label]) => [label, n(`quit:${k}`)] as [string, number])
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);
  const grades = ['S', 'A', 'B', 'C', 'D', 'F'].map((g) => [g, n(`callDone:${g}`)] as [string, number]);
  const third = Object.entries(c)
    .filter(([k]) => k.startsWith('shiftDone:') && Number(k.slice(10)) >= 3)
    .reduce((a, [, v]) => a + v, 0);
  const fun = all.fun.n ? (all.fun.sum / all.fun.n).toFixed(1) : '-';
  const stat = (label: string, value: string | number) =>
    `<div class="stat"><b>${esc(String(value))}</b><span>${esc(label)}</span></div>`;
  const reportList =
    reports === null
      ? '<p class="none">Bug reports are not set up on this server.</p>'
      : reports.length
        ? `<ul>${reports.map((r) => `<li><a href="${esc(r.url)}">#${r.number}</a> ${esc(r.title)}</li>`).join('')}</ul>`
        : '<p class="none">None open.</p>';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Beta numbers</title>
<style>
:root{color-scheme:light dark;--bg:#f6f7f9;--fg:#15191f;--mut:#5b6573;--card:#fff;--bar:#3b6fd8;--line:#dde2e8}
@media (prefers-color-scheme:dark){:root{--bg:#0f1318;--fg:#e8ecf1;--mut:#9aa5b3;--card:#181e26;--bar:#6b9bff;--line:#2a323d}}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.45 system-ui,sans-serif}
main{max-width:720px;margin:0 auto;padding:20px 16px 48px}
h1{font-size:24px;margin:0 0 4px} h2{font-size:18px;margin:28px 0 10px}
.sub,.none{color:var(--mut);margin:0}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:16px}
.stat{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:12px}
.stat b{display:block;font-size:26px} .stat span{color:var(--mut);font-size:14px}
.bar{display:grid;grid-template-columns:minmax(120px,42%) 1fr 40px;align-items:center;gap:8px;margin:6px 0}
.bar i{display:block;height:14px;background:var(--bar);border-radius:3px;min-width:2px}
.bar b{text-align:right} ul{padding-left:20px} a{color:var(--bar)}
</style></head><body><main>
<h1>Beta numbers</h1>
<p class="sub">${days.length ? `${days[0]![0]} to ${days.at(-1)![0]}` : 'No numbers yet'}${since ? ` (since ${esc(since)})` : ''}. Anonymous counts from the game; updated every few minutes.</p>
<div class="stats">
${stat('players', all.players.length)}
${stat('games opened', n('session'))}
${stat('ride-alongs started', n('start:ride'))}
${stat('shifts started', startedShifts)}
${stat(
  'shifts finished',
  Object.entries(c)
    .filter(([k]) => k.startsWith('shiftDone:'))
    .reduce((a, [, v]) => a + v, 0),
)}
${stat('reached a 3rd shift', third)}
${stat(
  'calls finished',
  grades.reduce((a, [, v]) => a + v, 0),
)}
${stat('average fun (1 to 10)', fun)}
</div>
<h2>Where people stopped</h2>
${quits.length ? bars(quits) : '<p class="none">Nobody has closed the game yet.</p>'}
<h2>Did it make them laugh?</h2>
${answers(c, 'laugh')}
<h2>Play again tomorrow?</h2>
${answers(c, 'again')}
<h2>Call grades</h2>
${bars(grades)}
<h2>Open bug reports</h2>
${reportList}
</main></body></html>`;
}

/** `GET /numbers[?since=YYYY-MM-DD][&key=...]`. */
export function numbersRoute(
  totals: () => Totals,
  reports: (() => Promise<OpenReport[]>) | null,
  key: string | undefined = process.env.NUMBERS_KEY,
) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    if (!req.url?.startsWith('/numbers')) return false;
    const q = new URL(req.url, 'http://x').searchParams;
    if (key && q.get('key') !== key) {
      res.writeHead(403, { 'content-type': 'text/plain' }).end('This page needs its key.');
      return true;
    }
    const since = /^\d{4}-\d{2}-\d{2}$/.test(q.get('since') ?? '') ? q.get('since')! : undefined;
    const send = (list: OpenReport[] | null) => {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
      res.end(numbersPage(totals(), list, since));
    };
    if (!reports) send(null);
    else reports().then(send, () => send(null));
    return true;
  };
}
