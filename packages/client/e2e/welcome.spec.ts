import { expect, openGame, test } from './fixtures';

// Getting in (plan B4): the title screen says it is a beta build and warns only when the browser lacks something.
test('the title screen shows the beta stamp, and no browser warning in a capable browser', async ({
  page,
}) => {
  await openGame(page);
  await expect(page.locator('#betaStamp')).toHaveText(/^Beta · /);
  await expect(page.locator('#browserWarn')).toBeHidden();
  // A new player is not shown "What's new" (everything is new to them).
  await expect(page.locator('#whatsNew')).toBeHidden();
});
