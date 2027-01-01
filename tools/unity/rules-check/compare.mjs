// Plays the same calls in the old game and in C# and says where they first part.
//   node tools/unity/rules-check/compare.mjs traffic-stop:7 [more call:seed ...]   [--ticks 3000] [--officers 2] [--time day]
//   node tools/unity/rules-check/compare.mjs all --seeds 1,2,3        every call
//   node tools/unity/rules-check/compare.mjs shift/neighborhood:4     a whole patrol shift
//   node tools/unity/rules-check/compare.mjs horde/bar-fight:3        a horde round
//   node tools/unity/rules-check/compare.mjs bar-fight:3 --speed      how long a tick takes in both
//   node tools/unity/rules-check/compare.mjs all --seeds 7 --lines    also which voice lines are read in ahead (Core/NextLines.cs)
//   node tools/unity/rules-check/compare.mjs catalog                  every level and call as read from content/
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../..');
const src = path.resolve(process.env.FROM ?? repo);
const rules = path.resolve(process.env.RULES ?? path.join(repo, 'packages/unity/Assets/Scripts/Rules'));
const tmp = path.resolve(process.env.TMP_DIR ?? path.join(os.tmpdir(), 'rules-check'));
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const ticks = +opt('--ticks', 9000);
const seeds = opt('--seeds', '1,2,3').split(',').map(Number);
const officers = +opt('--officers', 1);
const time = opt('--time');
const speed = args.includes('--speed') && !!args.splice(args.indexOf('--speed'), 1);
const lines = args.includes('--lines') && !!args.splice(args.indexOf('--lines'), 1);
const lanes = +opt('--lanes', os.cpus().length);

fs.mkdirSync(`${tmp}/build`, { recursive: true });
const old = `${tmp}/old.mjs`;
await build({ entryPoints: [`${here}/old.ts`], bundle: true, format: 'esm', platform: 'node', outfile: old, logLevel: 'error', loader: { '.json': 'json' }, tsconfig: `${src}/tsconfig.base.json`,
  alias: Object.fromEntries(['shared', 'sim', 'director'].map((p) => [`@ci/${p}`, `${src}/packages/${p}/src/index.ts`])),
  plugins: [{ name: 'asked', setup: (b) => b.onResolve({ filter: /^\.\/clips$/ }, () => ({ path: `${here}/asked.ts` })) }] });
/// Builds the C# rules of this copy of the repo, or of another one.
function make(to, top) {
  const of = (p) => path.join(top, path.relative(src, p));
  fs.mkdirSync(`${to}/rules`, { recursive: true });
  fs.copyFileSync(`${here}/Check.csproj`, `${to}/Check.csproj`);
  fs.copyFileSync(`${here}/Rules.csproj`, `${to}/rules/Rules.csproj`);
  try {
    execFileSync('dotnet', ['build', 'Check.csproj', '-c', 'Release', `-p:RulesDir=${of(rules)}`, `-p:CheckDir=${of(here)}`, '-v', 'q', '-nologo', '-clp:NoSummary;ErrorsOnly'], { cwd: to, stdio: ['ignore', 'pipe', 'inherit'] });
  } catch (e) {
    console.log(String(e.stdout).slice(0, 4000));
    process.exit(1);
  }
  return `${to}/bin/Release/net8.0/check.dll`;
}
const dll = make(`${tmp}/build`, src);
// AGAINST=<another copy of the repo>: against the C# rules there, instead of the TypeScript.
const before = process.env.AGAINST && make(`${tmp}/before`, path.resolve(process.env.AGAINST));
const env = { ...process.env, CONTENT: `${src}/content`, DOTNET_TieredPGO: '0' };
const run = (cmd, a) => new Promise((ok) => spawn(cmd, a, { env, stdio: ['ignore', 'ignore', 'inherit'] }).on('exit', (c) => (c ? (console.log(`${cmd} stopped with ${c}`), process.exit(1)) : ok())));
const out = `${tmp}/out`;
fs.rmSync(out, { recursive: true, force: true });
for (const s of ['old', 'new']) fs.mkdirSync(`${out}/${s}`, { recursive: true });

async function play(jobs, tag = 'jobs', wide = lanes) {
  const files = (side, n) => `${out}/${tag}.${side}.${n}.json`;
  const parts = Array.from({ length: Math.min(wide, jobs.length) }, () => []);
  jobs.forEach((j, k) => parts[k % parts.length].push(j));
  const t = (side) => async () => {
    await Promise.all(parts.map((p, n) => {
      fs.writeFileSync(files(side, n), JSON.stringify(p.map((j) => ({ ...j, out: `${out}/${side}/${j.out}` }))));
      return side === 'old' && !before ? run('node', ['--enable-source-maps', old, files(side, n)]) : run('dotnet', [side === 'old' ? before : dll, files(side, n)]);
    }));
  };
  await t('old')();
  await t('new')();
}

const read = (side, n) => fs.readFileSync(`${out}/${side}/${n}`, 'utf8').split('\n');
function differ(n, most = 12) {
  const [a, b] = [read('old', n), read('new', n)];
  const key = (l) => l.slice(0, l.indexOf(' = '));
  const A = new Map(a.map((l) => [key(l), l]));
  const B = new Map(b.map((l) => [key(l), l]));
  const bad = [];
  for (const [k, l] of A) if (B.get(k) !== l) bad.push(`   old ${l.slice(0, 200)}\n   C#  ${B.get(k)?.slice(0, 200) ?? '(nothing)'}`);
  for (const [k, l] of B) if (!A.has(k)) bad.push(`   old (nothing)\n   C#  ${l.slice(0, 200)}`);
  return bad.length ? [`${bad.length} differences`, ...bad.slice(0, most)] : [];
}

