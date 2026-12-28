/* global document, Image, innerHeight, setTimeout */
// A player in Chromium on the browser game's own page and one in Unity's engine and painter, told to do the same, and how
// far their pictures differ. For check.mjs. Needs .NET 8 (DOTNET=path to dotnet); no Unity.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ffmpeg, films } from '../../../packages/unity/build/films.mjs';
import { listener } from '../../../packages/unity/build/listen.mjs';
import { known, sleep, unityPlayer, web } from '../net/players.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const q = JSON.stringify;
// It comes with tsx, and npm does not always put it where everybody finds it.
const { buildSync } = createRequire(createRequire(`${root}/x.js`).resolve('tsx/package.json'))('esbuild');

/**
 * What is behind the menu: the same flat colour on both sides, since only the menu is compared.
 */
const BACK = [92, 104, 88];
const LOOK = `canvas#screen { visibility: hidden !important }
  html, body { background: rgb(${BACK}) !important }
  * { transition: none !important; animation-duration: 0s !important; animation-delay: 0s !important; animation-iteration-count: 1 !important; caret-color: transparent !important; scrollbar-width: none !important }`;
/**
 * The same words on both: a room's code and how long a message takes are different every time, and the tick before "Done" is
 * in none of the game's fonts, so each computer draws its own.
 */
const SAME =
  `for (const e of document.querySelectorAll('#lobbyCode')) if (e.textContent) e.textContent = 'KBXM';
  for (const e of document.querySelectorAll('.objectives .pts')) e.textContent = e.textContent.replace('✓ ', '');
  for (const e of document.querySelectorAll('.matePing')) {
    e.textContent = '24 ms';
    e.dataset.grade = 'good';
    // And it stays that, until the row is made anew.
    Object.defineProperty(e, 'textContent', { get: () => '24 ms', set() {}, configurable: true });
  }`
    .replaceAll('\n', ' ')
    .replace(/ \/\/.*?anew\./, '');
/** The moment at which every film stands still, in seconds. */
const MOMENT = 2;
/** Every element that is seen, by its way down the page, and where it is. Runs on both. */
const SEEN = `(() => {
  const out = {};
  const skip = ['screen', 'boot'];
  const walk = (e, way) => {
    if (skip.includes(e.id) || ['SCRIPT', 'STYLE', 'OPTION', 'OPTGROUP', 'SVG'].includes(e.tagName.toUpperCase()) || (e.className?.includes && e.className.includes('newsStamp'))) return;
    const r = e.getBoundingClientRect();
    if (r.width && r.height) out[way] = [r.x, r.y, r.width, r.height];
    const n = {};
    const shut = e.tagName === 'DETAILS' && !e.hasAttribute('open');
    for (const c of [...e.children]) {
      if (shut && c.tagName !== 'SUMMARY') continue;
      const is = c.tagName.toLowerCase() + (c.id ? '#' + c.id : c.tagName !== 'VIDEO' && c.className?.split ? '.' + c.className.split(' ')[0] : '');
      n[is] = (n[is] ?? 0) + 1;
      walk(c, way + ' ' + is + (n[is] > 1 ? ':' + n[is] : ''));
    }
  };
  walk(document.body, '');
  return JSON.stringify(out);
})()`.replaceAll('\n', ' ');

