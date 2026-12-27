// Pictures of every call in today's browser game, to hold next to Unity's:
//   node tools/unity/play/calls.mjs [call ...]        OUT=<folder> says where they go (calls-out)
// A test player plays each call in Node, with what `play.start` sets up in Unity, and everything it presses is written down. The browser then plays the very same presses. The state of the call has to be the same at
// every picture, so the same tick shows the same moment in both. For every call:
//   CALL-0045.jpg ...  the pictures; the number is the tick
//   CALL.json          seed, time of day, `press` (one text for play.press for every tick) and `moments` (tick, hash, what)
// and sheets of all of them, sheet-1.jpg and so on. DRAWN=1 keeps the pictures there are and makes only what is missing:
// start it a few times, each with some of the calls, and once more with DRAWN=1 for the sheets.
/* global window, document */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import { Buffer } from 'node:buffer';
import { createServer } from 'vite';
import { openStill } from '../../motion/browser.mjs';
import still from '../../motion/vite.still.mjs';
import { load } from './load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.env.OUT ?? 'calls-out');
mkdirSync(out, { recursive: true });
const SEED = 7;
const read = (f) => JSON.parse(readFileSync(f, 'utf8'));

const box = await load(`${here}/callsPage.ts`, `${out}/.calls.js`);
box.play.load();
const every = [...box.play.calls().split(','), 'horde', ...box.play.real().split(',')];
const wanted = process.argv.length > 2 ? process.argv.slice(2) : every;

/** The start, somebody talking, the shot or the taser landing, and what it leaves behind. */
function momentsOf(r) {
  const last = r.press.length - (r.press.length % 5);
  const five = (t) => Math.min(last, Math.max(5, Math.round(t / 5) * 5));
  const stages = [...new Set(r.state.map((s) => s.stage))].filter(Boolean);
  const talk = r.events
    .filter((e) => e.type === 'speak' && e.t * 30 > 90 && e.t * 30 < (r.drawn || last) - 15)
    .at(-1);
  const all = [[five(45), 'the start']];
  if (stages.length)
    for (const name of stages.slice(0, 6)) {
      const [from, to] = [
        r.state.findIndex((s) => s.stage === name),
        r.state.findLastIndex((s) => s.stage === name),
      ];
      all.push([five(from + Math.min(240, (to - from) * 0.6)), name]);
    }
  else if (talk) all.push([five(talk.t * 30 + 15), 'somebody talks']);
  if (r.fired)
    all.push([five(r.fired + 8), r.weapon === 1 ? 'the pistol' : 'the taser'], [last, 'afterwards']);
  else if (!stages.length) all.push([five(last * 0.6), 'under way'], [last, 'later']);
  return [...new Map(all.map(([tick, what]) => [tick, { tick, what, hash: r.state[tick - 1].hash, eye: r.state[tick - 1].eye.map((v) => +v.toFixed(3)), yaw: +r.state[tick - 1].yaw.toFixed(4), pitch: +r.state[tick - 1].pitch.toFixed(4) }])).values()].sort((a, b) => a.tick - b.tick); // prettier-ignore
}

const vite = await createServer({
  ...still,
  configFile: false,
  root: fileURLToPath(new URL('../../../packages/client', import.meta.url)),
  logLevel: 'error',
  server: { ...still.server, port: 0, fs: { strict: false } },
});
await vite.listen();
const base = vite.resolvedUrls.local[0].replace(/\/$/, '');

