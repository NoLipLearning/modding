/* global window, document, Buffer, performance, Image */
/**
 * One moment of one call from any side, for before and after pictures (docs/testing.md):
 *   node tools/motion/still.mjs OUT.jpg --call stuck-at-crossing --t 3 [--bot 2] [--seed 2] [--time dusk]
 *     --who suspect|extra1|officer|ID  --dist 3 --angle 40 (0: in front of them) --up 0.4 [--world 90] [--js CODE]
 *     --until 'w.ems?.medics[1]?.seat'  (play on until that is so)
 *     --strip 6 --gap 0.0333  (several pictures, that much game time apart, side by side)
 */
import { writeFileSync } from 'node:fs';
import { openStill } from './browser.mjs';

const opt = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const { browser, page, errors, tick } = await openStill(opt('base', undefined));
await tick(2);
await page.evaluate(
  async ([mission, seed, time, bot, t, js, site, until]) => {
    const ci = window.__ci;
    ci.start({
      mission,
      seed,
      time,
      twists: 'none',
      driverMode: 'comply',
      ...(site ? { site, levelId: undefined } : {}),
    });
    ci.freeze(true);
    if (js) await (0, eval)(js);
    if (bot !== null) ci.autopilot(bot, 'impatient');
    ci.advance(t);
    // Then on to the moment itself: `w` is the world.
    if (until) for (let i = 0; i < 6000 && !(0, eval)(`(w) => ${until}`)(ci.world()); i++) ci.advance(1 / 30);
    ci.autopilot(null);
  },
  [
    opt('call'),
    Number(opt('seed', 2)),
    opt('time', 'night'),
    opt('bot') ? Number(opt('bot')) : null,
    Number(opt('t', 1)),
    opt('js', ''),
    opt('site', ''),
  ],
);
const n = Number(opt('strip', 1));
const pics = [];
for (let i = 0; i < n; i++) {
  if (i) await page.evaluate((g) => window.__ci.advance(g), Number(opt('gap', 1 / 30)));
  await tick(2, 60);
  pics.push(
    await page.evaluate(
      async ([who, dist, angle, up, world, n, settle]) => {
        const w = window.__ci.world();
        const p =
          who === 'suspect'
            ? w.driver
            : who.startsWith('extra')
              ? w.extras[+who.slice(5) - 1]
              : who === 'officer'
                ? w.officer
                : who.startsWith('medic')
                  ? w.ems.medics[+who.slice(6)]
                  : w.civilians.find((c) => c.id === who);
        const a = (world === null ? p.yaw : 0) + ((world ?? angle) * Math.PI) / 180;
        const at = { x: p.pos.x, y: p.pos.y + 0.8, z: p.pos.z };
        const t = performance.now();
        await window.__ci.photo(
          { from: { x: at.x + Math.sin(a) * dist, y: at.y + up, z: at.z + Math.cos(a) * dist }, at },
          settle,
        );
        const c = document.createElement('canvas');
        [c.width, c.height] = n > 1 ? [420, 480] : [1280, 720];
        const src = document.getElementById('screen');
        const s = src.height / 720;
        c.getContext('2d').drawImage(
          src,
          ...(n > 1 ? [325 * s, 0, 630 * s, 720 * s] : [0, 0, src.width, src.height]),
          0,
          0,
          c.width,
          c.height,
        );
        return {
          jpg: c.toDataURL('image/jpeg', 0.88),
          at: w.t,
          state: p.state,
          yaw: p.yaw,
          ms: performance.now() - t,
        };
      },
      [
        opt('who', 'suspect'),
        Number(opt('dist', 3)),
        Number(opt('angle', 0)),
        Number(opt('up', 0.4)),
        opt('world') ? Number(opt('world')) : null,
        n,
        Number(opt('settle', 4)),
      ],
    ),
  );
  console.log(
    pics.at(-1).at.toFixed(2),
    pics.at(-1).state,
    pics.at(-1).yaw?.toFixed(2),
    `${Math.round(pics.at(-1).ms)} ms`,
  );
}
let jpg = pics[0].jpg;
if (n > 1)
  jpg = await page.evaluate(
    async (list) => {
      const c = document.createElement('canvas');
      [c.width, c.height] = [420 * Math.min(6, list.length), 480 * Math.ceil(list.length / 6)];
      for (const [i, src] of list.entries()) {
        const im = new Image();
        im.src = src;
        await im.decode();
        c.getContext('2d').drawImage(im, 420 * (i % 6), 480 * Math.floor(i / 6));
      }
      return c.toDataURL('image/jpeg', 0.88);
    },
    pics.map((p) => p.jpg),
  );
writeFileSync(process.argv[2], Buffer.from(jpg.split(',')[1], 'base64'));
if (errors.length) console.log('page errors:', errors.join(' | '));
await browser.close();
