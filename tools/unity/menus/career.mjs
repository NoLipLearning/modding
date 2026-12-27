// A shift is complete when what happened on the call is still there afterwards: the same call played to its end on both sides,
// the review, the career it is written into, the save after the game was shut, and a save carried from one to the other as a file.
import { copyFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { sleep, until } from '../net/players.mjs';

/** The arrest of packages/client/e2e/career.spec.ts, on one line for the engine. */
const ARREST = `(() => {
  const ci = globalThis.__ci;
  ci.start({ seed: 3, driverMode: 'comply' });
  ci.input({ command: 'out' });
  ci.advance(1 / 30);
  const w = ci.world();
  w.driver.state = 'prone';
  [w.driver.pos.x, w.driver.pos.z, w.officer.pos.x, w.officer.pos.z] = [0, 5, 0, 4];
  ci.input({ interact: true });
  ci.advance(1.8);
  ci.input({ clear: true });
  ci.advance(1 / 30);
  ci.input({});
  for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
})()`;
/** A patrol shift with one call in it, as in packages/client/e2e/shift.spec.ts, clocked out right after. */
const SHIFT = `(() => {
  const ci = globalThis.__ci;
  ci.start({ shift: { length: 600, spike: 'never' }, seed: 11, driverMode: 'comply' });
  ci.freeze(true);
  const s = ci.shift();
  s.nextOnViewAt = 1e9;
  s.nextCallAt = s.t + 0.1;
  ci.advance(0.3);
  ci.input({ answer: true });
  ci.advance(1 / 30);
  ci.input({});
  ci.advance(3);
  const c = s.calls[0];
  [s.patrol.officer.pos.x, s.patrol.officer.pos.z] = [c.at.x, c.at.z];
  ci.advance(0.2);
  const w = s.call;
  w.mission.ended = true;
  w.mission.endAt = w.t;
  ci.advance(0.2);
  s.nextCallAt = 1e9;
  s.length = s.t + 0.1;
  ci.advance(0.3);
  ci.freeze(false);
  return c.state;
})()`;
const CAREER = `JSON.stringify((({ career, personnel, history }) => ({ ...career, lastDay: 0, best: Object.keys(career.best), good: personnel.commendations, bad: personnel.complaints, history: history.length }))(__ci.save()))`;

export async function career({ browser, unity, compare, downloads, out }, say, everybody, stored) {
  const [a, b] = await Promise.all([browser('browser', { stored }), unity('unity', { stored })]);
  everybody.push(a, b);
  await sleep(1000);

  // Paused in the middle of a call.
  for (const x of [a, b]) {
    await x.ask("__ci.start({ seed: 3, driverMode: 'comply' })");
    await until('the call', async () => /^true$/i.test(await x.ask('String(!!__ci.world())')));
    await x.ask('__ci.advance(3); __ci.freeze(true)');
    await sleep(400);
    await x.key('Escape');
    await until(`${x.name} pauses`, async () => await x.shows('#pauseTitle'));
    await x.away();
  }
  await sleep(300);
  await compare('pause', a, b);
  for (const x of [a, b]) {
    await x.click('#pauseQuit');
    if (await x.shows('#pauseYes')) await x.click('#pauseYes');
    await until(`${x.name}: the title screen`, async () => await x.shows('#pickBtn'));
    await x.ask('__ci.freeze(false)');
  }
  say(true, 'paused in a call, and back to the title screen, by mouse and keys');

  for (const x of [a, b]) {
    await x.ask(ARREST);
    await until(`${x.name} gets the review`, async () => await x.shows('#review'));
  }
  await sleep(1500);
  const [p, q] = [await a.ask(CAREER), await b.ask(CAREER)];
  say(p === q, `the call is in the career, the same on both: ${q}${p === q ? '' : ` / ${p}`}`);
  await compare('review', a, b, { most: 0.025 });
  for (const y of [600, 1200]) {
    for (const x of [a, b]) await x.scroll(y, '#review');
    await sleep(300);
    await compare(`review-${y}`, a, b, { most: 0.025 });
  }

  // A whole shift, and what it says at the end of it.
  for (const x of [a, b]) {
    await x.ask(SHIFT);
    await until(`${x.name} gets the shift report`, async () => await x.shows('#shiftCalls'));
  }
  await sleep(1500);
  for (const x of [a, b]) await x.scroll(0, '#review');
  await sleep(300);
  await compare('shift-report', a, b, { most: 0.025 });
  for (const x of [a, b]) await x.scroll(9999, '#review');
  await sleep(300);
  await compare('shift-report-end', a, b, { most: 0.025 });
  const [r, t] = [await a.ask(CAREER), await b.ask(CAREER)];
  say(r === t && r !== p, 'and the shift is in the career, the same on both');

  // Out as a file, and into the other one.
  const home = (x) => x.ask("[...document.querySelectorAll('#review button')].find((e) => /menu/i.test(e.textContent)).click()"); // prettier-ignore
  for (const x of [a, b]) {
    await home(x);
    await until('the title screen', async () => await x.shows('#pickBtn'));
    await x.ask("document.querySelector('[data-go=settings]').click(); document.querySelectorAll('.setTab')[1].click()"); // prettier-ignore
  }
  const got = a.p.waitForEvent('download');
  await a.click('#saveExport');
  await (await got).saveAs(`${out}/from-browser.json`);
  for (let i = 0; i < 2; i++) await b.click('#saveExport');
  await until('the file', () => existsSync(downloads) && readdirSync(downloads).length === 2);
  const [first, second] = readdirSync(downloads).sort();
  say(/^paid-leave-pd-save-[\d-]+ \(1\)\.json$/.test(first), `saved as a file, the second beside the first: ${second}, ${first}`); // prettier-ignore

  const [c, d] = await Promise.all([browser('moved in'), unity('moved in')]);
  everybody.push(c, d);
  await sleep(500);
  copyFileSync(`${out}/from-browser.json`, `${downloads}/picked.json`);
  for (const x of [c, d]) {
    await x.ask("document.querySelector('[data-go=settings]').click(); document.querySelectorAll('.setTab')[1].click()"); // prettier-ignore
    if (x === c) {
      const ask = c.p.waitForEvent('filechooser');
      await c.click('#saveImport');
      await (await ask).setFiles(`${downloads}/${second}`);
    } else await d.click('#saveImport');
    await until('the question', async () => /again within/.test(await x.shows('#saveMsg')));
    await x.click('#saveImport');
    await until('the save', async () => /Save imported/.test(await x.shows('#saveMsg')));
  }
  say((await c.ask(CAREER)) === r && (await d.ask(CAREER)) === r, 'a save from Unity opens in the browser, and the browser’s in Unity'); // prettier-ignore
  const file = JSON.parse(readFileSync(`${downloads}/${second}`, 'utf8'));
  say(!!file, 'and it is an ordinary save file');

  // Shut without a goodbye, and opened again.
  b.missed = await b.ask('game.missing()');
  await b.quit();
  b.gone = true;
  const e = await unity('next day', { saves: b.saves });
  everybody.push(e);
  await sleep(500);
  say((await e.ask(CAREER)) === r, 'still there after the game was shut and opened again');
}
