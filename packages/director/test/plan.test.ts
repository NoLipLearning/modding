import { describe, expect, test } from 'vitest';
import { computeReview, emptyInput, step, toRecording, type Recording, type World } from '@ci/sim';
import { aimAtDriver, incident, makeWorld, run, runUntil } from '../../sim/test/helpers';
import { buildPlan, speechSeconds, speedAt } from '../src/index';

function scripted(intent: 'fight' | 'comply', shoot: boolean): World {
  const w = makeWorld({ driverMode: intent, seed: 3 });
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  step(w, { ...emptyInput(w), command: 'hands' });
  w.driver.beatAt = w.t;
  runUntil(w, (x) => x.driver.state === 'armed' || x.driver.state === 'holding', 4);
  if (shoot) {
    for (let i = 0; i < 8 && w.driver.state !== 'down'; i++) {
      run(w, 0.6, { ...aimAtDriver(w), aim: true });
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, fire: true });
    }
  }
  run(w, 3);
  return w;
}
function planFor(w: World) {
  const rec = toRecording(w);
  return buildPlan(rec, computeReview(rec), incident.intro);
}

describe('buildPlan', () => {
  test('an armed run freezes on the gun, the first round and a reconstruction angle, in time order', () => {
    const plan = planFor(scripted('fight', true));
    const labels = plan.freezes.map((f) => f.label);
    expect(labels).toContain('HANDGUN');
    expect(labels).toContain('FIRST ROUND FIRED');
    expect(plan.freezes.some((f) => f.orbit)).toBe(true);
    const ts = plan.freezes.map((f) => f.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  test('a phone run labels the item as unknown and later names it a cell phone', () => {
    const plan = planFor(scripted('comply', false));
    const f = plan.freezes.find((x) => x.label === 'UNKNOWN OBJECT');
    expect(f?.text).toContain('cell phone');
    expect(plan.summary.join(' ')).toContain('No weapon was recovered');
  });

  test('every freeze hold is finite and at most 12.4 s, so the video can never stall', () => {
    for (const w of [scripted('fight', true), scripted('comply', true)]) {
      for (const f of planFor(w).freezes) {
        expect(Number.isFinite(f.hold)).toBe(true);
        expect(f.hold).toBeLessThanOrEqual(12.4);
      }
    }
  });

  test('freezes planned after the recording ends are dropped', () => {
    const rec: Recording = {
      seed: 1,
      incidentId: 'traffic-stop',
      frames: [],
      duration: 10,
      intent: 'fight',
      aided: false,
      events: [{ t: 9.8, type: 'down', pos: { x: 0, y: 0, z: 0 }, dead: true, ragdoll: false }],
    };
    const plan = buildPlan(rec, computeReview(rec), incident.intro);
    expect(plan.freezes.every((f) => f.t <= rec.duration)).toBe(true);
  });

  test('playback runs at 1x around events and 4x in quiet stretches', () => {
    const plan = planFor(scripted('fight', true));
    const [a, b] = plan.windows[0]!;
    expect(speedAt(plan, (a + b) / 2)).toBe(1);
    const quiet = plan.windows.reduce((m, w) => Math.max(m, w[1]), 0) + 1;
    expect(speedAt(plan, quiet)).toBe(4);
  });
});

describe('speechSeconds', () => {
  test('scales with word count and is clamped', () => {
    expect(speechSeconds('one')).toBe(1.6);
    expect(speechSeconds(Array(26).fill('word').join(' '))).toBeCloseTo(10, 5);
    expect(speechSeconds(Array(500).fill('word').join(' '))).toBe(12);
  });
});

describe('review fixes', () => {
  test('the reconstruction freeze holds long enough for its narration', () => {
    const plan = planFor(scripted('fight', true));
    const orbit = plan.freezes.find((f) => f.orbit)!;
    expect(orbit.hold).toBeGreaterThanOrEqual(speechSeconds(orbit.text) + 0.4 - 1e-9);
  });
});
