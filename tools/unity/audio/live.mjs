// Today's sound code against the same in C# (packages/unity/Assets/Scripts/Audio), in the game itself: today's play.ts runs in the
// engine Unity uses, twice, with the same call, keys and dice, and every order for the mixer (which sound, when, how loud, from
// where) has to be the same in both. Needs .NET 8 (DOTNET=path to dotnet), Node and ffmpeg.
//   node tools/unity/audio/live.mjs <seconds> [call] ...    these calls, or every one, with somebody hitting every key
//   node tools/unity/audio/live.mjs script                  the fixed traffic stop, a minute of it
//   node tools/unity/audio/live.mjs video                   the same and then its incident video
// NATIVE=town: only the town's own noises are C#'s. OUT=folder keeps everything, OGG=folder the recordings for the next time.
import { execFile, execFileSync } from 'node:child_process';
import { cpus, tmpdir } from 'node:os';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLists } from '../../../packages/unity/build/sound.mjs';
import { sources } from '../play/sources.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const out = process.env.OUT ? resolve(process.env.OUT) : mkdtempSync(join(tmpdir(), 'live-'));
const ogg = process.env.OGG ? resolve(process.env.OGG) : `${out}/ogg`;
const dotnet = process.env.DOTNET ?? 'dotnet';
const pub = `${root}/packages/client/public`;
const run = (file, args) => execFileSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
const start = promisify(execFile);

