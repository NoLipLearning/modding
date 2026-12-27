/* global document, Image */
// The co-op lobby in Unity beside the browser game's own. Both are really in a room on the untouched server; the browser
// is Chromium, and the Unity side is the engine and the painter it uses. Needs .NET 8 (DOTNET=path to dotnet); no Unity.
//   npx tsx tools/unity/menus/check.mjs [folder]     pictures go to the folder: browser, Unity, and what differs
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../../packages/server/src/server.ts';
import { known, sleep, unityPlayer, until, web } from '../net/players.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = resolve(process.argv[2] ?? mkdtempSync(join(tmpdir(), 'menus-')));
const made = mkdtempSync(join(tmpdir(), 'menus-made-'));
mkdirSync(out, { recursive: true });
for (const f of ['rules', 'net']) execFileSync(process.execPath, [`${root}/packages/unity/build/${f}.mjs`]);
execFileSync(process.execPath, [`${root}/packages/unity/build/fonts.mjs`, `${made}/fonts`, 'ttf']);
execFileSync(dotnet, ['build', `${here}/menus.csproj`, '-c', 'Release', '-o', `${made}/net`, '-v', 'q', '--nologo']); // prettier-ignore
process.env.FONTS = `${made}/fonts`;

let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${text}`);
};
const q = JSON.stringify;
const server = await startServer({ port: 0, quiet: true });
const unity = (name) =>
  unityPlayer(name, dotnet, [`${made}/net/menus.dll`, `${root}/packages/unity/generated`, `${root}/packages/client/public/models`], server.port); // prettier-ignore
const page = await web(root, out);

/** What is behind the menu: the same flat colour on both sides, since only the menu is compared. */
const BACK = [92, 104, 88];
/** The same words on both: a room's code and how long a message takes are different every time. */
const SAME =
  `for (const e of document.querySelectorAll('#lobbyCode')) if (e.textContent) e.textContent = 'KBXM';
  for (const e of document.querySelectorAll('.matePing')) {
    e.textContent = '24 ms';
    e.dataset.grade = 'good';
    // And it stays that, until the row is made anew.
    Object.defineProperty(e, 'textContent', { get: () => '24 ms', set() {}, configurable: true });
  }`
    .replaceAll('\n', ' ')
    .replace(/ \/\/.*?anew\./, '');

// A "Mute" button has no font of its own, so a browser gives it the computer's. In Unity it gets the menu's.
async function person(name, size = {}) {
  const { width = 1280, height = 720 } = size;
  const { page: p, errors } = await page.open(`&server=ws://127.0.0.1:${server.port}/ws`);
  await p.setViewportSize({ width, height });
  await p.addStyleTag({ content: `canvas, #bugHint { visibility: hidden !important } html, body { background: rgb(${BACK}) !important } * { transition: none !important; animation: none !important; caret-color: transparent !important } .mute { font-family: Barlow }` }); // prettier-ignore
  await p.evaluate(() => document.querySelector('[data-go=coop]').click());
  const box = async (sel) =>
    p.evaluate((s) => {
      const e = document.querySelector(s);
      const r = e.getBoundingClientRect();
      return e.checkVisibility() ? [r.x, r.y, r.width, r.height] : [0, 0, 0, 0];
    }, sel);
  return {
    name,
    get errors() {
      return errors.filter((l) => !known(l));
    },
    p,
    box,
    async click(sel) {
      await p.locator(sel).scrollIntoViewIfNeeded();
      const [x, y, w, h] = await box(sel);
      await p.mouse.click(x + w / 2, y + h / 2);
    },
    away: () => p.mouse.move(2, 2),
    type: (s) => p.keyboard.type(s),
    pick: (sel, v) => p.selectOption(sel, v),
    shows: (sel) => p.evaluate((s) => { const e = document.querySelector(s); return e?.checkVisibility() ? e.textContent : ''; }, sel), // prettier-ignore
    async shot(file) {
      await p.evaluate(`document.activeElement?.blur(); ${SAME}`);
      await p.screenshot({ path: file });
    },
    size: (width, height) => p.setViewportSize({ width, height }),
    scroll: (y) => p.evaluate((n) => void (document.getElementById('menu').scrollTop = n), y),
    quit: () => p.context().close(),
  };
}
async function other(name, size = {}) {
  const { width = 1280, height = 720 } = size;
  const u = await unity(name);
  await u.ask(`menus.size(${width}, ${height}); menus.open()`);
  const box = async (sel) => JSON.parse((await u.ask(`menus.where(${q(sel)})`)) || '[0,0,0,0]');
  const still = () => sleep(80);
  return {
    name,
    errors: u.errors,
    u,
    box,
    async click(sel) {
      let [x, y, w, h] = await box(sel);
      // The wheel, until it is on the screen: like a player would.
      for (let n = 0; n < 30 && (y < 0 || y + h > height); n++) {
        await u.ask(`menus.move(${width / 2}, ${height / 2}); menus.wheel(${y < 0 ? -60 : 60})`);
        await still();
        [x, y, w, h] = await box(sel);
      }
      await u.ask(`menus.move(${x + w / 2}, ${y + h / 2}); menus.button(true); menus.button(false)`);
      await still();
    },
    away: () => u.ask('menus.move(2, 2)'),
    type: (s) => u.ask(`menus.type(${q(s)})`),
    shows: (sel) => u.ask(`menus.where(${q(sel)}) !== '' && document.querySelector(${q(sel)}).box.w ? document.querySelector(${q(sel)}).textContent : ''`), // prettier-ignore
    async shot(file) {
      await u.ask(`document.activeElement.blur(); ${SAME}`);
      await still();
      await u.ask(`shot(${q(file)})`);
    },
    size: (...s) => u.ask(`menus.size(${s})`),
    scroll: (y) =>
      u.ask(
        `document.getElementById('menu').scrollTop = ${y}; document.getElementById('menu').toggleAttribute('data-moved')`,
      ),
    quit: u.quit,
  };
}