/** The sines and the like that Unity's side works with, for a browser that has to end up the same to the last digit. */
const SUMS = buildSync({ entryPoints: [`${root}/packages/unity/bridge/sums.ts`], bundle: true, write: false, format: 'iife' }).outputFiles[0].text; // prettier-ignore
/** Builds everything, and opens Chromium. `out`: the folder for the pictures. */
export async function sides(out, say) {
  const dotnet = process.env.DOTNET ?? 'dotnet';
  const made = mkdtempSync(join(tmpdir(), 'menus-made-'));
  for (const f of ['rules', 'net'])
    execFileSync(process.execPath, [`${root}/packages/unity/build/${f}.mjs`], { stdio: 'inherit' });
  execFileSync(process.execPath, [`${root}/packages/unity/build/fonts.mjs`, `${made}/fonts`, 'ttf']);
  execFileSync(dotnet, ['build', `${here}/menus.csproj`, '-c', 'Release', '-o', `${made}/net`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
  await listener(process.env.LISTENER ?? `${made}/listener`);
  process.env.LISTENER ??= `${made}/listener`;
  // Unity's side shows its films by a picture out of each of the files that Unity plays.
  await films(process.env.FILMS_MADE ?? `${made}/films`);
  const rolls = process.env.FILMS_MADE ?? `${made}/films`;
  mkdirSync(`${made}/frames`);
  for (const f of readdirSync(rolls, { recursive: true }).filter((f) => f.endsWith('.webm')))
    execFileSync(ffmpeg(), ['-v', 'error', '-ss', String(MOMENT - 0.01), '-i', `${rolls}/${f}`, '-frames:v', '1', `${made}/frames/${basename(f, '.webm')}.png`]); // prettier-ignore
  Object.assign(process.env, { FILMS: `${made}/frames`, FONTS: `${made}/fonts`, SITE: `${root}/packages/client/public`, DOWNLOADS: `${made}/downloads`, ...(process.env.NO_SIDE ? {} : { SIDE: `${root}/packages/unity/generated/side.js` }) }); // prettier-ignore
  const page = await web(root, out);

  /** `port`: of a co-op server. `stored`: what is in `localStorage` already. */
  async function browser(name, { width = 1280, height = 720, port, stored, film, sums } = {}) {
    const query = (port ? `&server=ws://127.0.0.1:${port}/ws` : '') + (film ? '&film' : '');
    const { page: p, errors } = await page.open(query, { storage: stored, first: sums ? SUMS : undefined });
    await p.setViewportSize({ width, height });
    // A "Mute" button has no font of its own, so a browser gives it the computer's. In Unity it gets the menu's.
    await p.addStyleTag({
      content: `${LOOK} .mute, #bugHint, #micTestSet, #micDeleteBtn, .newsStamp { font-family: Barlow }`,
    });
    // The few things that Unity's settings leave out or say differently (packages/unity/build/said.mjs).
    await p.evaluate(() => {
      const [one, two] = document.querySelector('#micListenerSel').options;
      one.textContent = 'this computer (private, works without internet)';
      two.remove();
      document.querySelector('#micTestBtn:not(.btn2)').id = 'micTestSet';
      const kept = document.querySelector('#saveMsg');
      kept.textContent = kept.textContent.replace('in this browser', 'on this computer');
      document.querySelector('#voiceCommandsLbl').parentElement.style.display = 'none';
    });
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
      ask: (code) => p.evaluate(code),
      async click(sel) {
        await p.locator(sel).first().scrollIntoViewIfNeeded();
        const [x, y, w, h] = await box(sel);
        await p.mouse.click(x + w / 2, y + h / 2);
      },
      away: () => p.mouse.move(2, 2),
      type: (s) => p.keyboard.type(s),
      key: (k) => p.keyboard.press(k),
      shows: (sel) => p.evaluate((s) => { const e = document.querySelector(s); return e?.checkVisibility() ? e.textContent : ''; }, sel), // prettier-ignore
      seen: async () => JSON.parse(await p.evaluate(SEEN)),
      async shot(file) {
        await p.evaluate(`document.activeElement?.blur(); ${SAME}`);
        await p.evaluate(async (at) => {
          const all = [...document.querySelectorAll('video')].filter((v) => {
            const r = v.getBoundingClientRect();
            return v.src && r.height && r.bottom > 0 && r.y < innerHeight && (v.loop || v.matches('.on'));
          });
          for (const v of all) {
            for (let n = 0; n < 100 && !v.matches('.on'); n++) await new Promise((ok) => setTimeout(ok, 50));
            v.pause();
            await new Promise(
              (ok) => (v.addEventListener('seeked', ok, { once: true }), (v.currentTime = at)),
            );
          }
        }, MOMENT + 0.01);
        await p.screenshot({ path: file });
      },
      size: (width, height) => p.setViewportSize({ width, height }),
      scroll: (y, sel = '#menu') => p.evaluate(([n, s]) => void (document.querySelector(s).scrollTop = n), [y, sel]), // prettier-ignore
      quit: () => p.context().close(),
    };
  }
  async function unity(name, { width = 1280, height = 720, port, stored, saves, film } = {}) {
    saves ??= mkdtempSync(join(tmpdir(), 'menus-saves-'));
    for (const [k, v] of Object.entries(stored ?? {}))
      writeFileSync(`${saves}/${encodeURIComponent(k)}.txt`, `${typeof v === 'string' ? v : q(v)}\n`);
    const args = [`${made}/net/menus.dll`, `${root}/packages/unity/generated`, `${root}/packages/client/public/models`, 'game', `saves=${saves}`]; // prettier-ignore
    args.push(`at=?test=1${port ? `&server=ws://127.0.0.1:${port}/ws` : ''}${film ? '&film' : ''}`);
    const u = await unityPlayer(name, dotnet, args);
    let high = height;
    let wide = width;
    await u.ask(`game.size(${width}, ${height})`);
    const box = async (sel) => JSON.parse((await u.ask(`game.where(${q(sel)})`)) || '[0,0,0,0]');
    const still = () => sleep(80);
    return {
      name,
      errors: u.errors,
      saves,
      ask: u.ask,
      box,
      async click(sel) {
        let [x, y, w, h] = await box(sel);
        // The wheel, until it is on the screen: like a player would.
        for (let n = 0; n < 60 && (y < 0 || y + h > high); n++) {
          await u.ask(`game.move(${wide / 2}, ${high / 2}); game.wheel(${y < 0 ? -60 : 60})`);
          await still();
          [x, y, w, h] = await box(sel);
        }
        await u.ask(`game.move(${x + w / 2}, ${y + h / 2}); game.button(0, true); game.button(0, false)`);
        await still();
      },
      away: () => u.ask('game.move(2, 2)'),
      type: (s) => u.ask(`game.type(${q(s)})`),
      key: (k) => u.ask(`game.key(${q(k)}, true); game.key(${q(k)}, false)`),
      shows: (sel) => u.ask(`document.querySelector(${q(sel)})?.offsetWidth ? document.querySelector(${q(sel)}).textContent.replace(/\\s+/g, ' ').trim() : ''`), // prettier-ignore
      seen: async () => JSON.parse(await u.ask(SEEN)),
      async shot(file) {
        await u.ask(`document.activeElement.blur(); ${SAME}`);
        await still();
        await u.ask(`shot(${q(file)})`);
      },
      size: (w, h) => (([wide, high] = [w, h]), u.ask(`game.size(${w}, ${h})`)),
      scroll: (y, sel = '#menu') => u.ask(`document.querySelector(${q(sel)}).scrollTop = ${y}; document.querySelector(${q(sel)}).toggleAttribute('data-moved')`), // prettier-ignore
      quit: u.quit,
    };
  }

  let paper;
  /** The two over the same colour, dot by dot, and whether everything is in the same place. */
  async function compare(name, a, b, { near = 0.6, most = 0.012 } = {}) {
    await Promise.all([a.shot(`${out}/${name}-browser.png`), b.shot(`${out}/${name}-unity.png`)]);
    paper ??= await page.browser.newPage();
    const files = ['browser', 'unity'].map((n) => readFileSync(`${out}/${name}-${n}.png`).toString('base64'));
    const { png, unity, ...r } = await paper.evaluate(differ, [...files, BACK]);
    writeFileSync(`${out}/${name}-differs.png`, Buffer.from(png, 'base64'));
    writeFileSync(`${out}/${name}-unity.png`, Buffer.from(unity, 'base64'));
    const [m, t] = [await a.seen(), await b.seen()];
    const moved = [];
    for (const way of new Set([...Object.keys(m), ...Object.keys(t)])) {
      const far = m[way] && t[way] ? Math.max(...m[way].map((v, i) => Math.abs(v - t[way][i]))) : Infinity;
      if (far > near) moved.push(`${way}: ${[m[way], t[way]].map((r) => r?.map((v) => v.toFixed(1)).join(' ') ?? 'not there').join(' / ')}`); // prettier-ignore
    }
    say(!moved.length, `${name}: ${Object.keys(m).length} things are in the same place${moved.length ? `, but ${moved.length}:\n       ${moved.slice(0, 12).join('\n       ')}` : ''}`); // prettier-ignore
    // What is left are the edges of letters: a line of text ends up to half a dot further on in Chromium on Linux.
    say(r.off < most, `${name}: ${(r.off * 100).toFixed(2)}% of the dots clearly differ, ${r.mean.toFixed(2)} of 255 on average`); // prettier-ignore
  }
  return {
    browser,
    unity,
    compare,
    out,
    downloads: `${made}/downloads`,
    // Windows holds on to the files of a program until it is really gone.
    close: () => (rmSync(made, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }), page.close()), // prettier-ignore
  };
}

/** Runs in a browser page of its own: two pictures and the colour behind them. */
async function differ([one, two, back]) {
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
  return {
    off: off / n,
    mean: sum / n,
    png: c.toDataURL().split(',')[1],
    unity: cu.toDataURL().split(',')[1],
  };
}
