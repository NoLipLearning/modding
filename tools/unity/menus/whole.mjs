// The whole game, played from the title screen by the bot that plays like somebody new (packages/sim/src/rookie.ts): the
// ride-along, a shift to its report, free roam until you sign off, and a round of the hidden horde mode. Unity's engine and a
// real browser get the same calls, and with the same sines (bridge/sums.ts) they have to end up the same, to the last digit.
//   npx tsx tools/unity/menus/check.mjs [folder] whole [ride | shift | roam | horde]
import { sleep, until } from '../net/players.mjs';

const q = JSON.stringify;
/** Where the game is, in few words. Everything that goes another way shows up in here sooner or later. */
const NOW = `JSON.stringify((() => {
  const h = __ci.firstHour(1e9, 1e9), w = __ci.world(), s = __ci.shift();
  return {
    mode: __ci.mode(), paused: __ci.paused(), card: !!document.querySelector('#shiftCard') && !document.querySelector('#shiftCard').hidden,
    call: h.call && h.call.id, tut: h.call && h.call.tut, t: s ? s.t : w ? w.t : 0, length: s ? s.length : 0, over: s ? s.ended : !!w && w.mission.ended,
    stuck: h.stuck.length, calls: s ? s.calls.map((c) => c.kind + ' ' + c.state) : [], radio: h.shift ? h.shift.radioCount : 0,
    exact: w ? [s && [s.t, s.patrol.officer.pos.x, s.patrol.officer.pos.z, s.patrol.officer.yaw, s.patrol.walkers.length], w.incident.id, w.t, w.officer.pos.x, w.officer.pos.z, w.officer.yaw, w.officer.hp, w.driver.pos.x, w.driver.pos.z, w.events.length, w.walkers.length, w.civilians.map((c) => c.pos.x + c.pos.z)] : null,
  };
})())`.replaceAll('\n', ' ');
const now = async (x) => JSON.parse(await x.ask(NOW));
/** One way of telling from the other: the browser needs a second to draw a picture here, so it gets few of them. */
const chunk = (x) => (x.p ? 5 : Number(process.env.STEP ?? 0.1));
/** The horde's bot: turns to whoever is nearest and shoots, as in packages/sim/qa/horde.qa.test.ts. */
const SHOOT = `__ci.crew((w) => {
  const o = w.officer, up = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
  const far = (c) => Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
  const best = up.reduce((a, c) => (!a || far(c) < far(a) ? c : a), null);
  if (!best) return { weapon: 1, aim: true };
  return { weapon: 1, aim: true, yaw: Math.atan2(o.pos.x - best.pos.x, o.pos.z - best.pos.z), pitch: Math.atan2(-0.56, far(best)), fire: w.tick % 9 === 0, reload: o.ammo === 0 };
})`.replaceAll('\n', ' ');

/** Plays until the game leaves play or `most` seconds went by; what the game was like every ten seconds of it. */
async function play(x, name, most, each = 10) {
  const line = [];
  const step = chunk(x);
  const many = Math.round(each / step);
  let last = '';
  let still = 0;
  for (let t = 0; t < most; t += each) {
    for (let i = 0; i < many; i++) await x.ask(`__ci.mode() === 'play' && __ci.advance(${step})`);
    let n = await now(x);
    if (n.card) {
      await x.key(x.p ? 'Space' : ' ');
      n = await now(x);
    }
    // Over: the game's next picture goes to the report, and a browser takes its time over one here.
    if (n.length && n.over && n.mode === 'play') {
      await until(`${x.name}: out of the ${name}`, async () => (await now(x)).mode !== 'play', 90000);
      n = { ...n, mode: (await now(x)).mode };
    }
    line.push(n);
    if (n.mode !== 'play') break;
    if (n.paused) throw new Error(`${x.name}: paused by itself in the ${name}`);
    const is = q(n.exact);
    still = is === last ? still + 1 : 0;
    if (still > 2) throw new Error(`${x.name}: the ${name} stands still at ${n.t} s ${is}`);
    last = is;
  }
  await until(`${x.name}: the end of the ${name}`, async () => (await now(x)).mode !== 'play' || most < 1e4, 5000).catch(() => {}); // prettier-ignore
  return line;
}
/** Where two of them first go apart. */
function apart(...lines) {
  // A card on the screen comes with a picture, and the browser makes fewer of them.
  // And once it is over, the one that is told to go on for five seconds sees it later than the other.
  const clock = (n) => (n.mode === 'play' ? n : { ...n, t: 0, exact: n.exact?.with(2, 0) });
  const [a, b] = lines.map((l) => l.map((n) => ({ ...clock(n), card: 0 })));
  const n = a.findIndex((v, i) => q(v) !== q(b[i]));
  if (n < 0 && a.length === b.length) return '';
  const off = Object.keys(a[n] ?? {}).filter((k) => q(a[n][k]) !== q(b[n]?.[k]));
  return `apart after ${a[n]?.t ?? a.length}: ${off.map((k) => `${k} ${q(a[n][k])} / ${q(b[n]?.[k])}`).join('; ')}`;
}

