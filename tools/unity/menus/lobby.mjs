// The co-op lobby: both are really in a room on the untouched server.
import { startServer } from '../../../packages/server/src/server.ts';
import { sleep, until } from '../net/players.mjs';

const q = JSON.stringify;
export async function lobby({ browser, unity, compare }, say, everybody, out) {
  const server = await startServer({ port: 0, quiet: true });
  // Each hosts a room of its own, does the same in it, and a friend joins.
  const [a, b] = await Promise.all([
    browser('Eric', { port: server.port }),
    unity('Eric', { port: server.port }),
  ]);
  everybody.push(a, b);
  await sleep(1000);
  for (const x of [a, b]) await x.click('[data-go=coop]');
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

  const [c, d] = await Promise.all([
    browser('Sam', { port: server.port }),
    unity('Sam', { port: server.port }),
  ]);
  everybody.push(c, d);
  await sleep(1000);
  for (const x of [c, d]) await x.click('[data-go=coop]');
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
    await compare(`6-window-${w}x${h}`, a, b, { near: w > 2000 ? 1.6 : 0.6 });
  }
  for (const x of [a, b]) await x.size(1280, 720);
  await sleep(100);

  // The things a browser draws with the computer's own list: only looked at, on Unity's side.
  await b.click('#coopCallSel');
  await sleep(100);
  await b.ask(`shot(${q(`${out}/7-list-unity.png`)})`);
  for (const k of ['ArrowDown', 'ArrowDown', 'Enter']) await b.key(k);
  const picked = await b.ask("document.getElementById('coopCallSel').value");
  await b.click('#copyLink');
  const link = await b.ask('clip()');
  say(link.endsWith(`room=${rooms[1]}`), `the invite link is copied: ${link}`);
  await b.click('#coopStart');
  const room = server.lobby.rooms.get(rooms[1]);
  await until('the call', () => room.world);
  say(
    room.world.incident.id === picked,
    `another call picked from the list, and started for both: ${picked}`,
  );
  await until('the menu makes way', async () => !(await b.shows('#coopStart')) && /true/i.test(await b.ask('String(game.held())'))); // prettier-ignore
  say(true, 'the menu makes way for the call, and the game holds the mouse');
  await b.key('Escape');
  await until('the pause screen', async () => await b.shows('#pauseQuit'));
  await b.click('#pauseQuit');
  if (await b.shows('#pauseYes')) await b.click('#pauseYes');
  await until('back in the lobby', async () => await b.shows('#leaveBtn'));
  await b.click('#leaveBtn');
  await until('the form again', async () => await b.shows('#hostBtn'));
  say(true, 'and out of the room again');
  await server.close?.();
}