mkdirSync(out, { recursive: true });
if (!process.env.AGAIN) {
  run('node', [`${root}/packages/unity/build/rules.mjs`]);
  run(dotnet, [
    'build',
    `${root}/tools/unity/play`,
    '-c',
    'Release',
    '-o',
    `${out}/bin`,
    '-v',
    'q',
    '--nologo',
  ]);
  sources(ogg);
  writeLists(ogg, () => true);
  // Nobody works out lips for today's code in here.
  // tools/unity/audio/lips.mjs compares those.
  for (const f of ['lipModel.json', 'lipWords.json']) rmSync(`${ogg}/${f}`);
}
// The sound code gets dice of its own, the same as C# has: the pictures throw some too, and are none of this.
mkdirSync(`${out}/generated`, { recursive: true });
cpSync(`${root}/packages/unity/generated/content.json`, `${out}/generated/content.json`);
let ours = false;
let thrown = 0;
let shut = 0;
const text = readFileSync(`${root}/packages/unity/generated/play.js`, 'utf8')
  .split('\n')
  .map((l) => {
    const at = /^\s*\/\/ (\S+\.(ts|js|json))$/.exec(l);
    if (at) ours = at[1].includes('client/src/audio/');
    if (ours) return l.replace(/Math\.random/g, () => (thrown++, 'globalThis.soundDice'));
    // How far a mouth is open comes from C# with the last picture. It moves the head, and the gun in the hand with it, by less than
    // a millimetre, so in here nobody opens their mouth.
    return l.replace(
      /\bmouths\d*\.(read|speaking)\(/g,
      (m, what) => (shut++, `${what === 'read' ? '0 && ' : 'void '}${m}`),
    );
  })
  .join('\n');
if (thrown < 20 || shut < 8) throw new Error('the dice or the mouths are not where they were');
writeFileSync(
  `${out}/generated/play.js`,
  `{ let v = 11; Math.random = () => (v = (v * 48271) % 2147483647) / 2147483647; }\n{ let d = 7; globalThis.soundDice = () => (d = (d * 48271) % 2147483647) / 2147483647; }\n${text}`,
);

const SIZE = { 1: 3, 2: 3, 3: 4, 4: 2, 5: 3, 6: 3, 7: 5, 8: 3, 9: 5, 10: 3, 12: 2, 13: 2, 19: 5, 20: 5, 21: 5, 22: 5, 23: 6, 25: 4, 30: 4, 31: 3 }; // prettier-ignore
const NAME = { 1: 'make', 2: 'join', 3: 'bend', 4: 'part', 5: 'leave', 6: 'sound', 7: 'start', 8: 'stop', 9: 'loop', 10: 'kind', 11: 'curve', 19: 'value', 20: 'set', 21: 'linear', 22: 'steep', 23: 'toward', 24: 'follow', 25: 'cancel', 30: 'place', 31: 'line' }; // prettier-ignore
/** Every order of a run as `[sample, name, ...]`, with parts numbered as they come and sounds named by what is in them. */
function read(dir) {
  const b = readFileSync(`${dir}/orders.bin`);
  const o = new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const parts = new Map([
    [0, 0],
    [1, 1],
  ]);
  const part = (id) => parts.get(id) ?? parts.set(id, parts.size).get(id);
  const sounds = new Map();
  const sound = (id) => {
    if (!sounds.has(id)) {
      const f = `${dir}/pcm/${id}`;
      sounds.set(
        id,
        existsSync(f) ? createHash('sha1').update(readFileSync(f)).digest('hex').slice(0, 10) : 'none',
      );
    }
    return sounds.get(id);
  };
  const all = [];
  for (let i = 0; i < o.length;) {
    const at = o[i];
    const end = i + 2 + o[i + 1];
    for (i += 2; i < end;) {
      const k = o[i];
      const n = k === 11 ? 3 + o[i + 2] : k === 24 ? 7 + o[i + 6] : SIZE[k];
      const a = [...o.subarray(i + 1, i + n)];
      i += n;
      // What is let go of goes when each engine cleans up; the speakers and the ears are always there.
      if (k === 12 || k === 13 || (k === 1 && a[1] < 2)) continue;
      a[0] = part(a[0]);
      if (k === 2 || k === 3 || k === 5) a[1] = part(a[1]);
      if (k === 6) a[1] = sound(a[1]);
      all.push([at, NAME[k], ...a]);
    }
  }
  return all;
}
const near = (a, b) =>
  a === b ||
  (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1e-6 * Math.max(1e-3, Math.abs(a)));
const calls = process.argv.slice(2);
const seconds = calls.shift();
const every = () => [
  ...JSON.parse(readFileSync(`${out}/generated/content.json`, 'utf8')).incidents.flatMap((i) => i.id ?? []),
  ...readdirSync(`${root}/content/real`).map(
    (f) => JSON.parse(readFileSync(`${root}/content/real/${f}`, 'utf8')).id,
  ),
  'horde',
];
const list = ['script', 'video'].includes(seconds) ? [seconds] : calls.length ? calls : every();
let bad = 0;
let sum = 0;
let exact = 0;
const together = process.env.TIMES ? 1 : Math.max(1, Math.floor(cpus().length / 2));
async function compare(call) {
  const runs = ['', process.env.NATIVE ?? '1'].map((native) => async () => {
    const to = `${out}/${call}/${native ? 'cs' : 'ts'}`;
    mkdirSync(to, { recursive: true });
    // A minute and a half of the video, with a jump on, one back, and the patrol car's own camera.
    const doing = [
      { at: 900, seek: 60 },
      { at: 1500, seek: 20 },
      { at: 1800, view: 'dash' },
    ];
    if (call === 'video')
      writeFileSync(`${to}/job.json`, JSON.stringify({ blur: false, dt: 1 / 30, n: 2700, every: 0, doing }));
    const how =
      call === 'script'
        ? ['script', '2']
        : call === 'video'
          ? ['script', '2', 'video', to]
          : ['keys', seconds, `${to}/keys.json`, call];
    const { stdout: said } = await start(
      dotnet,
      [`${out}/bin/play.dll`, `${out}/generated`, `${pub}/models`, ...how, 'sound', ogg, pub, `${root}/packages/unity/build/hrtf.wav`, to],
      { encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, NATIVE: native, CARS: '0' } },
    ); // prettier-ignore
    writeFileSync(`${to}/said.txt`, said);
    return {
      said,
      orders: read(to),
      hash: said.split('\n').find((l) => l.startsWith(['script', 'video'].includes(call) ? '7 ' : call)),
    };
  });
  // TIMES=1 lets each have the computer to itself.
  const was = runs[0]();
  if (together === 1) await was;
  tell(call, ...(await Promise.all([was, runs[1]()])));
}
function tell(call, was, is) {
  let i = 0;
  const same = (a, b) => a?.length === b?.length && a.every((v, k) => near(v, b[k]));
  while (i < was.orders.length && i < is.orders.length && same(was.orders[i], is.orders[i])) {
    if (was.orders[i].every((v, k) => v === is.orders[i][k])) exact++;
    i++;
  }
  sum += i;
  const [apart, most] = loud(call);
  const wrong = is.said.split('\n').filter((l) => /WRONG|FELL OVER/.test(l)).length;
  const ok = i === was.orders.length && i === is.orders.length && !wrong;
  if (!ok) bad++;
  console.log(
    `${ok ? 'same' : 'DIFFERENT'} ${call}: speakers ${apart.toExponential(0)} apart, loudest ${most.toFixed(2)}; ${was.orders.length} orders today, ${is.orders.length} in C#${ok ? '' : `, the same up to ${i}${wrong ? `, ${wrong} errors` : ''}`}`,
  );
  for (const a of /^# asked (.*)$/m.exec(is.said)?.[1].split(' ') ?? []) {
    const [name, n] = a.split(':');
    asked.set(name, (asked.get(name) ?? 0) + +n);
  }
  // Gigabytes, for every call.
  if (ok && !process.env.KEEP)
    for (const d of ['ts', 'cs'])
      for (const f of ['unity.f32', 'pcm']) rmSync(`${out}/${call}/${d}/${f}`, { recursive: true });
  if (!ok || process.env.TIMES) for (const r of [was, is]) console.log(`   ${r.hash}`);
  if (!ok && i < Math.max(was.orders.length, is.orders.length))
    for (let k = Math.max(0, i - 4); k < i + 6; k++)
      console.log(`   ${k === i ? '>' : ' '} ${JSON.stringify(was.orders[k])?.slice(0, 110)}   |   ${JSON.stringify(is.orders[k])?.slice(0, 110)}`); // prettier-ignore
}
/** The furthest the two are apart in what comes out of the speakers, and the loudest there is in it. */
function loud(call) {
  const [a, b] = ['ts', 'cs'].map((d) => {
    const f = readFileSync(`${out}/${call}/${d}/unity.f32`);
    return new Float32Array(f.buffer, f.byteOffset, f.length / 4);
  });
  let [apart, most] = [a.length === b.length ? 0 : 9, 0];
  for (let i = 0; i < a.length; i++) {
    apart = Math.max(apart, Math.abs(a[i] - b[i]));
    most = Math.max(most, Math.abs(a[i]));
  }
  return [apart, most];
}
const asked = new Map();
const todo = [...list];
await Promise.all(
  Array.from({ length: together }, async () => {
    while (todo.length) await compare(todo.shift());
  }),
);
console.log(
  `asked for: ${[...asked]
    .sort()
    .map((a) => a.join(' '))
    .join(', ')}`,
);
console.log(`${list.length - bad} of ${list.length} calls the same; ${sum} orders matched, ${exact} of them to the last digit. ${out}`); // prettier-ignore
process.exitCode = bad ? 1 : 0;
