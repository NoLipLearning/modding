import { describe, expect, test } from 'vitest';
import { CATALOG as cat } from './content';
import { createShift, DOZER_LINES, FINALE_S, rookieBot, shiftWorld, stepShift } from '../src/index';

const hood = cat.levels.neighborhood!;
// The calls the game really offers: no tutorial (ride-along) and no case-board story calls.
const callable = Object.values(cat.incidents).filter((i) => i.site && !i.tutorial && !i.case);

function run(firstShift: boolean, seed: number, secs = 900) {
  const s = createShift(hood, { seed, incidents: callable, firstShift, length: secs });
  const bot = rookieBot(seed);
  for (let i = 0; i < 30 * secs && !s.ended; i++) stepShift(s, [bot.input(s, shiftWorld(s))]);
  return s;
}

describe('the guided first shift', () => {
  test('Dozer speaks at the moments that matter, each line once, under 15 in all', () => {
    expect(DOZER_LINES.length).toBeLessThan(15);
    const s = run(true, 11, 600);
    const dozer = s.radio.filter((l) => l.who === 'sergeant').map((l) => l.text);
    expect(dozer.length).toBeGreaterThanOrEqual(4);
    expect(new Set(dozer).size).toBe(dozer.length);
    expect(s.dozer).toContain('offer');
  }, 30_000);

  test('shift two has no Dozer', () => {
    const s = run(false, 11, 300);
    expect(s.radio.some((l) => l.who === 'sergeant')).toBe(false);
  }, 30_000);

  test('the first calls are picked to teach one new thing each', () => {
    const s = run(true, 5, 420);
    expect(s.calls[0]?.incidentId).toBe('traffic-stop');
    const second = s.calls[1]?.incidentId;
    if (second)
      expect([
        'noise-complaint',
        'hedge-feud',
        'slumped-driver',
        'drunk-disorderly',
        'traffic-stop',
      ]).toContain(second);
  });
});

describe('the first shift finale (plan K7)', () => {
  test('the spike pursuit comes near the end, the rookie lays the strip and the runner crashes', () => {
    // Seed 5: the practice driver finishes enough calls for the finale to come. (The bot gets the strip down
    // in about seven chases of ten; on the others it is stuck or late, on the old code too, so a seed that
    // works is picked on purpose. Seed 18 worked until the driving-feel change moved the bot's car a little,
    // 13 until cars stopped right at a wall instead of a little before it.)
    const s = run(true, 5, 900);
    const chase = s.calls.find((c) => c.pursuit);
    expect(chase, s.calls.map((c) => c.incidentId).join(', ')).toBeTruthy();
    expect(chase!.offeredAt).toBeGreaterThanOrEqual(900 - FINALE_S);
    expect(s.patrol.pursuit?.outcome).toBe('spiked');
    expect(s.dozer).toEqual(expect.arrayContaining(['spike', 'trunk']));
    // Once a shift.
    expect(s.calls.filter((c) => c.pursuit).length).toBe(1);
  }, 60_000);
});
