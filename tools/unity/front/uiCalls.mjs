/** Calls and shifts really played, by the bot that plays every call before a change goes in: for the parts that show how one went. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';

// Asked now: the old page has an address of its own kind.
const content = fileURLToPath(new URL('../../../content', import.meta.url));
const folder = (n) => readdirSync(join(content, n)).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(readFileSync(join(content, n, f), 'utf8'))); // prettier-ignore
/** The old rules, for `files` of `old()`. */
export const RULES = {
  sim: 'sim/src/index.ts',
  shared: 'shared/src/index.ts',
  director: 'director/src/index.ts',
};
export const catalog = ({ shared }) => shared.buildCatalog(folder('levels'), folder('incidents'));

/** The world of one call after `secs` seconds, played by one or more officers. */
export function played({ sim }, all, incident, { seed, secs, names, mods }) {
  const w = sim.createWorld(all.levels[incident.level], incident, { seed, driverMode: 'random', twists: 'random', ...(names ? { names } : {}), ...(mods ? { mods } : {}) }); // prettier-ignore
  const bots = w.officers.map((_, i) => sim.chaosBot(seed + i));
  for (let i = 0; i < secs * 30 && !sim.isFinished(w); i++) sim.step(w, bots.length > 1 ? bots.map((b, k) => b(w, k)) : bots[0](w, 0)); // prettier-ignore
  return w;
}
/** A patrol shift of `secs` seconds that answers its radio, is at every call at once and spends `each` seconds on it. */
export function patrolled({ sim }, all, opts, secs, each) {
  const s = sim.createShift(all.levels.neighborhood, { incidents: all.incidents.filter((i) => !i.tutorial && !i.case), driverMode: 'random', twists: 'random', ...opts }); // prettier-ignore
  const bots = (opts.names ?? ['Sam']).map((_, i) => sim.chaosBot(opts.seed + i));
  let on = 0;
  for (let i = 0; i < secs * 30 && !s.ended; i++) {
    const w = sim.shiftWorld(s);
    const road = s.calls.find((c) => c.state === 'enRoute');
    if (w.opts.patrol) on = 0;
    else if (++on > each * 30 && !w.mission.ended) sim.endMission(w, 0, 'Checked.');
    if (road && w.opts.patrol) for (const o of w.officers) o.pos = { x: road.at.x + 3, y: 0, z: road.at.z };
    sim.stepShift(s, w.officers.map((_, k) => (w.opts.patrol || !bots[k] ? { ...sim.emptyInput(w, k), answer: true } : bots[k](w, k)))); // prettier-ignore
  }
  return s;
}
