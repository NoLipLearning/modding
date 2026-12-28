/* global document, window */
// The incident video of the Unity version against the browser game's: a call is played in the engine Unity uses, its
// recording is watched there and in a real browser, picture by picture at the same pace, and every picture must have the
// same camera, lens and words, and the same sounds must start. Needs .NET 8 (DOTNET=path to dotnet), Node and ffmpeg.
//   node tools/unity/play/video.mjs                          the scripted traffic stop and a few calls with every key hit
//   node tools/unity/play/video.mjs <call> [seconds]         one call, played for so many seconds
// OUT=folder keeps the pictures: ours painted over grey, the browser's, and both with the buttons.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import vm from 'node:vm';
import { content } from '../../../packages/unity/build/swap.mjs';
import { FONTS, writeFonts } from '../../../packages/unity/build/fonts.mjs';
import { writeLists } from '../../../packages/unity/build/sound.mjs';
import { sources } from './sources.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const need = createRequire(`${root}/x.js`);
const { chromium } = need('playwright');
const { build } = createRequire(need.resolve('tsx/package.json'))('esbuild');
const pub = `${root}/packages/client/public`;
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = process.env.OUT ? resolve(process.env.OUT) : mkdtempSync(join(tmpdir(), 'video-'));
mkdirSync(out, { recursive: true });
const run = (file, args) => execFileSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28 });

writeFonts(`${out}/fonts`, 'ttf');
const ogg = process.env.OGG ? resolve(process.env.OGG) : `${out}/ogg`;
sources(ogg);
writeLists(ogg, () => true);
run('node', [`${root}/packages/unity/build/rules.mjs`]);
run(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo']);
await build({
  entryPoints: [`${here}/videoPage.ts`],
  bundle: true,
  logLevel: 'error',
  logOverride: { 'empty-import-meta': 'silent' },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '""' },
  format: 'iife',
  external: ['*.woff', '*.woff2', '*.png', '*.jpg', '*.webp', '*.svg'],
  alias: Object.fromEntries(
    ['director', 'shared', 'sim'].map((n) => [`@ci/${n}`, `${root}/packages/${n}/src/index.ts`]),
  ),
  nodePaths: [`${root}/node_modules`],
  outfile: `${out}/page.js`,
  plugins: [content],
});

const DT = 1 / 60;
const [one, seconds = '45'] = process.argv.slice(2);
// What the viewer does, by picture: jumps, other cameras, keys.
const jobs = one
  ? [{ call: one, seconds, blur: false, doing: [] }]
  : [
      { call: '', seconds: '60', blur: false, doing: [] },
      { call: 'traffic-stop', seconds: '45', blur: true, doing: [{ at: 900, view: 'dash' }, { at: 1500, key: 'ArrowRight' }] }, // prettier-ignore
      { call: 'gas-station-armed', seconds: '45', blur: false, doing: [{ at: 600, key: 'Space' }, { at: 660, key: 'Space' }, { at: 1200, seek: 12 }] }, // prettier-ignore
      { call: 'bank-heist', seconds: '60', blur: false, doing: [] },
      { call: 'grill-incident', seconds: '45', blur: false, doing: [{ at: 1000, key: 'ArrowLeft' }] },
    ];
const N = Number(process.env.PICTURES ?? 6000);

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const html = readFileSync(`${root}/packages/client/index.html`, 'utf8');
const letters = FONTS.map(
  (f) => `@font-face{font-family:'${f.name}';font-weight:${f.weight};src:url(/fonts/${f.file}.ttf)}`,
).join('');
const bar = /<[^>]*id="videoUi"[^>]*>/.exec(html)[0];
const page_html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/page.css"><style>${letters}</style><canvas id="screen" width="1280" height="720"></canvas>${bar}</div>`;

