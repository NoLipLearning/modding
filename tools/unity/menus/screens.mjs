// The title screen, settings, career and the rest beside the browser game's own, at a new player's and an old hand's.
import { sleep } from '../net/players.mjs';

/** Somebody who has played for a while. */
const best = (incidentId, score, grade, at) => ({ incidentId, score, grade, outcome: 'arrested', at });
const DAY = 86400000;
const then = Date.UTC(2026, 10, 3, 18);
const RUNS = [
  best('traffic-stop', 92, 'A', then),
  best('bar-fight', 71, 'C', then - DAY),
  best('noise-complaint', 55, 'D', then - 2 * DAY),
];
export const OLD_HAND = {
  'ci-save-v3': {
    version: 3,
    profile: { name: 'Eric', created: then - 30 * DAY, playTime: 34567 },
    career: { calls: 48, shifts: 9, arrests: 31, shotsFired: 120, hits: 44, unjustifiedShots: 7, suspectsKilled: 5, officersDown: 3, xp: 5200, best: Object.fromEntries(RUNS.map((r) => [r.incidentId, r])), days: 12, lastDay: '2026-11-03' }, // prettier-ignore
    history: RUNS,
    shifts: [{ at: then, duration: 900, calls: 4, grades: ['A', 'C', 'B', 'D'], score: 74 }],
    daily: [],
    campaign: { progress: {}, unlocked: [], flags: {} },
    personnel: { commendations: 4, complaints: 6, log: [] },
    cosmetics: { uniform: 'standard', livery: 'standard' },
    tutorials: { rideAlong: true },
  },
};

export async function screens({ browser, unity, compare }, say, everybody, only) {
  const both = async (f, ...all) => {
    for (const x of all) await f(x);
    await sleep(250);
  };
  const go = (name) => (x) => x.ask(`document.querySelector('[data-go=${name}]').click()`);
  const look = async (name, a, b, more) => {
    if (only && !name.includes(only)) return;
    await both((x) => x.away(), a, b);
    await compare(name, a, b, more);
  };
  const [a, b] = await Promise.all([browser('new here'), unity('new here')]);
  everybody.push(a, b);
  await sleep(1000);
  await look('home-new', a, b);
  const [c, d] = await Promise.all([browser('old hand', { stored: OLD_HAND }), unity('old hand', { stored: OLD_HAND })]); // prettier-ignore
  everybody.push(c, d);
  await sleep(1000);
  await look('home', c, d);
  await both(go('settings'), c, d);
  const tabs = JSON.parse(await d.ask("JSON.stringify([...document.querySelectorAll('.setTab')].map((t) => t.id || t.dataset.tab || t.textContent))")); // prettier-ignore
  for (const [i, t] of tabs.entries()) {
    await both((x) => x.ask(`document.querySelectorAll('.setTab')[${i}].click()`), c, d);
    await look(`settings-${i + 1}-${t.toLowerCase().replace(/\W+/g, '-')}`, c, d);
  }
  await both((x) => x.ask("document.querySelector('section[data-screen=settings] .back').click()"), c, d);
  await both(go('personnel'), c, d);
  await look('career', c, d);
  // Every other screen, and what is further down on the long ones.
  const NEXT = ['locker', 'settings', 'controls', 'home', 'shift', 'home', 'real', 'home', 'credits', 'home', 'cases', 'training', 'calls']; // prettier-ignore
  const DOWN = {
    settings: [500, 1000],
    controls: [500],
    career: [600],
    real: [600],
    calls: [600],
    credits: [600],
    cases: [600, 1300],
  };
  // Photos, tilted cards and long lists of short lines: more edges that fall half a dot further on.
  const MORE = { real: 0.025, cases: 0.03, credits: 0.025 };
  for (const name of NEXT) {
    const how = { most: MORE[name] };
    await both(go(name), c, d);
    const here = await c.ask(`document.querySelector('section[data-screen=${name}]').hidden`);
    if (here) {
      say(false, `${name}: it does not open`);
      continue;
    }
    if (name === 'home') continue;
    await look(name, c, d, how);
    for (const y of DOWN[name] ?? []) {
      if (only && !name.includes(only)) break;
      await both((x) => x.scroll(y), c, d);
      await look(`${name}-${y}`, c, d, how);
    }
    await both((x) => x.scroll(0), c, d);
  }
}
