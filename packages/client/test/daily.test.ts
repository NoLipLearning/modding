import { describe, expect, test } from 'vitest';
import { dailyMods, dailySeed, type Shift } from '@ci/sim';
import {
  bestStreak,
  currentStreak,
  daysAgo,
  dailyOf,
  gradeText,
  lastDays,
  shareLine,
  todayUtc,
  utcDate,
} from '../src/daily';
import {
  beginDaily,
  dailyBest,
  dailyVsBest,
  emptySave,
  parseSave,
  isFirstShift,
  recordShift,
  shiftBonuses,
  type DailyRecord,
} from '../src/saves';

describe('daily dates', () => {
  test('a UTC date gives the same seed and modifiers no matter the clock', () => {
    const d = dailyOf('2026-11-30');
    expect(d).toEqual({ date: '2026-11-30', seed: dailySeed('2026-11-30'), mods: dailyMods('2026-11-30') });
    expect(utcDate(Date.UTC(2026, 10, 30, 23, 59, 59))).toBe('2026-11-30');
    expect(utcDate(Date.UTC(2026, 11, 1, 0, 0, 0))).toBe('2026-12-01');
    expect(todayUtc(Date.UTC(2026, 10, 30, 12))).toBe('2026-11-30');
  });

  test('daysAgo crosses months and years', () => {
    expect(daysAgo('2026-12-01', 1)).toBe('2026-11-30');
    expect(daysAgo('2027-01-01', 1)).toBe('2026-12-31');
    expect(daysAgo('2024-03-01', 1)).toBe('2024-02-29');
    expect(daysAgo('2026-11-30', -1)).toBe('2026-12-01');
  });
});

describe('streaks', () => {
  const days = ['2026-11-30', '2026-11-29', '2026-11-28', '2026-11-25', '2026-11-24'];
  test('counts consecutive days back from today', () => {
    expect(currentStreak(days, '2026-11-30')).toBe(3);
    expect(currentStreak([], '2026-11-30')).toBe(0);
  });
  test("a streak survives until today is over: yesterday's run still counts, a gap breaks it", () => {
    expect(currentStreak(days.slice(1), '2026-11-30')).toBe(2);
    expect(currentStreak(days.slice(1), '2026-12-01')).toBe(0);
    expect(currentStreak(['2026-11-25'], '2026-11-30')).toBe(0);
  });
  test('duplicates and order do not matter; the best streak is the longest run', () => {
    expect(currentStreak([...days, ...days].reverse(), '2026-11-30')).toBe(3);
    expect(bestStreak(days)).toBe(3);
    expect(bestStreak(['2026-12-31', '2027-01-01', '2027-01-02', '2026-12-01'])).toBe(3);
    expect(bestStreak([])).toBe(0);
  });
});

describe('the share line and last seven days', () => {
  test('reads like a daily puzzle result', () => {
    expect(shareLine('2026-11-30', ['fullMoon', 'rookie'], ['A', 'A', 'B'], 84)).toBe(
      'Paid Leave PD Daily 2026-11-30 · Full Moon + Rookie Partner · A A B · 84 pts',
    );
    expect(shareLine('2026-11-30', ['donut'], [], 0, true)).toBe(
      'Paid Leave PD Daily 2026-11-30 (practice) · Donut Run · - · 0 pts',
    );
    expect(gradeText(Array(10).fill('B'))).toBe('B B B B B B B B +2');
  });

  const rec = (date: string): DailyRecord => ({
    date,
    mods: ['rookie'],
    score: 70,
    grades: ['B'],
    calls: 1,
    done: true,
    at: 1,
    practice: 0,
    practiceBest: 0,
  });
  test('seven days, newest first, with the records that exist', () => {
    const rows = lastDays([rec('2026-11-30'), rec('2026-11-27')], '2026-11-30');
    expect(rows.map((r) => r.date)).toEqual([
      '2026-11-30',
      '2026-11-29',
      '2026-11-28',
      '2026-11-27',
      '2026-11-26',
      '2026-11-25',
      '2026-11-24',
    ]);
    expect(rows.map((r) => !!r.rec)).toEqual([true, false, false, true, false, false, false]);
  });
});

const call = (n: number, score: number, took: number) => ({
  n,
  incidentId: `c${n}`,
  offeredAt: 0,
  acceptedAt: 10,
  endedAt: 10 + took,
  result: { score, grade: score >= 85 ? 'A' : 'B', outcome: 'ok' },
});
const shiftOf = (calls: object[], mods: string[] = [], daily?: string) =>
  ({ t: 900, calls, opts: { mods, ...(daily ? { daily } : {}) } }) as unknown as Shift;

