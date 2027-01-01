// The menus in C# on the script's play (`--native-menus`), once through without Unity and without a browser: the title screen, a call
// from its card, ten seconds of it, pause, leave, the title screen again with the career kept; then the same call to its review.
//   node tools/unity/menus/native.mjs [folder for pictures] [hud]      `hud`: the display in C# as well (`--native-hud`)
// Needs .NET 8 (DOTNET=path to dotnet). BUILT=folder: menus.dll is in there already.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep, unityPlayer, until } from '../net/players.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const out = resolve(process.argv[2] ?? 'film-out/native-menus');
const dotnet = process.env.DOTNET ?? 'dotnet';
const q = JSON.stringify;
const made = mkdtempSync(join(tmpdir(), 'native-menus-'));
let bad = 0;
const say = (ok, what) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${what}`);
};

for (const f of ['out', 'saves', 'downloads', 'listener'])
  mkdirSync(f === 'out' ? out : `${made}/${f}`, { recursive: true });
for (const f of ['rules', 'net'])
  execFileSync(process.execPath, [`${root}/packages/unity/build/${f}.mjs`], { stdio: 'inherit' });
execFileSync(process.execPath, [`${root}/packages/unity/build/fonts.mjs`, `${made}/fonts`, 'ttf']);
const built = process.env.BUILT ?? `${made}/net`;
if (!process.env.BUILT)
  execFileSync(dotnet, ['build', `${here}/menus.csproj`, '-c', 'Release', '-o', built, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore

// Somebody who has played before.
const save = {
  version: 3,
  career: { calls: 7, shifts: 2, arrests: 3, xp: 1234, days: 2, lastDay: '2026-12-01' },
  tutorials: { rideAlong: true },
};
const saveFile = `${made}/saves/ci-save-v3.txt`;
writeFileSync(saveFile, `${q(save)}\n`);
const kept = () => JSON.parse(readFileSync(saveFile, 'utf8').split('\n')[0]);

Object.assign(process.env, {
  NATIVE: process.argv[3] === 'hud' ? 'hud' : 'menus',
  FONTS: `${made}/fonts`,
  SITE: `${root}/packages/client/public`,
  DOWNLOADS: `${made}/downloads`,
  LISTENER: `${made}/listener`,
  SIDE: `${root}/packages/unity/generated/side.js`,
});
const u = await unityPlayer('Unity', dotnet, [
  `${built}/menus.dll`,
  `${root}/packages/unity/generated`,
  `${root}/packages/client/public/models`,
  'game',
  `saves=${made}/saves`,
  'at=?test=1',
]);
const seen = async (sel) => /true/i.test(await u.ask(`player.Seen(${q(sel)})`));
const shows = (sel, ms) => until(`${sel} is there`, () => seen(sel), ms);
const gone = (sel) => until(`${sel} is gone`, async () => !(await seen(sel)));
async function click(sel) {
  await shows(sel);
  const where = async () => JSON.parse(await u.ask(`player.Where(${q(sel)})`));
  let [x, y, w, h] = await where();
  for (let n = 0; n < 60 && (y < 0 || y + h > 720); n++) {
    await u.ask(`player.Move(640, 360); player.Wheel(${y < 0 ? -60 : 60})`);
    await sleep(60);
    [x, y, w, h] = await where();
  }
  await u.ask(`player.Move(${x + w / 2}, ${y + h / 2}); player.Button(0, true); player.Button(0, false)`);
  await sleep(80);
}
const key = (k) => u.ask(`player.Key(${q(k)}, true); player.Key(${q(k)}, false)`);
const world = (what) => u.ask(`((w) => ${what})(game.test.app().host.world())`);
const shot = (name) => u.ask(`shot(${q(`${out}/${name}.png`)})`);
/** What the text of a picture cost: C#'s half, the script's, and what a whole picture takes. */
async function cost(name) {
  console.log(`     ${name}: ${await u.ask('player.Cost()')}; the script takes ${(Number(await u.ask('game.cost(2000)')) * 1000).toFixed(0)} us to make one`); // prettier-ignore
  console.log(`     ${name}: ${await u.ask('times()')}`);
}
async function call() {
  await click('#pickBtn');
  await sleep(200);
  if (!(await seen('#startBtn'))) await click('section[data-screen=real] .pickTabs [data-go=calls]');
  await click('#missionList [data-mission=traffic-stop]');
  await shot('card');
  await click('#startBtn');
  await gone('#menu');
  await until('the call', async () => Number(await world('w ? w.tick : 0')) > 5);
}

try {
  await shows('#pickBtn');
  await sleep(1000);
  await shot('title');
  say(true, `the title screen is open: ${await u.ask("player.Text('#careerLine')")}`);
  await cost('title');

  await call();
  say(!(await seen('#menu')), 'a call started from its card');
  await cost('starting');
  // Walk, look and turn like a player: the keys go by way of the page to the script.
  const [x0, z0] = JSON.parse(await world('JSON.stringify([w.officer.pos.x, w.officer.pos.z])'));
  await u.ask("player.Key('KeyW', true)");
  await sleep(1500);
  await u.ask("player.Key('KeyW', false)");
  const [x1, z1] = JSON.parse(await world('JSON.stringify([w.officer.pos.x, w.officer.pos.z])'));
  say(Math.hypot(x1 - x0, z1 - z0) > 0.5, `the W key walks: ${Math.hypot(x1 - x0, z1 - z0).toFixed(1)} m`);
  await until('ten seconds', async () => Number(await world('w.t')) >= 10);
  await shot('playing');
  await cost('playing');
  await key('Escape');
  await shows('#pauseTitle');
  await sleep(200);
  const t = await world('w.t');
  await sleep(500);
  say(t === (await world('w.t')), `paused, and the call stands still at ${Number(t).toFixed(1)} s`);
  await shot('pause');
  await click('#pauseQuit');
  if (await seen('#pauseYes')) await click('#pauseYes');
  await shows('#pickBtn');
  await sleep(500);
  await shot('title-again');
  say(!(await seen('#pause')) && !(await seen('#review')), 'left, and back at the title screen');
  await u.ask('saves.flush()');
  const c = kept().career;
  say(c.calls === 7 && c.xp === 1234 && c.shifts === 2, `the save on the disk still has its career: ${q(c)}`);

  // The same call, over after five seconds, to its review.
  await call();
  await until('five seconds', async () => Number(await world('w.t')) >= 5);
  await world('void (w.mission.ended = true, w.mission.endAt = w.t)');
  await shows('#review', 60000);
  await shows('#menuBtn');
  await sleep(1000);
  await shot('review');
  await u.ask('saves.flush()');
  const d = kept();
  say(
    d.career.calls === 8 && d.history.length === 1 && d.history[0].incidentId === 'traffic-stop',
    `the finished call has its review and is in the career: ${q(d.career)}`,
  );
  await cost('review');
  await click('#watchBtn');
  await gone('#review');
  // Past the titles, until the footage itself runs and its clock with it.
  const clock = () => u.ask("player.Text('#videoUi .time')");
  await until('the footage', async () => /^0:0[1-9] \/ 0:0[1-9]/.test(await clock()), 60000);
  const at = await clock();
  await shot('video');
  await cost('video');
  await key('Escape');
  await shows('#review');
  say(true, `the incident video opens, plays (${at}) and closes to the review`);
  await click('#menuBtn');
  await shows('#pickBtn');
  say(true, 'and back to the title screen from there');
} catch (e) {
  say(false, e.message);
  await shot('stuck').catch(() => {});
}
say(
  !u.errors.length,
  `no errors${u.errors.length ? `, but:\n${[...new Set(u.errors)].slice(0, 12).join('\n')}` : ''}`,
);
u.quit();
await sleep(300);
rmSync(made, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
console.log(bad ? `${bad} BAD` : 'all good');
process.exit(bad ? 1 : 0);
