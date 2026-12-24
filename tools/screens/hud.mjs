/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Plays every call with the new-player bot at full speed and reads the HUD on every frame: words over
 * words, words off the picture, raw placeholders, and whether what it says is what the sim says
 * (ammo, tool, hurt, who is talking, the shift clock).
 *   node tools/screens/hud.mjs [--calls a,b] [--seconds 90] [--scale 1.5] [--caption large] [--keys 1]
 */
import { readdirSync } from 'node:fs';
import { arg, launch, openPage, print, save, tally } from './lib.mjs';

const calls = arg('calls')
  ? arg('calls').split(',')
  : readdirSync(new URL('../../content/incidents', import.meta.url))
      .map((f) => f.replace('.json', ''))
      .filter((c) => c !== 'ride-along');
const from = Number(arg('from', 0));
const part = calls.slice(from, from + Number(arg('count', 99)));
const secs = Number(arg('seconds', 90));
const scale = Number(arg('scale', 1));
const tag = arg('tag', `s${scale}`);
const browser = await launch();
const settings = {
  textScale: scale,
  captionSize: arg('caption', 'medium'),
  bodyLanguageHints: scale > 1,
  gore: 'full',
};
let P = null;
const open = async () => {
  P = await openPage(browser, { storage: { 'ci-settings-v1': settings }, fast: true });
};
const rows = [];
await open();
const errors = [];
const t0 = Date.now();
for (const id of part) {
  const got = await P.page
    .evaluate(
      async ([id, secs, seed]) => {
        const ci = window.__ci;
        window.__fast(true);
        ci.start({ mission: id, seed, twists: 'random', driverMode: 'random' });
        ci.autopilot(seed);
        const w0 = ci.world();
        const found = new Map();
        let frames = 0;
        const add = (r, at) => {
          const k = JSON.stringify([r.kind, r.a?.replace(/\d+/g, '#'), r.b?.replace(/\d+/g, '#')]);
          if (!found.has(k)) found.set(k, { ...r, at, frames: 1 });
          else found.get(k).frames++;
        };
        const key = (code, type = 'keydown') =>
          window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
        const wall = performance.now();
        await new Promise((res) => {
          const step = () => {
            const w = ci.world();
            if (!w || ci.mode() !== 'play' || w.t > secs || performance.now() - wall > 15000) return res();
            frames++;
            ci.advance(1 / 5);
            // Help list, notebook and both wheels are opened for a while in turn.
            const f = frames % 900;
            if (f === 300 || f === 360) key('Tab');
            if (f === 420 || f === 500) key('KeyJ');
            if (f === 560) key('KeyB');
            if (f === 580) key('KeyB', 'keyup');
            const at = `${id} ${w.t.toFixed(1)}s`;
            for (const r of window.__hud()) add(r, at);
            for (const r of window.__truth(w)) add(r, at);
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        });
        window.__fast(false);
        return {
          rows: [...found.values()],
          t: ci.world()?.t,
          frames,
          mode: ci.mode(),
          ended: w0.mission.ended,
        };
      },
      [id, secs, Number(arg('seed', 5))],
    )
    .catch((e) => ({ rows: [{ kind: 'crash', a: e.message, at: id }], frames: 0 }));
  rows.push(...got.rows.map((r) => ({ ...r, call: id })));
  console.error(
    id,
    't',
    got.t?.toFixed?.(0),
    'frames',
    got.frames,
    got.mode,
    'found',
    got.rows.length,
    `${((Date.now() - t0) / 1000).toFixed(0)}s`,
  );
  errors.push(...P.errors.splice(0).map((e) => `${id}: ${e}`));
  save(`hud-${tag}-${from}`, { rows, errors });
}
const t = tally(rows.map((r) => ({ ...r, a: r.a?.replace(/\d+/g, '#'), b: r.b?.replace(/\d+/g, '#') }))).sort(
  (a, b) => b.n - a.n,
);
print(t);
console.log('errors', [...new Set(errors)]);
await browser.close();
