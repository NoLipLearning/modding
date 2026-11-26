import { describe, expect, test } from 'vitest';
import { createPerfGovernor, FRAME_BUDGET_MS } from '../src/perf';
import { emptySave, HISTORY, parseSave, recordRun, type RunRecord } from '../src/saves';

const feed = (g: ReturnType<typeof createPerfGovernor>, ms: number, seconds: number) => {
  const changes: string[] = [];
  for (let t = 0; t < seconds * 1000; t += ms) {
    const q = g.frame(ms);
    if (q) changes.push(q);
  }
  return changes;
};

describe('auto graphics', () => {
  test('slow frames step the preset down one at a time, with a pause between steps', () => {
    const g = createPerfGovernor('high');
    expect(feed(g, 40, 2)).toEqual([]); // needs 2 s over budget
    expect(feed(g, 40, 1)).toEqual(['medium']);
    expect(feed(g, 40, 3)).toEqual([]); // 4 s cooldown
    expect(feed(g, 40, 1)).toEqual(['low']);
    expect(feed(g, 40, 20)).toEqual([]); // nothing below low
  });

  test('fast frames step it back up only after a long calm stretch', () => {
    const g = createPerfGovernor('low');
    expect(feed(g, 6, 7)).toEqual([]);
    expect(feed(g, 6, 6)).toEqual(['medium']);
    expect(feed(g, 6, 13)).toEqual(['high']);
  });

  test('frames on budget never change anything, and one hitch is ignored', () => {
    const g = createPerfGovernor('medium');
    expect(feed(g, FRAME_BUDGET_MS, 30)).toEqual([]);
    expect(g.frame(2000)).toBeNull();
    expect(feed(g, FRAME_BUDGET_MS, 5)).toEqual([]);
    expect(g.quality).toBe('medium');
  });
});

describe('saves', () => {
  const run = (score: number, at = 1): RunRecord => ({
    incidentId: 'traffic-stop',
    score,
    grade: score >= 85 ? 'A' : 'C',
    outcome: 'Suspect in custody',
    at,
  });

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
    expect(s.runs).toBe(3);
    expect(s.best['traffic-stop']!.score).toBe(90);
    expect(s.history.map((h) => h.score)).toEqual([90, 50, 60]);
    for (let i = 0; i < 30; i++) s = recordRun(s, run(10, i)).save;
    expect(s.history).toHaveLength(HISTORY);
  });

  test('a save survives a round trip, and junk or unknown versions start fresh', () => {
    const s = recordRun(emptySave(), run(77)).save;
    expect(parseSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(parseSave(null)).toEqual(emptySave());
    expect(parseSave({ version: 9, runs: 4 })).toEqual(emptySave());
    const bad = parseSave({ version: 1, runs: -2, best: { x: { score: 'a' } }, history: [1, run(5)] });
    expect(bad.runs).toBe(0);
    expect(bad.best).toEqual({});
    expect(bad.history).toEqual([run(5)]);
  });
});
