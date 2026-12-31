/* global performance */
// Does Unity hold exactly the part of the town that the script engine stops drawing?
//   node tools/unity/town/still.mjs [call ...]        needs `dotnet` 8 on the path; about a minute
// Each call is opened twice in the bridge: once to hear which place it is, once with what the C# (Town/StillTown.cs) has of it. Then
// every mesh the script engine left out has to be in the C#'s picture, in its place, with its paint, and nothing else.
// It also says how long handing one picture over takes with and without.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { setTimeout } from 'node:timers';
import vm from 'node:vm';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const models = join(here, '../../../packages/client/public/models/street');
const out = mkdtempSync(join(tmpdir(), 'still-'));
const calls = process.argv.length > 2 ? process.argv.slice(2) : ['traffic-stop', 'noise-complaint', 'bar-fight', 'bank-robbery', 'horde'];
const csharp = (what) =>
  execFileSync('dotnet', ['run', '-v', 'q', '--property', 'WarningLevel=0', '-c', 'Release', '--project', here, '--', what, models, out, ...calls], { stdio: 'inherit' });

async function open(call, town) {
  const box = await load(`${here}/stillPage.ts`, `${out}/page.js`);
  box.hosts = { town, limp: {} };
  box.still.knock();
  // The game shows what is in the middle of a call; nobody touches anything.
  vm.runInContext('{ let s = 5; Math.random = () => (s = (s * 48271) % 2147483647) / 2147483647; }', box);
  box.play.load();
  if (call === 'horde') box.play.horde(12);
  else box.play.start(call, 12);
  let now = 0;
  // The street props come from files, a little after the rest.
  for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 5));
  const run = (n) => { for (let i = 0; i < n; i++) box.play.frame((now += 1 / 60), 1 / 60); }; // prettier-ignore
  return { still: box.still, run };
}
const time = ({ still, run }) => {
  const all = [];
  for (let i = 0; i < 45; i++) { run(1); all.push(still.hand(() => performance.now())); } // prettier-ignore
  return all.slice(15).sort((a, b) => a - b)[15].toFixed(2);
};
const before = {};
for (const call of calls) {
  const asked = [];
  const game = await open(call, { Begin: (...a) => asked.push(a), Count: () => 0, List() {}, Take() {}, Hide() {}, Show() {}, Whats: () => 0 });
  before[call] = time(game);
  writeFileSync(`${out}/${call}.asked.json`, JSON.stringify(asked));
}
csharp('still');
for (const call of calls) {
  const made = JSON.parse(readFileSync(`${out}/${call}.pieces.json`, 'utf8'));
  let n = -1;
  const said = [];
  const town = {
    Begin: () => { n++; said.length = 0; }, // prettier-ignore
    Count: () => made[n].still.length / 5,
    List: (to) => to.set(made[n].still),
    Whats: () => made[n].what.length,
    What: (_, to) => to.set(made[n].what),
    Live: (_, a, k) => said.push(['live', ...a.slice(0, k)]),
    Frame: (a, acts) => said.push(['frame', JSON.stringify([...a].map((x) => (Number.isNaN(x) ? null : x))), acts]),
    Move: (_, a, k) => said.push(['move', ...a.slice(0, k * 12)]),
    Wedge: (i, on) => said.push(['wedge', i, on ? 1 : 0]),
    Take: (a, k) => said.push(['take', ...a.slice(0, k)]),
    Hide: (a, k) => said.push(['hide', ...a.slice(0, k)]),
    Show: (on) => said.push(['show', on ? 1 : 0]),
  };
  const game = await open(call, town);
  const ms = time(game);
  const { still, run } = game;
  const pictures = [];
  // From where the officer stands, then with some of it out of a replay camera's way, then back again.
  for (const away of [false, true, false]) {
    still.clear(away);
    still.hand(() => 0);
    pictures.push({ said: said.splice(0), eye: [...still.eye()], held: still.held() });
  }
  run(1);
  writeFileSync(`${out}/${call}.held.json`, JSON.stringify({ place: n, pictures }));
  console.log(`${call}: ${still.told()}; one picture handed over in ${ms} ms, before ${before[call]} ms`);
}
try {
  csharp('held');
} catch {
  process.exitCode = 1;
}
if (process.env.KEEP) console.log(out);
else rmSync(out, { recursive: true });
