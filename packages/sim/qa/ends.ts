import type { Incident } from '@ci/shared';
import { createWorld, rookieBot, step, type DriverMode, type World } from '../src/index';
import { CATALOG } from '../test/content';

/** The longest the careful new-player bot may need to finish any call, in game seconds. */
const MAX_S = 300;
const MODES: DriverMode[] = ['comply', 'fight', 'flee'];

/** Plays one call with the new-player bot; null when it ended, else what it was stuck on. */
function playToEnd(inc: Incident, mode: DriverMode): string | null {
  const w: World = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: mode });
  const bot = rookieBot(5);
  for (let i = 0; i < 30 * MAX_S && !w.mission.ended; i++) step(w, bot.input(null, w));
  return w.mission.ended
    ? null
    : `${inc.id} (${mode}): suspect ${w.driver.state}, hp ${w.driver.hp.toFixed(0)}`;
}

/**
 * Dec 22: a call that can never end traps the whole shift. The chaos bot only warns about it (random
 * play can't finish everything), so here the new-player bot must finish every call. Each call runs one
 * kind of suspect (they take turns); the traffic stop and the slumped drivers, which start in a car, run all three.
 */
export function callsThatNeverEnd(shard: number, shards: number): string[] {
  const stuck: string[] = [];
  let n = 0;
  CATALOG.incidents.forEach((inc, k) => {
    if (inc.tutorial) return;
    const modes = inc.id === 'traffic-stop' || inc.roles.driver.slumped ? MODES : [MODES[k % MODES.length]!];
    for (const mode of modes) {
      if (n++ % shards !== shard) continue;
      const bad = playToEnd(inc, mode);
      if (bad) stuck.push(bad);
    }
  });
  return stuck;
}
