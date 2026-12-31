// Is everything Unity is given still the same after a change to bridge/stage.ts or bridge/places.ts, and how long does it take?
//   node tools/unity/play/handed.mjs <out.json> [seconds per call] [call ...]      writes a fingerprint of every picture
//   node tools/unity/play/handed.mjs <out.json> <other.json>                       compares two of them
// Somebody who hits every key plays the calls (`horde` too), always the same way.
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import { load } from './load.mjs';

const [to, second = '10', ...only] = process.argv.slice(2);
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));
if (second.endsWith('.json')) {
  const [a, b] = [read(to), read(second)];
  let bad = 0;
  for (const call of Object.keys(a)) {
    const [x, y] = [a[call], b[call]];
    const at = x.pictures.findIndex((p, i) => p !== y?.pictures[i]);
    const same = at < 0 && x.pictures.length === y.pictures.length;
    if (!same) bad++;
    console.log(`${call}: ${same ? 'the same' : `DIFFERENT from picture ${at}`} (${x.pictures.length} pictures), ${x.ms} ms and ${y?.ms} ms each`); // prettier-ignore
  }
  process.exit(bad ? 1 : 0);
}

const Codes = 'KeyW KeyW KeyW KeyA KeyS KeyD ShiftLeft KeyF KeyF KeyQ KeyQ KeyG KeyE KeyE KeyR KeyC KeyL KeyT KeyV KeyB KeyH KeyJ KeyK KeyX KeyZ Space Digit1 Digit2 Digit3 Digit4'.split(' '); // prettier-ignore
const box = await load(`${dirname(fileURLToPath(import.meta.url))}/handedPage.ts`, `${mkdtempSync(join(tmpdir(), 'handed-'))}/handed.js`); // prettier-ignore
const { play, handed, host } = box;
// ALL=1: also works out where the hidden things are, as it was before (bridge/places.ts).
box.placeAll = !!process.env.ALL;
// What goes through the other doors counts too: shapes, paints, pictures, the sky.
let doors = createHash('sha1');
const plain = (x) => (ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : `${x}`);
for (const door of ['Shape', 'Parts', 'Dress', 'Sky', 'Paint', 'Picture', 'Pixels', 'Fur', 'Face'])
  host[door] = (...a) => {
    doors.update(door);
    for (const x of a) doors.update(plain(x)).update('|');
  };
play.load();
const DT = 1 / 60;
let now = 0;
const all = {};
for (const call of only.length ? only : [...play.calls().split(','), 'horde']) {
  let seed = 7;
  const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  // The game's own chance outside the rules (a blink, a spark) has to fall the same way too.
  let luck = 11;
  box.lucky = () => (luck = (luck * 48271) % 2147483647) / 2147483647;
  const vm = await import('node:vm');
  vm.runInContext('Math.random = lucky', box);
  doors = createHash('sha1');
  if (call === 'horde') play.horde(12);
  else play.start(call, 12);
  const down = new Map();
  const pictures = [];
  const took = [];
  for (let t = 0; t < Number(second); t += DT) {
    if (dice() < 0.06) {
      const k = Codes[Math.floor(dice() * Codes.length)];
      if (!down.has(k)) play.key(k, true);
      down.set(k, t + dice() * dice() * 2.5);
    }
    for (const [k, till] of down)
      if (till < t) {
        down.delete(k);
        play.key(k, false);
      }
    if (dice() < 0.3) play.move(dice() * 120 - 60, dice() * 24 - 12);
    if (dice() < 0.03) {
      play.button(0, true);
      play.button(0, false);
    }
    if (play.frame((now += DT), DT)) break;
    // One picture is read number by number, the next is only timed.
    if (pictures.length % 2) {
      const from = performance.now();
      const n = handed.only();
      took.push(performance.now() - from);
      pictures.push(`${n}`);
    } else pictures.push(handed.picture().join(':') + doors.copy().digest('hex').slice(0, 10));
  }
  for (const k of down.keys()) play.key(k, false);
  took.sort((a, b) => a - b);
  all[call] = { pictures, ms: +took[took.length >> 1].toFixed(2) };
  console.error(`${call}: ${pictures.length} pictures, ${all[call].ms} ms to hand one over`);
}
writeFileSync(to, JSON.stringify(all));
