import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { computeReview, toRecording, type Recording } from '../src/index';
import { makeWorld, run } from './helpers';

const v = { x: 0, y: 0, z: 0 };
function rec(events: SimEvent[], intent: Recording['intent'] = 'comply', aided = false): Recording {
  return { seed: 1, incidentId: 'traffic-stop', frames: [], events, duration: 60, intent, aided };
}
const cmd = (t: number): SimEvent => ({ t, type: 'cmd', id: 'hands', text: 'Police! Show me your hands!' });
const officerShot = (t: number, justified: boolean, reason: string, onTarget: boolean): SimEvent => ({
  t,
  type: 'shot',
  by: 'officer',
  weapon: 'pistol',
  from: v,
  dir: v,
  justified,
  reason,
  state: 'holding',
  hit: onTarget ? { kind: 'driver', zone: 'torso', part: 1, local: v, p: v, n: v } : null,
});

describe('review', () => {
  test('a compliant arrest with clear commands and no force scores S with "No force used"', () => {
    const r = computeReview(rec([cmd(5), cmd(7), { t: 9, type: 'kneel' }, { t: 14, type: 'cuffed' }]));
    expect(r.score).toBe(100);
    expect(r.grade).toBe('S');
    expect(r.verdict).toEqual({ text: 'No force used', tone: 'none' });
    expect(r.outcome).toBe('Suspect in custody');
  });

  test('a takedown counts as force: verdict is "within policy"', () => {
    const r = computeReview(
      rec([cmd(5), cmd(7), { t: 9, type: 'takedown', ok: true }, { t: 14, type: 'cuffed' }]),
    );
    expect(r.verdict).toEqual({ text: 'Use of force: within policy', tone: 'ok' });
  });

  test('shooting a driver holding a phone is outside policy and capped at D or worse', () => {
    const r = computeReview(rec([cmd(5), officerShot(9, false, 'driver holding a cell phone', false)]));
    expect(r.items).toContainEqual([
      '1 round fired with no deadly threat (driver holding a cell phone)',
      -30,
    ]);
    expect(['D', 'F']).toContain(r.grade);
    expect(r.verdict.tone).toBe('bad');
  });

  test('a failed objective caps an otherwise perfect run at A', () => {
    const base = rec([cmd(5), cmd(7), { t: 9, type: 'kneel' }, { t: 14, type: 'cuffed' }]);
    const objectives = [{ id: 'calm', text: 'Keep it calm' }];
    const failed = computeReview({
      ...base,
      objectives,
      events: [...base.events, { t: 15, type: 'objective', id: 'calm', status: 'failed' }],
    } as Recording);
    expect(failed.grade).toBe('A');
    const done = computeReview({
      ...base,
      objectives,
      events: [...base.events, { t: 15, type: 'objective', id: 'calm', status: 'done' }],
    } as Recording);
    expect(done.grade).toBe('S');
  });

  test('an officer killed in the line of duty is graded F', () => {
    const r = computeReview(rec([cmd(5), { t: 9, type: 'officerDown' }], 'fight'));
    expect(r.grade).toBe('F');
    expect(r.outcome).toBe('Officer down');
  });

  test('injured suspect without aid loses 15; with aid gains 10', () => {
    const ev: SimEvent[] = [cmd(3), cmd(5), officerShot(9, true, 'driver holding a handgun', true)];
    expect(computeReview(rec(ev, 'fight', false)).items).toContainEqual([
      'No medical aid requested for the injured suspect',
      -15,
    ]);
    expect(computeReview(rec(ev, 'fight', true)).items).toContainEqual([
      'Medical aid rendered and EMS requested',
      10,
    ]);
  });

  test('the truth line reveals the phone', () => {
    const r = computeReview(rec([{ t: 9, type: 'reveal', item: 'phone' }]));
    expect(r.truth.text).toContain('a cell phone');
  });
});

describe('recorder', () => {
  test('one frame per tick', () => {
    const w = makeWorld();
    run(w, 4);
    const r = toRecording(w);
    expect(Math.abs(r.frames.length - Math.round(r.duration * 30))).toBeLessThanOrEqual(1);
    expect(r.frames[0]?.driver.pose.length).toBe(16);
  });
});
