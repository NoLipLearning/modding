/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Two (or three) players in two real pages on a real co-op server, doing what friends do by accident:
 * wrong code, same name, reload, a dropped line, a tab in the background, the host leaving, the
 * server restarting. The server runs inside this script, so a check can end a call or look at the
 * room itself. After every step both pages must be on a screen they can go on from.
 *   npx tsx tools/screens/coop.mjs [--only join,drop] [--shots 1] [--gl 1: real 3D pictures, slow]
 */
import { startServer } from '../../packages/server/src/server.ts';
import { arg, check, launch, openPage, OUT, print, save, tally } from './lib.mjs';

const shots = arg('shots');
const SIZES = [
  [1024, 700],
  [1280, 720],
  [1920, 1080],
];
let server = await startServer({ port: 0, github: null });
const port = server.port;
const browser = await launch();
const rows = [];
const results = [];
let open = [];

/** Every socket of the page, so a check can pull the plug. */
const socks = () => {
  const W = window.WebSocket;
  window.__socks = [];
  window.WebSocket = class extends W {
    constructor(...a) {
      super(...a);
      if (/\/ws$/.test(String(a[0]))) window.__socks.push(this);
    }
  };
};
async function player(name, query = '') {
  const p = await openPage(browser, {
    noGL: !arg('gl'),
    query: `&server=ws://localhost:${port}/ws${query}`,
  });
  await p.page.addInitScript(socks);
  await p.page.reload();
  await p.page.waitForFunction(() => window.__ci && !document.getElementById('boot'), null, {
    timeout: 60000,
  });
  open.push({ name, ...p });
  if (!query) await p.page.locator('#menu .home [data-go=coop]').click();
  await p.page.fill('#coopName', name);
  return p.page;
}
const st = (p) =>
  p.evaluate(() => {
    const vis = (id) => !!document.getElementById(id)?.checkVisibility();
    const text = (id) =>
      vis(id) ? document.getElementById(id).textContent.trim().replace(/\s+/g, ' ') : null;
    return {
      mode: window.__ci.mode(),
      ...window.__ci.coop(),
      menu: window.__ci.menuScreen(),
      tick: window.__ci.world()?.tick ?? 0,
      lobby: vis('lobby'),
      form: vis('coopForm'),
      pause: vis('pause'),
      note: text('coopStatus'),
      lobbyNote: text('lobbyNote'),
      hud: text('coopHud'),
      start: text('coopStart'),
      list: [...document.querySelectorAll('#lobbyPlayers li')].map((l) =>
        l.textContent.trim().replace(/\s+/g, ' '),
      ),
    };
  });
