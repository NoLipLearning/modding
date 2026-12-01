import { describe, expect, test } from 'vitest';
import type { Review } from '@ci/sim';
import { emptySave, parseSave, recordRun, startingXp, type RunRecord } from '../src/saves';
import { wearable } from '../src/cosmetics';

const run = (n: number, grade: RunRecord['grade'] = 'B', score = 80): RunRecord => ({
  incidentId: `call${n}`,
  score,
  grade,
  outcome: 'Suspect in custody',
  at: 1000 + n,
});

const v2 = (calls: number, history: RunRecord[]) => ({
  version: 2,
  profile: { name: 'Sam', created: 5, playTime: 600 },
  career: {
    calls,
    shifts: 1,
    arrests: 4,
    shotsFired: 3,
    hits: 2,
    unjustifiedShots: 1,
    suspectsKilled: 0,
    officersDown: 0,
    best: {},
  },
  history,
  shifts: [],
  campaign: { progress: {}, unlocked: ['x'], flags: { a: true } },
  tutorials: { rideAlong: true },
});

describe('save migration to v3', () => {
  test('a v2 save keeps its stats and gets starting XP from its history', () => {
    const s = parseSave(v2(2, [run(1), run(2, 'A', 90)]));
    expect(s.version).toBe(3);
    expect(s.career.arrests).toBe(4);
    expect(s.career.shotsFired).toBe(3);
    expect(s.profile.name).toBe('Sam');
    expect(s.campaign.unlocked).toEqual(['x']);
    expect(s.tutorials.rideAlong).toBe(true);
    expect(s.career.xp).toBe(startingXp(s));
    expect(s.career.xp).toBeGreaterThan(100);
    expect(s.personnel).toEqual({ commendations: 0, complaints: 0, log: [] });
    expect(s.cosmetics).toEqual({ uniform: 'navy', livery: 'classic' });
  });

  test('calls older than the history count at the history average', () => {
    const h = [run(1), run(2)];
    const few = parseSave(v2(2, h)).career.xp;
    const many = parseSave(v2(12, h)).career.xp;
    expect(many).toBe(few * 6);
  });

  test('a v3 save is read back as it was written, without a second migration', () => {
    const s = emptySave();
    s.career.xp = 321;
    s.personnel.commendations = 2;
    s.cosmetics.livery = 'retro';
    const back = parseSave(JSON.parse(JSON.stringify(s)));
    expect(back).toEqual(s);
  });

  test('junk in the new fields is cleaned up', () => {
    const s = parseSave({
      ...emptySave(),
      career: { ...emptySave().career, xp: -5 },
      personnel: { commendations: 'x', complaints: 2.7, log: [{ kind: 'nope' }] },
      cosmetics: { uniform: 5 },
    });
    expect(s.career.xp).toBe(0);
    expect(s.personnel.complaints).toBe(2);
    expect(s.personnel.log).toEqual([]);
    expect(s.cosmetics.uniform).toBe('navy');
  });
});

describe('XP and the personnel file on a finished call', () => {
  const review = {
    score: 100,
    grade: 'S',
    items: [],
    outcome: 'Suspect in custody',
    shots: 0,
    hits: 0,
    dead: false,
    cuffed: true,
    unjustified: 0,
    sprayed: 0,
    tased: false,
    fled: false,
    officerDown: false,
    civilians: [],
    civiliansHitByOfficer: 0,
    duration: 60,
  } as unknown as Review;

  test('recordRun pays XP, logs entries and reports a promotion', () => {
    const s = emptySave();
    s.career.xp = 70;
    const r = recordRun(s, run(1, 'S', 100), review);
    expect(r.gain!.xp).toBe(135);
    expect(r.gain!.from).toBe(0);
    expect(r.gain!.to).toBeGreaterThan(0);
    expect(r.save.career.xp).toBe(205);
    expect(r.save.personnel.commendations).toBeGreaterThan(0);
    expect(r.save.personnel.log[0]!.kind).toBe('commendation');
  });

  test('a call with no review (old data) pays nothing', () => {
    const r = recordRun(emptySave(), run(1));
    expect(r.gain).toBeNull();
    expect(r.save.career.xp).toBe(0);
  });
});

describe('cosmetics', () => {
  test('locked picks fall back to the standard issue; unlocked ones stay', () => {
    expect(wearable({ uniform: 'gold', livery: 'gold' }, 0)).toEqual({ uniform: 'navy', livery: 'classic' });
    expect(wearable({ uniform: 'gold', livery: 'gold' }, 9)).toEqual({ uniform: 'gold', livery: 'gold' });
    expect(wearable({ uniform: 'nope', livery: 'nope' }, 9)).toEqual({ uniform: 'navy', livery: 'classic' });
  });
});
