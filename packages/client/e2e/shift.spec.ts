import { expect, openGame, test } from './fixtures';

test('a patrol shift: answer a call, run it, and get the shift report with its video', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.locator('#playBtn').waitFor();
  const offered = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
    const s = ci.shift()!;
    s.nextOnViewAt = 1e9;
    s.nextCallAt = s.t + 0.1;
    ci.advance(0.3);
    return { mode: ci.mode(), call: s.calls[0], line: s.radio.at(-1) };
  });
  expect(offered.mode).toBe('play');
  expect(offered.call?.state).toBe('offered');
  expect(offered.line?.who).toBe('dispatch');
  // The offer on the HUD, with the GPS arrow once it's taken.
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/shift-offer.png' });
  await page.keyboard.press('KeyY');
  await page.waitForFunction(() => window.__ci.shift()!.calls[0]!.state === 'enRoute', null, {
    timeout: 60_000,
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/shift-en-route.png' });

  // Arrive: the call starts at its site and the page follows into the call's world.
  const onScene = await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const c = s.calls[0]!;
    s.patrol.officer.pos.x = c.at.x;
    s.patrol.officer.pos.z = c.at.z;
    ci.advance(0.2);
    return { state: c.state, inCall: !!s.call, same: ci.world() === s.call, site: ci.world().site?.id };
  });
  expect(onScene).toMatchObject({ state: 'onScene', inCall: true, same: true });
  expect(onScene.site).toBeTruthy();

  // End the call (as if the scene were cleared) and come back on patrol with its grade.
  const back = await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const w = s.call!;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.advance(0.2);
    return { inCall: !!s.call, same: ci.world() === s.patrol, call: s.calls[0] };
  });
  expect(back).toMatchObject({ inCall: false, same: true });
  expect(back.call?.state).toBe('done');
  expect(back.call?.result?.grade).toBeTruthy();

  // End of shift: the report lists the call, and its video plays.
  await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    s.nextCallAt = 1e9;
    s.length = s.t + 0.1;
    ci.advance(0.3);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 60_000 });
  const rows = page.locator('#shiftCalls li');
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toContainText(back.call!.result!.grade);
  await expect(rows.first().locator('.newsLine')).not.toBeEmpty();
  await page.screenshot({ path: 'test-results/shift-report.png' });
  await rows.first().getByRole('button', { name: 'Video' }).click();
  await page.waitForFunction(() => window.__ci.mode() === 'video', null, { timeout: 60_000 });
  expect(errors).toEqual([]);
});

test("a new player's first shift is short, starts with Dozer, and offers the easy traffic stop first", async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.skipRideAlong());
  await page.locator('#menu .home [data-go=shift]').click();
  // The Start button sits right under the description, and the mutators fold away below it.
  await expect(page.locator('#shiftNote')).toContainText('fifteen minutes');
  await expect(page.locator('#mutatorList')).toBeHidden();
  const note = await page.locator('#shiftNote').boundingBox();
  const btn = await page.locator('#shiftBtn').boundingBox();
  const mut = await page.locator('#mutDetails').boundingBox();
  expect(btn!.y).toBeGreaterThan(note!.y);
  expect(mut!.y).toBeGreaterThan(btn!.y);
  await page.locator('#shiftBtn').click();
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  const s = await page.evaluate(() => {
    const ci = window.__ci;
    const sh = ci.shift()!;
    return { length: sh.length, first: sh.radio[0]?.who, text: sh.radio[0]?.text, next: sh.nextCallAt };
  });
  expect(s.length).toBe(900);
  expect(s.first).toBe('sergeant');
  expect(s.text).toContain("Car's right there");
  expect(s.next).toBeLessThanOrEqual(12);
  const offered = await page.evaluate(() => {
    const ci = window.__ci;
    ci.advance(13);
    return ci.shift()!.calls[0];
  });
  expect(offered?.state).toBe('offered');
  expect(offered?.incidentId).toBe('traffic-stop');
  expect(errors).toEqual([]);
});
