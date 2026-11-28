import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

const silentSpeech = () => {
  if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
};
const nextFrame = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );
const dist = (a: { x: number; y: number; z: number }, b: typeof a) =>
  Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Driver out with his hands up, officer tases him and waits `seconds`. */
async function tase(page: Page, seconds: number) {
  await page.evaluate((secs) => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'comply' });
    const w = ci.world();
    w.officer.pos.x = -2.6;
    w.officer.pos.z = 3.5;
    w.officer.hp = 100000;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    const aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.25 - 1.38, Math.hypot(dx, dz)), aim: true };
    ci.input({ ...aim, weapon: 2 });
    ci.advance(0.6);
    ci.input({ ...aim, fire: true });
    ci.advance(1 / 30);
    ci.input({});
    ci.advance(secs);
  }, seconds);
}

test('tased driver ragdolls, the 3D body follows the physics, and he can be cuffed', async ({
  page,
  errors,
}) => {
  await openGame(page, silentSpeech);
  await tase(page, 0.5);
  expect(await page.evaluate(() => window.__ci.world().driver.ragdoll)).not.toBeNull();
  await nextFrame(page);
  // Live play draws between the last two ticks, so the hips lie on that pelvis segment.
  const offPath = await page.evaluate(() => {
    const ci = window.__ci;
    const fr = (ci.world() as unknown as { frames: { driver: { ragdoll: number[] } }[] }).frames;
    const a = fr.at(-2)!.driver.ragdoll;
    const b = fr.at(-1)!.driver.ragdoll;
    const h = ci.viewDriverHips();
    const ab = [b[6]! - a[6]!, b[7]! - a[7]!, b[8]! - a[8]!];
    const ah = [h.x - a[6]!, h.y - a[7]!, h.z - a[8]!];
    const l2 = ab[0]! ** 2 + ab[1]! ** 2 + ab[2]! ** 2 || 1;
    const k = Math.max(0, Math.min(1, (ab[0]! * ah[0]! + ab[1]! * ah[1]! + ab[2]! * ah[2]!) / l2));
    return Math.hypot(ah[0]! - ab[0]! * k, ah[1]! - ab[1]! * k, ah[2]! - ab[2]! * k);
  });
  expect(offPath).toBeLessThan(0.01);
  await page.screenshot({ path: 'test-results/ragdoll-tased.png' });

  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    for (let i = 0; i < 80 && w.driver.state !== 'prone'; i++) ci.advance(0.1);
    w.officer.pos.x = w.driver.pos.x + 1.2;
    w.officer.pos.z = w.driver.pos.z;
    ci.input({ interact: true });
    ci.advance(2);
    ci.input({ clear: true });
    ci.advance(1 / 30);
    ci.input({});
    // Code 4 ends the call once the officer has switched the bodycam off (2.4 s).
    ci.advance(3);
  });
  await expect(page.locator('#review h1')).toHaveText(/in custody/);

  // Replay: seek into the ragdoll part and the body sits where the recording says.
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  const tTase = await page.evaluate(() => window.__ci.world().events.find((e) => e.type === 'taser')!.t);
  await page.evaluate((t) => {
    const input = document.getElementById('videoScrub') as HTMLInputElement;
    input.value = String(((t + 1) / window.__ci.video().duration) * 1000);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    window.__ci.videoAdvance(0);
  }, tTase);
  const v = await page.evaluate(() => ({
    f: window.__ci.video().frameDriverPelvis,
    h: window.__ci.viewDriverHips(),
  }));
  expect(v.f).not.toBeNull();
  expect(dist(v.f!, v.h)).toBeLessThan(0.01);
  await page.screenshot({ path: 'test-results/ragdoll-replay.png' });

  // A new call starts with the driver back in his seat, no ragdoll left over.
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 4, driverMode: 'comply' });
    ci.advance(0.2);
  });
  await nextFrame(page);
  const again = await page.evaluate(() => ({
    rd: window.__ci.world().driver.ragdoll,
    state: window.__ci.world().driver.state,
    pelvis: window.__ci.driverPelvis(),
  }));
  expect(again).toEqual({ rd: null, state: 'in_car', pelvis: null });
  expect(errors).toEqual([]);
});

test('Ridiculous body physics runs a tase with no errors', async ({ page, errors }) => {
  await openGame(page, silentSpeech);
  await menuTo(page, 'dev');
  await page.selectOption('#ragdollSel', 'ridiculous');
  await tase(page, 3);
  await nextFrame(page);
  expect(await page.evaluate(() => window.__ci.world().driver.ragdoll)).not.toBeNull();
  await page.screenshot({ path: 'test-results/ragdoll-ridiculous.png' });
  expect(errors).toEqual([]);
});
