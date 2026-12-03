import { expect, openGame, test, type TestWorld } from './fixtures';

/**
 * Voice control with a stand-in for the browser's speech recognition: turned on in settings, a
 * phrase heard during a call goes out as the order, exactly like a wheel pick.
 */
test('saying an order out loud gives it', async ({ page, errors }) => {
  await openGame(page, () => {
    localStorage.setItem('ci-settings-v1', JSON.stringify({ voiceCommands: true }));
    type Rec = { onresult: ((e: unknown) => void) | null; onend: (() => void) | null };
    const live: Rec[] = [];
    class FakeRecognition {
      lang = '';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      start() {
        live.push(this);
      }
      stop() {
        live.splice(live.indexOf(this), 1);
      }
    }
    const w = window as unknown as Record<string, unknown>;
    w.SpeechRecognition = w.webkitSpeechRecognition = FakeRecognition;
    w.__say = (text: string) => {
      const r = live[live.length - 1];
      if (!r?.onresult) return false;
      const res = Object.assign([{ transcript: text }], { isFinal: true });
      r.onresult({ resultIndex: 0, results: [res] });
      return true;
    };
  });
  await page.evaluate(() => window.__ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply' }));
  // The game loop turns listening on within a frame or two.
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { __say(t: string): boolean }).__say('Police! Show me your hands!'),
      ),
    )
    .toBe(true);
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window.__ci.world() as unknown as TestWorld).events.some(
          (e) => e.type === 'cmd' && (e as unknown as { id: string }).id === 'hands',
        ),
      ),
    )
    .toBe(true);
  expect(errors).toEqual([]);
});
