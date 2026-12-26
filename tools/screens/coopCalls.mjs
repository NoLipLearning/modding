/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Every mission there is, with two players in two real pages on a real co-op server: does it start for both,
 * does the second player get a body that walks, do both computers stay the same, does the review come up?
 *   npx tsx tools/screens/coopCalls.mjs [--only id,id] [--part 0 --parts 2] [--gl 1 --wait 3: a picture of the second player's screen]
 * Real Calls and Spike Strip are picked in the lobby like a player would; the rest are started on the room.
 */
import { startServer } from '../../packages/server/src/server.ts';
import { loadContent } from '../../packages/server/src/content.ts';
import { arg, launch, openPage, OUT, save } from './lib.mjs';

const { catalog, real } = loadContent();
const gl = !!arg('gl');
const menuPicks = [...real.map((c) => c.id), 'spike-strip'];
const every = [
  ...catalog.incidents.filter((i) => !i.tutorial).map((i) => i.id),
  ...menuPicks,
  'patrol-shift',
  'horde',
];
const part = Number(arg('part', 0));
const parts = Number(arg('parts', 1));
const ids = arg('only') ? arg('only').split(',') : every.filter((_, i) => i % parts === part);
const server = await startServer({ port: 0, github: null });
const browser = await launch();
const page = async (name, query = '') => {
  // Pictures are of the second player's screen; the host's stays undrawn, or both crawl.
  const p = await openPage(browser, {
    noGL: !gl || !query,
    query: `&server=ws://localhost:${server.port}/ws${query}`,
  });
  if (!query) await p.page.locator('#menu .home [data-go=coop]').click();
  await p.page.fill('#coopName', name);
  return p;
};
const st = (p) =>
  p.evaluate(() => ({ mode: __ci.mode(), ...__ci.coop(), tick: __ci.world()?.tick ?? 0 })).catch(() => null);
async function until(p, what, f, ms = gl ? 90000 : 25000) {
  const t0 = Date.now();
  for (;;) {
    const s = await st(p);
    if (s && f(s)) return s;
    if (Date.now() - t0 > ms) throw new Error(`stuck: ${what}: ${JSON.stringify(s)}`);
    await p.waitForTimeout(150);
  }
}
const A = await page('Eric');
await A.page.click('#hostBtn');
const { code } = await until(A.page, 'lobby', (s) => /^[A-Z]{4}$/.test(s.code));
const B = await page('Sam', `&room=${code}`);
await B.page.click('#joinBtn');
await until(A.page, 'two in the room', (s) => s.players.length === 2);
const room = server.lobby.rooms.get(code);
let resyncs = 0;
const resync = room.resync.bind(room);
room.resync = (p) => (resyncs++, resync(p));

const results = [];
for (const id of ids) {
  const errs = [A.errors.length, B.errors.length];
  resyncs = 0;
  let drift = 0;
  let fault = null;
  let walked = 0;
  const began = Date.now();
  const took = [];
  const lap = () => took.push(((Date.now() - began) / 1000).toFixed(0));
  try {
    if (menuPicks.includes(id)) {
      await A.page.evaluate(() => __ci.toMenu());
      await A.page.evaluate(() => document.querySelector('[data-go=coop]').click());
      await A.page.selectOption('#coopCallSel', id);
      await A.page.click('#coopStart');
    } else
      room.start(
        id === 'horde'
          ? { incidentId: 'traffic-stop', horde: true, driverMode: 'comply' }
          : id === 'patrol-shift'
            ? { incidentId: 'traffic-stop', shift: {} }
            : { incidentId: id, driverMode: 'random' },
      );
    for (const p of [A.page, B.page])
      await until(p, 'starts', (s) => s.mode === 'play' && s.status === 'playing' && s.tick > 0);
    lap();
    const oi = 1;
    const at = { ...room.world.officers[oi].pos };
    const far = () => Math.hypot(room.world.officers[oi].pos.x - at.x, room.world.officers[oi].pos.z - at.z);
    await B.page.bringToFront();
    for (const move of [
      { x: 0, z: 1 },
      { x: 1, z: 0 },
      { x: -1, z: 0 },
      { x: 0, z: -1 },
    ]) {
      await B.page.evaluate((m) => __ci.input({ move: m }), move);
      const t0 = Date.now();
      while (Date.now() - t0 < (gl ? 12000 : 2500) && far() < 1) await B.page.waitForTimeout(100);
      walked = Math.max(walked, far());
      if (walked >= 1) break;
    }
    await B.page.evaluate(() => __ci.input({}));
    if (walked < 0.5) throw new Error(`the second player cannot walk (${walked.toFixed(2)} m)`);
    if (gl) {
      await B.page.waitForTimeout(Number(arg('wait', 3)) * 1000);
      await B.page.screenshot({ path: `${OUT}/coop-${id}.png` });
    }
    lap();
    // Counted here: ending the call by hand below hands out the world again, which is not a fault of the game.
    drift = resyncs;
    if (room.isPlaying && !room.shift && id !== 'horde') {
      // The server ends the call and both pages are handed its world, as after any resync.
      Object.assign(room.world.mission, { ended: true, endAt: room.world.t + 1.5 });
      for (const p of room.players) resync(p);
      for (const p of [A.page, B.page]) await until(p, 'the review', (s) => s.mode === 'review', 90000);
    } else {
      room.stop();
      for (const p of [A.page, B.page]) await until(p, 'back in the lobby', (s) => s.mode !== 'play', 40000);
    }
  } catch (e) {
    fault = e.message.split('\n')[0];
    room.stop();
    for (const p of [A, B]) await p.page.evaluate(() => __ci.toMenu()).catch(() => {});
  }
  lap();
  const errors = [...A.errors.slice(errs[0]), ...B.errors.slice(errs[1])];
  results.push({ id, fault, errors, drift, walked });
  console.log(
    `${fault || errors.length || drift ? 'FAIL' : 'ok  '} ${id} ${took.join('/')} s, walked ${walked.toFixed(1)} m, out of step ${drift}x ${fault ?? ''} ${errors.slice(0, 3).join(' | ')}`,
  );
}
save(`coop-calls-${part}`, results);
await browser.close();
await server.close();
process.exit(results.some((r) => r.fault || r.errors.length || r.drift) ? 1 : 0);
