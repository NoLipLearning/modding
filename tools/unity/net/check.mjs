/* global __ci, localStorage */
// Co-op with a player in the engine Unity uses, on the untouched server. Needs .NET 8 (DOTNET=path to dotnet); no Unity.
//   npx tsx tools/unity/net/check.mjs                 with a real browser as the other player, a bad line, and a cut one
//   npx tsx tools/unity/net/check.mjs every [id,id]   every mission there is; RECORD=folder keeps them for `again`,
//                                                     BAD_LINE=1 plays them over a slow, uneven line; SECONDS=120 plays each for longer
//   npx tsx tools/unity/net/check.mjs saves           a save goes from the browser to Unity and back; a crash in a co-op call
//   npx tsx tools/unity/net/check.mjs again folder    the same calls on this computer (a Mac, Windows): does it count the same?
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';
import { NET_VERSION, snapshot, stateHash } from '../../../packages/sim/src/index.ts';
import { loadContent } from '../../../packages/server/src/content.ts';
import { startServer } from '../../../packages/server/src/server.ts';
import { badLine, browserPlayer, differences, sleep, unityPlayer, until, web } from './players.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const made = `${root}/packages/unity/generated`;
const models = `${root}/packages/client/public/models`;
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = mkdtempSync(join(tmpdir(), 'net-'));
const [mode = 'browser', what] = process.argv.slice(2);
execFileSync(process.execPath, [`${root}/packages/unity/build/rules.mjs`]);
execFileSync(process.execPath, [`${root}/packages/unity/build/net.mjs`]);
execFileSync(dotnet, ['build', `${here}/net.csproj`, '-c', 'Release', '-o', out, '-v', 'q', '--nologo'], {
  encoding: 'utf8',
});

let bad = 0;
const say = (ok, text) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'BAD '} ${text}`);
};
const dice = Math.random;
/** How long every call is played, in seconds: a last digit that is off needs a while to grow. */
const LONG = Number(process.env.SECONDS ?? 7);
/** Somebody who walks, turns, draws, shoots and grabs things, a bit of everything. */
const presses = (yaw) => ({
  yaw,
  pitch: dice() * 0.2 - 0.1,
  move: { x: Math.round(dice() * 2 - 1), z: dice() < 0.7 ? 1 : -1 },
  sprint: dice() < 0.3,
  interact: dice() < 0.2,
  fire: dice() < 0.15,
  ...(dice() < 0.4 ? { weapon: Math.floor(dice() * 4) } : {}),
});
async function play(press, seconds) {
  let yaw = 3;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(150 + dice() * 400))
    await press(presses((yaw += dice() - 0.5)));
  await press({ yaw });
}
/** Notes every time somebody's copy went out of step and had to be put right by the server. */
function watch(room, off) {
  const was = room.resync.bind(room);
  room.resync = (p) => (off.push(`${p.name} at tick ${room.world.tick}`), was(p));
}
/** After the host ended it everybody has played the same ticks. */
async function caughtUp(room, players) {
  const { world } = room;
  room.stop();
  for (const p of players)
    await until(`${p.name} heard the end`, async () => (await p.hash()).startsWith(`${world.tick} `), 15000);
  return { hash: `${world.tick} ${stateHash(world)}`, whole: JSON.parse(JSON.stringify(snapshot(world))) };
}
const unity = (name, port, ...more) =>
  unityPlayer(name, dotnet, [`${out}/net.dll`, made, models, ...more], port);

async function withBrowser(server) {
  let page;
  let sam;
  let line;
  try {
    page = await web(root, out);
    line = await badLine(server.port, 60, 40);
    let eric;
    [eric, sam] = await Promise.all([
      browserPlayer('Eric (browser)', page.open, server.port, root),
      unity('Sam (Unity)', line.port, 'draw'),
    ]);
    const off = [];
    await eric.host();
    const code = await until('a room', async () => (await eric.state()).code);
    const room = server.lobby.rooms.get(code);
    watch(room, off);
    await sam.join(code);
    await until('two in the room', () => room.players.length === 2);
    room.start({ incidentId: 'traffic-stop', driverMode: 'random' });
    await until('the call on both screens', async () => (await eric.state()).on && (await sam.state()).on);
    const at = { ...room.world.officers[1].pos };
    await Promise.all([play(eric.press, 10), play(sam.press, 10)]);
    const { pos } = room.world.officers[1];
    say(Math.hypot(pos.x - at.x, pos.z - at.z) > 0.5, 'the Unity player walks, on the server too');

    line.cut(4000);
    await until('Sam noticed', async () => (await sam.state()).rejoining);
    say(
      (await sam.state()).text.startsWith('Connection lost.'),
      'the line is cut, and the Unity player is told',
    );
    const people = room.world.officers.length;
    await play(eric.press, 3);
    await until('Sam is back', async () => (await sam.state()).status === 'playing');
    const mine = room.players.find((p) => p.name.startsWith('Sam'))?.oi;
    say(
      mine === 1 && (await sam.state()).me === 1,
      `back by itself, in the same officer (${people} officers on the call before)`,
    );
    await Promise.all([play(eric.press, 8), play(sam.press, 8)]);
    const s = await sam.state();
    console.log(
      `     Sam: ping ${s.ping} ms (60 ms each way, give or take 40), "${s.verdict}" ${await sam.times()}`,
    );

    const want = await caughtUp(room, [eric, sam]);
    for (const p of [eric, sam])
      say((await p.hash()) === want.hash, `${p.name} ends at ${await p.hash()}, the server at ${want.hash}`);
    const rest = differences(want.whole, await sam.whole());
    say(!rest.length, `the Unity player's whole copy is the server's, to the last digit ${rest.join(', ')}`);
    const far = differences(want.whole, await eric.whole());
    console.log(
      `     (the browser's: ${far.length ? `off in the last digits, such as ${far[0]}` : 'the same'})`,
    );
    say(!off.some((x) => x.startsWith('Sam')), `out of step: ${off.join(', ') || 'never'}`);

    // The other way round: Unity opens the room, a browser walks in.
    await eric.page.evaluate(() => __ci.toMenu());
    await sam.ask('coop.leave()');
    await sam.host({ incidentId: 'bar-fight' });
    const other = await until('a room of Sam', async () => (await sam.state()).code);
    await eric.join(other);
    const room2 = server.lobby.rooms.get(other);
    const off2 = [];
    watch(room2, off2);
    await until('two in the other room', () => room2.players.length === 2);
    await sam.start();
    await until(
      'the second call on both screens',
      async () => (await eric.state()).on && (await sam.state()).on,
    );
    await Promise.all([play(eric.press, 6), play(sam.press, 6)]);
    const want2 = await caughtUp(room2, [eric, sam]);
    for (const p of [sam, eric])
      say(
        (await p.hash()) === want2.hash,
        `Unity is the host: ${p.name} ends at ${await p.hash()}, the server at ${want2.hash}`,
      );
    await until('Sam is back in the lobby', async () => !(await sam.state()).on);
    say(
      !off2.some((x) => x.startsWith('Sam')),
      `out of step: ${off2.join(', ') || 'never'}; "${(await sam.state()).text}"`,
    );
    const errors = [...eric.errors, ...sam.errors];
    say(!errors.length, `${errors.length} errors ${errors.slice(0, 4).join('\n')}`);
  } finally {
    sam?.quit();
    line?.close();
    await page?.close();
  }
}

