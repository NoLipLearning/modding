import { buildCatalog, dist2d, type Vec3 } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  canClear,
  canCuff,
  createWorld,
  emptyInput,
  pointAt,
  sceneChoices,
  step,
  type DriverMode,
  type PlayerInput,
  type World,
} from '../src/index';
import { findPath } from '../src/nav';
import { contentFolder } from '../test/content';

/**
 * Eric (Dec 24): "make sure ... the dialogue makes sense". The written conversations did. What went on around
 * them did not: dispatch explained the call after it was over, bystanders said one line eight times, a call
 * that had been talked out was marked failed, and people went back to what they were saying before the talk.
 */
const CATALOG = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

/** Walks up to him and stays with the talk: the first choice every time (or the last, which is often the arrest). */
function talk(id: string, seconds: number, which: 'first' | 'last' = 'first', stand = false): World {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply' as DriverMode });
  let next: Vec3 | undefined;
  let count = 0;
  let quiet = 0;
  for (let k = 0; k < seconds * 30 && !(w.mission.ended && w.t >= w.mission.endAt); k++) {
    const o = w.officer;
    const input: Partial<PlayerInput> = {};
    const door =
      w.driver.state === 'in_car' ? (w.site?.points?.driverStand ?? pointAt(w, 'driverDoor')) : undefined;
    const to = door ?? w.driver.pos;
    if (!stand && !w.mission.ended && dist2d(o.pos, to) > (door ? 0.6 : 1.8)) {
      if (k % 6 === 0 || !next)
        next = findPath(w.level, o.pos, to)?.find((p) => dist2d(p, o.pos) > 0.3) ?? to;
      input.yaw = Math.atan2(o.pos.x - next.x, o.pos.z - next.z);
      input.move = { x: 0, z: 1 };
      input.interact = k % 45 === 0;
    } else input.yaw = Math.atan2(o.pos.x - w.driver.pos.x, o.pos.z - w.driver.pos.z);
    const open = sceneChoices(w);
    const c = which === 'first' ? open[0] : open.at(-1);
    if (c && k % 20 === 0) Object.assign(input, c.choice.use ? { interact: true } : { ask: c.id });
    if (canCuff(w)) input.interact = true;
    const said = w.events.filter((e) => e.type === 'speak' || e.type === 'radio').length;
    quiet = said === count ? quiet + 1 : 0;
    count = said;
    if (canClear(w) && quiet > 180) input.clear = true;
    step(w, { ...emptyInput(w), ...input });
  }
  return w;
}
const spoken = (w: World) => w.events.flatMap((e) => (e.type === 'speak' ? [e] : []));
const status = (w: World, id: string) =>
  w.mission.objectives[(w.incident.objectives ?? []).findIndex((o) => o.id === id)];
const ended = (w: World) => w.events.find((e) => e.type === 'end')?.t ?? Infinity;

describe('what people say fits what has happened', () => {
  test.each([
    ['spin-cycle', 'contact'],
    ['birch-produce', 'contact'],
    ['park-streaker', 'talk'],
    ['bake-sale', 'contact'],
  ])('%s: talked out to the end, nothing is failed and it is not explained afterwards', (id, met) => {
    const w = talk(id, 230);
    expect(w.scene!.done.some((d) => d.how === 'over')).toBe(true);
    expect(w.mission.ended).toBe(true);
    expect(w.mission.objectives).not.toContain('failed');
    expect(status(w, met)).toBe('done');
    const late = w.events.filter(
      (e) => e.type === 'radio' && !e.heard && e.t > ended(w) && /^Unit twelve,/.test(e.text),
    );
    expect(late).toEqual([]);
  });

  test('nobody says a passing remark more than twice, however long the officer stands there', () => {
    for (const id of ['shoplifter', 'case-mailbox-bandit', 'robbery-in-progress']) {
      const w = talk(id, 200, 'first', true);
      const times: Record<string, number> = {};
      for (const e of spoken(w)) {
        const key = `${e.who === 'driver' ? 'suspects' : (e.civ ?? e.who)}: ${e.text}`;
        times[key] = (times[key] ?? 0) + 1;
      }
      expect(
        Object.entries(times).filter(([, n]) => n > 2),
        id,
      ).toEqual([]);
    }
  });

  test('a robber who has not met the police yet does not ask them what to do', () => {
    const w = talk('cartel-shootout', 100, 'first', true);
    expect(w.events.filter((e) => e.type === 'silence' && e.kind === 'prompt')).toEqual([]);
  });

  test('arrested at the end of his talk, he does not start again with a stock line', () => {
    const w = talk('person-in-crisis', 230, 'last');
    expect(w.driver.state).toBe('cuffed');
    expect(spoken(w).map((e) => e.text)).not.toContain('Man, this is messed up.');
  });

  test('told to turn round while still in his car, he gets out and does it', () => {
    const w = talk('case-chiefs-parking-spot', 200);
    expect(spoken(w).map((e) => e.text)).toContain('Turn around.');
    expect(w.driver.state).toBe('cuffed');
  });

  test('the room is not called clear over a man shouting through the bathroom door', () => {
    const w = talk('checkout-time', 60);
    expect(spoken(w).filter((e) => / clear!$/.test(e.text))).toEqual([]);
  });

  test('dispatch says the name of the place once ("Spin Cycle, Spin Cycle, 44 Market St")', () => {
    const places = Object.values(CATALOG.levels).flatMap((l) =>
      (l.sites ?? []).flatMap((x) => x.address ?? []),
    );
    expect(places).toContain('Spin Cycle, 44 Market St');
    const twice = CATALOG.incidents.flatMap((i) =>
      (i.dispatch ?? []).flatMap((d) =>
        places
          .map((a) => d.text.replace('{address}', a))
          .filter((t) => /\b([A-Z][\w'-]+(?: [A-Z][\w'-]+)*), \1\b/.test(t))
          .map((t) => `${i.id}: ${t}`),
      ),
    );
    expect(twice).toEqual([]);
  });
});