export async function whole({ browser, unity, out }, say, everybody, only) {
  // The clock of the day is the same for both, and so is what they get.
  const both = process.env.ALONE ? [await unity('Unity plays')] : await Promise.all([browser('browser plays', { sums: true }), unity('Unity plays')]); // prettier-ignore
  everybody.push(...both);
  const u = both.at(-1);
  await sleep(500);
  const report = async (x, name, line) => {
    if (x !== u) return;
    const l = line.at(-1);
    console.log(`     ${name}: ${Math.round(l.t)} s, ${l.calls.length} calls (${l.calls.join(', ')}), stuck ${l.stuck}`); // prettier-ignore
    console.log(`     ${await x.ask('times()')}; ${await x.ask('painted()')}; ${await x.ask('heap()')}`);
  };
  const same = (name, lines) => lines.length > 1 && say(!apart(...lines), `${name}: the same on both, to the last digit ${apart(...lines).slice(0, 900)}`); // prettier-ignore
  const wants = (part) => !only || only === part;
  const seeds = (n) =>
    `__ci.pinSeeds(Array.from({ length: 12 }, (_, i) => ${n} * 1000 + i + 1)); __ci.autopilot(${n})`;
  const playing = (x) => until(`${x.name} plays`, async () => (await now(x)).mode === 'play', 120000);
  const home = async (x) => {
    await x.click('#menuBtn');
    await until(`${x.name}: the title screen`, async () => await x.shows('#pickBtn'));
  };

  if (wants('ride')) {
    const lines = await Promise.all(both.map(async (x) => {
      await x.ask(seeds(11));
      await x.click('#playBtn');
      await playing(x);
      const line = await play(x, 'ride-along', 1200);
      await until(`${x.name}: the review`, async () => await x.shows('#menuBtn'));
      await x.shot(`${out}/whole-ride-${x.p ? 'browser' : 'unity'}.png`);
      await report(x, 'ride-along', line);
      await home(x);
      return line;
    })); // prettier-ignore
    say(
      lines.every((l) => l.at(-1).mode === 'review'),
      'the ride-along, from the title screen to its review and back',
    );
    same('the ride-along', lines);
  }
  if (wants('shift')) {
    const lines = await Promise.all(both.map(async (x) => {
      await x.ask(seeds(12));
      await x.click('#pickBtn');
      if (await x.shows('#shiftBtn')) await x.click('#shiftBtn');
      else await x.ask("document.getElementById('shiftBtn').click()");
      await playing(x);
      const line = await play(x, 'shift', Number(process.env.MOST ?? 2700));
      if (process.env.MOST) return line;
      await until(`${x.name}: the report`, async () => await x.shows('#shiftCalls'));
      await x.shot(`${out}/whole-shift-${x.p ? 'browser' : 'unity'}.png`);
      await report(x, 'shift', line);
      await home(x);
      return line;
    })); // prettier-ignore
    say(
      !!process.env.MOST || lines.every((l) => l.at(-1).mode === 'review'),
      'a shift, from the menu to its report and back',
    );
    same('the shift', lines);
  }
  if (wants('roam')) {
    const lines = await Promise.all(both.map(async (x) => {
      await x.ask(seeds(13));
      await x.ask("document.getElementById('roamBtn').click()");
      await playing(x);
      const line = await play(x, 'free roam', 600);
      await report(x, 'free roam', line);
      // Signing off is a real key, twice.
      await x.ask('__ci.autopilot(null)');
      for (let i = 0; i < 12 && (await now(x)).mode === 'play'; i++) {
        await x.key('KeyY');
        await sleep(x.p ? 1500 : 400);
      }
      await until(`${x.name}: the report after free roam`, async () => (await now(x)).mode === 'review', 60000);
      await sleep(500);
      await x.shot(`${out}/whole-roam-${x.p ? 'browser' : 'unity'}.png`);
      await home(x);
      return line;
    })); // prettier-ignore
    say(true, 'ten minutes of free roam, signed off with the key, and back');
    same('free roam', lines);
  }
  if (wants('horde')) {
    const lines = await Promise.all(both.map(async (x) => {
      await x.ask('__ci.autopilot(null)');
      await x.ask(`__ci.pinSeeds([3])`);
      // Time stands still from the start, and only goes on when `play` says so.
      await x.ask('__ci.freeze(true)');
      for (let i = 0; i < 5; i++) await x.click('section.home .eyebrow');
      await playing(x);
      await x.ask(SHOOT);
      const line = await play(x, 'horde', 600);
      await report(x, 'horde', line);
      await x.ask('__ci.crew(null); __ci.freeze(false)');
      return line;
    })); // prettier-ignore
    say(lines.every((l) => l.at(-1).mode === 'menu'), `horde mode, five clicks on the badge, until it is over: ${lines.map((l) => l.length * 10)} s`); // prettier-ignore
    same('the horde', lines);
  }
}
