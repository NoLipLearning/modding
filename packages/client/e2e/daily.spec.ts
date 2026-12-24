import type { Page } from '@playwright/test';
import { expect, menuTo, test } from './fixtures';

/** Opens the game on a fixed UTC date, with an optional save written first. */
async function openOn(page: Page, today: string, save?: object): Promise<void> {
  if (save)
    await page.addInitScript((s) => {
      if (!localStorage.getItem('ci-save-v3')) localStorage.setItem('ci-save-v3', JSON.stringify(s));
    }, save);
  await page.goto(`/?test=1&today=${today}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

const base = (extra: object = {}) => ({
  version: 3,
  profile: { name: '', created: 1, playTime: 900 },
  career: {
    calls: 6,
    shifts: 1,
    arrests: 4,
    shotsFired: 5,
    hits: 3,
    unjustifiedShots: 1,
    suspectsKilled: 0,
    officersDown: 0,
    xp: 100,
    best: {},
  },
  history: [],
  shifts: [],
  campaign: { progress: {}, unlocked: [], flags: {} },
  personnel: { commendations: 0, complaints: 0, log: [] },
  cosmetics: { uniform: 'navy', livery: 'classic' },
  tutorials: { rideAlong: true },
  ...extra,
});
const day = (date: string, score: number, grades: string[], mods: string[]) => ({
  date,
  mods,
  score,
  grades,
  calls: grades.length,
  done: true,
  at: 1,
  practice: 0,
  practiceBest: 0,
});

type Dev = {
  shift: () => {
    opts: { mods?: string[]; daily?: string; seed: number };
    seed: number;
    radio: { who: string; text: string }[];
    patrol: { officer: { taserSpares: number; mags: number } };
  };
  save: () => { daily: { date: string; done: boolean; score: number; practice: number }[] };
};
const ci = (page: Page) => page.evaluate(() => (window as unknown as { __ci: Dev }).__ci.save());

test('the Daily panel shows the date, its two modifiers, the streak and the last seven days', async ({
  page,
  errors,
}) => {
  await openOn(
    page,
    '2026-11-30',
    base({
      daily: [
        day('2026-11-29', 88, ['A', 'B'], ['fullMoon', 'fog']),
        day('2026-11-28', 61, ['C'], ['taser5', 'donut']),
        day('2026-11-25', 40, ['D'], ['heatwave', 'manual']),
      ],
    }),
  );
  // The title screen has one line about it; the rest is on the Career screen.
  await expect(page.locator('#dailyStrip')).toContainText('Rookie Partner + Donut Run');
  await menuTo(page, 'personnel');
  const panel = page.locator('#dailyPanel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('2026-11-30');
  // 2026-11-30 rolls Rookie Partner + Donut Run for every player.
  await expect(panel.locator('.modList li')).toHaveCount(2);
  await expect(panel.locator('li[data-mod=rookie]')).toContainText('Rookie Partner');
  await expect(panel.locator('li[data-mod=donut]')).toContainText('Donut Run');
  await expect(panel.locator('#dailyResult')).toContainText('Not clocked in yet');
  // Played yesterday and the day before: a 2-day streak that is still alive.
  await expect(panel.locator('.dp-stats div').first()).toContainText('2');
  await expect(panel.locator('.dp-day')).toHaveCount(7);
  await expect(panel.locator('.dp-day[data-date="2026-11-29"]')).toContainText('88');
  await expect(panel.locator('.dp-day[data-date="2026-11-27"]')).toContainText('·');
  await page.screenshot({ path: 'test-results/daily-menu.png' });
  expect(errors).toEqual([]);
});

test('another date rolls other modifiers, and the same date always rolls the same', async ({ page }) => {
  await openOn(page, '2026-12-01');
  const strip = page.locator('#dailyStrip');
  await expect(strip).toContainText('Full Moon');
  const rolled = await strip.locator('span').textContent();
  await page.reload();
  await expect(strip.locator('span')).toHaveText(rolled!);
});

test("starting the Daily: today's seed and modifiers, an announcement card, one official run then practice", async ({
  page,
  errors,
}) => {
  await openOn(page, '2026-11-30', base());
  await page.locator('#dailyStripBtn').click();
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  const shift = await page.evaluate(() => {
    const s = (window as unknown as { __ci: Dev }).__ci.shift();
    return { mods: s.opts.mods, daily: s.opts.daily, seed: s.seed };
  });
  expect(shift).toEqual({ mods: ['rookie', 'donut'], daily: '2026-11-30', seed: 391843099 });
  const card = page.locator('#shiftCard');
  await expect(card).toContainText('Two modifiers. No refunds.');
  await expect(card).toContainText('official run');
  await expect(card).toContainText('Rookie Partner');
  await expect(card).toContainText('Donut Run');
  await page.screenshot({ path: 'test-results/daily-start-card.png' });
  // The attempt is on the books the moment it starts.
  expect((await ci(page)).daily[0]).toMatchObject({ date: '2026-11-30', done: false });

  // Walking off and starting again is practice, and says so.
  await page.evaluate(() => window.__ci.toMenu());
  await expect(page.locator('#dailyResult')).toContainText('Clocked out early');
  // (A DOM click: the shift's first software-drawn frame is slow enough to stall a real one.)
  await page.evaluate(() => document.getElementById('dailyStartBtn')!.click());
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  await expect(page.locator('#shiftCard')).toContainText('practice run');
  expect((await ci(page)).daily).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('a Daily run: the rookie talks, a call is cleared, the report has the share line and the bonus XP', async ({
  page,
  errors,
}) => {
  test.slow();
  await openOn(page, '2026-11-30', base());
  const state = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ daily: '2026-11-30', shift: { length: 900 }, driverMode: 'comply' });
    const s = ci.shift()!;
    s.nextOnViewAt = 1e9;
    s.nextCallAt = 1e9;
    ci.advance(60);
    s.nextCallAt = s.t + 0.1;
    ci.advance(0.3);
    return { who: s.radio.map((l) => l.who), seed: (s as unknown as { seed: number }).seed };
  });
  expect(state.seed).toBe(391843099);
  // The rookie partner chimes in on the radio (every 55 s on patrol).
  expect(state.who).toContain('partner');
  await page.keyboard.press('KeyY');
  await page.waitForFunction(() => window.__ci.shift()!.calls[0]?.state === 'enRoute', null, {
    timeout: 60_000,
  });
  await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const c = s.calls[0]!;
    s.patrol.officer.pos.x = c.at.x;
    s.patrol.officer.pos.z = c.at.z;
    ci.advance(0.2);
    const w = s.call!;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.advance(0.2);
    s.nextCallAt = 1e9;
    s.length = s.t + 0.1;
    ci.advance(0.3);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 60_000 });
  const line = page.locator('#shareLine');
  await expect(line).toContainText('Paid Leave PD Daily 2026-11-30 · Rookie Partner + Donut Run ·');
  await expect(line).toContainText(' pts');
  await expect(page.locator('#reportMods')).toContainText('Rookie Partner');
  await expect(page.locator('#xpBlock')).toContainText('Daily Shift filed');
  await expect(page.locator('#shareBlock')).not.toContainText('practice');
  await page.screenshot({ path: 'test-results/daily-report.png' });
  const saved = await ci(page);
  expect(saved.daily[0]).toMatchObject({ date: '2026-11-30', done: true });
  // Back at the menu the panel holds the result and a Copy button for it.
  await page.locator('#menuBtn').click();
  await expect(page.locator('#dailyResult')).toContainText('pts');
  await menuTo(page, 'personnel');
  await expect(page.locator('#dailyCopyBtn')).toBeVisible();
  await expect(page.locator('#dailyStartBtn')).toHaveText('Practice run');
  expect(errors).toEqual([]);
});

test('mutators on a normal shift: pick them on the Patrol Shift screen and they apply', async ({
  page,
  errors,
}) => {
  await openOn(page, '2026-11-30', base());
  await page.locator('#menu .home [data-go=shift]').click();
  await expect(page.locator('#menu section[data-screen=shift]')).toBeVisible();
  await expect(page.locator('#mutatorList .mutator')).toHaveCount(12);
  await page.locator('#mutatorList input[data-mod=taser5]').check();
  await page.locator('#mutatorList input[data-mod=budget]').check();
  await page.locator('#shiftBtn').click();
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  const got = await page.evaluate(() => {
    const s = (window as unknown as { __ci: Dev }).__ci.shift();
    return {
      mods: s.opts.mods,
      daily: s.opts.daily ?? null,
      spares: s.patrol.officer.taserSpares,
      mags: s.patrol.officer.mags,
    };
  });
  expect(got).toEqual({ mods: ['taser5', 'budget'], daily: null, spares: 0, mags: 1 });
  await expect(page.locator('#shiftCard')).toContainText('Taser at 5%');
  await expect(page.locator('#shiftCard')).toContainText('Budget Cuts');
  await expect(page.locator('#shiftCard')).toContainText('Mutators on');
  // A mutator shift never touches the Daily.
  expect((await ci(page)).daily).toEqual([]);
  expect(errors).toEqual([]);
});

test('Nobody Reads the Manual turns the key hints off', async ({ page, errors }) => {
  await openOn(page, '2026-11-30', base());
  const hint = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 300 }, mods: ['manual'], seed: 4 });
    ci.advance(3);
    return ci.hint();
  });
  expect(hint).toBeNull();
  expect(errors).toEqual([]);
});
