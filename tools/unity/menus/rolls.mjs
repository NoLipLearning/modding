// The films behind the title screen: the same one at the same moment on both, and what happens when one ends or will not play.
// Those on the Real Calls cards are in screens.mjs.
import { sleep, until } from '../net/players.mjs';

export async function rolls({ browser, unity, compare }, say, everybody) {
  const [a, b] = await Promise.all([browser('film fan', { film: true }), unity('film fan', { film: true })]);
  everybody.push(a, b);
  const on =
    "document.querySelector('#backdrop').hidden ? '' : document.querySelector('#backdrop').dataset.film";
  const showing = (x, not = '') => until('a film', async () => ((f) => f && f !== not && f)(await x.ask(on)));
  const first = [await showing(a), await showing(b)];
  say(first[0] === first[1], `films: both open with ${first.join(' and ')}`);
  await sleep(600);
  await compare('film-title', a, b);
  await a.ask("void document.querySelector('#backdrop video.on').dispatchEvent(new Event('ended'))");
  const running = async () => JSON.parse(await b.ask('films()'));
  const end = async (what) => b.ask(`game.film(${(await running()).find((f) => f.plays).roll}, '${what}')`);
  await end('ended');
  const next = await showing(a, first[0]);
  // What comes next is up to chance: on until it is the same one.
  let then = await showing(b, first[1]);
  for (let n = 0; n < 12 && then !== next; n++) {
    await sleep(100);
    await end('ended');
    then = await showing(b, then);
  }
  say(then === next, `films: one that ends makes way for another: ${next} and ${then}`);
  await sleep(600);
  await compare('film-next', a, b);
  say((await b.ask('game.scene()')) === 'False', 'films: the 3D behind one is left out');
  say((await running()).length === 2, 'films: Unity has the one that plays and the one after it, no more');
  const broke = (await running()).find((f) => f.plays).roll;
  await end('error');
  // Chance may pick the same film again, but never the player that broke.
  const plays = async () => (await running()).find((f) => f.plays && f.roll !== broke);
  await until('another film', plays);
  const other = await b.ask(on);
  say(!!other, `films: one that will not play is skipped, for ${other}`);
  await b.ask('tear()');
  await end('ended');
  await sleep(500);
  say(!(await b.ask(on)), 'films: when none will, the 3D is back');
  say((await b.ask('game.scene()')) === 'True', 'films: and it is drawn again');
}
