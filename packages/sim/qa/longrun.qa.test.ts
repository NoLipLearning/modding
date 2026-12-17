import { expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { hordeCivilians } from '../src/horde';
import { FRAME_BUDGET } from '../src/recorder';
import { contentFolder } from '../test/content';

/**
 * Long sessions: a 6-minute horde round, the longest thing in the game, must not get slower minute
 * by minute (it did: every trigger rescanned every event, every tick) and its recording must stay
 * within budget (it kept all 30 frames a second, about 9 MB a minute) while keeping the moments
 * around shots at 10 frames a second for the video.
 */
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

test('a 6-minute horde round: no slowdown, recording within budget, shots kept for the video', () => {
  const base = catalog.incidents.find((i) => i.id === 'bar-fight')!;
  const incident = { ...base, civilians: hordeCivilians(base.civilians![0]!) };
  const w: World = createWorld(catalog.levels[incident.level]!, incident, {
    seed: 5,
    driverMode: 'comply',
    horde: true,
  });
  const perMinute: number[] = [];
  for (let m = 0; m < 6; m++) {
    const t0 = performance.now();
    for (let i = 0; i < 30 * 60; i++) {
      w.officer.hp = 1e9;
      // Turn slowly and fire now and then, so there are shots to keep and quiet stretches to thin.
      const busy = m % 2 === 0 && i % 25 === 0;
      step(w, {
        ...emptyInput(w),
        weapon: 1,
        aim: true,
        fire: busy,
        reload: i % 25 === 12,
        yaw: (i / 90) % (Math.PI * 2),
      });
    }
    perMinute.push(performance.now() - t0);
  }
  // Minutes 2-3 against minutes 5-6 (the first minute warms the JIT up). It was 2x and climbing.
  const early = perMinute[1]! + perMinute[2]!;
  const late = perMinute[4]! + perMinute[5]!;
  expect(late / early, `ms per minute: ${perMinute.map((x) => x | 0).join(', ')}`).toBeLessThan(1.6);
  // Every frame of 6 minutes would be 10,800.
  expect(w.frames.length).toBeLessThan(6000);
  // The last minute is whole; frames run in time order.
  const fr = w.frames;
  for (let i = 1; i < fr.length; i++) expect(fr[i]!.t).toBeGreaterThan(fr[i - 1]!.t);
  const recent = fr.filter((f) => f.t >= w.t - FRAME_BUDGET.fullFor + 1);
  expect(recent.length).toBeGreaterThan(30 * (FRAME_BUDGET.fullFor - 2));
  // Around every shot, no gap longer than a tenth of a second (a hair over, for rounding).
  const shots = w.events.filter((e) => e.type === 'shot').map((e) => e.t);
  expect(shots.length).toBeGreaterThan(10);
  for (const t of shots) {
    const near = fr.filter((f) => Math.abs(f.t - t) <= 1);
    for (let i = 1; i < near.length; i++) expect(near[i]!.t - near[i - 1]!.t).toBeLessThan(0.11);
  }
});
