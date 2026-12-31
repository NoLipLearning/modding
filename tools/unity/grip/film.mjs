/**
 * Films a cuffing with the C# hands (Assets/Scripts/Grip.cs) in the browser game, without Unity: the page asks a small
 * program running the same file, one picture at a time. Needs dotnet. The same words as `npm run film`:
 *   node tools/unity/grip/film.mjs traffic-stop --mode comply --until 'w.officer.cuffProg>0' --for 3
 * --before leaves it off. What was asked is kept beside the film (asked.txt), for `grip speed`.
 */
/* global URL */
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('../../..', import.meta.url));
const args = process.argv.slice(2);
const before = args.includes('--before');
const rest = args.filter((a) => a !== '--before');
const at = rest.indexOf('--out');
const out = at < 0 ? 'film-out' : rest[at + 1];
const port = 41000 + Math.floor(Math.random() * 900);
let js = '';
let csharp;
let desk;
if (!before) {
  const made = join(tmpdir(), 'grip');
  const dotnet = process.env.DOTNET ?? 'dotnet';
  const b = spawnSync(dotnet, ['build', '-c', 'Release', '-o', made, here], { encoding: 'utf8' });
  if (b.status) throw new Error(b.stdout + b.stderr);
  csharp = spawn(dotnet, [join(made, 'grip.dll'), 'serve', String(port)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  await new Promise((ok) => csharp.stdout.once('data', ok));
  mkdirSync(out, { recursive: true });
  const kept = join(out, 'asked.txt');
  rmSync(kept, { force: true });
  desk = createServer((q, a) => {
    let text = '';
    q.on('data', (d) => (text += d));
    q.on('end', () => {
      appendFileSync(kept, `${text}\n`);
      const on = request({ port, host: '127.0.0.1', method: 'POST' }, (r) => {
        a.writeHead(200, { 'Access-Control-Allow-Origin': '*' });
        r.pipe(a);
      });
      on.end(text);
    });
  }).listen(port + 1000);
  js = `
    w.opts.handsOn = true;
    const ask = (text) => { const x = new XMLHttpRequest(); x.open('POST', 'http://127.0.0.1:${port + 1000}/', false); x.send(text); return x.responseText; };
    globalThis.hosts = { ...globalThis.hosts, grip: {
      Clear: () => ask('clear'),
      Hold(who, t, prog, behind, from, to) { to.set(ask([who, t, prog, behind ? 1 : 0, ...from].join(' ')).split(' ').map(Number)); },
      TugClear: () => ask('g clear'),
      Yanked: (...a) => ask('g yank ' + a.join(' ')),
      Tug(t, phase, left, bar, to) { to.set(ask(['g step', t, phase, left, bar].join(' ')).split(' ').map(Number)); },
      HaulClear: () => ask('h clear'),
      Haul(who, t, held, dist, ahead, left, to) { to.set(ask(['h step', who, t, held ? 1 : 0, dist, ahead, left].join(' ')).split(' ').map(Number)); },
    }, balance: {
      Clear: () => ask('b clear'),
      Forget: (who) => ask('b forget ' + who),
      Hit: (...a) => ask('b hit ' + a.join(' ')),
      Startle: (...a) => ask('b startle ' + a.join(' ')),
      Step(who, t, from, to) { to.set(ask(['b step', who, t, ...from].join(' ')).split(' ').map(Number)); },
    } };
    const b = await import(/* @vite-ignore */ '/@fs${root}packages/unity/bridge/balance.ts');
    b.weigh(() => ci.world());
    globalThis.weighed = b.weighed;
    const g = await import(/* @vite-ignore */ '/@fs${root}packages/unity/bridge/grip.ts');
    g.hold(() => ci.world());
    globalThis.held = g.held;
    const u = await import(/* @vite-ignore */ '/@fs${root}packages/unity/bridge/tug.ts');
    u.tug(() => ci.world());
    globalThis.tugged = u.tugged;
    const x = await import(/* @vite-ignore */ '/@fs${root}packages/unity/bridge/haul.ts');
    x.haul(() => ci.world());
    globalThis.hauling = x.hauling;`;
}
const k = rest.indexOf('--js');
if (k >= 0) js += rest.splice(k, 2)[1];
const film = spawn(process.execPath, [join(root, 'tools/film/film.mjs'), ...rest, '--pages', '1', ...(js ? ['--js', js] : [])], { cwd: root, stdio: 'inherit' }); // prettier-ignore
film.once('exit', (code) => {
  csharp?.kill();
  desk?.close();
  process.exit(code ?? 1);
});
