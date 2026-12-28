/* global fetch, setTimeout, __ci */
// The players and the line between them, for check.mjs.
import { spawn } from 'node:child_process';
import { connect, createServer } from 'node:net';
import { createInterface } from 'node:readline';
import { setTimeout as sleep } from 'node:timers/promises';

export { sleep };
export async function until(what, f, ms = 30000) {
  const from = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - from > ms) throw new Error(`waited ${ms / 1000} s for: ${what}`);
    await sleep(100);
  }
}

/** A bad connection: everything takes `ms` each way, give or take `wobble`, and `cut()` breaks it without a goodbye. */
export async function badLine(port, ms, wobble) {
  const open = new Set();
  let down = false;
  const carry = (from, to) => {
    let last = 0;
    const line = [];
    from.on('data', (d) => {
      line.push(d);
      last = Math.max(last, Date.now() + ms + (Math.random() * 2 - 1) * wobble);
      // Late, but never out of order: that is what TCP does. Two timers can swap, so each takes whatever is next in line.
      setTimeout(() => {
        const next = line.shift();
        if (!to.destroyed) to.write(next);
      }, last - Date.now());
    });
    from.on('close', () => setTimeout(() => to.destroy(), ms));
    from.on('error', () => {});
  };
  const s = createServer((a) => {
    if (down) return a.destroy();
    const b = connect(port, '127.0.0.1');
    for (const x of [a, b]) {
      x.setNoDelay(true);
      open.add(x);
      x.on('close', () => open.delete(x));
    }
    carry(a, b);
    carry(b, a);
  });
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok));
  return {
    port: s.address().port,
    cut(forMs) {
      down = true;
      for (const x of open) x.destroy();
      setTimeout(() => (down = false), forMs);
    },
    close: () => (s.close(), [...open].forEach((x) => x.destroy())),
  };
}

/** Not co-op's: the bought 3D files are not in git, and some street props say this in the browser game as well. */
export const known = (l) =>
  l.includes('asset not loaded') || l.includes('THREE.Object3D.add: object not an instance');

/** A player in the engine Unity uses (Net.cs). */
export async function unityPlayer(name, dotnet, args, port) {
  const p = spawn(dotnet, args, { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
  const waiting = new Map();
  const errors = [];
  let n = 0;
  createInterface({ input: p.stdout }).on('line', (l) => {
    const cut = l.indexOf('\t');
    const id = l.slice(0, cut);
    if (!waiting.has(id))
      return void (/FELL OVER|rror/.test(l) && !known(l) && errors.push(`${name}: ${l.slice(0, 700)}`));
    waiting.get(id)(l.slice(cut + 1));
    waiting.delete(id);
  });
  let gone = false;
  p.on('exit', () => {
    gone = true;
    for (const tell of waiting.values()) tell('FELL OVER: the program is gone');
  });
  const ask = (code) =>
    new Promise((ok, no) => {
      if (gone) return no(new Error(`${name} is gone`));
      waiting.set(String(++n), (s) => (s.startsWith('FELL OVER') ? no(new Error(`${name}: ${s}`)) : ok(s)));
      p.stdin.write(`${n}\t${code.replaceAll('\n', ' ')}\n`);
    });
  const q = JSON.stringify;
  if (port) await ask(`coop.server(${q(`ws://127.0.0.1:${port}/ws`)})`);
  return {
    name,
    errors,
    ask,
    host: (pick) => ask(`coop.host(${q(name)}, ${q(JSON.stringify(pick))})`),
    join: (code) => ask(`coop.join(${q(code)}, ${q(name)})`),
    start: (pick) => ask(pick ? `coop.start(${q(JSON.stringify(pick))})` : 'coop.start()'),
    stop: () => ask('coop.stop()'),
    state: async () => JSON.parse(await ask('coop.state()')),
    // `line` for commands and questions alike, as play.press takes them.
    press: (inp) => ask(`play.press(${q(JSON.stringify(inp))})`),
    hash: () => ask('coop.hash()'),
    whole: async () => JSON.parse(await ask('coop.whole()')),
    times: () => ask('times()'),
    /** Like a crash or a power cut: nothing gets a chance to say goodbye. */
    quit: () => p.kill('SIGKILL'),
  };
}

/** The browser game's own page, served from here, in a real browser. */
export async function web(root, out) {
  const at = 5191;
  // By itself and not through npx, which Windows cannot start this way and which would have to be stopped as well.
  const vite = spawn(
    process.execPath,
    [`${root}/node_modules/vite/bin/vite.js`, '--port', String(at), '--strictPort'],
    { cwd: `${root}/packages/client`, stdio: 'ignore', windowsHide: true },
  );
  const quit = () => vite.kill();
  try {
    process.env.SCREENS_URL = `http://localhost:${at}`;
    process.env.SCREENS_OUT ??= out;
    const { launch, openPage } = await import('../../screens/lib.mjs');
    const browser = await launch();
    await until('the page', () => fetch(process.env.SCREENS_URL).then((r) => r.ok, () => false)); // prettier-ignore
    return {
      browser,
      open: (query, more) => openPage(browser, { query, ...more }),
      close: () => browser.close().finally(quit),
    };
  } catch (e) {
    quit();
    throw e;
  }
}

/** A player in a real browser, on the browser game's own page. */
export async function browserPlayer(name, open, port, root) {
  const { page, errors } = await open(`&server=ws://127.0.0.1:${port}/ws`);
  const sim = `/@fs${root}/packages/sim/src/index.ts`;
  return {
    name,
    get errors() {
      return errors.filter((l) => !known(l));
    },
    page,
    async host(pick) {
      await page.evaluate((n) => __ci.coopHost(n), name);
      this.pick = pick;
    },
    join: (code) => page.evaluate(([c, n]) => __ci.coopJoin(c, n), [code, name]),
    start: () => page.evaluate(() => __ci.coopStart()),
    state: () => page.evaluate(() => ({ ...__ci.coop(), on: __ci.mode() === 'play' })),
    press: (inp) => page.evaluate((i) => __ci.input(i), inp),
    hash: () =>
      page.evaluate(async (at) => {
        const { stateHash } = await import(at);
        const w = __ci.world();
        return w ? `${w.tick} ${stateHash(w)}` : '';
      }, sim),
    whole: () =>
      page.evaluate(async (at) => {
        const { snapshot } = await import(at);
        return JSON.parse(JSON.stringify(snapshot(__ci.world())));
      }, sim),
    quit: () => page.context().close(),
  };
}

/** Where two copies of a call differ: the paths, a few at most. */
export function differences(a, b, at = '', out = []) {
  if (at === '.state') [a, b] = [JSON.parse(a), JSON.parse(b)];
  if (out.length > 8 || a === b) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      differences(a[k], b[k], `${at}.${k}`, out);
  } else out.push(`${at}: ${JSON.stringify(a)?.slice(0, 60)} / ${JSON.stringify(b)?.slice(0, 60)}`);
  return out;
}
