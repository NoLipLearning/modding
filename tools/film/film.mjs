/**
 * Films the real game, no screen or graphics chip needed (docs/testing.md, "Film"):
 *   npm run film -- traffic-stop                      20 seconds from the start of the call, as the player sees it
 *   npm run film -- bank-heist --from 40 --for 10     only seconds 40 to 50
 *   npm run film -- traffic-stop --view side --who suspect --js 'CODE'
 *   npm run film -- patrol --js 'CODE'                driving round town between calls
 *
 *   --seed 2 --bot 2 (or none) --style impatient (or chaos) --time night --mode comply|flee|...   what happens
 *   --twists random         with the surprises a real shift has (left out otherwise)
 *   --partner               a second officer is on the call (he stands where he is put with --js or --at)
 *   --crew 4                that many officers on the call (the same, for one to four)
 *   --view eye|side|front   the bodycam, or a camera beside or in front of --who (suspect|officer|extra1|medic1|walker0|civilian id|car:ID)
 *   --dist 4 --up 0.5       where that camera stands
 *   --until 'CODE'          start filming when this is true (`w` is the world), 1 s before; --from is then added to it
 *   --js 'CODE'             run in the page once the call has started
 *   --at 'SECOND:CODE'      run in the page at that second of the call (may be given several times)
 *   --clean                 the picture only: no goals, captions or marks on it
 *   --fps 10 --size 1|1.5   pictures a second; 1280x720 or 1920x1080
 *   --pages 1               how many browsers share the work (picked by itself)
 *   --part 1/8              only that share of the film (for several machines; join.mjs puts the pictures together)
 *   --out DIR
 * Writes NAME.mp4, NAME.jpg (one sheet of stills with the time on each) and NAME.json (what happened when).
 */
/* global window, URL, Buffer */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { cpus, totalmem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import still from '../motion/vite.still.mjs';
import { openStill } from '../motion/browser.mjs';
import { begin, find, play, story } from './inPage.mjs';
import { join } from './join.mjs';

const args = process.argv.slice(2);
const all = (k) => args.flatMap((a, i) => (a === `--${k}` ? [args[i + 1]] : []));
const opt = (k, d) => all(k).at(-1) ?? d;
const call = args[0]?.startsWith('--') ? opt('call') : args[0];
if (!call) throw new Error('Say which call: npm run film -- traffic-stop');
const began = Date.now();
const since = () => `${((Date.now() - began) / 1000).toFixed(0)}s`;

const clean = args.includes('--clean');
const fps = Number(opt('fps', 10));
const steps = Math.round(30 / fps); // rule steps between two pictures
if (![1, 2, 3, 5, 6, 10, 15, 30].includes(steps)) throw new Error('--fps must divide 30');
const from = Number(opt('from', 0));
const long = Number(opt('for', 20));
const total = Math.round(long * (30 / steps));
const size = Number(opt('size', 1));
const [part, parts] = opt('part', '1/1').split('/').map(Number);
const out = opt('out', 'film-out');
const name = opt('name', `${call}${opt('view', 'eye') === 'eye' ? '' : `-${opt('view')}`}`);
const frames = `${out}/.${name}-frames`;
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });

// Its own server, so the film always shows the code as it is now.
const root = fileURLToPath(new URL('../../packages/client', import.meta.url));
const server = opt('base')
  ? null
  : await createServer({
      ...still,
      configFile: false,
      root,
      logLevel: 'error',
      server: { ...still.server, port: 0 },
    });
await server?.listen();
const base = opt('base') ?? server.resolvedUrls.local[0].replace(/\/$/, '');

const lo = Math.floor((total * (part - 1)) / parts);
const hi = Math.floor((total * part) / parts);
// One browser draws on every core already. A second one fills the gaps (a quarter quicker once a film is
// long enough to pay for its start); a third only gets in the way. Each takes about 1.5 GB.
const fit = totalmem() > 6e9 && cpus().length >= 4 && hi - lo >= 120 ? 2 : 1;
const pages = Math.max(1, Math.min(Number(opt('pages', fit)), Math.ceil((hi - lo) / 10)));
/** Pictures painted before a share starts, so its brightness lags behind the light as it would have by then. */
const LEAD = 3;

