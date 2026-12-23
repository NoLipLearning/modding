import { buildCatalog, readActing } from '@ci/shared';
import { createWorld, emptyInput, sceneChoices, step, type World } from '../src/index';
import { contentFolder } from './content';

/** The acting written for the ordinary calls (docs/staging.md, "Acting"). */
const GAME = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
export const calls = Object.values(GAME.incidents).filter((i) => i.scenes?.length);

type Line = { id: string; who: string; says: string[]; acting?: string | undefined };
export const lines: Line[] = calls.flatMap((c) =>
  c.scenes!.flatMap((s) =>
    s.nodes.flatMap((n) => [
      ...n.steps.flatMap((p) =>
        'say' in p && p.say !== undefined
          ? [{ id: c.id, who: p.who, says: [p.say].flat(), acting: p.acting }]
          : [],
      ),
      ...(n.fork?.choices ?? []).flatMap((o) =>
        o.say ? [{ id: c.id, who: 'officer', says: [o.say], acting: o.acting }] : [],
      ),
    ]),
  ),
);
export const written = lines.filter((l) => l.acting);

/** Stand by whoever talks and answer at once, taking a different answer each time. */
export function play(id: string, seed: number, look: (w: World) => void, seconds = 40, talk = true): World {
  const inc = calls.find((i) => i.id === id)!;
  const w = createWorld(GAME.levels[inc.level]!, inc, { seed, driverMode: 'comply' });
  let n = 0;
  for (let i = 0; i < seconds * 30 && !w.mission.ended; i++) {
    if (i === 30) w.officer.pos = { x: w.driver.pos.x - 1.3, y: w.driver.pos.y, z: w.driver.pos.z + 0.3 };
    const open = talk ? sceneChoices(w) : [];
    step(w, { ...emptyInput(w), ...(open.length ? { ask: open[n++ % open.length]!.id } : {}) });
    look(w);
  }
  return w;
}
export const people = (w: World) => [
  'driver',
  ...w.extras.map((_, i) => `extra${i + 1}`),
  ...w.civilians.map((c) => c.id),
];
