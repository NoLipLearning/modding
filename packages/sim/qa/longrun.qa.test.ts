import { expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { hordeCivilians } from '../src/horde';
import { FRAME_BUDGET, thinFrames } from '../src/recorder';
import type { Frame } from '../src/types';
import { contentFolder } from '../test/content';

/**
 * Long sessions: a 6-minute horde round, the longest thing in the game, must not get slower minute
 * by minute (it did: every trigger rescanned every event, every tick) and its recording must not
 * grow (the horde shows no video, so it keeps only the last few seconds; it used to grow about 4 MB
 * a minute and the browser got laggier every wave, Dec 19). A call's recording keeps the moments
 * around shots at 10 frames a second for the video.
 */
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));

test('a 6-minute horde round: no slowdown, its recording stays a few seconds long', () => {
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
  // The horde keeps only its last few seconds (every frame of 6 minutes would be 10,800).
  const keep = FRAME_BUDGET.hordeKeep + FRAME_BUDGET.every / 30;
  expect(w.frames.length).toBeLessThanOrEqual(30 * keep + 2);
  expect(w.t - w.frames[0]!.t).toBeLessThanOrEqual(keep + 0.1);
  // The newest seconds are whole and in time order (the view draws from the last two).
  const fr = w.frames;
  for (let i = 1; i < fr.length; i++) expect(fr[i]!.t - fr[i - 1]!.t).toBeCloseTo(1 / 30, 3);
});

test("a call's recording thins old stretches but keeps 10 frames a second around every shot", () => {
  // A 6-minute call, where nobody draws or drops anything: a shot every 20 s.
  const still = { officer: { weapon: 1 }, driver: { gunOut: false }, groundGun: { visible: false } };
  const frames = Array.from({ length: 30 * 360 }, (_, i) => ({ ...still, t: i / 30 }) as unknown as Frame);
  const events = Array.from({ length: 18 }, (_, i) => ({ t: 5 + i * 20, type: 'shot' }));
  const w = { t: 360, frames, events } as unknown as World;
  thinFrames(w);
  const fr = w.frames;
  expect(fr.length).toBeLessThan(6000);
  for (let i = 1; i < fr.length; i++) expect(fr[i]!.t).toBeGreaterThan(fr[i - 1]!.t);
  const recent = fr.filter((f) => f.t >= w.t - FRAME_BUDGET.fullFor + 1);
  expect(recent.length).toBeGreaterThan(30 * (FRAME_BUDGET.fullFor - 2));
  for (const { t } of events) {
    const near = fr.filter((f) => Math.abs(f.t - t) <= 1);
    for (let i = 1; i < near.length; i++) expect(near[i]!.t - near[i - 1]!.t).toBeLessThan(0.11);
  }
});