/** The other player here is only a line that sends presses: the server's own copy is what counts. */
async function every(server) {
  const { catalog, real } = loadContent();
  const all = [...catalog.incidents.filter((i) => !i.tutorial), ...real].map((i) => i.id);
  const picks = [
    ...all.map((id) => [id, { incidentId: id, driverMode: 'random' }]),
    ['patrol-shift', { incidentId: 'traffic-stop', shift: {} }],
    ['spike-strip', { incidentId: 'traffic-stop', shift: { pursuitRun: true } }],
    ['horde', { incidentId: 'traffic-stop', horde: true, driverMode: 'comply' }],
  ];
  if (what) picks.splice(0, Infinity, ...what.split(',').map((w) => picks.find(([id]) => id === w)));
  const keep = process.env.RECORD && resolve(process.env.RECORD);
  if (keep) mkdirSync(keep, { recursive: true });
  const total = picks.length;
  const { toWire, emptyInput } = await import('../../../packages/sim/src/index.ts');
  const lane = async (n) => {
    const host = new WebSocket(`ws://127.0.0.1:${server.port}/ws`);
    await new Promise((ok) => host.on('open', ok));
    host.send(
      JSON.stringify({
        t: 'host',
        v: NET_VERSION,
        name: `Host ${n}`,
        mission: { incidentId: 'traffic-stop' },
      }),
    );
    const room = await until('a room', () =>
      [...server.lobby.rooms.values()].find((r) => r.host?.name === `Host ${n}`),
    );
    const port = process.env.BAD_LINE ? (await badLine(server.port, 60, 40)).port : server.port;
    const sam = await unity(`Unity ${n}`, port, process.env.BAD_LINE ? 'draw' : 'slow');
    await sam.join(room.code);
    await until('two in the room', () => room.players.length === 2);
    const off = [];
    watch(room, off);
    const line = room.players[1];
    const send = line.send;
    for (let pick; (pick = picks.shift());) {
      const [id, mission] = pick;
      off.length = sam.errors.length = 0;
      const sent = [];
      line.send = (m) => (sent.push(JSON.stringify(m)), send(m));
      try {
        const err = room.start(mission);
        if (err) throw new Error(err);
        await until('the call', async () => (await sam.state()).on);
        const press = async (inp) => {
          const { world } = room;
          if (world)
            host.send(JSON.stringify({ t: 'input', input: toWire({ ...emptyInput(world, 0), ...inp }) }));
        };
        await Promise.all([play(press, LONG), play(sam.press, LONG)]);
        // A long one may be over by itself, and then everybody is at the review.
        const over = !room.playing;
        const want = await caughtUp(room, [sam]);
        const whole = await sam.ask('coop.whole()');
        const rest = differences(want.whole, JSON.parse(whole));
        const hash = await sam.hash();
        say(
          hash === want.hash && !rest.length && !off.length && !sam.errors.length,
          `${id}: ${hash}, server ${want.hash}, out of step ${off.length} times ${rest.join(', ')} ${sam.errors.join('\n')}`,
        );
        if (keep) writeFileSync(`${keep}/${id}.json`, JSON.stringify({ id, hash, whole, sent }));
        if (!over) await until('the lobby', async () => !(await sam.state()).on);
      } catch (e) {
        say(false, `${id}: ${e.message}`);
        room.stop();
        await sleep(1000);
      }
      line.send = send;
    }
    sam.quit();
    host.close();
  };
  await Promise.all(Array.from({ length: Math.min(total, 6) }, (_, n) => lane(n)));
  console.log(`${total - bad} of ${total} missions the same as the server, to the last digit`);
}