let paper;
/** The two over the same colour, dot by dot. */
async function compare(name, a, b, near = 0.6) {
  await Promise.all([a.shot(`${out}/${name}-browser.png`), b.shot(`${out}/${name}-unity.png`)]);
  paper ??= await page.browser.newPage();
  const files = ['browser', 'unity'].map((n) => readFileSync(`${out}/${name}-${n}.png`).toString('base64'));
  const { png, unity, ...r } = await paper.evaluate(
    async ([one, two, back]) => {
      const load = async (s) => {
        const i = new Image();
        i.src = `data:image/png;base64,${s}`;
        await i.decode();
        const c = document.createElement('canvas');
        [c.width, c.height] = [i.width, i.height];
        const x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = `rgb(${back})`;
        x.fillRect(0, 0, c.width, c.height);
        x.drawImage(i, 0, 0);
        return [c, x.getImageData(0, 0, c.width, c.height)];
      };
      const [[, p], [cu, u]] = [await load(one), await load(two)];
      const c = document.createElement('canvas');
      [c.width, c.height] = [p.width, p.height];
      const x = c.getContext('2d');
      const d = x.createImageData(p.width, p.height);
      const n = p.width * p.height;
      let off = 0;
      let sum = 0;
      for (let i = 0; i < n * 4; i += 4) {
        const far = Math.max(...[0, 1, 2].map((k) => Math.abs(p.data[i + k] - u.data[i + k])));
        if (far > 40) off++;
        sum += far;
        d.data.set([Math.min(255, far * 4), Math.min(255, far * 4), Math.min(255, far * 4), 255], i);
      }
      x.putImageData(d, 0, 0);
      return { off: off / n, mean: sum / n, png: c.toDataURL().split(',')[1], unity: cu.toDataURL().split(',')[1], size: [p.width === u.width, p.height === u.height] }; // prettier-ignore
    },
    [...files, BACK],
  );
  writeFileSync(`${out}/${name}-differs.png`, Buffer.from(png, 'base64'));
  writeFileSync(`${out}/${name}-unity.png`, Buffer.from(unity, 'base64'));
  // Where everything is.
  const names = ['.back', '#coopTitle', '#coopOnline', '#coopName', '#hostBtn', '#joinCode', '#joinBtn', '#lobbyPlayers', '#copyLink', '#micTestBtn', '#micWhy', '#coopCallSel', '#coopStart', '#coopShift', '#coopRoam', '#actPick', '#coopAct', '#lobbyNote', '#leaveBtn', '#coopStatus']; // prettier-ignore
  const moved = [];
  for (const s of names) {
    const [m, t] = [await a.box(s), await b.box(s)];
    if (m[2] && s !== '#coopTitle' && m.some((v, i) => Math.abs(v - t[i]) > near))
      moved.push(`${s} ${m.map((v) => v.toFixed(1))} / ${t.map((v) => v.toFixed(1))}`);
  }
  say(!moved.length, `${name}: everything is in the same place ${moved.join('; ')}`);
  // What is left are the edges of letters: a line of text ends up to half a dot further on in Chromium on Linux.
  say(r.off < 0.012, `${name}: ${(r.off * 100).toFixed(2)}% of the dots clearly differ, ${r.mean.toFixed(2)} of 255 on average`); // prettier-ignore
}