/** Pictures painted before each wanted one, so its brightness lags behind the light as it would have by then. */
const LEAD = 4;
let bad = 0;
async function paint(page, r) {
  await page.evaluate(
    ({ id, seed }) => {
      const ci = window.__ci;
      ci.blind(true);
      window.__reseed(7);
      const how = id.startsWith('real-') ? 'asHappened' : 'random';
      if (id === 'horde') ci.start({ horde: true, seed, driverMode: 'comply' });
      else ci.start({ mission: id, seed, driverMode: how, twists: how, time: undefined });
      ci.freeze(true);
      window.__tick(1000 / 30);
    },
    { id: r.id, seed: r.seed },
  );
  // The list of keys covers a third of the picture for its first twelve seconds: Tab puts it away.
  await page.keyboard.press('Tab');
  let n = 0;
  for (const m of r.moments) {
    while (n < m.tick) {
      const dark = n < m.tick - LEAD;
      const count = dark ? Math.min(30, m.tick - LEAD - n) : 1;
      await page.evaluate(
        async ({ press, n, dark, first }) => {
          const ci = window.__ci;
          ci.blind(dark);
          for (const [i, p] of press.entries()) {
            ci.input(JSON.parse(p));
            ci.advance(1 / 30);
            window.__reseed(n + i + 11);
            window.__tick(1000 / 30);
          }
          if (first) await ci.settle();
        },
        { press: r.press.slice(n, n + count), n, dark, first: n === Math.max(0, m.tick - LEAD) },
      );
      n += count;
    }
    const { jpg, hash } = await page.evaluate(() => ({
      jpg: document.getElementById('screen').toDataURL('image/jpeg', 0.92),
      hash: window.__hash(window.__ci.world()),
    }));
    m.file = `${r.id}-${String(m.tick).padStart(4, '0')}.jpg`;
    writeFileSync(`${out}/${m.file}`, Buffer.from(jpg.split(',')[1], 'base64'));
    if (hash !== m.hash) {
      m.browser = hash;
      bad += console.log(`${r.id}: tick ${m.tick} is ${hash} in the browser, ${m.hash} here`) ?? 1;
    }
  }
}

const todo = wanted.filter((id) => !(process.env.DRAWN && existsSync(`${out}/${id}.json`)));
const sim = `/@fs${resolve(here, '../../../packages/sim/src/index.ts')}`;
async function worker() {
  let got = null;
  let drawn = 0;
  while (todo.length) {
    const id = todo.shift();
    const weapon = every.indexOf(id) % 2 ? 1 : 2;
    try {
      const r = { weapon, ...JSON.parse(box.calls.play(id, SEED, weapon)) };
      r.moments = momentsOf(r);
      // A fresh page now and then: a page that has seen many calls gets slow.
      if (drawn++ % 5 === 0) {
        await got?.browser.close();
        got = await openStill(base, undefined, { steady: true, scale: 1, shadowMap: 2048 });
        got.page.setDefaultTimeout(180000);
        await got.page.evaluate(() => (window.__ci.blind(true), window.__tick(50)));
        await got.page.evaluate(
          async (sim) => (window.__hash = (await import(/* @vite-ignore */ sim)).stateHash),
          sim,
        );
      }
      await paint(got.page, r);
      if (got.errors.length) bad += console.log(`${id}: ${got.errors.splice(0).join(' | ')}`) ?? 1;
      const { seed, time, moments, press, events } = r;
      const what = Object.keys(Object.fromEntries(events.map((e) => [e.type, 1])));
      writeFileSync(
        `${out}/${id}.json`,
        JSON.stringify({ call: id, seed, time, ticks: press.length, moments, events: what, press }),
      );
      console.log(`${id}: ${moments.map((m) => `${m.tick} ${m.what}`).join(', ')}`);
    } catch (e) {
      bad += console.log(`${id}: ${e.stack}`) ?? 1;
      await got?.browser.close().catch(() => {});
      got = null;
      drawn = 0;
    }
  }
  await got?.browser.close();
}
await worker();

// All of them at a glance.
const { browser, page } = await openStill(base, { width: 1600, height: 1000 }, { steady: true });
const PER = 9;
for (let i = 0; i < wanted.length; i += PER) {
  const rows = wanted
    .slice(i, i + PER)
    .filter((id) => existsSync(`${out}/${id}.json`))
    .map((id) => {
      const { moments } = read(`${out}/${id}.json`);
      return `<tr>${moments.map((m) => `<td><img src="data:image/jpeg;base64,${readFileSync(`${out}/${m.file}`).toString('base64')}"><br>${id}, ${m.tick}: ${m.what}</td>`).join('')}</tr>`;
    });
  await page.setContent(
    `<style>body{margin:6px;font:15px sans-serif;background:#fff}img{width:480px}td{padding:2px}</style><table>${rows.join('')}</table>`,
  );
  await page
    .locator('table')
    .screenshot({ path: `${out}/sheet-${i / PER + 1}.jpg`, quality: 85, type: 'jpeg' });
}
await browser.close();
await vite.close();
console.log(bad ? `${bad} things wrong` : `${wanted.length} calls: the same state in both at every picture`);
process.exit(bad ? 1 : 0);
