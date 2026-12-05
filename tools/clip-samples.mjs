/* global window, localStorage, fetch, setTimeout */
/**
 * Makes sample clips from different calls and times how long each takes (plans V1 and V9).
 * Plays each call with a simple bot in the browser (walk up, talk, shoot back if he draws, cuff
 * or help him, clear), then presses Share clip and saves the file. Needs a built game:
 *   npm run build -w @ci/client
 *   node tools/clip-samples.mjs [outDir] [--quality low|medium|high] [--calls a,b,c]
 * Prints one line per clip: the call, seconds of video, seconds to make it, and the size.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : dflt;
};
const outDir = args[0] && !args[0].startsWith('--') ? args[0] : 'clip-samples';
const quality = opt('quality', 'medium');
const calls = opt(
  'calls',
  'traffic-stop,gas-station-armed,bar-fight,domestic-3b,shoplifter,park-streaker',
).split(',');
const port = Number(opt('port', '4191'));
const seed = Number(opt('seed', '7'));
mkdirSync(outDir, { recursive: true });

const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort'], {
  cwd: 'packages/client',
  stdio: 'ignore',
});
const stop = () => server.kill();
process.on('exit', stop);

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(`http://localhost:${port}`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('preview server did not start');
}

/** One call played by the bot, in the page. */
function playCall([mission, s]) {
  const ci = window.__ci;
  ci.start({ mission, seed: s, driverMode: 'random' });
  const w = ci.world();
  w.officer.hp = 100000;
  const talk = ['hands', 'license', 'calm', 'out', 'stop', 'ground', 'cuff'];
  let said = 0;
  for (let step = 0; step < 600 && !w.mission.ended; step++) {
    const d = w.driver;
    const dx = d.pos.x - w.officer.pos.x;
    const dz = d.pos.z - w.officer.pos.z;
    const dist = Math.hypot(dx, dz);
    const yaw = Math.atan2(-dx, -dz);
    const pitch = Math.atan2(1.25 - 1.38, Math.max(0.5, dist));
    const armed = d.state === 'armed';
    const inp = { yaw, pitch, move: { x: 0, z: dist > 3 && !armed ? 1 : 0 }, aim: armed };
    if (armed && step % 4 === 0) inp.fire = true;
    else if (d.state === 'down' && dist < 2.5) inp.aid = true;
    else if (step % 15 === 7) inp.command = talk[said++ % talk.length];
    if (step > 420 || (d.state === 'down' && step % 10 === 0)) inp.clear = true;
    ci.input(inp);
    ci.advance(0.2);
  }
  ci.input({});
  if (!w.mission.ended) {
    w.mission.ended = true;
    w.mission.endAt = w.t;
  }
  ci.advance(0.5);
  return { duration: w.t, mode: ci.mode() };
}

await waitForServer();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true });
const rows = [];
for (const call of calls) {
  try {
    await makeOne(call);
  } catch (e) {
    console.log(`${call.padEnd(20)} FAILED: ${String(e).split('\n')[0]}`);
    rows.push({ call, error: String(e).split('\n')[0] });
  }
}
async function makeOne(call) {
  const page = await ctx.newPage();
  await page.addInitScript(
    ([q]) => {
      localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: q }));
      if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
    },
    [quality],
  );
  await page.goto(`http://localhost:${port}/?test=1`);
  await page.waitForFunction(() => window.__ci !== undefined);
  const run = await page.evaluate(playCall, [call, seed]);
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 400_000 });
  const t0 = Date.now();
  const dl = page.waitForEvent('download', { timeout: 600_000 });
  await page.getByRole('button', { name: /Share clip/ }).click();
  const file = await dl;
  const made = (Date.now() - t0) / 1000;
  const name = `${call}-${file.suggestedFilename().replace(/^critical-incident-[^.]*?-?(vertical|clip)/, '$1')}`;
  const path = join(outDir, name);
  await file.saveAs(path);
  const text = await page.locator('#clipDone').innerText();
  const secs = Number(/\((\d+) s/.exec(text)?.[1] ?? 0);
  const mb = Number(/([\d.]+) MB/.exec(text)?.[1] ?? 0);
  rows.push({
    call,
    callSeconds: Math.round(run.duration),
    clipSeconds: secs,
    makeSeconds: made,
    mb,
    file: name,
  });
  console.log(`${call.padEnd(20)} clip ${secs}s  made in ${made.toFixed(1)}s  ${mb} MB  (${quality})`);
  await page.close();
}
writeFileSync(join(outDir, `timings-${quality}.json`), JSON.stringify(rows, null, 2));
await browser.close();
stop();
process.exit(0);
