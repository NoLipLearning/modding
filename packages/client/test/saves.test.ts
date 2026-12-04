import type { Review, Shift } from '@ci/sim';
import { describe, expect, test } from 'vitest';
import {
  careerText,
  emptySave,
  exportSave,
  HISTORY,
  importSave,
  parseSave,
  recordRun,
  recordShift,
  rookieBonus,
  type RunRecord,
} from '../src/saves';

const run = (score: number, at = 1, incidentId = 'traffic-stop'): RunRecord => ({
  incidentId,
  score,
  grade: score >= 85 ? 'A' : 'C',
  outcome: 'Suspect in custody',
  at,
});
const review = (o: Partial<Review> = {}) =>
  ({
    duration: 60,
    shots: 0,
    hits: 0,
    unjustified: 0,
    dead: false,
    officerDown: false,
    cuffed: true,
    ...o,
  }) as Review;

describe('saves', () => {
  test('records runs, keeps the best per call and a short history', () => {
    let s = emptySave();
    let r = recordRun(s, run(60));
    expect(r.newBest).toBe(true);
    s = r.save;
    r = recordRun(s, run(50));
    expect(r.newBest).toBe(false);
    s = r.save;
    r = recordRun(s, run(90));
    expect(r.newBest).toBe(true);
    s = r.save;
    expect(s.career.calls).toBe(3);
    expect(s.career.best['traffic-stop']!.score).toBe(90);
    expect(s.history.map((h) => h.score)).toEqual([90, 50, 60]);
    for (let i = 0; i < 30; i++) s = recordRun(s, run(10, i)).save;
    expect(s.history).toHaveLength(HISTORY);
  });

  test('a call with a review adds to the career stats and play time', () => {
    const s = recordRun(
      emptySave(),
      run(70, 500),
      review({ shots: 3, hits: 2, unjustified: 1, dead: true, officerDown: true, duration: 90 }),
    ).save;
    expect(s.career).toMatchObject({ calls: 1, arrests: 1, shotsFired: 3, hits: 2, unjustifiedShots: 1 });
    expect(s.career).toMatchObject({ suspectsKilled: 1, officersDown: 1 });
    expect(s.profile).toMatchObject({ playTime: 90, created: 500 });
  });

  test('extra suspects arrested or killed count toward the career too', () => {
    const extras = [
      { label: 'Lookout', outcome: 'custody' as const },
      { label: 'Driver', outcome: 'dead' as const },
      { label: 'Runner', outcome: 'fled' as const },
    ];
    const s = recordRun(emptySave(), run(70, 500), review({ extras })).save;
    expect(s.career).toMatchObject({ arrests: 2, suspectsKilled: 1 });
  });

  test('a shift records its calls, its own entry and its length once', () => {
    const call = (n: number, incidentId: string, score: number) => ({
      n,
      incidentId,
      result: { score, grade: 'B', outcome: 'ok' },
    });
    const shift = {
      t: 600,
      calls: [call(1, 'a', 80), call(2, 'b', 60), { n: 3, incidentId: 'c' }],
    } as unknown as Shift;
    const s = recordShift(emptySave(), shift, 1000);
    expect(s.career).toMatchObject({ calls: 2, shifts: 1 });
    expect(Object.keys(s.career.best)).toEqual(['a', 'b']);
    expect(s.shifts).toHaveLength(1);
    expect(s.shifts[0]).toMatchObject({ at: 1000, duration: 600, calls: 2, grades: ['B', 'B'], score: 70 });
    // The rookie floor: a first shift always ends on the first rank-up, and it is the first day.
    expect(s.career.xp).toBeGreaterThanOrEqual(80);
    expect(s.career.days).toBe(1);
    expect(s.profile.playTime).toBe(600);
    expect(careerText(s, 'a')).toBe('Calls run: 2 · Shifts: 1 · Best on this call: B (80)');
  });

  test('the rookie floor lifts only the first three shifts, to the next rank', () => {
    expect(rookieBonus(0, 30, false)).toBe(50);
    expect(rookieBonus(1, 120, false)).toBe(80);
    expect(rookieBonus(2, 500, false)).toBe(0);
    expect(rookieBonus(3, 0, false)).toBe(0);
    expect(rookieBonus(0, 0, true)).toBe(0);
  });

  test('days on the job count different days, not plays', () => {
    let s = recordRun(emptySave(), run(70, new Date(2026, 11, 4, 9).getTime()), review()).save;
    s = recordRun(s, run(70, new Date(2026, 11, 4, 22).getTime()), review()).save;
    expect(s.career.days).toBe(1);
    s = recordRun(s, run(70, new Date(2026, 11, 9, 10).getTime()), review()).save;
    expect(s.career.days).toBe(2);
  });

  test('a save survives a round trip, and junk or unknown versions start fresh', () => {
    const s = recordRun(emptySave(), run(77), review()).save;
    expect(parseSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const junk of [null, undefined, 5, 'x', [], { version: 9, runs: 4 }, { version: 2, career: 'no' }])
      expect(() => parseSave(junk)).not.toThrow();
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave({ version: 9, runs: 4 })).toEqual(emptySave());
    const odd = parseSave({
      version: 2,
      career: { calls: -3, arrests: 'x' },
      campaign: { flags: { a: true, b: {}, c: 2 }, unlocked: ['x', 4] },
      tutorials: { t: true, u: 'yes' },
    });
    expect(odd.career.calls).toBe(0);
    expect(odd.campaign.flags).toEqual({ a: true, c: 2 });
    expect(odd.campaign.unlocked).toEqual(['x']);
    expect(odd.tutorials).toEqual({ t: true });
  });

  test('a version 1 save moves up without losing anything', () => {
    const v1 = {
      version: 1,
      runs: 7,
      best: { 'traffic-stop': run(88, 300) },
      history: [run(40, 900), run(88, 300)],
    };
    const s = parseSave(v1);
    expect(s.version).toBe(3);
    expect(s.career.calls).toBe(7);
    expect(s.career.best).toEqual(v1.best);
    expect(s.history).toEqual(v1.history);
    expect(s.profile.created).toBe(300);
    const bad = parseSave({ version: 1, runs: -2, best: { x: { score: 'a' } }, history: [1, run(5)] });
    expect(bad.career.calls).toBe(0);
    expect(bad.career.best).toEqual({});
    expect(bad.history).toEqual([run(5)]);
  });

  test('export then import gives the same save; other files are refused', () => {
    const s = recordRun(emptySave(), run(77), review()).save;
    s.campaign.unlocked.push('week-1');
    expect(importSave(exportSave(s))).toEqual(s);
    expect(importSave(JSON.stringify({ version: 1, runs: 2, best: {}, history: [] }))!.career.calls).toBe(2);
    expect(importSave('not json')).toBeNull();
    expect(importSave('{"hello":1}')).toBeNull();
    expect(importSave('[]')).toBeNull();
  });
});