/** Waits until the page's state fits; fails with the state it was stuck in. */
async function until(p, what, f, ms = 25000) {
  const t0 = Date.now();
  let s;
  for (;;) {
    s = await st(p).catch(() => null);
    if (s && f(s)) return s;
    if (Date.now() - t0 > ms) throw new Error(`stuck: ${what}: ${JSON.stringify(s)}`);
    await p.waitForTimeout(150);
  }
}
const must = (ok, what) => {
  if (!ok) throw new Error(what);
};
async function look(p, name) {
  for (const [w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(200);
    for (const r of await check(p, 'body')) rows.push({ ...r, at: `${name}@${w}x${h}` });
    if (shots) await p.screenshot({ path: `${OUT}/coop-${name}-${w}x${h}.png` });
  }
}
async function room(nameA = 'Eric', nameB = 'Sam') {
  const a = await player(nameA);
  await a.click('#hostBtn');
  const { code } = await until(a, 'host sees the lobby', (s) => s.lobby && /^[A-Z]{4}$/.test(s.code));
  const b = await player(nameB, `&room=${code}`);
  await b.click('#joinBtn');
  await until(b, 'guest sees the lobby', (s) => s.lobby);
  await until(a, 'host sees both', (s) => s.players.length === 2);
  return { a, b, code };
}
const playing = (s) => s.mode === 'play' && s.status === 'playing' && s.tick > 0;
async function call(a, others, button = '#coopStart') {
  await a.click(button);
  for (const p of [a, ...others]) await until(p, 'the call starts', playing);
}
const theRoom = (code) => server.lobby.rooms.get(code);
/** The call is over half a second from now, on the server and on every page still in it. */
const endCall = async (code) => {
  const w = theRoom(code).world;
  const at = w.t + 1.5;
  for (const o of open)
    if (!o.page.isClosed())
      await o.page.evaluate((at) => {
        const w = window.__ci.world();
        if (w) Object.assign(w.mission, { ended: true, endAt: at });
      }, at);
  Object.assign(w.mission, { ended: true, endAt: at });
};
const moves = async (p, what) => {
  const { tick } = await st(p);
  await until(p, `${what}: the call goes on`, (s) => s.mode === 'play' && s.tick > tick + 20);
};
const cut = (p) => p.evaluate(() => window.__socks.at(-1).close());

const all = {
  async code() {
    const a = await player('Eric');
    if (shots) await look(a, 'form');
    await a.fill('#joinCode', 'zzzz');
    await a.click('#joinBtn');
    const s = await until(a, 'told that the code is wrong', (s) => /no room/i.test(s.note ?? ''));
    must(s.form, 'the form went away on a wrong code');
    await look(a, 'wrong-code');
    await a.fill('#joinCode', 'zz');
    await a.click('#joinBtn');
    await until(a, 'told that the code is too short', (s) => /4-letter/i.test(s.note ?? ''));
    // The same page can still host, and a friend joins with small letters.
    await a.click('#hostBtn');
    const { code } = await until(a, 'hosts after a wrong code', (s) => s.lobby);
    must(
      !/no room|4-letter|Opening/i.test((await st(a)).note ?? ''),
      `old message left: ${(await st(a)).note}`,
    );
    const b = await player('Sam');
    await b.fill('#joinCode', code.toLowerCase());
    await b.press('#joinCode', 'Enter');
    await until(b, 'joins with small letters', (s) => s.lobby && s.players.length === 2);
    must(!/Joining/.test((await st(b)).note ?? ''), `old message left: ${(await st(b)).note}`);
  },
  async lobby() {
    const { a, b, code } = await room('Eric', 'Eric');
    const s = await st(b);
    must(new Set(s.players).size === 2, `two players share a name: ${s.players}`);
    await look(a, 'lobby-host');
    await look(b, 'lobby-guest');
    // Reload in the lobby: back in with the link, and nobody doubled.
    await b.reload();
    await until(a, 'the reloaded guest is gone', (s) => s.players.length === 1);
    await b.waitForFunction(() => window.__ci && !document.getElementById('boot'));
    must((await b.inputValue('#joinCode')) === code, 'the code is gone after a reload');
    await b.click('#joinBtn');
    await until(a, 'back after a reload', (s) => s.players.length === 2);
    // Leave with the button, then join again.
    await b.click('#leaveBtn');
    await until(b, 'left the room', (s) => s.form && !s.lobby);
    await until(a, 'host sees the guest leave', (s) => s.players.length === 1);
    await b.click('#joinBtn');
    await until(b, 'joins again', (s) => s.lobby);
    // The host leaves: the guest is the host now.
    await a.click('#leaveBtn');
    await until(b, 'the guest can start', (s) => s.host && s.start);
    await call(b, []);
  },
  async busy() {
    // The host starts while the guest is somewhere else in the menus, or typing a bug report.
    const { a, b } = await room();
    await b.evaluate(() => document.querySelector('#bugHint button, #bugHint')?.click());
    await until(b, 'bug report open', (s) => s.pause);
    await b.fill('#bugText', 'the door is ');
    await call(a, [b]);
    await b.waitForTimeout(500);
    if (shots) await b.screenshot({ path: `${OUT}/coop-busy.png` });
    const v = await b.evaluate(() => ({
      text: document.getElementById('bugText').value,
      paused: !document.getElementById('pause').hidden,
    }));
    console.log('   busy', JSON.stringify(v));
    await b.keyboard.press('Escape');
    await b.keyboard.press('Escape');
    await moves(b, 'after the bug report');
  },
  async paused() {
    // The guest has the pause card up when the host ends the call.
    const { a, b } = await room();
    await call(a, [b]);
    await look(b, 'play-guest');
    await b.keyboard.press('Escape');
    await until(b, 'guest pause card', (s) => s.pause);
    await look(b, 'pause-guest');
    await moves(a, 'host while the guest is paused');
    await a.keyboard.press('Escape');
    await a.click('#pauseQuit');
    if (shots) await look(a, 'pause-quit-host');
    await a.click('#pauseYes');
    for (const p of [a, b])
      await until(p, 'back in the lobby', (s) => s.mode === 'menu' && s.lobby && !s.pause);
    await look(b, 'lobby-ended-guest');
    // Again at once.
    await call(a, [b]);
    await moves(b, 'second call');
  },
  async stepout() {
    // A guest quits a call holding W, and the call ends without them.
    const { a, b, code } = await room();
    await call(a, [b]);
    await b.keyboard.down('KeyW');
    await moves(b, 'walking');
    await b.keyboard.press('Escape');
    await b.click('#pauseQuit');
    await b.click('#pauseYes');
    await b.keyboard.up('KeyW');
    await until(b, 'guest in the lobby', (s) => s.mode === 'menu' && s.lobby);
    await look(b, 'lobby-stepped-out');
    const at = () => ({ ...theRoom(code).world.officers[1].pos });
    await b.waitForTimeout(600);
    const p0 = at();
    await b.waitForTimeout(1000);
    const p1 = at();
    must(
      Math.hypot(p0.x - p1.x, p0.z - p1.z) < 0.05,
      'the officer walks on by himself after his player quit',
    );
    // Back in to the same officer, and out once more.
    await b.click('#coopBack');
    await until(b, 'back in from the lobby', (s) => playing(s) && s.me === 1);
    await moves(b, 'after stepping back in');
    must(theRoom(code).world.officers.length === 2, 'a second officer after stepping back in');
    await b.keyboard.press('Escape');
    await b.click('#pauseQuit');
    await b.click('#pauseYes');
    await until(b, 'in the lobby again', (s) => s.mode === 'menu' && s.lobby);
    await endCall(code);
    await until(a, 'host review', (s) => s.mode === 'review');
    const s = await until(
      b,
      'guest lobby after the end',
      (s) => s.lobby && !/under way/.test(s.lobbyNote ?? ''),
    );
    must(await b.locator('#coopBack').isHidden(), 'still offers a call that is over');
    must(!/under way/.test(s.lobbyNote ?? ''), 'still says a call is under way');
    await a.locator('#menuBtn').click();
    await until(a, 'host lobby', (s) => s.lobby);
    await call(a, [b]);
  },
  async reload() {
    const { a, b, code } = await room();
    await call(a, [b]);
    await b.reload();
    await b.waitForFunction(() => window.__ci && !document.getElementById('boot'));
    await moves(a, 'host after the guest reloads');
    await b.click('#joinBtn');
    await until(b, 'back in the same officer', (s) => playing(s) && s.me === 1);
    must(theRoom(code).world.officers.length === 2, 'a second officer for the same player');
    // The host reloads: the guest carries on as the host.
    await a.reload();
    await moves(b, 'guest after the host reloads');
    must((await st(b)).host, 'nobody is host');
    must(theRoom(code).world.officers.length === 2, 'officers doubled');
  },
  async drop() {
    // The line drops for a moment, in a call: back to the same officer by itself.
    const { a, b, code } = await room();
    await call(a, [b]);
    await cut(b);
    const s = await until(b, 'told that the line dropped', (s) => /lost|back in/i.test(s.hud ?? ''));
    console.log('   drop hud:', s.hud);
    must(!/can.t go on/.test(s.hud), 'says the call is over while it is getting back in');
    if (shots) await look(b, 'dropped');
    await until(b, 'back in the call', (s) => playing(s) && s.me === 1);
    await moves(b, 'after the drop');
    // It drops, and the call ends before it is back.
    await cut(b);
    await until(a, 'host sees the guest gone', (s) => s.players.length === 1);
    await endCall(code);
    await until(a, 'host review', (s) => s.mode === 'review');
    await until(
      b,
      'not left on a frozen call that is over',
      (s) => s.mode !== 'play' && (s.lobby || s.mode === 'review'),
      20000,
    );
  },
  async restart() {
    // The server restarts (it does on every update): the room is gone for good.
    const { a, b } = await room();
    await call(a, [b]);
    await server.close();
    await until(b, 'told that the line dropped', (s) => /lost|back in/i.test(s.hud ?? ''));
    server = await startServer({ port, github: null });
    for (const p of [a, b]) {
      const s = await until(
        p,
        'not left on a frozen call in a room that is gone',
        (s) => s.mode === 'menu' && s.form && /gone/.test(s.note ?? ''),
        40000,
      );
      console.log('   restart:', s.mode, s.hud, s.note);
    }
    await b.waitForTimeout(1500);
    await look(b, 'room-gone');
    const s = await st(b);
    must(s.mode === 'menu' && /gone/i.test(s.note ?? ''), `left on ${s.mode} with: ${s.hud ?? s.note}`);
  },
  async lobbydrop() {
    const { b, code } = await room();
    await cut(b);
    await until(b, 'told in the lobby', (s) => /lost/i.test(s.note ?? ''));
    await until(
      b,
      'back in the room by itself',
      (s) => s.lobby && /back in the room/i.test(s.note ?? ''),
      20000,
    );
    must(theRoom(code).players.length === 2, 'not in the same room');
  },
  async bothdrop() {
    // Everybody loses the line at once: the room and the call are still there.
    const { a, b, code } = await room();
    await call(a, [b]);
    await Promise.all([cut(a), cut(b)]);
    for (const p of [a, b]) await until(p, 'back in the call after both dropped', playing, 20000);
    for (const p of [a, b]) await moves(p, 'after both dropped');
    must(theRoom(code).world.officers.length === 2, 'officers doubled');
  },
  async review() {
    const { a, b, code } = await room();
    await call(a, [b]);
    await endCall(code);
    for (const p of [a, b]) await until(p, 'review', (s) => s.mode === 'review');
    await look(a, 'review-host');
    await look(b, 'review-guest');
    // The guest reloads in the review, then the host runs it again.
    await b.reload();
    await b.waitForFunction(() => window.__ci && !document.getElementById('boot'));
    await b.click('#joinBtn');
    await until(b, 'lobby after a reload in the review', (s) => s.lobby);
    await a.locator('#review button', { hasText: /again/i }).first().click();
    for (const p of [a, b]) await until(p, 'again', playing);
    await endCall(code);
    for (const p of [a, b]) await until(p, 'review 2', (s) => s.mode === 'review');
    // The host closes the page in the review: the guest runs the next one.
    await a.close();
    await until(b, 'guest is host', (s) => s.host);
    await b.locator('#review button', { hasText: /again/i }).first().click();
    await until(b, 'runs it alone', playing);
  },
  async background() {
    // A tab in the background gets no frames at all: 8 s of that, then back.
    const { a, b } = await room();
    await call(a, [b]);
    await b.evaluate(() => {
      const raf = window.requestAnimationFrame.bind(window);
      const held = [];
      window.requestAnimationFrame = (f) => (window.__hide ? held.push(f) : raf(f));
      window.__hide = true;
      window.__show = () => {
        window.__hide = false;
        held.splice(0).forEach((f) => raf(f));
      };
    });
    await a.waitForTimeout(8000);
    await moves(a, 'host while the guest is away');
    await b.evaluate(() => window.__show());
    await moves(b, 'back from the background');
    const [x, y] = [await st(a), await st(b)];
    must(Math.abs(x.tick - y.tick) < 60, `behind after the background: ${x.tick} / ${y.tick}`);
    // The call ends while the tab is away.
    await b.evaluate(() => (window.__hide = true));
    await endCall(x.code);
    await until(a, 'host review', (s) => s.mode === 'review');
    await b.waitForTimeout(1500);
    await b.evaluate(() => window.__show());
    await until(b, 'the review waits for the guest', (s) => s.mode === 'review');
  },
  async shift() {
    const { a, b, code } = await room();
    await call(a, [b], '#coopShift');
    await moves(b, 'shift');
    await b.reload();
    await b.waitForFunction(() => window.__ci && !document.getElementById('boot'));
    await b.click('#joinBtn');
    await until(b, 'back on the shift', (s) => playing(s) && s.me === 1);
    const s = theRoom(code).shift;
    s.t = s.length - 0.5;
    for (const p of [a, b]) await until(p, 'shift report', (s) => s.mode !== 'play', 40000);
    await look(a, 'shift-report-host');
    await look(b, 'shift-report-guest');
  },
};
const names = arg('only') ? arg('only').split(',') : Object.keys(all);
for (const n of names) {
  open = [];
  const t0 = Date.now();
  let fault = null;
  try {
    await all[n]();
  } catch (e) {
    fault = e.message.split('\n').slice(0, 3).join(' ');
    for (const o of open)
      if (!o.page.isClosed())
        await o.page.screenshot({ path: `${OUT}/coop-FAIL-${n}-${o.name}.png` }).catch(() => {});
  }
  const errors = open.flatMap((o) => o.errors.map((e) => `${o.name}: ${e}`));
  results.push({ name: n, fault, errors });
  console.log(
    `${fault || errors.length ? 'FAIL' : 'ok  '} ${n} ${Math.round((Date.now() - t0) / 1000)}s ${fault ?? ''} ${errors.slice(0, 4).join(' | ')}`,
  );
  for (const o of open) await o.ctx.close().catch(() => {});
}
const t = tally(rows);
save('coop', { results, looks: t });
print(t);
await browser.close();
await server.close();
process.exit(results.some((r) => r.fault || r.errors.length) ? 1 : 0);
