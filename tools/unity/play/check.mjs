// Runs today's play.ts in the JavaScript engine Unity uses (ClearScript V8), without Unity, and checks it against
// the untouched rules in plain Node. Needs .NET 8 (DOTNET=path to dotnet) and Node.
//   node tools/unity/play/check.mjs              the fixed traffic stop: the same four endings, and how long a picture takes
//   node tools/unity/play/check.mjs keys 25      every call for 25 seconds with somebody hitting every key
//   node tools/unity/play/check.mjs calls <folder> [call ...]   what calls.mjs wrote down, played again: the same states?
// All also paint the on-screen display with Unity's painter and compare it, dot by dot, with the same picture in a
// real browser (OUT=folder keeps those pictures: the browser's, Unity's, and what differs, one under the other).
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { compare } from './browser.mjs';
import { writeFonts } from '../../../packages/unity/build/fonts.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const made = `${root}/packages/unity/generated`;
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = process.env.OUT ? resolve(process.env.OUT) : mkdtempSync(join(tmpdir(), 'play-'));
const run = (file, args, more = {}) =>
  execFileSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...more });

writeFonts(`${out}/fonts`, 'ttf');
run('node', [`${root}/packages/unity/build/rules.mjs`]);
run(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo']);
const engine = (...args) =>
  run(dotnet, [`${out}/bin/play.dll`, made, `${root}/packages/client/public/models`, ...args]);

let bad = 0;
if (process.argv[2] === 'keys') {
  console.log(
    engine(
      'keys',
      process.argv[3] ?? '25',
      `${out}/keys.json`,
      ...process.argv.slice(4),
      'hud',
      `${out}/fonts`,
      `${out}/hud`,
      '1.5',
      '-450',
    ),
  );
  const box = vm.createContext({});
  vm.runInContext(readFileSync(`${made}/rules.js`, 'utf8'), box);
  box.rules.load(readFileSync(`${made}/content.json`, 'utf8'));
  const calls = JSON.parse(readFileSync(`${out}/keys.json`, 'utf8'));
  let ticks = 0;
  for (const c of calls) {
    box.rules.start(c.call, c.seed);
    for (const one of c.log) box.rules.tick(JSON.stringify(one));
    ticks += c.log.length;
    const ok = !c.fell && box.rules.hash() === c.hash;
    if (!ok)
      console.log(
        `${c.call} ${c.seed}: ${c.fell ? 'FELL OVER' : `DIFFERENT: ${c.hash}, plain rules ${box.rules.hash()}`}`,
      );
    bad += ok ? 0 : 1;
  }
  console.log(
    `${calls.length - bad} of ${calls.length} calls end the same as the plain rules (${ticks} ticks)`,
  );
} else if (process.argv[2] === 'calls') {
  const from = resolve(process.argv[3]);
  const named = process.argv.slice(4);
  const ids = named.length ? named : readdirSync(from).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)); // prettier-ignore
  const got = engine('calls', from, ...ids, 'hud', `${out}/fonts`, `${out}/hud`, '1.5', named.length ? '-60' : '-450'); // prettier-ignore
  console.log(got);
  bad += got.split('DIFFERENT').length - 1;
} else {
  const want = run('node', [`${root}/packages/unity/build/check.mjs`])
    .trim()
    .split('\n');
  const got = engine('script', '2', 'draw', 'hud', `${out}/fonts`, `${out}/hud`, '1.5', '120');
  console.log(got);
  for (const w of want) if (!got.includes(w)) bad += console.log(`DIFFERENT: plain rules say ${w}`) ?? 1;
  if (!bad) console.log('All four drivers end the same as the plain rules.');
}
// Letters are smoothed a little differently at their edges, which is 1 to 3 dots in 100. A part in the wrong place, a
// missing one or a wrong colour is far more.
const { rows, wide } = await compare(`${out}/hud`, `${out}/fonts`);
const far = rows.filter((r) => r.share > 0.05 && r.off > 400);
for (const r of far)
  console.log(`display ${r.n}: ${(r.share * 100).toFixed(1)}% of its dots are off (${out}/hud/${r.n}.png)`);
const [font, text, unity, browser] = wide[0];
const long = Math.abs(unity - browser) > 1.5;
const mean = rows.reduce((n, r) => n + r.share, 0) / rows.length;
console.log(
  `display: ${rows.length} pictures, ${(mean * 100).toFixed(1)}% of the dots off on average, ${(Math.max(...rows.map((r) => r.share)) * 100).toFixed(1)}% at most; ${wide.length} lines of text, the furthest off ${Math.abs(unity - browser).toFixed(2)} (${font}: ${text})`,
);
process.exit(bad || far.length || long ? 1 : 0);
