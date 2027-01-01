/* global window, performance, localStorage */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

/**
 * Which program draws, on a machine with no graphics chip. Mesa's is about twice as fast as the one built
 * into Chrome (0.25 s a picture against 0.45, and sharper), but needs a pretend screen (Xvfb) to run on.
 * DRAW=swiftshader or DRAW=mesa picks one.
 */
let screen;
export async function drawnBy(want = process.env.DRAW) {
  const swift = {
    name: 'swiftshader',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  };
  if (want === 'swiftshader' || process.platform !== 'linux') return swift;
  const have =
    existsSync('/usr/bin/Xvfb') &&
    ['/usr/lib/x86_64-linux-gnu/dri', '/usr/lib/aarch64-linux-gnu/dri'].some((d) => existsSync(d));
  if (!have) {
    if (want === 'mesa') throw new Error('Mesa needs the packages xvfb and libgl1-mesa-dri');
    return swift;
  }
  const shaders = join(homedir(), '.cache', 'paid-leave-film');
  mkdirSync(shaders, { recursive: true });
  // One screen for everything this program opens; it goes when the program does.
  screen ??= new Promise((done, fail) => {
    const x = spawn(
      '/usr/bin/Xvfb',
      ['-displayfd', '3', '-screen', '0', '1960x1140x24', '-nolisten', 'tcp'],
      {
        stdio: ['ignore', 'ignore', 'ignore', 'pipe'],
      },
    );
    x.once('error', fail);
    x.once('exit', () => fail(new Error('Xvfb stopped')));
    x.stdio[3].once('data', (n) => {
      x.unref();
      x.stdio[3].unref();
      done(`:${String(n).trim()}`);
    });
    process.once('exit', () => x.kill());
  });
  return {
    name: 'mesa',
    headless: false,
    args: ['--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist'],
    env: {
      ...process.env,
      DISPLAY: await screen,
      // Chrome turns Mesa's memory for finished shaders off. With it the second start is 10 s quicker.
      MESA_SHADER_CACHE_DISABLE: 'false',
      MESA_SHADER_CACHE_DIR: process.env.MESA_SHADER_CACHE_DIR ?? shaders,
    },
  };
}

/**
 * The real game in a browser that stands still until it is told to go on: software drawing takes about a
 * quarter of a second a picture, so the page's own clock is held and `tick` draws one picture at a time.
 * `steady`: the clock moves only by what it is told and chance is seeded, so two runs draw the same pictures.
 */
export async function openStill(
  base = 'http://localhost:5182',
  size = { width: 1280, height: 720 },
  { steady = false, scale = 0.6, shadowMap = 1024, env = {}, query = '' } = {},
) {
  const draw = await drawnBy();
  const browser = await chromium.launch({
    // Another browser than the one Playwright brings, such as the Edge that is on every Windows PC.
    executablePath: process.env.CHROME,
    headless: draw.headless,
    args: [...draw.args, '--mute-audio'],
    env: { ...process.env, ...draw.env, ...env },
  });
  const page = await browser.newPage({ viewport: size });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.addInitScript(
    ([steady, renderScale, shadowMap]) => {
      // Shadows on, as most play it, but fewer dots than on a real graphics chip.
      const custom = { renderScale, shadows: true, shadowMap, bloom: true, sculpt: 'high' };
      localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: 'custom', custom }));
      let queue = [];
      let now = steady ? 1000 : performance.now();
      let n = 1;
      window.requestAnimationFrame = (f) => (queue.push([n, f]), n++);
      window.cancelAnimationFrame = (id) => (queue = queue.filter(([k]) => k !== id));
      window.__queued = () => queue.length;
      if (steady) {
        performance.now = () => now;
        let s = 1;
        Math.random = () => {
          s = (s + 0x6d2b79f5) | 0;
          let t = Math.imul(s ^ (s >>> 15), 1 | s);
          t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
          return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
        window.__reseed = (k) => (s = k);
      }
      window.__tick = (ms = 16.7) => {
        now = steady ? now + ms : Math.max(now + ms, performance.now());
        const go = queue;
        queue = [];
        for (const [, f] of go) f(now);
      };
    },
    [steady, scale, shadowMap],
  );
  await page.goto(`${base}/?test=1${query}`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__ci, null, { timeout: 120000, polling: 50 });
  // The game asks for its first picture a moment later. A call started before that hangs the page.
  await page.waitForFunction(() => window.__queued() > 0, null, { timeout: 120000, polling: 50 });
  const tick = async (n = 1, wait = 40) => {
    for (let i = 0; i < n; i++) {
      await page.evaluate(() => window.__tick(50));
      await page.waitForTimeout(wait);
    }
  };
  return { browser, page, errors, tick, draw: draw.name };
}
