/** Summarize a Unity or browser JSONL run. Exit 2 means review required. */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const escape = (value) =>
  String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
export function summarize(data) {
  const rows = data
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((s) => JSON.parse(s));
  if (!rows.length) throw Error('No visual samples were recorded');
  let previous = -1,
    run = 0,
    contacts = 0,
    clips = 0;
  const findings = new Map();
  for (const row of rows) {
    if (!Number.isInteger(row.tick) || !Array.isArray(row.issues) || !Number.isInteger(row.inspected))
      throw Error('Invalid sample');
    if (row.tick <= previous) run++;
    previous = row.tick;
    contacts += row.inspected;
    clips += row.clipChecks ?? 0;
    for (const item of row.issues) {
      const key = JSON.stringify([run, row.level, item.subject, item.kind, item.since]);
      const saved = findings.get(key);
      const peak = saved && saved.cm >= item.cm ? saved : { ...item, peak: row.tick };
      findings.set(key, { ...peak, level: row.level, end: row.tick, image: saved?.image ?? row.image });
    }
  }
  return { samples: rows.length, contacts, clips, issues: [...findings.values()] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const input = process.argv[2];
  if (!input || !input.endsWith('.jsonl')) throw Error('Expected a .jsonl audit log');
  const result = summarize(readFileSync(input, 'utf8'));
  const { samples, contacts, clips, issues } = result;
  const cards = issues
    .map((i) => {
      let picture = '';
      if (/^(?:foot-)?seed[0-9-]+(?:gun-)?(?:clean-)?issue-\d+\.png$/.test(i.image ?? '')) {
        const p = join(dirname(input), i.image);
        if (existsSync(p))
          picture =
            '<img alt="First flagged frame" src="data:image/png;base64,' +
            readFileSync(p).toString('base64') +
            '">';
      }
      return (
        '<article><h2>' +
        escape(i.subject) +
        ' · ' +
        escape(i.kind) +
        '</h2><p>' +
        escape(i.level) +
        ' · ticks ' +
        escape(i.since) +
        '–' +
        escape(i.end) +
        '</p><strong>' +
        (i.kind === 'invalid' ? 'Invalid transform' : escape(i.cm) + ' cm at tick ' + escape(i.peak)) +
        '</strong><p>World XYZ &nbsp; ' +
        escape(i.xyz.join(', ')) +
        '</p>' +
        picture +
        '</article>'
      );
    })
    .join('');
  const html =
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PD visual audit</title><style>body{margin:5% auto;padding:0 5%;max-width:820px;color:#f3f6fa;background:#0b1822;font:17px/1.5 system-ui}article{padding:18px 0;border-top:1px solid #395362}h1,h2{line-height:1.2}p{color:#b9ccd9}strong{color:#ffd18a}img{width:100%}small{color:#6de3d0;letter-spacing:2px}</style><small>PAID LEAVE PD / QA</small><h1>' +
    issues.length +
    ' findings to review</h1><p>' +
    samples +
    ' samples · ' +
    contacts +
    ' ground checks · ' +
    clips +
    ' wall checks</p>' +
    (contacts ? '' : '<strong>No subjects were checked for ground contact.</strong>') +
    (issues.length ? cards : '<p>No persistent problems detected in these samples.</p>') +
    '</html>';
  writeFileSync(input.slice(0, -6) + '.html', html);
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = issues.length ? 2 : 0;
}
