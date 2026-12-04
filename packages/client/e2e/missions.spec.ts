import { expect, menuTo, openGame, test } from './fixtures';

test('the menu lists missions from the content files and the briefing comes from the call', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'calls');
  const missions = page.locator('#missionList .mission');
  // The list grows with every content pass; the first call and its briefing are what this test is about.
  await expect(missions.first()).toHaveAttribute('aria-checked', 'true');
  await expect(missions.first()).toContainText('01');
  expect(await missions.count()).toBeGreaterThanOrEqual(16);
  await expect(page.locator('#missionSub')).toHaveText('Mission 01 — Traffic stop, Route 9');
  const rows = page.locator('#briefRows .row');
  await expect(rows).toHaveCount(5);
  await expect(rows.nth(1)).toContainText('Route 9 at mile marker 14');
  await page.screenshot({ path: 'test-results/missions-menu.png' });

  // Picking mission 2 swaps the briefing and is remembered.
  await missions.nth(1).click();
  await expect(missions.nth(1)).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('#missionSub')).toHaveText('Mission 02 — Domestic disturbance, Alder Court 3B');
  await expect(rows.nth(1)).toContainText('Alder Court apartments, unit 3B');
  await page.screenshot({ path: 'test-results/missions-menu-2.png' });
  await page.reload();
  await expect(page.locator('#missionSub')).toHaveText(/Mission 02/);

  // A stale mission id in saved settings falls back to the first mission.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}') as Record<string, unknown>;
    localStorage.setItem('ci-settings-v1', JSON.stringify({ ...s, mission: 'gone' }));
  });
  await page.reload();
  await expect(page.locator('#missionSub')).toHaveText(/Mission 01/);
  await page.evaluate(() => window.__ci.start({ seed: 1, driverMode: 'comply' }));
  expect(await page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(errors).toEqual([]);
});

test('every call the call generator builds starts and plays, the alley one in the alley', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const ids = [
    'noise-complaint',
    'drunk-disorderly',
    'alley-prowler',
    'pump-dispute',
    'park-streaker',
    'hedge-feud',
    'gamer-welfare',
  ];
  for (const id of ids) {
    await page.evaluate((m) => window.__ci.start({ seed: 3, mission: m, driverMode: 'comply' }), id);
    expect(await page.evaluate(() => window.__ci.mode()), id).toBe('play');
    await page.waitForTimeout(1500);
    if (id === 'alley-prowler') await page.screenshot({ path: 'test-results/alley-prowler.png' });
  }
  expect(errors).toEqual([]);
});
