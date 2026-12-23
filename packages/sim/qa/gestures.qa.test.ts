import { describe, expect, it } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { canGesture } from '../src/dialogue/gestures';
import { CATALOG } from '../test/content';

/** People talk with their hands on ordinary calls too, and never in a way that hides a real danger. */
const CALLS = ['traffic-stop', 'noise-complaint', 'shoplifter', 'domestic-3b', 'bar-fight'];

function play(id: string, secs: number, each: (w: World) => void) {
  const call = CATALOG.incidents.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
  for (let i = 0; i < secs * 30 && !w.mission.ended; i++) {
    const ask = i % 240 === 120 ? { command: 'license' } : {};
    step(w, { ...emptyInput(w), ...ask } as Parameters<typeof step>[1]);
    each(w);
  }
  return w;
}

describe('gestures on ordinary lines', () => {
  it.each(CALLS)('%s: people move while they talk, only when they are free to', (id) => {
    let moved = 0;
    let free = 0;
    let seen = 0;
    play(id, 60, (w) => {
      // Whoever has their hands full, or is walking or cuffed, is meant to keep still.
      for (const e of w.events.slice(seen))
        if (e.type === 'speak' && e.who !== 'officer' && canGesture(w, e.who)) free++;
      seen = w.events.length;
      const people = [['driver', w.driver] as const, ...w.civilians.map((c) => [c.id, c] as const)];
      for (const [who, p] of people)
        for (const b of p.stage?.beats ?? [])
          if (b.from === w.t) {
            moved++;
            expect(canGesture(w, who), `${who} ${b.do}`).toBe(true);
            expect(['self', 'thumb', 'slap']).not.toContain(b.do);
          }
    });
    if (free > 3) expect(moved).toBeGreaterThan(free / 4);
  });

  it('nobody does it in the crisis call', () => {
    const call = CATALOG.incidents.find((i) => i.id === 'person-in-crisis')!;
    const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 4, driverMode: 'comply' });
    for (let i = 0; i < 900; i++) {
      step(w, emptyInput(w));
      expect(w.floor.acts ?? []).toEqual([]);
    }
  });
});
