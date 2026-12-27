import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

const SHOTS = process.env.CAREER_SHOTS ?? '';
const shot = (page: Page, name: string) =>
  SHOTS ? page.screenshot({ path: `${SHOTS}career-${name}.png` }) : Promise.resolve(undefined);

/** A save in the current format, with a little XP and optional entries, written before the page loads. */
async function seed(page: Page, xp: number, extra: object = {}) {
  await page.addInitScript(
    ([xp, extra]) => {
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
          campaign: { progress: {}, unlocked: [], flags: {} },
          personnel: { commendations: 0, complaints: 0, log: [] },
          cosmetics: { uniform: 'navy', livery: 'classic' },
          tutorials: { rideAlong: true },
          ...(extra as object),
        }),
      );
    },
    [xp, extra] as const,
  );
}

/** A quick clean arrest, ending on the review card. */
async function arrest(page: Page) {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'comply' });
    ci.input({ command: 'out' });
    ci.advance(1 / 30);
    const w = ci.world();
    w.driver.state = 'prone';
    w.driver.pos.x = 0;
    w.driver.pos.z = 5;
    w.officer.pos.x = 0;
    w.officer.pos.z = 4;
    ci.input({ interact: true });
    ci.advance(1.8);
    ci.input({ clear: true });
    ci.advance(1 / 30);
    ci.input({});
    for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
  });
  await expect(page.locator('#review')).toBeVisible({ timeout: 60_000 });
}

test('a finished call pays XP and a promotion stamps the review', async ({ page, errors }) => {
  await seed(page, 40);
  await openGame(page);
  await expect(page.locator('#rankTitle')).toHaveText('Probationary Liability');
  await arrest(page);
  await expect(page.locator('#xpBlock')).toBeVisible();
  await expect(page.locator('#rankStamp')).toContainText('Junior Paperwork Associate');
  await expect(page.locator('#persNew')).toContainText('Commendation');
  await shot(page, 'rankup');
  const save = await page.evaluate(
    () => (window.__ci as unknown as { save(): { career: { xp: number } } }).save().career.xp,
  );
  expect(save).toBeGreaterThan(150);
  await page.reload();
  await expect(page.locator('#rankTitle')).toHaveText('Junior Paperwork Associate');
  expect(errors).toEqual([]);
});

test('the ride-along pays no XP', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.rideAlong());
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.mission.ended = true;
    ci.advance(30);
  });
  await page.waitForTimeout(500);
  const xp = await page.evaluate(
    () => (window.__ci as unknown as { save(): { career: { xp: number } } }).save().career.xp,
  );
  expect(xp).toBe(0);
  await expect(page.locator('#xpBlock')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the personnel file shows rank, tallies and the latest entries', async ({ page, errors }) => {
  await seed(page, 430, {
    personnel: {
      commendations: 7,
      complaints: 3,
      log: [
        { kind: 'complaint', text: 'Tased a man holding a burrito', at: 3, incidentId: 'x' },
        { kind: 'commendation', text: "Didn't shoot anyone (again)", at: 2, incidentId: 'x' },
        { kind: 'commendation', text: 'Bystanders survived the experience', at: 1, incidentId: 'x' },
      ],
    },
  });
  await openGame(page);
  await menuTo(page, 'personnel');
  await expect(page.locator('#persBody h1')).toHaveText('Senior Officer of Record');
  await expect(page.locator('#tallyGood b')).toHaveText('7');
  await expect(page.locator('#tallyBad b')).toHaveText('3');
  await expect(page.locator('#persLog li')).toHaveCount(3);
  await expect(page.locator('#persLog')).toContainText('burrito');
  await shot(page, 'personnel');
  expect(errors).toEqual([]);
});

test('the locker locks what the rank has not reached and remembers the pick', async ({ page, errors }) => {
  await seed(page, 700);
  await openGame(page);
  await menuTo(page, 'locker');
  const card = (kind: string, id: string) => page.locator(`.lockCard[data-kind=${kind}][data-id=${id}]`);
  await expect(card('livery', 'gold')).toBeDisabled();
  await expect(card('uniform', 'gold')).toBeDisabled();
  await expect(card('livery', 'classic')).toHaveAttribute('data-state', 'on');
  await card('livery', 'retro').click();
  await card('uniform', 'tactical').click();
  await expect(card('livery', 'retro')).toHaveAttribute('data-state', 'on');
  await expect(card('uniform', 'tactical')).toHaveAttribute('data-state', 'on');
  await expect(page.locator('.gearList li[data-id=pepper]')).toHaveAttribute('data-state', 'open');
  // The bean-bag shotgun is built (plan 08, L3): its rank is open at this XP.
  await expect(page.locator('.gearList li[data-id=beanbag]')).toHaveAttribute('data-state', 'open');
  await shot(page, 'locker');
  await page.reload();
  await menuTo(page, 'locker');
  await expect(card('livery', 'retro')).toHaveAttribute('data-state', 'on');
  expect(errors).toEqual([]);
});

test('pepper spray blinds a fighting suspect, and the first burst builds no new shader', async ({
  page,
  errors,
}) => {
  await seed(page, 100);
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'fight' });
    const w = ci.world();
    w.driver.exitAt = 0;
    ci.advance(4);
  });
  await page.waitForTimeout(1500);
  const before = await page.evaluate(() => window.__ci.programs());
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as {
      officer: { pos: { x: number; y: number; z: number }; yaw: number; pitch: number };
      driver: { pos: { x: number; z: number } };
    };
    const d = w.driver.pos;
    w.officer.pos = { x: d.x, y: 0, z: d.z - 2 };
    const yaw = Math.PI;
    ci.input({ weapon: 3, aim: true, yaw, pitch: -0.05 });
    ci.advance(1);
  });
  await page.waitForTimeout(1500);
  await shot(page, 'pepper-ready');
  await page.evaluate(() => {
    const ci = window.__ci;
    const yaw = Math.PI;
    // He has been stepping round you all the while: stand in front of where he is now.
    const { x, z } = ci.world().driver.pos;
    Object.assign(ci.world().officer.pos, { x, y: 0, z: z - 2 });
    ci.input({ weapon: 3, aim: true, fire: true, yaw, pitch: -0.05 });
    ci.advance(1 / 15);
    ci.input({ weapon: 3, aim: true, yaw, pitch: -0.05 });
    ci.advance(0.3);
  });
  await page.waitForTimeout(1200);
  await shot(page, 'pepper');
  const r = await page.evaluate(() => {
    const w = window.__ci.world();
    const d = w.driver as unknown as { fight?: { blind?: number } };
    return { blind: d.fight?.blind !== undefined, spray: w.events.some((e) => e.type === 'spray') };
  });
  expect(r.spray).toBe(true);
  // He is blinded first; whether he then kneels, runs or swings is up to him (pepper.test.ts).
  expect(r.blind).toBe(true);
  expect(await page.evaluate(() => window.__ci.programs())).toBe(before);
  expect(errors).toEqual([]);
});