let failed = 0;
if (args[0] === 'catalog') {
  await play([{ kind: 'catalog', out: 'catalog' }]);
  const names = fs.readdirSync(`${out}/old/catalog`);
  for (const n of names) {
    const d = differ(`catalog/${n}`, 6);
    if (d.length) { failed++; console.log(`${n}: ${d.join('\n')}`); }
  }
  console.log(`${names.length - failed} of ${names.length} levels and calls read the same`);
} else {
  if (args[0] === 'all') {
    fs.writeFileSync(`${out}/list.json`, JSON.stringify([{ kind: 'list', out: `${out}/list` }]));
    await run('node', [old, `${out}/list.json`]);
    args.splice(0, 1, ...JSON.parse(fs.readFileSync(`${out}/list`, 'utf8')).calls.flatMap((c) => seeds.map((s) => `${c}:${s}`)));
  }
  const jobs = args.map((a) => {
    const [name, seed] = a.split(':');
    const [, kind = 'call', id] = name.match(/^(?:(shift|horde)\/)?(.*)$/);
    return { kind, id, seed: +(seed ?? 1), ticks, officers, lines, ...(time ? { time } : {}), out: a.replace(/[/:]/g, '.') };
  });
  if (speed) {
    // One at a time, each one after a warm-up of its own.
    for (const j of jobs) {
      await play([{ ...j, fast: true, out: `${j.out}.warm` }, { ...j, fast: true }], 'speed', 1);
      const [a, b] = ['old', 'new'].map((s) => JSON.parse(read(s, j.out)[0]));
      const say = (x) => `${x.mean.toFixed(2)} ms a tick, 1 in 100 over ${x.p99.toFixed(1)}, longest ${x.most.toFixed(1)}`;
      console.log(`${j.out} (${a.ticks} ticks)\n   old ${say(a)}\n   C#  ${say(b)}, ${b.kb.toFixed(0)} KB of memory a tick`);
    }
    process.exit(0);
  }
  await play(jobs);
  const again = [];
  const crashes = new Map();
  let [msOld, msNew, played] = [0, 0, 0];
  for (const j of jobs) {
    const [a, b] = [read('old', j.out), read('new', j.out)];
    const at = a.findIndex((l, k) => l !== b[k]);
    msOld += +read('old', `${j.out}.ms`)[0];
    msNew += +read('new', `${j.out}.ms`)[0];
    if (at < 0 && a.length === b.length) {
      played += a.length - 2;
      if (a.some((l) => l.startsWith('crash'))) { console.log(`${j.out}: both crashed`); continue; }
      const d = differ(`${j.out}.end`);
      if (!d.length) continue;
      failed++;
      console.log(`${j.out}: every tick the same (${a.length - 2}), but the end is not: ${d.join('\n')}`);
      continue;
    }
    failed++;
    const crash = b[at]?.startsWith('crash') && `${b[at]} ${b.slice(at + 1).find((l) => l.includes('PaidLeave.Sim') && !l.includes('/Runtime/'))}`;
    if (crash) {
      crashes.set(crash, [...(crashes.get(crash) ?? []), `${j.out}@${at}/${a.length - 2}`]);
      if (jobs.length > 1) continue;
    }
    console.log(`${j.out}: parts at tick ${at} of ${a.length - 2}\n   old ${a[at]}\n   C#  ${b.slice(at, at + (b[at]?.startsWith('crash') ? 14 : 1)).join('\n')}`);
    if (again.length < 40) again.push({ ...j, was: at });
  }
  if (again.length) {
    // The very tick, then everything there is just before and at it.
    const near = again.map((j) => ({ ...j, ticks: j.was, deep: Math.max(0, j.was - 31), out: `${j.out}.near` }));
    await play(near, 'near');
    const looks = near.flatMap((j) => {
      const [a, b] = [read('old', j.out), read('new', j.out)];
      const at = a.findIndex((l, k) => l !== b[k]);
      return at < 0 ? [] : [at - 1, at].filter((t) => t >= 0).map((t) => ({ ...j, ticks: t, deep: undefined, dump: t, out: `${j.out}.${t}` }));
    });
    await play(looks, 'again');
    for (const j of looks) if (fs.existsSync(`${out}/new/${j.out}.dump`) && fs.existsSync(`${out}/old/${j.out}.dump`)) console.log(`${j.out} (tick ${j.dump}): ${differ(`${j.out}.dump`, jobs.length > 1 ? 5 : 12).join('\n') || 'the same'}`);
  }
  if (jobs.length > 1) for (const [c, l] of [...crashes].sort((a, b) => b[1].length - a[1].length)) console.log(`${l.length} x ${c}\n    ${l.slice(0, 4).join(' ')}`);
  console.log(`${jobs.length - failed} of ${jobs.length} the same, ${played} ticks; old ${Math.round(msOld)} ms, C# ${Math.round(msNew)} ms`);
}
process.exit(failed ? 1 : 0);