const at = all('at').map((s) => [Math.round(parseFloat(s) * 30), s.slice(s.indexOf(':') + 1)]);

async function open(bot) {
  const got = await openStill(base, undefined, {
    steady: true,
    scale: size,
    query: size > 1 ? `&out=${size}` : '',
  });
  const { page } = got;
  page.setDefaultTimeout(120000);
  // The menu's own picture is not wanted.
  await page.evaluate(() => (window.__ci.blind(true), window.__tick(50)));
  await page.evaluate(begin, {
    call,
    seed: Number(opt('seed', 2)),
    crew: Number(opt('crew', args.includes('--partner') ? 2 : 1)),
    time: opt('time', 'night'),
    mode: opt('mode', ''),
    twists: opt('twists', ''),
    site: opt('site', ''),
    bot: bot === 'none' ? null : Number(bot),
    style: opt('style', 'impatient'),
    js: opt('js', ''),
    clean,
    chaos: `/@fs${fileURLToPath(new URL('../../packages/sim/src/chaos.ts', import.meta.url))}`,
  });
  return got;
}

/** One browser's share of the pictures: the call from its first second, painted only from its own part on. */
async function share(k, start, bot = opt('bot', '2')) {
  const mine = (k) => lo + Math.floor(((hi - lo) * k) / pages);
  const first = start + mine(k) * steps;
  const last = start + (mine(k + 1) - 1) * steps;
  const { browser, page, errors, draw } = await open(bot);
  try {
    const log = (m) => process.env.FILM_LOG && console.log(`  ${k} ${m} ${since()}`);
    log('open');
    let drawn = 0;
    for (let n = start % steps; n <= last;) {
      const got = await page.evaluate(play, {
        n,
        steps,
        start,
        first,
        last,
        at,
        lead: LEAD,
        view: opt('view', 'eye'),
        who: opt('who', 'suspect'),
        dist: Number(opt('dist', 4)),
        up: Number(opt('up', 0.5)),
      });
      if (got.over !== undefined) {
        // The test player can close a call in three seconds (somebody is down: ambulance, Code 4).
        const said = `the call was over at ${got.over.toFixed(1)} s, before the first picture`;
        if (opt('bot')) throw new Error(`${said}: try --bot none`);
        if (k === 0) console.log(`${said}: filming it without the test player`);
        await browser.close();
        return share(k, start, 'none');
      }
      n = got.n + steps;
      if (process.env.FILM_LOG === '2') log(`step ${got.n}`);
      if (!got.jpg) continue;
      const file = `${frames}/${String((got.n - start) / steps).padStart(5, '0')}.jpg`;
      writeFileSync(file, Buffer.from(got.jpg.split(',')[1], 'base64'));
      drawn++;
      if (drawn === 1 || drawn % 10 === 0) log(drawn);
    }
    return { drawn, errors, draw, story: k === pages - 1 ? await page.evaluate(story) : null };
  } finally {
    await browser.close().catch(() => {});
  }
}

let start = Math.round(from * 30);
if (opt('until')) {
  const { browser, page } = await open(opt('bot', '2'));
  const n = await page.evaluate(find, { code: opt('until'), at });
  await browser.close();
  if (n < 0) throw new Error('--until never came true in ten minutes of the call');
  start = Math.max(0, n - 30 + start);
  console.log(`that moment is at ${(n / 30).toFixed(1)} s of the call (${since()})`);
}
const got = await Promise.all(Array.from({ length: pages }, (_, k) => share(k, start)));
await server?.close();
const drawn = got.reduce((s, g) => s + g.drawn, 0);
const errors = [...new Set(got.flatMap((g) => g.errors))];
console.log(`${drawn} pictures by ${pages} x ${got[0].draw} in ${since()}`);
writeFileSync(
  `${out}/${name}.json`,
  JSON.stringify({ call, from: start / 30, fps, errors, events: got.at(-1).story }, null, 1),
);
if (errors.length) console.log('page errors:', errors.join(' | '));
if (parts === 1) join(out, name, start / 30, fps);
else console.log(`part ${part} of ${parts}: ${frames}`);
console.log(`${out}/${name}.mp4 (${since()})`);
process.exit(errors.length ? 1 : 0);
