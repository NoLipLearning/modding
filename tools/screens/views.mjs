/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * The cards around a call: plays each call to its end with the new-player bot, then reads the review
 * card, the incident video's controls, the pause card (and its questions) and the shift report at
 * several window sizes. Also checks the review against the sim, and counts what each call leaves
 * behind (page parts, listeners, timers, graphics memory) - calls run one after another in one page.
 *   node tools/screens/views.mjs [--calls a,b] [--shots 1] [--again 5]
 */
import { arg, check, launch, openPage, OUT, print, save, tally } from './lib.mjs';

const SIZES = [
  ['1280x720', 1280, 720],
  ['1920x1080', 1920, 1080],
  ['1024x700', 1024, 700],
  ['1280z150', 853, 480],
  ['3440x1440', 3440, 1440],
];
const calls = arg(
  'calls',
  'traffic-stop,case-do-not-disturb,robbery-in-progress,case-hoa-standoff,real-raccoon-flood',
).split(',');
const shots = arg('shots');
const browser = await launch();
const { page, errors } = await openPage(browser, { width: 1280, height: 720 });
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
await page.evaluate(() => {
  const live = (window.__timers = new Set());
  const si = window.setInterval,
    ci = window.clearInterval;
  window.setInterval = (...a) => {
    const id = si(...a);
    live.add(id);
    return id;
  };
  window.clearInterval = (id) => {
    live.delete(id);
    ci(id);
  };
  const n = (window.__audio = { on: 0, off: 0 });
  const c = AudioNode.prototype.connect,
    d = AudioNode.prototype.disconnect;
  AudioNode.prototype.connect = function (...a) {
    n.on++;
    return c.apply(this, a);
  };
  AudioNode.prototype.disconnect = function (...a) {
    n.off++;
    return d.apply(this, a);
  };
});
const rows = [];
const counts = [];
const sleep = (ms) => page.waitForTimeout(ms);
const mode = () => page.evaluate(() => window.__ci.mode());
async function look(where, sel) {
  for (const [size, w, h] of SIZES) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(250);
    for (const r of await check(page, sel)) rows.push({ ...r, at: `${where}@${size}` });
    if (shots) await page.screenshot({ path: `${OUT}/view-${where}-${size}.png` });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  save('views', { rows: tally(rows), counts });
}
async function count(where) {
  await cdp.send('HeapProfiler.collectGarbage');
  const m = Object.fromEntries(
    (await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]),
  );
  const p = await page.evaluate(() => ({
    dom: document.querySelectorAll('*').length,
    timers: window.__timers.size,
    audio: window.__audio.on - window.__audio.off,
    ...window.__ci.stats().memory,
  }));
  const c = {
    where,
    ...p,
    nodes: m.Nodes,
    listeners: m.JSEventListeners,
    heapMB: Math.round(m.JSHeapUsedSize / 1e6),
  };
  counts.push(c);
  console.log(JSON.stringify(c));
}
/** Plays the call under way until it is over; `t` seconds at most, then ends it. */
async function playOut(seed, t = 150) {
  for (let i = 0; i < t / 5 && (await mode()) === 'play'; i++)
    await page.evaluate((seed) => {
      window.__ci.autopilot(seed);
      window.__ci.advance(5);
    }, seed);
  if ((await mode()) === 'play')
    await page.evaluate(() => {
      const w = window.__ci.world();
      if (w.shift) w.shift.t = w.shift.length - 1;
      else {
        w.mission.ended = true;
        w.mission.endAt = w.t;
      }
      window.__ci.advance(6);
    });
  await page.waitForFunction(() => window.__ci.mode() !== 'play', null, { timeout: 20000 });
}
await count('menu');
for (const [i, id] of calls.entries()) {
  await page.evaluate(
    (id) => window.__ci.start({ mission: id, seed: 5, twists: 'random', driverMode: 'random' }),
    id,
  );
  await sleep(300);
  if (i === 0) {
    await page.keyboard.press('Escape');
    await look('pause', '#pause');
    await page.locator('#pauseQuit').click();
    await look('pause-quit', '#pause');
    await page.keyboard.press('Escape');
    await sleep(200);
    if (await page.locator('#pause').isVisible()) await page.keyboard.press('Escape');
  }
  await playOut(5);
  await look(`review-${id}`, '#review');
  // The card against the sim.
  const lies = await page.evaluate(() => {
    const w = window.__ci.world();
    const text = document.getElementById('review').innerText;
    const out = [];
    const shots = w.events.filter((e) => e.type === 'shot' && e.by === 'officer').length;
    if (shots > 0 && /no force used/i.test(text)) out.push(`no force used, but ${shots} shots fired`);
    if (/undefined|NaN|\[object/.test(text)) out.push('raw text on the card');
    return { text: text.slice(0, 1500), shots, t: w.t, out };
  });
  for (const o of lies.out) rows.push({ kind: 'lie-review', a: o, at: id });
  save(`review-${id}`, lies);
  if (i < 2) {
    await page.locator('#review button', { hasText: /watch/i }).first().click();
    await page.waitForFunction(() => window.__ci.mode() === 'video');
    await sleep(800);
    await look(`video-${id}`, '#videoUi');
    await page.keyboard.press('Escape');
    await page
      .waitForFunction(() => window.__ci.mode() !== 'video', null, { timeout: 5000 })
      .catch(() => rows.push({ kind: 'stuck', a: 'Escape does not leave the video', at: id }));
  }
  await count(id);
}
// The soak: the same call again and again must not leave more behind each time.
for (let i = 0; i < Number(arg('again', 5)); i++) {
  await page.evaluate(() => window.__ci.start({ mission: 'traffic-stop', seed: 5, driverMode: 'comply' }));
  await sleep(200);
  await playOut(5, 40);
  await count(`again-${i + 1}`);
}
await page.evaluate(() => window.__ci.start({ shift: { length: 200 }, seed: 5 }));
await sleep(300);
await playOut(5, 200);
if (await page.locator('#code4Toast').isVisible())
  rows.push({ kind: 'covered', a: 'shift report title', by: '#code4Toast', at: 'shift-report' });
await look('shift-report', '#review');
await count('shift');
print(tally(rows));
console.log('errors', [...new Set(errors)]);
await browser.close();
