// Does the C# hand the scene over exactly as bridge/stage.ts does?
//   node tools/unity/scene/check.mjs [seconds] [call ...]        needs `dotnet` 8 on the path; about a minute
// Somebody who hits every key plays the calls. Every number of every picture's list must be the same, and so must the shapes
// and paints that go with it. It also says how long each side takes.
import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { load } from '../play/load.mjs';

const [second = '5', ...only] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'scene-'));
const Codes = 'KeyW KeyW KeyW KeyA KeyS KeyD ShiftLeft KeyF KeyF KeyQ KeyG KeyE KeyR KeyC KeyL KeyV KeyB KeyX Space Digit1 Digit2 Digit3'.split(' '); // prettier-ignore
const calls = only.length ? only : ['traffic-stop', 'bar-fight', 'noise-complaint', 'horde'];
for (const call of calls) {
  // A new engine each time: both sides start counting shapes at one.
  const box = await load(`${here}/page.ts`, `${out}/page.js`);
  const { play, look, host } = box;
  let seed = 7;
  const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  let luck = 11;
  box.lucky = () => (luck = (luck * 48271) % 2147483647) / 2147483647;
  vm.runInContext('Math.random = lucky', box);
  const doors = [];
  const sum = (a) => {
    if (!a) return 0;
    let s = a.length;
    for (let i = 0; i < a.length; i++) s = (Math.imul(s, 31) + Math.round(a[i] * 1000)) | 0;
    return s;
  };
  host.Shape = (id, kind, ...a) =>
    doors.push(['Shape', id, kind, ...a.map((x) => (typeof x === 'number' ? x : sum(x)))]);
  host.Dress = (id, ...a) => doors.push(['Dress', id, ...a.map(sum)]);
  host.Parts = (id, json) => doors.push(['Parts', id, json]);
  host.Paint = (id, json) => doors.push(['Paint', id, json]);
  host.Picture = (id, w, h) => doors.push(['Picture', id, w, h]);
  host.Fur = (id, _how, _table, wide, high) => doors.push(['Fur', id, wide, high]);
  play.load();
  if (call === 'horde') play.horde(12);
  else play.start(call, 12);
  const lines = openSync(`${out}/${call}.json`, 'w');
  const bulk = openSync(`${out}/${call}.bin`, 'w');
  const down = new Map();
  const took = [];
  const DT = 1 / 60;
  let now = 0;
  for (let t = 0; t < Number(second); t += DT) {
    if (dice() < 0.06) {
      const k = Codes[Math.floor(dice() * Codes.length)];
      if (!down.has(k)) play.key(k, true);
      down.set(k, t + dice() * dice() * 2.5);
    }
    for (const [k, till] of down) if (till < t && down.delete(k)) play.key(k, false);
    if (dice() < 0.3) play.move(dice() * 120 - 60, dice() * 24 - 12);
    if (dice() < 0.05) {
      play.button(0, true);
      play.button(0, false);
    }
    if (play.frame((now += DT), DT)) break;
    const [json, parts, ms] = look.picture(() => performance.now());
    took.push(ms);
    writeSync(lines, `${json.slice(0, -1)},"doors":${JSON.stringify(doors.splice(0))}}\n`);
    for (const p of parts) writeSync(bulk, new Uint8Array(p.buffer, p.byteOffset, p.byteLength));
  }
  closeSync(lines);
  closeSync(bulk);
  took.sort((a, b) => a - b);
  console.log(
    `${call}: ${took.length} pictures, the old way takes ${took[took.length >> 1].toFixed(2)} ms here`,
  );
}
try {
  execFileSync('dotnet', ['run', '-c', 'Release', '--project', here, '--', out, ...calls], {
    stdio: 'inherit',
  });
} catch {
  process.exitCode = 1;
}
if (!process.env.KEEP) rmSync(out, { recursive: true });
else console.log(out);
