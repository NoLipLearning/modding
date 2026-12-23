import { expect, noScript, openGame, test } from './fixtures';

type Fact = {
  id: string;
  lying: boolean;
  claim: string;
  said: boolean;
  caught: boolean;
  ev: { src: string }[];
};
/** The parts of the world this test reads and sets. */
type DW = {
  officer: { pos: { x: number; y: number; z: number }; yaw: number };
  driver: { state: string; exitAt: number; pos: { x: number; z: number }; story: { facts: Fact[] } };
  events: { type: string; id?: string }[];
};

/**
 * The conversation system end to end (docs/dialogue.md): ask for ID through the quick list, hear a
 * fake name, see the notebook flag it, and call it out.
 */
test('asking questions fills the notebook and a lie can be called out', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 11, driverMode: 'comply' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as DW;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    // Whatever was rolled, this driver gives a fake name (the test is about the screen, not the dice).
    const name = w.driver.story.facts.find((f) => f.id === 'name')!;
    name.lying = true;
    name.claim = 'Mike Cole';
    w.officer.pos = { x: w.driver.pos.x + 2.2, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    ci.input({ yaw, pitch: -0.05 });
    ci.advance(0.5);
  });
  // "Know why I stopped you?" leads the quick list under the sights: scroll to it, tap T.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as { t: number; floor: { freeAt: { talk: number } } };
    // Let the opening exchange finish before the real keyboard tap.
    ci.advance(1.3);
    for (let i = 0; i < 900 && w.t < w.floor.freeAt.talk; i++) ci.advance(1 / 30);
  });
  await page.mouse.move(640, 360);
  const quick = () => page.evaluate(() => window.__ci.wheel().quick);
  await expect.poll(async () => (await quick()).lines).toContain('ask:why');
  // Capturing a slow WebGL frame can outlast the quick menu's selection timeout.
  await page.screenshot({ path: 'test-results/dialogue-quick.png' });
  const { lines, sel } = await quick();
  const target = lines.indexOf('ask:why');
  expect(target).toBeGreaterThanOrEqual(0);
  for (let i = 0; i < (target - sel + lines.length) % lines.length; i++) await page.mouse.wheel(0, 120);
  await expect
    .poll(async () => {
      const menu = await quick();
      return menu.lines[menu.sel];
    })
    .toBe('ask:why');
  await page.keyboard.press('KeyT');
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window.__ci.world() as unknown as DW).events.some((e) => e.type === 'ask' && e.id === 'why'),
      ),
    )
    .toBe(true);
  const ask = async (id: string) =>
    page.evaluate((q) => {
      const ci = window.__ci;
      const w = ci.world() as unknown as DW;
      const look = { yaw: w.officer.yaw, pitch: -0.05 };
      // Lines take their turns: wait until the last question and its answer have been said.
      const f = (w as unknown as { floor: { freeAt: { talk: number }; waiting: unknown[] } }).floor;
      const t = () => (w as unknown as { t: number }).t;
      ci.advance(1.3);
      for (let i = 0; i < 900 && (t() < f.freeAt.talk || f.waiting.length); i++) ci.advance(1 / 30);
      ci.input({ ...look, ask: q });
      ci.advance(1 / 30);
      ci.input(look);
      ci.advance(1.5);
    }, id);
  await ask('license');
  await ask('name');
  const before = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as DW;
    const name = w.driver.story.facts.find((f) => f.id === 'name')!;
    return {
      asked: w.events.filter((e) => e.type === 'ask').map((e) => e.id),
      said: name.said,
      ev: name.ev.map((e) => e.src),
    };
  });
  expect(before.asked).toEqual(['why', 'license', 'name']);
  expect(before.said).toBe(true);
  // Someone giving a fake name won't hand over the ID that shows the real one.
  expect(before.ev).toEqual([]);

  // Cuffed and patted down: the wallet has the real ID in it.
  const found = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as DW;
    w.driver.state = 'cuffed';
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    const look = { yaw: w.officer.yaw, pitch: -0.05 };
    ci.advance(1.3);
    ci.input({ ...look, command: 'search' });
    ci.advance(1 / 30);
    ci.input(look);
    ci.advance(1);
    return w.driver.story.facts.find((f) => f.id === 'name')!.ev.map((e) => e.src);
  });
  expect(found).toContain('search');

  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/dialogue-notebook.png' });

  await ask('callout:name');
  const after = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as DW;
    return {
      caught: w.driver.story.facts.find((f) => f.id === 'name')!.caught,
      event: w.events.some((e) => e.type === 'caught'),
    };
  });
  expect(after).toEqual({ caught: true, event: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/dialogue-caught.png' });
  expect(errors).toEqual([]);
});

test('a bystander can be asked what they saw, and it goes in the notebook', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 4, mission: 'bar-fight', driverMode: 'fight' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await page.evaluate(() => {
    const ci = window.__ci;
    type C = { id: string; pos: { x: number; z: number } };
    const w = ci.world() as unknown as DW & { civilians: C[] };
    ci.advance(1);
    const c = w.civilians.find((x) => x.id === 'bartender')!;
    w.officer.pos = { x: c.pos.x + 1.5, y: 0, z: c.pos.z };
    const yaw = Math.atan2(1.5, 0);
    w.officer.yaw = yaw;
    ci.input({ yaw, pitch: -0.05 });
    ci.advance(0.3);
  });
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().quick.lines[0])).toBe('ask:witness');
  await page.keyboard.press('KeyT');
  await expect
    .poll(() =>
      page.evaluate(() => (window.__ci.world() as unknown as DW).events.some((e) => e.type === 'note')),
    )
    .toBe(true);
  await page.keyboard.press('KeyJ');
  await page.waitForTimeout(600);
  await page.screenshot({ path: 'test-results/dialogue-witness.png' });
  expect(errors).toEqual([]);
});
