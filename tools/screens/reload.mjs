/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Reloads the page (and closes it and opens a new one) in the middle of things: a shift, a call on
 * the shift, a single call, the pause card, the review, the shift report, the ride-along, today's
 * Daily. Afterwards the menu must be up and usable, the career must be what it was, and the next
 * shift must start clean.
 *   node tools/screens/reload.mjs [--only shift,daily] [--how reload|close]
 */
import { arg, launch, openPage, OUT, save } from './lib.mjs';

const browser = await launch();
const saves = (page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const ready = (page) =>
  page.waitForFunction(() => window.__ci && !document.getElementById('boot'), null, { timeout: 60000 });
const mode = (page) => page.evaluate(() => window.__ci.mode());
const run = (page, s) =>
  page.evaluate((s) => {
    for (let i = 0; i < s; i += 5) {
      window.__ci.autopilot(3);
      window.__ci.advance(5);
    }
  }, s);
const begin = (page, o) => page.evaluate((o) => window.__ci.start({ seed: 5, ...o }), o);
/** One whole short call first, so there is a career to lose. */
async function career(page) {
  await begin(page, { mission: 'traffic-stop' });
  await finish(page);
}
async function finish(page) {
  await page.evaluate(() => {
    const w = window.__ci.world();
    const s = window.__ci.shift();
    if (s) s.ended = true;
    else Object.assign(w.mission, { ended: true, endAt: w.t });
    window.__ci.advance(6);
  });
  await page.waitForFunction(() => window.__ci.mode() !== 'play', null, { timeout: 30000 });
}
const at = {
  call: async (p) => (await begin(p, { mission: 'bar-fight' }), await run(p, 20)),
  shift: async (p) => (await begin(p, { shift: true }), await run(p, 30)),
  shiftcall: async (p) => (await begin(p, { shift: true }), await run(p, 120)),
  daily: async (p) => (await begin(p, { daily: true }), await run(p, 30)),
  ridealong: async (p) => (await p.evaluate(() => window.__ci.rideAlong()), await run(p, 10)),
  paused: async (p) => {
    await begin(p, { shift: true });
    await run(p, 20);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#pause:not([hidden])');
  },
  review: async (p) => (await begin(p, { mission: 'shoplifter' }), await run(p, 10), await finish(p)),
  report: async (p) => (await begin(p, { shift: true }), await run(p, 60), await finish(p)),
};
const out = [];
for (const how of arg('how') ? [arg('how')] : ['reload', 'close'])
  for (const [name, go] of Object.entries(at)) {
    if (arg('only') && !arg('only').split(',').includes(name)) continue;
    const faults = [];
    const { ctx, page, errors } = await openPage(browser, {});
    let p = page;
    try {
      await career(page);
      await go(page);
      const was = await mode(page);
      const before = await saves(page);
      if (how === 'reload') await page.reload();
      else {
        p = await ctx.newPage();
        p.on('pageerror', (e) => errors.push(e.message));
        await page.close({ runBeforeUnload: false });
        await p.goto(page.url());
      }
      await ready(p);
      const after = await saves(p);
      for (const k of new Set([...Object.keys(before), ...Object.keys(after)]))
        if (before[k] !== after[k])
          faults.push(`${k}: ${String(before[k]).slice(0, 200)} -> ${String(after[k]).slice(0, 200)}`);
      if ((await mode(p)) !== 'menu') faults.push(`came back in ${await mode(p)}`);
      if (await p.locator('#pause').isVisible()) faults.push('pause card left up');
      const screen = await p.evaluate(() => window.__ci.menuScreen());
      await p.screenshot({ path: `${OUT}/reload-${how}-${name}.png` });
      await begin(p, { shift: true });
      await run(p, 10);
      if ((await mode(p)) !== 'play') faults.push('the next shift did not start');
      const t = await p.evaluate(() => window.__ci.shift()?.t);
      if (!(t < 15)) faults.push(`the next shift starts at ${t} s`);
      out.push({ how, name, was, screen, faults, errors });
    } catch (e) {
      out.push({ how, name, faults: [e.message.slice(0, 300)], errors });
    }
    const r = out.at(-1);
    console.log(
      r.faults.length || errors.length ? 'FAIL' : 'ok  ',
      how,
      name,
      `(${r.was} -> ${r.screen})`,
      r.faults.join(' | '),
      errors.slice(0, 3).join(' | '),
    );
    await ctx.close();
  }
save('reload', out);
await browser.close();
process.exit(out.some((r) => r.faults.length || r.errors.length) ? 1 : 0);
