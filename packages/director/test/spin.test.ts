import { describe, expect, test } from 'vitest';
import { computeReview, toRecording, type Review } from '@ci/sim';
import { makeWorld, run } from '../../sim/test/helpers';
import { buildPlan, pick, severityOf, type VideoPlan } from '../src/index';

const lines = (p: VideoPlan) => [
  ...p.freezes.map((f) => f.text),
  ...p.voiceovers.map((v) => v.text),
  ...(p.press ?? []),
];

describe('narration v2 (plan V4)', () => {
  test('pick skips lines already heard, and falls back when all were', () => {
    const opts = ['a', 'b', 'c'];
    const first = pick(5, 'k', opts);
    const second = pick(5, 'k', opts, new Set([first]));
    expect(second).not.toBe(first);
    expect(pick(5, 'k', opts, new Set(opts))).toBe(first);
  });

  test('five videos of the same call never repeat a narration line', () => {
    const w = makeWorld({ seed: 4, driverMode: 'comply' });
    run(w, 20);
    const rec = toRecording(w);
    const rv = computeReview(rec);
    const heard: string[] = [];
    for (let i = 0; i < 5; i++) {
      const plan = buildPlan(rec, rv, 'Intro.', { avoid: heard });
      const now = lines(plan);
      expect(now.length).toBeGreaterThan(1);
      for (const l of now) expect(heard).not.toContain(l);
      heard.push(...now);
    }
  });

  const base = {
    officerDown: false,
    dead: false,
    injured: false,
    fled: false,
    shots: 0,
    unjustified: 0,
    civiliansHitByOfficer: 0,
  };
  test('the spin follows how badly it went', () => {
    expect(severityOf({ ...base } as Review)).toBe('clean');
    expect(severityOf({ ...base, injured: true } as Review)).toBe('messy');
    expect(severityOf({ ...base, shots: 2 } as Review)).toBe('messy');
    expect(severityOf({ ...base, dead: true } as Review)).toBe('disaster');
    expect(severityOf({ ...base, unjustified: 1 } as Review)).toBe('disaster');
  });

  test('the closing statement puts a shooter on paid leave, and only a shooter', () => {
    const w = makeWorld({ seed: 4, driverMode: 'comply' });
    run(w, 5);
    const calm = toRecording(w);
    const plain = buildPlan(calm, computeReview(calm), 'Intro.');
    expect(plain.press!.some((l) => l.includes('paid leave'))).toBe(false);
    const shot = {
      ...calm,
      events: [...calm.events, { t: 2, type: 'shot', by: 'officer', justified: true, hit: null } as never],
    };
    const loud = buildPlan(shot, computeReview(shot), 'Intro.');
    expect(loud.press!.some((l) => l.includes('placed on paid leave'))).toBe(true);
    expect(loud.outro.text).toContain('placed on paid leave');
  });
});
