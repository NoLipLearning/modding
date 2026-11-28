import { expect, menuTo, openGame, test } from './fixtures';

test('level editor: drag a sofa, turn it, try the level in game, and come back to the editor', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'dev');
  await page.getByRole('button', { name: 'Level editor' }).click();
  await expect(page.locator('#editor')).toBeVisible();
  await page.locator('#edLevel').selectOption('apartment');
  await page.screenshot({ path: 'test-results/editor-apartment.png' });

  // The sofa stands at (2.6, 2.3): drag it 1.5 m along +x.
  const from = await page.evaluate(() => window.__ci.editor.toScreen(2.6, 2.3));
  const to = await page.evaluate(() => window.__ci.editor.toScreen(4.1, 2.3));
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, from.y, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#edStatus')).toHaveText('Furniture: sofa');
  await page.keyboard.press('KeyR');
  const sofa = await page.evaluate(() => window.__ci.editor.info().level.interior!.furniture[0]!);
  expect(sofa.pos.x).toBeCloseTo(4.1, 1);
  expect(sofa.pos.z).toBeCloseTo(2.3, 1);
  expect(sofa.rotY).toBeCloseTo(Math.PI / 2);
  await page.screenshot({ path: 'test-results/editor-moved.png' });

  // Try it: the apartment's mission runs with the sofa where it was dragged.
  await page.getByRole('button', { name: 'Try it' }).click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  const inGame = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as {
      level: { id: string; interior: { furniture: { kind: string; pos: { x: number } }[] } };
    };
    return { id: w.level.id, x: w.level.interior.furniture[0]!.pos.x };
  });
  expect(inGame.id).toBe('apartment');
  expect(inGame.x).toBeCloseTo(4.1, 1);

  // Going back to the menu from the call returns to the editor with the edits kept.
  await page.evaluate(() => window.__ci.toMenu());
  await expect(page.locator('#editor')).toBeVisible();
  expect(
    await page.evaluate(() => window.__ci.editor.info().level.interior!.furniture[0]!.pos.x),
  ).toBeCloseTo(4.1, 1);

  // The patrol map, with its placed buildings drawn faintly.
  await page.locator('#edLevel').selectOption('neighborhood');
  await page.screenshot({ path: 'test-results/editor-neighborhood.png' });
  await page.locator('#edClose').click();
  await expect(page.locator('#editor')).toBeHidden();
  // Closing the editor goes back to the developer menu it was opened from.
  await expect(page.getByRole('button', { name: 'Level editor' })).toBeVisible();
  expect(errors).toEqual([]);
});
