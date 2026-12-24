/**
 * Films ordered in a pull request's description, for .github/workflows/film.yml. One line, one film:
 *   Film: bank-heist --from 40 --for 10 --time day
 *   Film: every --from 5 --for 6          (every call there is, shared out over all the machines)
 * `node tools/film/order.mjs plan` says how many machines are wanted, `run 3` does the third one's work.
 */
/* global URL */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const MACHINES = 8;
const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
const lines = (body) => [...(body ?? '').matchAll(/^Film:[ \t]*(\S.*?)\s*$/gm)].map((m) => m[1]);
/** Words as a shell would have them, without a shell: 'a b' and "a b" stay whole. */
const words = (line) => [...line.matchAll(/'([^']*)'|"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? m[3]);

const orders = lines(event.pull_request?.body).map(words);
const every = orders.find((o) => o[0] === 'every');
const single = orders.filter((o) => o !== every);
const films = [...single];
if (every) {
  const dir = new URL('../../content/', import.meta.url);
  const calls = ['incidents', 'real'].flatMap((d) =>
    readdirSync(new URL(`${d}/`, dir))
      .filter((f) => f.endsWith('.json'))
      .map((f) => JSON.parse(readFileSync(new URL(`${d}/${f}`, dir), 'utf8')))
      .filter((c) => c.id && c.id !== 'walk-ons')
      .map((c) => [c.id, '--time', c.when?.[0] ?? 'night', ...every.slice(1)]),
  );
  films.push(...calls);
}
const machines = Math.min(MACHINES, films.length);

const [what, nth] = process.argv.slice(2);
if (what === 'plan') {
  // Only the title or another part of the description was edited: the films are there already.
  const before = event.action === 'edited' ? event.changes?.body?.from : undefined;
  const same = event.action === 'edited' && (before === undefined || String(lines(before)) === String(lines(event.pull_request.body))); // prettier-ignore
  const list = same ? [] : Array.from({ length: machines }, (_, i) => i);
  appendFileSync(process.env.GITHUB_OUTPUT, `machines=${JSON.stringify(list)}\n`);
  console.log(same ? 'nothing new to film' : `${films.length} films on ${list.length} machines`);
} else {
  const film = fileURLToPath(new URL('film.mjs', import.meta.url));
  let bad = 0;
  films.forEach((f, i) => {
    if (i % machines !== Number(nth)) return;
    // Two films of one call must not share a name.
    const twice = films.some((o, k) => k < i && o[0] === f[0]);
    const name = twice && !f.includes('--name') ? ['--name', `${f[0]}-${i + 1}`] : [];
    console.log(`\n${f.join(' ')}`);
    const done = spawnSync('node', [film, ...f, ...name, '--out', 'film-out'], { stdio: 'inherit', timeout: 600000 }); // prettier-ignore
    if (done.status !== 0) bad++;
  });
  execFileSync('ls', ['-l', 'film-out'], { stdio: 'inherit' });
  process.exit(bad ? 1 : 0);
}
