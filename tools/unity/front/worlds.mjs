/** Calls of the real rules, played by the chaos bot, for the parts that need something going on: every look of a call within a few seconds. */

/** What to bundle to have them. */
export const RULES = { sim: 'sim/src/index.ts', content: 'client/src/content.ts' };

/**
 * One call or shift at a time. `kind`: a call's id, `horde`, or `shift`. `world()` as it is now, `step(more)` a tick further with what the
 * bot does and `more` on top of it.
 */
export function call({ sim, content }, kind, seed, more = {}) {
  const bot = sim.chaosBot(seed);
  if (kind === 'shift') {
    const kinds = content.CATALOG.incidents.filter((i) => !i.tutorial && !i.case);
    const s = sim.createShift(content.CATALOG.levels.neighborhood, { seed, incidents: kinds, names: ['Unit 12'], length: 600, driverMode: 'random', twists: 'random', equipment: content.EQUIPMENT, ...more }); // prettier-ignore
    return { shift: s, world: () => sim.shiftWorld(s), step: (own) => s.ended || sim.stepShift(s, [{ ...bot(sim.shiftWorld(s), 0), ...own }]) }; // prettier-ignore
  }
  const real = content.ALL_REAL.find((i) => i.id === kind);
  let inc = real ?? content.CATALOG.incidents.find((i) => i.id === (kind === 'horde' ? 'bar-fight' : kind));
  if (!inc) throw new Error(`no call ${kind}`);
  if (kind === 'horde') inc = { ...inc, civilians: sim.hordeCivilians(inc.civilians[0]) };
  const how = real ? 'asHappened' : 'random';
  const w = sim.createWorld(content.CATALOG.levels[inc.level], inc, { seed, driverMode: how, twists: how, equipment: content.EQUIPMENT, ...(kind === 'horde' ? { horde: true, driverMode: 'comply' } : {}), ...more }); // prettier-ignore
  return { world: () => w, step: (own) => void sim.step(w, { ...bot(w, 0), ...own }) };
}

/** Puts the officer at the trunk of a patrol car, if there is one. */
export function toTrunk(sim, w) {
  for (const car of w.cars)
    for (let a = 0; a < 6.28; a += 0.2) {
      w.officer.pos = {
        x: car.pos.x + Math.sin(a) * 2.8,
        y: w.officer.pos.y,
        z: car.pos.z + Math.cos(a) * 2.8,
      };
      if (sim.trunkCar(w)) return true;
    }
  return false;
}

/** Things that come back again and again go over once: `put(x)` gives a number for it, `list` is what they stand for. */
export function table() {
  const [known, list] = [new Map(), []];
  const put = (x) => {
    const s = JSON.stringify(x ?? null);
    if (!known.has(s)) known.set(s, list.push(JSON.parse(s)) - 1);
    return known.get(s);
  };
  return { put, list };
}
