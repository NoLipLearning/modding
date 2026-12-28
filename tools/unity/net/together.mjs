/* global setTimeout, clearTimeout */
// Do all players see the same fall? Three copies of the real Unity game on this computer, on the untouched server, each
// with its own frame rate: one shoots the man in the leg, the second is put right by the server in the middle of the fall
// and has a thing moved on purpose, the third joins when it is all over. No window, no voices, nothing leaves the computer.
//   npx tsx tools/unity/net/together.mjs "path/to/Paid Leave PD Unity test.exe" [folder for what they say]
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { constants, setPriority } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../../../packages/server/src/server.ts';
import { sleep, until } from './players.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const [exe, folder = 'together'] = process.argv.slice(2);
const out = resolve(folder);
mkdirSync(out, { recursive: true });
let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${text}`);
};
const server = await startServer({ port: 0, host: '127.0.0.1', github: null });
const open = new Set();
/** `args`: as fast as it can, or a film's 60 pictures a second. */
function play(name, how, args) {
  const tale = join(out, `${name}.js`);
  const log = join(out, `${name}.txt`);
  const text = readFileSync(`${here}/../stories/together.js`, 'utf8');
  writeFileSync(tale, `globalThis.how = ${JSON.stringify({ ...how, name, port: server.port })};\n${text}`);
  writeFileSync(log, '');
  const p = spawn(exe, ['-batchmode', `--story=${tale}`, '--moving=1', ...args, '-logFile', log], {
    windowsHide: true,
  });
  open.add(p);
  setPriority(p.pid, constants.priority.PRIORITY_BELOW_NORMAL);
  const gone = new Promise((ok) => p.on('exit', () => (open.delete(p), ok())));
  const lines = () => readFileSync(log, 'utf8').split(/\r?\n/);
  return {
    gone,
    /** What it saw at every tick it drew: bodies and things, the gun first. */
    ticks: () =>
      new Map(
        lines()
          .filter((l) => l.startsWith('STORY TICK '))
          .map((l) => l.slice(11).split('|'))
          .map(([t, b, x]) => [
            t,
            { bodies: b ? b.split(' ').map(Number) : [], things: x.split(' ').map(Number) },
          ]),
      ),
    errors: () => lines().filter((l) => /Exception|FELL OVER/.test(l)),
  };
}
const far = (a, b) =>
  a.length === b.length ? a.reduce((m, v, i) => Math.max(m, Math.abs(v - b[i])), 0) : Infinity;
const cm = (v) => `${(v * 100).toFixed(2)} cm`;

const stop = setTimeout(() => {
  console.log('BAD  took too long');
  for (const p of open) p.kill();
  process.exit(1);
}, 150000);
try {
  const ann = play('ann', { shoot: true }, [`--speed=${join(out, 'speed.txt')}`]);
  const room = await until('a room', () => [...server.lobby.rooms.values()][0], 60000);
  const bob = play('bob', { code: room.code, shove: 5 }, [
    `--film=${join(out, 'bob')}`,
    '--live',
    '--only=1',
  ]);
  await until('two in the room', () => room.players.length === 2, 60000);
  const off = [];
  const was = room.resync.bind(room);
  room.resync = (p) => (off.push(`${p.name} at tick ${room.world.tick}`), was(p));
  const wrong = room.start({ incidentId: 'domestic-3b', seed: 5, driverMode: 'fight' });
  if (wrong) throw new Error(wrong);
  // The same scene as in stories/leg.js, set up once on the server, and everybody gets it from there.
  const w = room.world;
  const stage = (f) => {
    f(w.driver);
    for (const p of room.players) was(p);
  };
  w.opts.legShots = true;
  stage((d) => {
    for (const c of w.civilians) c.pos = { x: 12, y: 0, z: 7 };
    Object.assign(w.officers[0].pos, { x: 5.5, z: 2.5 });
    Object.assign(w.officers[1].pos, { x: 7, z: 5 });
    d.pos = { x: 5.3, y: 0, z: 3.5 };
    Object.assign(d, { state: 'armed', t: 1, gunOut: true, fireCd: 99 });
  });
  await sleep(2500);
  // Every tick until he is hit, as the story does it: the server is the only one who may.
  stage((d) => {
    d.pos = { x: 5.3, y: 0, z: 3.5 };
    Object.assign(d, { state: 'flee', gunOut: true, fireCd: 99, pathAt: 1e9 });
    d.dashTo = { x: -0.4, y: 0, z: 3.5 };
    d.path = [{ x: 2.6, y: 0, z: 3.5 }];
  });
  await until('the shot in the leg', () => w.driver.legDrop, 15000);
  const at = w.driver.legDrop.at;
  const soon = (s) => until(`${s} s after the shot`, () => w.t > at + s, (s + 10) * 1000);
  await soon(0.5);
  was(room.players[1]);
  await soon(4);
  const cat = play('cat', { code: room.code, late: true }, [
    `--film=${join(out, 'cat')}`,
    '--live',
    '--only=1',
  ]);
  await Promise.all([
    ann.gone,
    bob.gone,
    until('cat', () => cat.ticks().size > 0, 60000).then(() => cat.gone),
  ]);

  const [a, b, c] = [ann.ticks(), bob.ticks(), cat.ticks()];
  const both = [...a.keys()].filter((t) => b.has(t));
  const before = both.filter((t) => Number(t) < at + 9.9);
  const lying = before.filter((t) => a.get(t).bodies.length);
  say(lying.length > 90, `${lying.length} ticks of his fall and his crawl seen by both`);
  const body = Math.max(...lying.map((t) => far(a.get(t).bodies, b.get(t).bodies)));
  const things = Math.max(...before.map((t) => far(a.get(t).things, b.get(t).things)));
  say(body < 0.001, `his body is never more than ${cm(body)} from the other player's`);
  say(things < 0.001, `the gun, the table and what stood on it: ${cm(things)}`);
  const shoved = both.filter((t) => Number(t) > at + 10.3 && Number(t) < at + 11.8);
  say(
    shoved.length && far(a.get(shoved[0]).things, b.get(shoved[0]).things) > 0.3,
    'one thing is moved in one copy only, on purpose',
  );
  const end = both.at(-1);
  say(far(a.get(end).things, b.get(end).things) < 0.002, `and the first player's copy puts it right`);
  // From where everything stood when he was hit.
  const flew = Math.max(
    ...[...a.values()].flatMap(({ things: x }) =>
      x.flatMap((_, i) =>
        i >= 7 && i % 7 === 0
          ? [Math.hypot(x[i] - a.get(both[0]).things[i], x[i + 2] - a.get(both[0]).things[i + 2])]
          : [],
      ),
    ),
  );
  say(flew < 3, `nothing in the room is flung further than ${flew.toFixed(1)} m`);
  const late = c.get([...c.keys()].at(-1));
  // The gun comes from the rules for somebody who was not there.
  say(
    late && far(a.get(end).things.slice(7), late.things.slice(7)) < 0.002,
    `who joins later finds everything where it landed (${late ? cm(far(a.get(end).things.slice(7), late.things.slice(7))) : 'never came'})`,
  );
  say(!off.length, `out of step with the server: ${off.join(', ') || 'never'}`);
  const errors = [ann, bob, cat].flatMap((p) => p.errors());
  say(!errors.length, `errors: ${errors.slice(0, 3).join(' / ') || 'none'}`);
  console.log(
    `     ${a.size} of the ticks drawn by the first, ${b.size} by the second. ${readFileSync(join(out, 'speed.txt'), 'utf8').split('\n')[1]}`,
  );
} catch (e) {
  say(false, e.message);
} finally {
  clearTimeout(stop);
  for (const p of open) p.kill();
}
process.exit(bad ? 1 : 0);
