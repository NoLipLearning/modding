/**
 * Contact sheets of every call (docs/testing.md): the opening from the player's eye and from the side,
 * and one moment in the middle of the call, both ways.
 *   node tools/motion/sheets.mjs --out DIR [--calls a,b] [--shard 0/4] [--base URL] [--mid 25] [--seed 2] [--size 640x360]
 *     [--flicker]  only the flicker test, one call for each level
 */
/* global window, document, Buffer, URL */
import { appendFileSync, mkdirSync, writeFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { openStill } from './browser.mjs';

const opt = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const out = opt('out', 'motion-out/stills');
const seed = Number(opt('seed', 2));
const mid = Number(opt('mid', 25));
const only = opt('calls', '')?.split(',').filter(Boolean);
const [shard, shards] = opt('shard', '0/1').split('/').map(Number);
const flicker = process.argv.includes('--flicker');
const [width, height] = opt('size', '640x360').split('x').map(Number);
const size = { width, height };
const again = process.argv.includes('--again');
mkdirSync(out, { recursive: true });

const root = new URL('../../content/', import.meta.url);
const files = ['incidents', 'real'].flatMap((d) =>
  readdirSync(new URL(`${d}/`, root))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(`${d}/${f}`, root), 'utf8'))),
);
const jobs = files
  .filter((c) => c.id && c.id !== 'walk-ons')
  .flatMap((c) =>
    (c.when ?? files.find((b) => b.id === c.base)?.when ?? ['night']).map((time, k) => ({
      id: c.id,
      time,
      k,
      level: c.level ?? files.find((b) => b.id === c.base)?.level ?? c.id,
    })),
  )
  // Every call once before any call a second time.
  .sort((a, b) => a.k - b.k)
  .filter((j, i, all) => !flicker || all.findIndex((o) => o.level === j.level) === i)
  .filter((j) => !only.length || only.includes(j.id))
  .filter((_, i) => i % shards === shard);

const { browser, page, errors, tick } = await openStill(opt('base', undefined), size);
await tick(2);
for (const { id, time } of jobs) {
  const name = `${id}.${time}`;
  if (!again && !flicker && existsSync(`${out}/${name}.3-mid-eye.jpg`)) continue;
  const t0 = Date.now();
  errors.length = 0;
  try {
    await page.evaluate(
      ([mission, seed, time]) => {
        window.__ci.start({ mission, seed, time, twists: 'none' });
        window.__ci.freeze(true);
        window.__ci.advance(0.5);
      },
      [id, seed, time],
    );
    const save = (tag, jpg) =>
      writeFileSync(`${out}/${name}.${tag}.jpg`, Buffer.from(jpg.split(',')[1], 'base64'));
    // The world only: the words on top of it are another tool's work.
    const eye = async (tag) => {
      await tick(1, 30);
      const jpg = await page.evaluate(() => {
        window.__tick(50);
        return document.getElementById('screen').toDataURL('image/jpeg', 0.8);
      });
      save(tag, jpg);
    };
    /** Across the line between the officer and whoever the call is about; with the flicker test there and at the eye. */
    const side = async (tag) => {
      const got = await page.evaluate(async (flicker) => {
        const w = window.__ci.world();
        const [o, d] = [w.officer.pos, w.driver.pos];
        const gap = Math.hypot(d.x - o.x, d.z - o.z) || 1;
        const far = Math.min(14, gap);
        const [dx, dz] = [(d.x - o.x) / gap, (d.z - o.z) / gap];
        const at = { x: d.x - dx * far * 0.25, y: (d.y || 0) + 1, z: d.z - dz * far * 0.25 };
        const r = 3.2 + far * 0.3;
        // Either side of the line, then closer in, then from over the officer's shoulder: whichever has no wall in it.
        const spot = (way, r) => ({
          from: { x: at.x - way * dz * r - dx * 1.5, y: at.y + 1, z: at.z + way * dx * r - dz * 1.5 },
          at,
        });
        const { from } = window.__ci.clearView([
          ...[r, r * 0.6, 2.2].flatMap((r) => [spot(1, r), spot(-1, r)]),
          { from: { x: at.x - dx * 3, y: at.y + 1, z: at.z - dz * 3 }, at },
          { from: { x: at.x + dx * 3, y: at.y + 1, z: at.z + dz * 3 }, at },
        ]);
        if (flicker) {
          const eyes = { x: o.x, y: (o.y || 0) + 1.38, z: o.z };
          return { flicker: [window.__ci.flicker({ from: eyes, at }), window.__ci.flicker({ from, at })] };
        }
        await window.__ci.photo({ from, at }, 1);
        return { jpg: document.getElementById('screen').toDataURL('image/jpeg', 0.8), flicker: [] };
      }, flicker);
      if (got.jpg) save(tag, got.jpg);
      got.flicker.forEach((f, i) =>
        appendFileSync(
          `${out}/flicker.jsonl`,
          JSON.stringify({
            name,
            tag,
            view: i ? 'side' : 'eye',
            share: f.share,
            still: f.still,
            n: f.tiles.length,
            tiles: f.tiles.slice(0, 8),
          }) + '\n',
        ),
      );
    };
    if (flicker) await tick(1);
    else await eye('1-open-eye');
    await side('2-open-side');
    if (flicker) {
      console.log(name, `${Math.round((Date.now() - t0) / 1000)}s`);
      continue;
    }
    await page.evaluate(
      ([seed, mid]) => {
        window.__ci.autopilot(seed, 'impatient');
        for (let i = 0; i < mid && !window.__ci.world().mission.ended; i++) window.__ci.advance(1);
        window.__ci.autopilot(null);
      },
      [seed, mid],
    );
    await eye('3-mid-eye');
    console.log(name, `${Math.round((Date.now() - t0) / 1000)}s`, errors.join(' | '));
  } catch (e) {
    console.log(name, 'FAILED', String(e).slice(0, 160));
    if (!(await page.evaluate(() => !!window.__ci).catch(() => false))) throw e; // the page is gone
  }
}
await browser.close();
