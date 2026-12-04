import type { Browser, Page } from '@playwright/test';
import { expect, test } from './fixtures';

type VoiceInfo = {
  mic: string;
  talking: boolean;
  peers: {
    id: string;
    state: string;
    audio: boolean;
    radioOn: boolean;
    mix: { prox: number; radio: number; cutoff: number };
  }[];
};
type VoiceCI = {
  voice(): VoiceInfo;
  coop(): { code: string };
  world(): { officers: { pos: { x: number; z: number } }[] };
  audio(): string[];
  input(p: object): void;
  mode(): string;
};
// Volumes are worked out once per drawn frame, and CI's software renderer can take well over
// 15 s for one frame with two browsers open, so every check here allows a minute.
const frames = { timeout: 60_000 };
const voice = (page: Page) => page.evaluate(() => (window.__ci as unknown as VoiceCI).voice());

async function player(browser: Browser, query = ''): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    permissions: ['microphone'],
  });
  // The driver complies: a call played as it happened ends in shooting, and on a slow machine it
  // gets there before the checks below, leaving a downed officer who is silent on every channel.
  await ctx.addInitScript(() => {
    const key = 'ci-settings-v1';
    const s = JSON.parse(localStorage.getItem(key) ?? '{}') as Record<string, unknown>;
    localStorage.setItem(key, JSON.stringify({ ...s, driver: 'comply' }));
  });
  const page = await ctx.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
  return page;
}

test('co-op voice: teammates link up, fade with distance, and the radio reaches everywhere', async ({
  browser,
}) => {
  test.slow();
  const a = await player(browser);
  await a.locator('#menu .home [data-go=coop]').click();
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await expect
    .poll(() => a.evaluate(() => (window.__ci as unknown as VoiceCI).coop().code))
    .toMatch(/^[A-Z]{4}$/);
  const code = await a.evaluate(() => (window.__ci as unknown as VoiceCI).coop().code);
  const b = await player(browser, `&room=${code}`);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2, frames);
  await expect(a.locator('#lobbyPlayers li').nth(1)).toContainText('Mute');
  await a.click('#coopStart');
  await expect.poll(() => b.evaluate(() => window.__ci.mode()), frames).toBe('play');

  // Each side gets the other's microphone, and standing side by side they hear each other.
  for (const p of [a, b]) {
    await expect.poll(async () => (await voice(p)).mic, frames).toBe('on');
    await expect
      .poll(async () => (await voice(p)).peers.map((x) => [x.state, x.audio]), { timeout: 60_000 })
      .toEqual([['connected', true]]);
  }
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.prox, frames).toBe(1);
  // Side by side on an open road: nothing in between, so the voice is clear, not muffled.
  expect((await voice(a)).peers[0]!.mix.cutoff).toBe(20_000);
  await expect(a.locator('#coopHud')).toContainText('hold N for radio', frames);

  // Sam walks off down the road: Eric hears him fade out.
  await b.evaluate(() => window.__ci.input({ move: { x: 0, z: -1 }, sprint: true }));
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.prox, frames).toBeLessThan(0.3);
  await b.evaluate(() => window.__ci.input({}));

  // He keys the radio: Eric hears him over the shoulder mic, with the squelch.
  await b.keyboard.down('KeyN');
  await expect.poll(async () => (await voice(b)).talking, frames).toBe(true);
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.radio, frames).toBe(1);
  await expect
    .poll(
      () => a.evaluate(() => (window.__ci as unknown as VoiceCI).audio().includes('squelch:open')),
      frames,
    )
    .toBe(true);
  await expect(b.locator('#coopHud')).toContainText('ON THE RADIO', frames);
  await b.keyboard.up('KeyN');
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.radio, frames).toBe(0);
});

test('voice polish: mic test in the lobby, per-player volume, and the pause screen controls', async ({
  browser,
}) => {
  test.slow();
  const a = await player(browser);
  await a.locator('#menu .home [data-go=coop]').click();
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await expect
    .poll(() => a.evaluate(() => (window.__ci as unknown as VoiceCI).coop().code))
    .toMatch(/^[A-Z]{4}$/);
  // The mic test hears the fake microphone's tone, then stops when pressed again.
  await a.click('#micTestBtn');
  await expect(a.locator('#micNote')).toContainText(/Say something|Loud and clear/);
  await expect(a.locator('#micBar')).toBeVisible();
  await a.click('#micTestBtn');
  await expect(a.locator('#micBar')).toBeHidden();

  const code = await a.evaluate(() => (window.__ci as unknown as VoiceCI).coop().code);
  const b = await player(browser, `&room=${code}`);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2, frames);
  // Eric turns Sam down to half before the call: it holds once voice links up.
  await a.locator('#lobbyPlayers .mateVol').fill('50');
  await a.click('#coopStart');
  await expect.poll(() => b.evaluate(() => window.__ci.mode()), frames).toBe('play');
  await expect
    .poll(async () => (await voice(a)).peers.map((x) => [x.state, x.audio]), { timeout: 60_000 })
    .toEqual([['connected', true]]);
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.prox, frames).toBeCloseTo(0.5);

  // The pause screen lists Sam with his volume and a mute button.
  await a.keyboard.press('Escape');
  await expect(a.locator('#pauseVoice')).toBeVisible(frames);
  await expect(a.locator('#pauseMates li')).toHaveCount(1);
  await expect(a.locator('#pauseMates .mateVol')).toHaveValue('50');
  await a.locator('#pauseMates .mute').click();
  await expect.poll(async () => (await voice(a)).peers[0]!.mix.prox, frames).toBe(0);
});
