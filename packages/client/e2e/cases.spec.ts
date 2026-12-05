import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

const SHOTS = process.env.CASE_SHOTS ?? '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1 });
const shot = (page: Page, name: string) =>
  SHOTS ? page.screenshot({ path: `${SHOTS}${name}.png` }) : Promise.resolve(undefined);

type Stamp = { grade: string; endings: string[]; plays: number };
type SaveView = { career: { xp: number }; campaign: { progress: Record<string, Stamp> } };
const readSave = (page: Page) => page.evaluate(() => (window.__ci as unknown as { save(): SaveView }).save());

/** A save at some XP with the ride-along done. */
async function seed(page: Page, xp: number) {
  await page.addInitScript((xp) => {
    if (localStorage.getItem('ci-save-v3')) return;
    localStorage.setItem(
      'ci-save-v3',
      JSON.stringify({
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
          xp,
          best: {},
        },
        history: [],
        shifts: [],
        daily: [],
        campaign: { progress: {}, unlocked: [], flags: {} },
        personnel: { commendations: 0, complaints: 0, log: [] },
        cosmetics: { uniform: 'navy', livery: 'classic' },
        tutorials: { rideAlong: true },
      }),
    );
  }, xp);
}

/** Plays a case to its review: the suspect goes down and is cuffed, or the officer walks away, then the call ends. */
async function playCase(page: Page, id: string, mode: 'comply' | 'walkAway') {
  await page.evaluate(
    ([id, mode]) => {
      const ci = window.__ci;
      ci.start({ seed: 5, mission: id, driverMode: 'comply' });
      ci.input({ command: 'out' });
      ci.advance(1 / 30);
      const w = ci.world();
      if (mode === 'comply') {
        w.driver.state = 'prone';
        w.driver.pos.x = 0;
        w.driver.pos.z = 5;
        w.officer.pos.x = 0;
        w.officer.pos.z = 4;
        ci.input({ interact: true });
        ci.advance(1.8);
        ci.input({ clear: true });
        ci.advance(1 / 30);
      } else {
        // The officer calls it in without an arrest.
        w.mission.ended = true;
      }
      ci.input({});
      for (let i = 0; i < 400 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
    },
    [id, mode] as const,
  );
  await expect(page.locator('#caseClosed')).toBeVisible({ timeout: 60_000 });
}

test('the case board shows one open case and five locked with teasers and the rank they need', async ({
  page,
  errors,
}) => {
  await seed(page, 0);
  await openGame(page);
  await expect(page.locator('#casesNote')).toContainText('1 of 14 cases open');
  await menuTo(page, 'cases');
  await expect(page.locator('.caseCard')).toHaveCount(14);
  await expect(page.locator('.caseCard.open')).toHaveCount(1);
  await expect(page.locator('.caseCard.locked')).toHaveCount(13);
  await expect(page.locator('.caseCard').first()).toContainText('The Mailbox Bandit');
  const second = page.locator('.caseCard.locked').first();
  await expect(second).toContainText('needs rank: Junior Paperwork Associate');
  await expect(second).toContainText('Chief');
  await expect(page.locator('.caseCard.locked button')).toHaveCount(0);
  await expect(page.locator('.corkboard .string path')).toHaveCount(13);
  await page.setViewportSize({ width: 1280, height: 1000 });
  await shot(page, 'case-board');
  expect(errors).toEqual([]);
});

test('a rank opens the next case, and the developer switch opens all of them', async ({ page, errors }) => {
  await seed(page, 80);
  await openGame(page);
  await menuTo(page, 'cases');
  await expect(page.locator('.caseCard.open')).toHaveCount(2);
  await page.locator('#menu section[data-screen=cases] .back').click();
  await menuTo(page, 'dev');
  await page.locator('#devAllCases').check();
  await page.locator('#menu section[data-screen=dev] .back').click();
  await menuTo(page, 'cases');
  await expect(page.locator('.caseCard.open')).toHaveCount(14);
  expect(errors).toEqual([]);
});

test('finishing a case stamps it, names the ending, and a different run finds another ending', async ({
  page,
  errors,
}) => {
  test.slow();
  await seed(page, 0);
  await openGame(page);
  await playCase(page, 'case-mailbox-bandit', 'comply');
  const first = (await page.locator('#caseClosed h2').textContent())!;
  await expect(page.locator('#caseClosed')).toContainText('New ending');
  await expect(page.locator('#caseClosed')).toContainText('1 of 4 endings found');
  await page.evaluate(() => window.__ci.input({ pitch: 0 }));
  await shot(page, 'case-review');
  let save = await readSave(page);
  expect(save.campaign.progress['case-mailbox-bandit']!.endings).toHaveLength(1);

  await playCase(page, 'case-mailbox-bandit', 'walkAway');
  const second = (await page.locator('#caseClosed h2').textContent())!;
  expect(second).not.toBe(first);
  save = await readSave(page);
  expect(save.campaign.progress['case-mailbox-bandit']!.endings).toHaveLength(2);
  expect(save.campaign.progress['case-mailbox-bandit']!.plays).toBe(2);

  await page.evaluate(() => window.__ci.toMenu());
  await menuTo(page, 'cases');
  await expect(page.locator('.caseCard.open .caseCount').first()).toContainText('2 of 4 endings found');
  await expect(page.locator('.caseCard.open .caseStamp').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('a case in play: its named people, set mood and briefing', async ({ page, errors }) => {
  await seed(page, 0);
  await openGame(page);
  await page.evaluate(() =>
    window.__ci.start({ seed: 9, mission: 'case-mailbox-bandit', driverMode: 'random' }),
  );
  const info = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as {
      incident: { id: string; title: string };
      driver: { temper: { kind: string } };
      extras: { extra: { label: string }; temper: { kind: string } }[];
    };
    return {
      title: w.incident.title,
      mood: w.driver.temper.kind,
      extras: w.extras.map((e) => [e.extra.label, e.temper.kind]),
    };
  });
  expect(info.title).toBe('Case: The Mailbox Bandit');
  expect(info.mood).toBe('nervous');
  expect(info.extras).toEqual([['Lookout (his mom)', 'calm']]);
  await page.evaluate(() => {
    window.__ci.input({ pitch: 0 });
    window.__ci.advance(4);
  });
  await page.waitForTimeout(400);
  await shot(page, 'case-in-play');
  expect(errors).toEqual([]);
});
