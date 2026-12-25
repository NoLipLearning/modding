import { drawnFrames, expect, openGame, test } from './fixtures';

type TW = {
  t: number;
  officer: { pos: { x: number; y: number; z: number }; yaw: number };
  driver: {
    state: string;
    pos: { x: number; z: number };
    exitAt: number;
    beatAt: number;
    temper: { kind: string; start: string };
    mood: { fear: number; anger: number; panic: number; deception: number };
    lastCmd: number;
  };
  events: { type: string; to?: string; text?: string; who?: string }[];
};

/** Brings a call to the point where the suspect stands in front of the officer, who covers him from a few metres. */
async function standOff(page: import('@playwright/test').Page, temper: string): Promise<void> {
  await page.evaluate((k) => {
    const ci = window.__ci;
    ci.start({ seed: 11, driverMode: 'comply', temper: k });
    const w = ci.world() as unknown as TW;
    w.driver.exitAt = 0;
    w.driver.beatAt = 9999;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.officer.pos = { x: w.driver.pos.x + 3.2, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    // Playwright clicks move the mouse; look level for the shot.
    (window as unknown as { __yaw: number }).__yaw = yaw;
    ci.input({ yaw, pitch: 0 });
    ci.advance(1.5);
  }, temper);
}

test('how a person seems: drunk sways, the notebook says how he seems', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await standOff(page, 'drunk');
  expect(await page.evaluate(() => (window.__ci.world() as unknown as TW).driver.temper.kind)).toBe('drunk');
  await page.keyboard.press('KeyJ');
  await page.evaluate(() => window.__ci.advance(0.2));
  await page.evaluate(() =>
    window.__ci.input({ yaw: (window as unknown as { __yaw: number }).__yaw, pitch: 0 }),
  );
  await page.screenshot({ path: 'test-results/temper-drunk.png' });
  expect(errors).toEqual([]);
});

test('a hostile person talked down: the officer hears "calming down"', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await standOff(page, 'hostile');
  // The clock only moves by `advance` from here: the caption stays up however slow the machine is.
  await page.evaluate(() => (window.__ci as unknown as { freeze(on: boolean): void }).freeze(true));
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as TW;
    w.driver.lastCmd = w.t;
    w.driver.mood.anger = 12;
    w.driver.mood.panic = 8;
    ci.advance(1);
    ci.input({ yaw: (window as unknown as { __yaw: number }).__yaw, pitch: 0 });
  });
  await expect
    .poll(() =>
      page.evaluate(() => (window.__ci.world() as unknown as TW).events.find((e) => e.type === 'mood')),
    )
    .toMatchObject({ to: 'calm' });
  await page.evaluate(() => window.__ci.advance(0.3));
  // The game reads new lines when it draws.
  await drawnFrames(page, 1);
  expect(await page.evaluate(() => window.__ci.captions().some((c) => /calming down/.test(c.text)))).toBe(
    true,
  );
  await page.screenshot({ path: 'test-results/temper-flip.png' });
  expect(errors).toEqual([]);
});
