import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildCatalog, IncidentSchema, type Incident } from '@ci/shared';
import {
  caseEnding,
  caseUnlocked,
  casesOf,
  computeReview,
  createWorld,
  endingsText,
  matchesWhen,
  RANKS,
  stampCase,
  toRecording,
  type Review,
} from '../src/index';
import { run } from './helpers';

const dir = new URL('../../../content/incidents/', import.meta.url);
const incidents = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => IncidentSchema.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))));
const folder = (name: string) =>
  readdirSync(new URL(`../../../content/${name}/`, import.meta.url))
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(`../../../content/${name}/${f}`, import.meta.url), 'utf8')));
const levels = buildCatalog(folder('levels'), folder('incidents')).levels;
const cases = casesOf(incidents);

/** A review of a call that went by the book; tests change what they care about. */
const base = (o: Partial<Review> = {}): Review => ({
  score: 90,
  grade: 'A',
  items: [],
  outcome: 'Suspect in custody',
  verdict: { text: '', tone: 'none' },
  truth: { label: '', text: '' },
  duration: 60,
  cmds: 3,
  shots: 0,
  hits: 0,
  dead: false,
  injured: false,
  fled: false,
  officerDown: false,
  cuffed: true,
  unjustified: 0,
  tased: false,
  sprayed: 0,
  driverShots: 0,
  objectives: [],
  civilians: [],
  civiliansHitByOfficer: 0,
  ...o,
});

describe('the case board content', () => {
  test('there are six cases, one per slot, opened by rising ranks starting at the first', () => {
    expect(cases.map((c) => c.case.slot)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(cases[0]!.case.rank).toBe(0);
    const ranks = cases.map((c) => c.case.rank);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    expect(new Set(ranks).size).toBe(6);
    for (const r of ranks) expect(r).toBeLessThan(RANKS.length);
  });

  test('every case has a teaser, a file, and three or more endings with a catch-all last', () => {
    for (const c of cases) {
      expect(c.case.teaser.length).toBeGreaterThan(20);
      expect(c.case.blurb.length).toBeGreaterThan(40);
      expect(c.case.endings.length).toBeGreaterThanOrEqual(3);
      expect(new Set(c.case.endings.map((e) => e.id)).size).toBe(c.case.endings.length);
      expect(c.case.endings.at(-1)!.when).toEqual({});
    }
  });

  test('each case names its people and sets their temperaments', () => {
    for (const c of cases) {
      expect(c.roles.driver.temper, c.id).toBeDefined();
      expect(c.roles.driver.label, c.id).toBeTruthy();
    }
  });

  test.each(cases.map((c) => [c.id, c] as const))(
    '%s plays: the set temperaments hold and it runs',
    (_id, inc) => {
      for (const mode of ['comply', 'fight', 'flee'] as const) {
        const w = createWorld(levels[inc.level]!, inc, { seed: 7, driverMode: mode, twists: 'random' });
        expect(w.driver.temper.kind).toBe(inc.roles.driver.temper);
        inc.roles.extras?.forEach((e, i) => {
          if (e.temper) expect(w.extras[i]!.temper.kind).toBe(e.temper);
        });
        run(w, 12);
        const r = computeReview(toRecording(w));
        expect(caseEnding(inc.case, r)).not.toBeNull();
      }
    },
    30_000,
  );

  test('every ending of every case can be earned by some review', () => {
    for (const c of cases) {
      const reached = new Set<string>();
      for (const cuffed of [true, false])
        for (const fled of [true, false])
          for (const dead of [true, false])
            for (const shots of [0, 2])
              for (const outcome of ['Suspect in custody', 'Medical aid given, EMS en route', 'Call cleared'])
                for (const co of ['safe', 'hurt', 'left'] as const)
                  for (const ex of ['custody', 'fled'] as const)
                    for (const done of ['done', 'open'] as const)
                      for (const gDone of ['done', 'open'] as const) {
                        const r = base({
                          cuffed,
                          fled,
                          dead,
                          shots,
                          outcome,
                          civilians: ['grandson', 'otherMan', 'clerk', 'sister'].map((id) => ({
                            id,
                            name: id,
                            outcome: co,
                          })),
                          extras: c.roles.extras?.map((e) => ({ label: e.label, outcome: ex })) ?? [],
                          objectives: [
                            { id: 'help', text: 'help', status: done },
                            { id: 'grandson', text: 'grandson', status: gDone },
                          ],
                        });
                        reached.add(caseEnding(c.case, r)!.id);
                      }
      expect([...reached].sort(), c.id).toEqual(c.case.endings.map((e) => e.id).sort());
    }
  });
});

describe('case rules', () => {
  const c = cases[2]!.case;
  test('a case opens at its rank and not before; the developer can open all', () => {
    expect(caseUnlocked(c, RANKS[c.rank]!.xp)).toBe(true);
    expect(caseUnlocked(c, RANKS[c.rank]!.xp - 1)).toBe(false);
    expect(caseUnlocked(c, 0, true)).toBe(true);
    expect(caseUnlocked(cases[0]!.case, 0)).toBe(true);
  });

  test('a rule asks for everything it lists', () => {
    expect(matchesWhen({}, base())).toBe(true);
    expect(matchesWhen({ cuffed: true, shotsMax: 0 }, base({ shots: 1 }))).toBe(false);
    expect(matchesWhen({ gradeAtLeast: 'B' }, base({ grade: 'C' }))).toBe(false);
    expect(matchesWhen({ gradeAtMost: 'B' }, base({ grade: 'C' }))).toBe(true);
    expect(matchesWhen({ outcome: ['Medical'] }, base({ outcome: 'Medical aid given' }))).toBe(true);
    expect(matchesWhen({ civilians: [{ id: 'x', is: ['safe'] }] }, base())).toBe(false);
  });

  test('a stamp keeps the best grade and every ending found, once', () => {
    const [a, b] = cases[0]!.case.endings.map((e) => e.id);
    let s = stampCase(undefined, base({ score: 60, grade: 'C' }), a!);
    expect(s).toEqual({ grade: 'C', score: 60, endings: [a], plays: 1 });
    s = stampCase(s, base({ score: 95, grade: 'S' }), b!);
    s = stampCase(s, base({ score: 40, grade: 'D' }), b!);
    expect(s).toEqual({ grade: 'S', score: 95, endings: [a, b], plays: 3 });
    expect(endingsText(cases[0]!.case, s)).toBe(`2 of ${cases[0]!.case.endings.length} endings found`);
    expect(endingsText(cases[0]!.case, undefined)).toBe(
      `0 of ${cases[0]!.case.endings.length} endings found`,
    );
  });

  test('a call that is not a case has no ending', () => {
    const plain = incidents.find((i: Incident) => !i.case)!;
    expect(caseEnding(plain.case, base())).toBeNull();
  });
});