const everybody = [];
try {
  // Each hosts a room of its own, does the same in it, and a friend joins.
  const [a, b] = await Promise.all([person('Eric'), other('Eric')]);
  everybody.push(a, b);
  for (const x of [a, b]) await until(`${x.name} sees the server`, async () => (await x.shows('#coopOnline')).startsWith('Co-op server online')); // prettier-ignore
  await compare('1-form', a, b);
  for (const x of [a, b]) {
    await x.click('#coopName');
    await x.type('Eric');
    await x.click('#hostBtn');
    await until('a room', async () => await x.shows('#lobbyCode'));
    await x.away();
  }
  await sleep(300);
  const rooms = await Promise.all([a, b].map((x) => x.shows('#lobbyCode')));
  say(rooms.every((c) => server.lobby.rooms.get(c)?.players[0].name === 'Eric'), 'a name typed and a room opened, by mouse and keys, on both'); // prettier-ignore
  await compare('2-host-alone', a, b);

  const [c, d] = await Promise.all([person('Sam'), other('Sam')]);
  everybody.push(c, d);
  // Crosswise: the browser's friend joins Unity's room, and the other way round.
  for (const [x, code] of [
    [c, rooms[1]],
    [d, rooms[0]],
  ]) {
    await until('the server', async () => (await x.shows('#coopOnline')).startsWith('Co-op server online'));
    await x.click('#coopName');
    await x.type('Sam');
    await x.click('#joinCode');
    await x.type(code.toLowerCase());
    await x.click('#joinBtn');
    await until('in the room', async () => await x.shows('#lobbyCode'));
    await x.away();
  }
  await sleep(500);
  say(rooms.every((r) => server.lobby.rooms.get(r).players.length === 2), 'a code typed and the room joined: Unity in the browser’s, the browser in Unity’s'); // prettier-ignore
  await compare('3-guest', c, d);
  await compare('4-host-with-friend', a, b);
  for (const x of [a, b]) {
    await x.click('#actPick summary');
    await x.away();
  }
  for (const x of [a, b]) await x.scroll(9999);
  await sleep(200);
  await compare('5-scrolled-down', a, b);

  // A small window, a big screen (the menus are drawn larger there), and a tall narrow one.
  for (const [w, h] of [
    [1024, 600],
    [2560, 1440],
    [700, 900],
  ]) {
    for (const x of [a, b]) await x.size(w, h);
    for (const x of [a, b]) await x.scroll(0);
    await sleep(400);
    // Drawn larger, halves of a dot add up on the way down the page.
    await compare(`6-window-${w}x${h}`, a, b, w > 2000 ? 1.6 : 0.6);
  }
  for (const x of [a, b]) await x.size(1280, 720);
  await sleep(100);

  // The things a browser draws with the computer's own list: only looked at, on Unity's side.
  await b.click('#coopCallSel');
  await sleep(100);
  await b.u.ask(`shot(${q(`${out}/7-list-unity.png`)})`);
  await b.u.ask("menus.key('ArrowDown'); menus.key('ArrowDown'); menus.key('Enter')");
  const picked = await b.u.ask("document.getElementById('coopCallSel').value");
  await b.click('#copyLink');
  say((await b.u.ask('clip()')) === `https://critical-incident.onrender.com/?room=${await b.u.ask('JSON.parse(coop.state()).code')}`, `the invite link is copied: ${await b.u.ask('clip()')}`); // prettier-ignore
  await b.click('#coopStart');
  const room = server.lobby.rooms.get(rooms[1]);
  await until('the call', () => room.world);
  say(
    room.world.incident.id === picked,
    `another call picked from the list, and started for both: ${picked}`,
  );
  await until('the menu makes way', async () => (await b.u.ask('menus.on()')) === 'False');
  say((await b.u.state()).on, 'the menu makes way for the call');
  await b.u.ask('coop.stop()');
  await until('back', async () => !(await b.u.state()).on);
  await b.u.ask('menus.open()');
  await b.click('#leaveBtn');
  await until('the form again', async () => await b.shows('#hostBtn'));
  say(true, 'and out of the room again');
  const { layout, paint } = JSON.parse(await b.u.ask('menus.missing()'));
  const missing = { layout, paint };
  say(!Object.values(missing).flat().length, `nothing in the style sheet it could not do ${q(missing)}`);
  console.log(`     ${await b.u.ask('times()')}; ${await b.u.ask('painted()')}`);
  const errors = everybody.flatMap((x) => x.errors.map((e) => `${x.name}: ${e}`));
  say(!errors.length, `errors: ${errors.length} ${errors.slice(0, 3).join(' ')}`);
} catch (e) {
  say(false, e.stack);
} finally {
  for (const x of everybody) await x.quit();
  await page.close();
  await server.close?.();
}
console.log(out);
process.exit(bad ? 1 : 0);
