import { describe, expect, test } from 'vitest';
import { addOfficer, createWorld, sceneChoices, type World } from '../src/index';
import { isHeld } from '../src/driver/pull';
import { placeOf } from '../src/stage';
import { CATALOG } from '../test/content';
import { busyBot, shadowed, type Bot } from './coopNew';

/** Four officers in the bar (sim `crew.ts`): the same world on every machine, and nobody talks over a quip. */
function bar(officers: number, seed: number): World {
  const inc = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply' });
  for (let i = 1; i < officers; i++) addOfficer(w, `P${i}`);
  return w;
}
const MEN = ['driver', 'birthdayBoy', 'otherMan', 'fisherman'];
const answers: Bot = (w, oi, tick) => {
  if (tick % 45 !== oi * 9) return {};
  const was = w.officer;
  w.officer = w.officers[oi]!;
  const open = sceneChoices(w);
  w.officer = was;
  // They split the two up as soon as they can, like a crew would.
  const split = open.find((c) => c.choice.label === 'You, big guy. Outside');
  return open.length ? { ask: (split ?? open[0]!).id } : {};
};

describe('a crew of four in the bar', () => {
  test('talk, search and door at once: every copy of the game stays the same, and it all gets used', () => {
    const w = bar(4, 1);
    const found = new Set<string>();
    shadowed(
      w,
      210,
      (x, oi, tick) => {
        // First everybody pulls somebody off, and only then does anybody look for anything.
        if (x.driver.brawl) return { interact: tick % 10 === 0 };
        const near =
          oi === 2 && tick % 15 === 0 && ['lostPhone', 'tooth'].some((id) => !x.mission.flags.includes(id));
        return near && x.mission.flags.includes('brokenUp') && x.t > 14
          ? { interact: true }
          : answers(x, oi, tick);
      },
      {
        rebuild: 211,
        each: (x, _t, all) => {
          const next = ['lostPhone', 'tooth'].find((id) => x.t > 14 && !x.mission.flags.includes(id));
          if (!next) found.add('all');
          const fight = !!x.driver.brawl;
          all((y) => {
            const d = y.driver.pos;
            if (fight)
              return MEN.forEach((id, i) => {
                if (isHeld(y, id)) return;
                const p = id === 'driver' ? d : y.civilians.find((c) => c.id === id)!.pos;
                y.officers[i]!.pos = { x: p.x + 1.1, y: d.y, z: p.z };
                y.officers[i]!.yaw = Math.PI / 2;
              });
            const patron = y.civilians.find((c) => c.id === 'patron')!.pos;
            const spots = [
              { x: d.x + 1.3, z: d.z },
              { x: patron.x + 1.2, z: patron.z },
              next ? placeOf(y, next)! : { x: d.x + 1.3, z: d.z + 0.9 },
              { x: -15.8, z: -31.5 }, // minding the door
            ];
            spots.forEach((p, i) => (y.officers[i]!.pos = { x: p.x, y: d.y, z: p.z }));
          });
        },
      },
    );
    expect(found.size).toBe(1);
    expect(w.mission.flags).toEqual(
      expect.arrayContaining(['brokenUp', 'apart', 'lostPhone', 'tooth', 'phoneAsked', 'video', 'caughtOne']),
    );
    // Everybody is told who found it.
    expect(w.events.flatMap((e) => (e.type === 'found' ? [e.oi] : []))).toEqual([2, 2]);
    const lines = w.events.flatMap((e) => (e.type === 'speak' ? [e] : []));
    // What the ones sneaking out say is heard to the end.
    const quips = w.incident.crew!.sneaks!.flatMap((s) => s.caught);
    const heard = lines.filter((l) => quips.includes(l.text));
    expect(heard.length).toBeGreaterThan(0);
    for (const q of heard)
      for (const l of lines)
        if (l !== q)
          expect(l.t < q.t || l.t >= q.t + (q.dur ?? 0) - 0.05, `${q.text} / ${l.text}`).toBe(true);
  });

  test('four who shoot, shove and press everything stay in step too', () => {
    shadowed(bar(4, 2), 50, busyBot(2), { rebuild: 157 });
  });
});
