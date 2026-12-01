import { describe, expect, test } from 'vitest';
import { RANKS, baseXp, personnelEntries, rankIndex, reviewXp, xpProgress, type Review } from '../src/index';

const base: Review = {
  score: 100,
  grade: 'S',
  items: [],
  outcome: 'Suspect in custody',
  verdict: { text: 'No force used', tone: 'none' },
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
};
const rev = (o: Partial<Review>): Review => ({ ...base, ...o });

describe('ranks', () => {
  test('twelve ranks, rising thresholds from zero', () => {
    expect(RANKS.length).toBe(12);
    expect(RANKS[0]!.xp).toBe(0);
    for (let i = 1; i < RANKS.length; i++) expect(RANKS[i]!.xp).toBeGreaterThan(RANKS[i - 1]!.xp);
  });

  test('rankIndex steps exactly at each threshold', () => {
    expect(rankIndex(0)).toBe(0);
    expect(rankIndex(RANKS[1]!.xp - 1)).toBe(0);
    expect(rankIndex(RANKS[1]!.xp)).toBe(1);
    expect(rankIndex(1e9)).toBe(RANKS.length - 1);
  });

  test('progress through a rank, and at the top', () => {
    const p = xpProgress(RANKS[1]!.xp + 60);
    expect(p.rank).toBe(1);
    expect(p.into).toBe(60);
    expect(p.toNext).toBe(RANKS[2]!.xp - RANKS[1]!.xp - 60);
    expect(p.frac).toBeCloseTo(60 / (RANKS[2]!.xp - RANKS[1]!.xp));
    const top = xpProgress(99999);
    expect(top.frac).toBe(1);
    expect(top.toNext).toBe(0);
  });
});

describe('XP', () => {
  test('a perfect clean arrest pays the most', () => {
    const { total, parts } = reviewXp(base);
    expect(total).toBe(15 + 50 + 50 + 20 + 10);
    expect(parts.map(([t]) => t)).toContain('Clean arrest');
  });

  test('a disaster still pays something', () => {
    const r = rev({ score: 0, grade: 'F', cuffed: false, unjustified: 3, officerDown: true });
    expect(reviewXp(r).total).toBe(15);
  });

  test('unjustified shots lose the clean bonuses, grades pay in order', () => {
    const shot = reviewXp(rev({ score: 60, grade: 'D', unjustified: 1, shots: 1 }));
    const clean = reviewXp(rev({ score: 60, grade: 'D' }));
    expect(clean.total - shot.total).toBe(30);
    expect(baseXp(90, 'A')).toBeGreaterThan(baseXp(90, 'B'));
  });
});

describe('personnel file', () => {
  test('a quiet, clean arrest earns commendations and no complaints', () => {
    const e = personnelEntries(base);
    expect(e.some((x) => x.kind === 'commendation' && x.text.includes("Didn't shoot anyone"))).toBe(true);
    expect(e.filter((x) => x.kind === 'complaint')).toEqual([]);
  });

  test('shooting outside policy and hitting a bystander earn complaints', () => {
    const e = personnelEntries(
      rev({
        grade: 'D',
        shots: 2,
        unjustified: 2,
        civiliansHitByOfficer: 1,
        civilians: [{ id: 'a', name: 'Pat', outcome: 'hurt' }],
        items: [['Tased a bystander (pat)', -20]],
      }),
    );
    const bad = e.filter((x) => x.kind === 'complaint').map((x) => x.text);
    expect(bad.some((t) => t.includes('burrito'))).toBe(true);
    expect(bad.length).toBeGreaterThanOrEqual(2);
    expect(e.some((x) => x.text.includes("Didn't shoot"))).toBe(false);
  });

  test('pepper spray without a gun fired is a commendation', () => {
    const e = personnelEntries(rev({ sprayed: 1 }));
    expect(e.some((x) => x.text.includes('spicy'))).toBe(true);
  });

  test('an officer down and a runner are complaints, not commendations', () => {
    const e = personnelEntries(rev({ officerDown: true, grade: 'F', fled: true, cuffed: false }));
    expect(e.filter((x) => x.kind === 'commendation')).toEqual([]);
    expect(e.filter((x) => x.kind === 'complaint').length).toBe(2);
  });
});
