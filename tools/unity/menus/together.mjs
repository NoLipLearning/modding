// The incident video of a co-op call, watched together: a player in Unity's engine and one in a real browser were on it, on the
// untouched server. The host opens it, stops it, jumps in it and closes it, and the friend's goes along. Then the other way round.
import { startServer } from '../../../packages/server/src/server.ts';
import { sleep, until } from '../net/players.mjs';

const VIDEO = `JSON.stringify((({ watchState: w, cams, duration }) => ({ mode: __ci.mode(), t: w.t, phase: w.phase, dispatch: w.dispatch, paused: w.paused, elapsed: w.elapsed, hold: w.holdIndex, cams, duration }))(__ci.video()))`;
const video = async (x) => JSON.parse(await x.ask(VIDEO));
/** One of the video's buttons, by what it says. */
const press = async (x, words) => {
  await x.ask(
    `for (const b of document.querySelectorAll('#videoUi button')) b.toggleAttribute('data-here', b.textContent === '${words}'); ''`,
  );
  await x.click('[data-here]');
};
const mode = (x) => x.ask('__ci.mode()');

export async function together({ browser, unity, compare }, say, everybody) {
  const server = await startServer({ port: 0, quiet: true });
  for (const host of ['unity', 'browser']) {
    const eric = await (host === 'unity' ? unity : browser)(`host in ${host}`, { port: server.port });
    const sam = await (host === 'unity' ? browser : unity)('friend', { port: server.port });
    everybody.push(eric, sam);
    const both = [eric, sam];
    for (const x of both) {
      await x.click('[data-go=coop]');
      await until('the server', async () => (await x.shows('#coopOnline')).startsWith('Co-op server online'));
    }
    await eric.click('#hostBtn');
    const code = await until('a room', async () => await eric.shows('#lobbyCode'));
    await sam.click('#joinCode');
    await sam.type(code);
    await sam.click('#joinBtn');
    await until('the friend is in', async () => await sam.shows('#lobbyCode'));
    const room = server.lobby.rooms.get(code);
    await until('two in the room', () => room.players.length === 2);
    await eric.click('#coopStart');
    for (const x of both) await until(`${x.name} is on the call`, async () => (await mode(x)) === 'play' && /true/i.test(await x.ask('String(!!__ci.world())')), 60000); // prettier-ignore

    // Something to see: both walk and shoot a little. Then the driver is put in front of them, for a quick arrest.
    for (const x of both) await x.ask('__ci.input({ move: { x: 0, z: 1 }, weapon: 1, aim: true })');
    await sleep(2500);
    for (const x of both) await x.ask('__ci.input({ weapon: 1, aim: true, fire: true })');
    await sleep(300);
    for (const x of both) await x.ask('__ci.input({ weapon: 1, aim: true, command: "hands" })');
    await sleep(3000);
    for (const x of both) await x.ask('__ci.input({})');
    const w = room.world;
    w.mission.ended = true;
    w.mission.endReason ??= 'code4';
    w.mission.endAt = w.t + 2;
    for (const p of room.players) room.resync(p);
    for (const x of both)
      await until(`${x.name}: the review`, async () => (await mode(x)) === 'review', 60000);
    say(true, `${eric.name}: a call for two, and both have the review`);

    await eric.click('#watchBtn');
    for (const x of both) await until(`${x.name}: the video`, async () => (await mode(x)) === 'video', 30000);
    const off = async (what) => {
      const [a, b] = [await video(eric), await video(sam)];
      const near = Math.abs(a.t - b.t) < 0.8 && a.phase === b.phase && a.paused === b.paused;
      say(near, `${eric.name}: ${what}, the friend at ${b.phase} ${b.t.toFixed(2)} s beside ${a.phase} ${a.t.toFixed(2)} s`); // prettier-ignore
      return [a, b];
    };
    await sleep(1500);
    const [a, b] = await off('the video opens for both');
    say(a.cams.join() === b.cams.join() && a.cams.length === 2 && a.duration === b.duration, `${eric.name}: the same film with ${a.cams.join(' and ')}, ${a.duration} s`); // prettier-ignore
    await press(eric, 'Next highlight');
    await sleep(1500);
    await off('jumped to the next highlight');
    await sleep(6000);
    await off('it runs');
    await press(eric, 'Pause');
    await sleep(1500);
    const [c] = await off('stopped by the host');
    say(c.paused, `${eric.name}: and it is stopped`);
    // Unity has no "Record video" yet, and the picture itself is not compared.
    const [web, u] = eric.p ? both : [sam, eric];
    await web.ask(
      `for (const b of document.querySelectorAll('#videoUi button')) if (b.textContent === 'Record video') b.remove(); ''`,
    );
    for (const x of both) await x.away();
    // Letters come out a hair wider in Unity, and over a row this long that adds up to a dot.
    await compare(`together-${host}`, web, u, { near: 1.6, most: 0.04 });
    await press(eric, 'Play');
    // To the end of it.
    await until('the end', async () => (await video(eric)).phase === 'outro', 240000);
    await sleep(700);
    await off('at the end');
    await press(eric, 'Back to review');
    for (const x of both)
      await until(`${x.name}: back at the review`, async () => (await mode(x)) === 'review', 20000);
    say(true, `${eric.name}: closed by the host, and both are back at the review`);
    for (const x of both) await x.click('#menuBtn');
    for (const x of both) await until(`${x.name}: the room`, async () => await x.shows('#leaveBtn'));
  }
  await server.close?.();
}
