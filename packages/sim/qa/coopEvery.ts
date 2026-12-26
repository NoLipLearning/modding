import { buildCatalog } from '@ci/shared';
import { addOfficer, createWorld, emptyInput, rookieBot, stepAll, viewAs, type World } from '../src/index';
import { CATALOG, contentFolder } from '../test/content';
import { twoOnCall } from './coopNew';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
/** Every call two players can be on together: all but the ride-along, which teaches one new player. */
const CALLS = [CATALOG, REAL].flatMap((cat) =>
  cat.incidents.filter((i) => !i.tutorial).map((incident) => ({ cat, incident })),
);
/** The $80 ticket is a six minute conversation: `realEnds` plays it to its ends, here it only has to move on. */
const LONG = new Set(['real-eighty-dollar-ticket']);

/** Five officers arrive: nobody stands inside anybody else. */
function crammed(w: World): string[] {
  for (let i = 0; i < 4; i++) addOfficer(w, `P${i + 2}`);
  const at = w.officers.map((o) => o.pos);
  return at.flatMap((a, i) =>
    at
      .slice(i + 1)
      .flatMap((b, k) =>
        Math.hypot(a.x - b.x, a.z - b.z) < 0.5 ? [`officers ${i} and ${i + k + 1} on one spot`] : [],
      ),
  );
}

/** The host never touches a key: the second player has to be able to bring the call to its end alone. */
function partnerAlone(id: string): string[] {
  const w = twoOnCall(id, 5);
  const bot = rookieBot(6);
  let spoke = false;
  for (let k = 0; k < (LONG.has(id) ? 60 : 200) * 30 && !w.mission.ended; k++) {
    viewAs(w, 1);
    const mine = bot.input(null, w);
    viewAs(w, 0);
    stepAll(w, [emptyInput(w, 0), mine]);
    spoke ||= w.events.at(-1)?.type === 'speak' && w.events.at(-1)?.oi === 1;
  }
  if (LONG.has(id)) return spoke ? [] : ['the second player never gets a word in'];
  return w.mission.ended ? [] : [`the second player cannot end it (${w.driver.state})`];
}

/** Shard `part` of `parts`: what is wrong with each call for a second player. */
export function coopEvery(part: number, parts: number): string[] {
  return CALLS.filter((_, i) => i % parts === part).flatMap(({ cat, incident }) => {
    const five = createWorld(cat.levels[incident.level]!, incident, { seed: 3, driverMode: 'comply' });
    return [...crammed(five), ...partnerAlone(incident.id)].map((x) => `${incident.id}: ${x}`);
  });
}