let bad = 0;
for (const [k, job] of jobs.entries()) {
  const name = job.call || 'script';
  const to = `${out}/${name}${k}`;
  mkdirSync(to, { recursive: true });
  writeFileSync(`${to}/job.json`, JSON.stringify({ ...job, dt: DT, n: N, every: 300 }));
  const how = job.call ? ['keys', job.seconds, `${to}/keys.json`, job.call] : ['script', '1'];
  console.log(
    run(dotnet, [`${out}/bin/play.dll`, `${root}/packages/unity/generated`, `${pub}/models`, ...how, 'video', to, 'hud', `${out}/fonts`, `${to}/hud`, '1', '0', 'sound', ogg, pub, `${root}/packages/unity/build/hrtf.wav`, '']), // prettier-ignore
  );
  const ours = JSON.parse(readFileSync(`${to}/ours.json`, 'utf8'));
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('pageerror', (e) => console.log('browser:', e.stack));
  await page.route('**/*', (route) => {
    const path = decodeURIComponent(new URL(route.request().url()).pathname);
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: page_html });
    const file = [`${out}${path}`, `${pub}${path}`].find((f) => existsSync(f) && extname(f));
    return file ? route.fulfill({ path: file }) : route.fulfill({ status: 404, body: '' });
  });
  await page.goto('http://localhost/');
  await page.addScriptTag({ url: '/page.js' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(async (all) => { for (const f of all) await document.fonts.load(f); }, FONTS.map((f) => `${f.weight} 20px "${f.name}"`)); // prettier-ignore
  await page.exposeFunction('shoot', (i) => page.screenshot({ path: `${to}/browser${i}.png` }));
  const theirs = await page.evaluate((j) => window.film(j), {
    rec: JSON.parse(readFileSync(`${to}/recording.json`, 'utf8')),
    doing: job.doing,
    dt: DT,
    n: N,
    blur: job.blur,
    every: 300,
  });
  await page.close();
  writeFileSync(`${to}/theirs.json`, JSON.stringify(theirs));
  bad += check(name, ours, theirs);
}
await browser.close();

/** Camera, lens and words picture by picture; sounds as a list, each with when it started. */
function check(name, ours, theirs) {
  const n = Math.min(ours.length, theirs.length);
  const wrong = { camera: 0, lens: 0, words: 0 };
  let first = '';
  for (let i = 0; i < n; i++) {
    const [a, b] = [ours[i], theirs[i]];
    const off = Math.max(...a.cam.map((v, j) => Math.abs(v - b.cam[j])), Math.abs(a.t - b.t));
    const say = (what, x, y) => {
      wrong[what]++;
      first ||= `\n  picture ${i} (${a.t.toFixed(2)} s, ${a.phase}), ${what}: ours ${x}, browser ${y}`;
    };
    if (off > 1e-6 || a.shot !== b.shot || a.phase !== b.phase) say('camera', `${a.phase} ${a.shot} ${a.cam}`, `${b.phase} ${b.shot} ${b.cam}`); // prettier-ignore
    if (a.post !== b.post) say('lens', a.post, b.post);
    if (a.words.join('\n') !== b.words.join('\n')) say('words', a.words.join(' / '), b.words.join(' / ')); // prettier-ignore
  }
  const list = (all) => all.flatMap((p, i) => p.sounds.map((s) => ({ s, at: i * DT })));
  const [mine, real] = [list(ours), list(theirs)];
  const left = [...real];
  const extra = [];
  let late = 0;
  for (const m of mine) {
    const i = left.findIndex((r) => r.s === m.s && Math.abs(r.at - m.at) < 1);
    if (i < 0) extra.push(m);
    else late = Math.max(late, Math.abs(left.splice(i, 1)[0].at - m.at));
  }
  // Ears ring once at a time by the sound card's clock, and this Chromium does not play in step with it. Shell cases roll by dice.
  const ring = (x) => /^event (ring|tool:casing)/.test(x.s);
  const rings = [...extra, ...left].filter(ring).length;
  const [more, less] = [extra, left].map((x) => x.filter((y) => !ring(y)));
  const some = (x) => x.slice(0, 6).map((s) => `${s.at.toFixed(1)} s ${s.s}`).join('; '); // prettier-ignore
  console.log(
    `${name}: ${ours.length} pictures (browser ${theirs.length}); different: camera ${wrong.camera}, lens ${wrong.lens}, words ${wrong.words}${first}\n  sounds: ${mine.length} (browser ${real.length}), the same within ${late.toFixed(2)} s${rings ? `; ringing ears and shell cases at other moments: ${rings}` : ''}` +
      (more.length ? `\n  only ours ${more.length}: ${some(more)}` : '') +
      (less.length ? `\n  only in the browser ${less.length}: ${some(less)}` : ''),
  );
  return ours.length !== theirs.length || first || more.length || less.length ? 1 : 0;
}

/** The buttons are painted here and a web page's in the browser, so they get their own check: does each do its thing? */
function press() {
  const box = vm.createContext({});
  vm.runInContext(readFileSync(`${root}/packages/unity/generated/play.js`, 'utf8'), box);
  const { play, video } = box;
  let now = 0;
  const go = (n) => {
    for (let i = 0; i < n; i++) play.frame((now += DT), DT);
  };
  const info = () => JSON.parse(video.info());
  const click = (id) => {
    const b = info().buttons.find((x) => x.id === id);
    if (!b) throw new Error(`no button ${id}`);
    video.mouse(b.x, b.y, false);
    video.mouse(b.x, b.y, true);
    video.mouse(b.x, b.y, false);
    go(2);
  };
  const same = (what, is, want) =>
    is === want || (bad += console.log(`buttons: ${what} is ${is}, not ${want}`) ?? 1);
  play.load();
  play.start('traffic-stop', 7);
  go(40 * 60);
  same('watch', video.watch(), true);
  go(10);
  for (let i = 0; i < 3 && info().phase !== 'play'; i++) click('next');
  same('phase', info().phase, 'play');
  click('play');
  same('paused', info().paused, true);
  const { x, y } = info().buttons.find((b) => b.id === 'scrub');
  video.mouse(x, y, false);
  video.mouse(x, y, true);
  video.mouse(x + 1, y, true);
  video.mouse(x + 1, y, false);
  go(1);
  same('the middle of the bar', Math.abs(info().t / info().duration - 0.5) < 0.01, true);
  click('camera');
  click('cam:dash');
  same('camera', info().angle, 'dash');
  same('list closed', info().buttons.some((b) => b.id === 'cam:dash'), false); // prettier-ignore
  click('back');
  click('play');
  same('paused', info().paused, false);
  same('back', info().t < info().duration / 2 - 4, true);
  video.seek(info().duration - 0.05);
  go(1200);
  same('phase', info().phase, 'outro');
  click('again');
  same('phase', info().phase, 'intro');
  click('exit');
  same('on', video.on(), false);
  same('best', video.best(), true);
  go(60 * 60);
  same('best moments over', video.on(), false);
  play.start('traffic-stop', 7);
  go(60);
  same('a call after a video', play.hash() !== '' && !video.on(), true);
  console.log('buttons: pressed');
}
press();
process.exit(bad ? 1 : 0);