/** What a player has: a career, choices, and odd letters in their name. */
async function saves(server) {
  const files = join(out, 'saves');
  let page;
  let sam;
  const start = (name) => unity(name, server.port, `saves=${files}`);
  try {
    [page, sam] = await Promise.all([web(root, out), start('Sam')]);
    const { page: tab } = await page.open('');
    const theirs = await tab.evaluate(async () => {
      const { exportSave, loadSave, writeSave, withTutorial } = await import('/src/saves.ts');
      const { loadSettings, saveSettings } = await import('/src/settings.ts');
      saveSettings({ ...loadSettings(), name: 'Zoë 🚓', volume: 0.3 });
      const s = withTutorial(loadSave(), 'rideAlong', true);
      s.career.calls = 41;
      s.career.arrests = 7;
      s.campaign.progress.townSecrets = ['duck', 'gnome “Gary”'];
      writeSave(s);
      return { save: exportSave(loadSave()), all: { ...localStorage } };
    });
    const q = JSON.stringify;
    const same = (a, b) => q(JSON.parse(a)) === q(JSON.parse(b));
    // `ask` sends one line, and a save has many.
    const calls = await sam.ask(`saves.take(${q(theirs.save)})`);
    await sam.ask(
      `localStorage.setItem('ci-settings-v1', ${q(theirs.all['ci-settings-v1'])}); saves.flush()`,
    );
    sam.quit();
    sam = await start('Sam');
    const back = await sam.ask('encodeURIComponent(saves.text())').then(decodeURIComponent);
    say(
      calls === '41' && same(back, theirs.save),
      `a browser save opens in Unity, also after a restart (${calls} calls)`,
    );
    const name = await sam.ask('JSON.parse(saves.settings()).name');
    say(name === 'Zoë 🚓', `so do the settings (${name})`);
    say(
      (await sam.ask(`saves.take('{"version": 9}')`)) === '-1' &&
        same(await sam.ask('encodeURIComponent(saves.text())').then(decodeURIComponent), back),
      'a file that is no save changes nothing',
    );
    const again = await tab.evaluate(async (t) => {
      const { exportSave, importSave, resetSave } = await import('/src/saves.ts');
      resetSave();
      return exportSave(importSave(t));
    }, back);
    say(same(again, theirs.save), 'the save Unity writes opens in the browser');

    // The game falls over in the middle of a co-op call, and is started again.
    const eric = await unity('Eric', server.port);
    await eric.host({ incidentId: 'traffic-stop' });
    const code = await until('a room', async () => (await eric.state()).code);
    await sam.join(code);
    const room = server.lobby.rooms.get(code);
    await until('two in the room', () => room.players.length === 2);
    await eric.start();
    await until('the call', async () => (await sam.state()).on);
    // The seat is written down with every ping.
    await sleep(2500);
    sam.quit();
    await until('the server noticed', () => room.players.length === 1);
    sam = await start('Sam');
    const knew = await sam.ask('coop.comeBack()');
    const s = await until('back in the call', async () => (await sam.state()).on && sam.state());
    say(
      knew.toLowerCase() === 'true' && s.me === 1,
      `the game fell over in a co-op call: started again, back as officer ${s.me + 1}`,
    );
    await Promise.all([play(eric.press, 3), play(sam.press, 3)]);
    const want = await caughtUp(room, [eric, sam]);
    say(
      (await sam.hash()) === want.hash && !differences(want.whole, await sam.whole()).length,
      `and in step: ${await sam.hash()}, server ${want.hash}`,
    );
    say(!sam.errors.length, `${sam.errors.length} errors ${sam.errors.join('\n')}`);
    eric.quit();
  } finally {
    sam?.quit();
    await page?.close();
  }
}

if (mode === 'again') {
  const p = spawn(dotnet, [`${out}/net.dll`, made, models, 'again', `${here}/again.js`, resolve(what)], {
    stdio: 'inherit',
  });
  process.exit(await new Promise((ok) => p.on('close', ok)));
}
const server = await startServer({ port: 0, github: null });
try {
  await ({ every, saves }[mode] ?? withBrowser)(server);
} catch (e) {
  say(false, e.stack);
}
await server.close();
process.exit(bad ? 1 : 0);