describe('the daily in the save', () => {
  test('the first start of a date is official, a second is practice, and starting does not re-write it', () => {
    const a = beginDaily(emptySave(), '2026-11-30', ['rookie', 'donut'], 5);
    expect(a.official).toBe(true);
    expect(a.save.daily).toHaveLength(1);
    expect(a.save.daily[0]).toMatchObject({ date: '2026-11-30', done: false, score: 0 });
    const b = beginDaily(a.save, '2026-11-30', ['rookie', 'donut'], 9);
    expect(b.official).toBe(false);
    expect(b.save).toBe(a.save);
  });

  test('the official run sets the day; practice counts but never replaces it', () => {
    const mods = ['rookie', 'donut'] as const;
    let save = beginDaily(emptySave(), '2026-11-30', [...mods], 5).save;
    save = recordShift(save, shiftOf([call(1, 80, 100), call(2, 90, 100)], [...mods], '2026-11-30'), 100, {
      date: '2026-11-30',
      official: true,
    });
    expect(save.daily[0]).toMatchObject({ done: true, score: 85, grades: ['B', 'A'], calls: 2, practice: 0 });
    save = recordShift(save, shiftOf([call(1, 99, 100)], [...mods], '2026-11-30'), 200, {
      date: '2026-11-30',
      official: false,
    });
    expect(save.daily).toHaveLength(1);
    expect(save.daily[0]).toMatchObject({ score: 85, practice: 1, practiceBest: 99, done: true });
    // A normal shift leaves the daily alone.
    const plain = recordShift(save, shiftOf([call(1, 50, 100)]), 300);
    expect(plain.daily).toEqual(save.daily);
  });

  test('walking off an official run leaves a zero-point record for the day', () => {
    const save = beginDaily(emptySave(), '2026-11-30', ['fog', 'taser5'], 5).save;
    expect(save.daily[0]).toMatchObject({ done: false, score: 0, grades: [] });
  });

  test('modifier XP: Donut Run for quick clears, +50% for the manual, a filing bonus on the official daily', () => {
    const quick = shiftOf([call(1, 80, 100), call(2, 80, 500)], ['donut']);
    expect(shiftBonuses(quick)).toEqual([['Donut Run: quick clear', 20]]);
    const manual = shiftBonuses(shiftOf([call(1, 80, 500)], ['manual']));
    expect(manual).toHaveLength(1);
    expect(manual[0]![1]).toBeGreaterThan(10);
    const daily = shiftBonuses(shiftOf([call(1, 80, 500)], [], '2026-11-30'), {
      date: '2026-11-30',
      official: true,
    });
    expect(daily).toEqual([['Daily Shift filed', 25]]);
    expect(
      shiftBonuses(shiftOf([call(1, 80, 500)], [], '2026-11-30'), { date: '2026-11-30', official: false }),
    ).toEqual([]);
    expect(shiftBonuses(shiftOf([], [], '2026-11-30'), { date: '2026-11-30', official: true })).toEqual([]);
    // The bonus lands in the career's XP, through the same path as a call's.
    // A veteran: the rookie floor would hide the difference on the first three shifts.
    const vet = () => ({ ...emptySave(), career: { ...emptySave().career, shifts: 3 } });
    const base = recordShift(vet(), shiftOf([call(1, 80, 100)]), 1).career.xp;
    const donut = recordShift(vet(), shiftOf([call(1, 80, 100)], ['donut']), 1).career.xp;
    expect(donut - base).toBe(20);
  });

  test('a saved daily is read back; junk and duplicates are cleaned up', () => {
    let save = beginDaily(emptySave(), '2026-11-30', ['rookie', 'donut'], 5).save;
    save = beginDaily(save, '2026-11-29', ['heatwave', 'fog'], 4).save;
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
    expect(save.daily.map((d) => d.date)).toEqual(['2026-11-30', '2026-11-29']);
    const junk = parseSave({
      ...emptySave(),
      daily: [
        { date: 'yesterday' },
        save.daily[0],
        save.daily[0],
        { ...save.daily[1], mods: ['nope', 'fog'] },
        4,
      ],
    });
    expect(junk.daily.map((d) => d.date)).toEqual(['2026-11-30', '2026-11-29']);
    expect(junk.daily[1]!.mods).toEqual(['fog']);
    expect(parseSave({ ...emptySave(), daily: 'x' }).daily).toEqual([]);
  });
});

describe('the Daily score to beat', () => {
  const day = (date: string, score: number, done = true): DailyRecord => ({
    date,
    mods: [],
    score,
    grades: [],
    calls: 1,
    done,
    at: 0,
    practice: 0,
    practiceBest: 0,
  });
  test('the best is the highest finished official run; walked-off days never count', () => {
    const save = {
      ...emptySave(),
      daily: [day('2026-12-01', 70), day('2026-12-02', 95, false), day('2026-12-03', 82)],
    };
    expect(dailyBest(save)?.date).toBe('2026-12-03');
    expect(dailyBest(save, '2026-12-03')?.score).toBe(70);
    expect(dailyBest(emptySave())).toBeNull();
  });
  test('today is a new best only when it beats every earlier day', () => {
    const save = { ...emptySave(), daily: [day('2026-12-03', 82), day('2026-12-01', 70)] };
    expect(dailyVsBest(save, '2026-12-03')).toMatchObject({ newBest: true, prev: { score: 70 } });
    const worse = { ...emptySave(), daily: [day('2026-12-03', 60), day('2026-12-01', 70)] };
    expect(dailyVsBest(worse, '2026-12-03').newBest).toBe(false);
    const first = { ...emptySave(), daily: [day('2026-12-03', 50)] };
    expect(dailyVsBest(first, '2026-12-03')).toEqual({ prev: null, newBest: true });
    const unfinished = { ...emptySave(), daily: [day('2026-12-03', 0, false)] };
    expect(dailyVsBest(unfinished, '2026-12-03').newBest).toBe(false);
  });
});

test('free roam is not a shift served: a new player still gets their first one', () => {
  const roam = shiftOf([call(1, 80, 100)]);
  (roam.opts as { freeRoam?: boolean }).freeRoam = true;
  const s = recordShift(emptySave(), roam, 1);
  expect(s.career.shifts).toBe(0);
  expect(s.shifts[0]?.rookie).toBeUndefined();
  expect(isFirstShift(s)).toBe(true);
  expect(isFirstShift(recordShift(s, shiftOf([call(1, 80, 100)]), 2))).toBe(false);
});
