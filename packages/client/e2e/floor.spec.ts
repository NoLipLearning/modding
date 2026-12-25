import type { Page } from '@playwright/test';
import { expect, noScript, openGame, test } from './fixtures';

/** The parts of the world this test reads and sets. */
type FW = {
  t: number;
  officer: { pos: { x: number; y: number; z: number }; yaw: number };
  driver: { state: string; exitAt: number; beatAt: number; pos: { x: number; z: number } };
  events: { t: number; type: string; text?: string; dur?: number; who?: string }[];
  floor: { freeAt: { talk: number }; waiting: unknown[]; held: Record<string, unknown> };
};

/**
 * From here the game's clock only moves by `advance`. A broken-off caption is up for half a second,
 * and on a slow machine that can pass between two calls from the test.
 */
const stopClock = (page: Page) =>
  page.evaluate(() => (window.__ci as unknown as { freeze(on: boolean): void }).freeze(true));

/** A caption's words without the mood tag in front (plan W10). */
const bare = (s: string) => s.replace(/^\([^)]*\)\s*/, '');

/**
 * Who has the floor (plans/10-dialogue-flow.md, step 2): the sim times every line, the sound side
 * plays it on that cue, and captions follow. A question is on screen, then its answer; nothing
 * talks over anything; cutting in stops the voice and breaks the caption off with a dash.
 */
test('lines take their turns, captions follow them, and cutting in breaks a caption off', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 11, driverMode: 'comply' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await stopClock(page);
  /** Captions once the game has drawn (it reads new lines then); two ticks, as one can come just before its picture. */
  const shown = () =>
    page.evaluate(
      () =>
        new Promise<string[]>((done) =>
          requestAnimationFrame(() =>
            requestAnimationFrame(() => done(window.__ci.captions().map((c) => `${c.who}: ${c.text}`))),
          ),
        ),
    );
  // Out of the car, face to face, nobody mid-line; then a question.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    w.driver.exitAt = 0;
    w.driver.beatAt = 9999;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.officer.pos = { x: w.driver.pos.x + 2.2, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    ci.input({ yaw, pitch: -0.05 });
    for (let i = 0; i < 900; i++) {
      const f = w.floor;
      if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) break;
      ci.advance(1 / 30);
    }
    (window as unknown as { from: number }).from = w.events.length;
    ci.input({ yaw, pitch: -0.05, ask: 'name' });
    ci.advance(1 / 30);
    ci.input({ yaw, pitch: -0.05 });
  });
  const duringQuestion = await shown();
  // The answer follows; then a long answer, with an order shouted over it a second in.
  const mid = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    const look = { yaw: w.officer.yaw, pitch: -0.05 };
    const replies = () => w.events.filter((e) => e.type === 'speak' && e.who === 'driver');
    for (let i = 0; i < 900; i++) {
      const f = w.floor;
      if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) break;
      ci.advance(1 / 30);
    }
    const pair = w.events
      .slice((window as unknown as { from: number }).from)
      .filter((e) => e.type === 'ask' || (e.type === 'speak' && e.who === 'driver'))
      .slice(0, 2);
    const n = replies().length;
    ci.input({ ...look, ask: 'why' });
    ci.advance(1 / 30);
    ci.input(look);
    for (let i = 0; i < 600 && replies().length === n; i++) ci.advance(1 / 30);
    const answer = replies().at(-1)!;
    ci.advance(0.6);
    return { pair, answer: { text: answer.text!, dur: answer.dur! } };
  });
  const before = await shown();
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    const look = { yaw: w.officer.yaw, pitch: -0.05 };
    ci.input({ ...look, command: 'hands' });
    ci.advance(1 / 30);
    ci.input(look);
  });
  const after = await shown();
  const end = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    return {
      cut: w.events.some((e) => e.type === 'cutOff' && e.who === 'driver'),
      lines: ci.lines(),
      events: w.events
        .filter((e) => ['ask', 'cmd', 'speak', 'radio'].includes(e.type))
        .map((e) => ({ t: Math.round(e.t * 1000) / 1000, text: e.text! })),
    };
  });
  const said = { duringQuestion, ...mid, before, after, ...end };
  // The words, without the speaker or the mood tag a caption can start with ("(won't look at you) ").
  const text = (c: string) => bare(c.slice(c.indexOf(': ') + 2));
  // The question is on screen as it is asked, then the answer starts once it is done.
  // (Dispatch has a lane of its own at the top of the screen and may be on the air meanwhile.)
  const talked = said.duringQuestion.filter((c) => !c.startsWith('DISPATCH: '));
  expect(talked.at(-1)).toMatch(/^YOU: /);
  expect(said.pair.map((e) => e.type)).toEqual(['ask', 'speak']);
  expect(said.pair[1]!.t).toBeGreaterThanOrEqual(said.pair[0]!.t + said.pair[0]!.dur!);
  // Every line the sim timed was played on its cue: the log is the sim's schedule.
  expect(said.lines.length).toBeGreaterThan(3);
  expect(said.lines).toEqual(said.events.slice(0, said.lines.length));
  expect(said.events.length - said.lines.length).toBeLessThan(3);
  // The answer was still going when the order came (0.6 s in): on screen whole, then broken off.
  expect(said.answer.dur).toBeGreaterThan(1);
  expect(said.before.map(text)).toContain(said.answer.text);
  expect(said.cut).toBe(true);
  expect(said.after.map(text)).not.toContain(said.answer.text);
  expect(
    said.after.map(text).some((t) => t.endsWith('—') && said.answer.text.startsWith(t.slice(0, -1))),
  ).toBe(true);
  await page.screenshot({ path: 'test-results/floor-cut-in.png' });
  expect(errors).toEqual([]);
});

/**
 * Step 3: a short reaction ("Uh huh.", "Okay.") is its own kind of event. The game plays each one
 * the sim made, shows it for a moment, and the full lines keep exactly the times the sim gave them.
 */
test('short reactions are heard and captioned, and hold nothing up', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const talk = (rounds: number) =>
    page.evaluate((n) => {
      const ci = window.__ci;
      const w = ci.world() as unknown as FW;
      const quiet = () => {
        for (let i = 0; i < 900; i++) {
          const f = w.floor;
          if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) break;
          ci.advance(1 / 30);
        }
      };
      if (w.driver.state !== 'standing') {
        w.driver.exitAt = 0;
        w.driver.beatAt = 9999;
        for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
        w.officer.pos = { x: w.driver.pos.x + 2.2, y: 0, z: w.driver.pos.z };
        w.officer.yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
      }
      const look = { yaw: w.officer.yaw, pitch: -0.05 };
      const asks = ['from', 'drinking', 'headed', 'owner'] as const;
      for (let i = 0; i < n; i++) {
        quiet();
        ci.input(i % 3 === 2 ? { ...look, command: 'calm' } : { ...look, ask: asks[i % asks.length]! });
        ci.advance(1 / 30);
        ci.input(look);
        quiet();
        ci.advance(0.9);
        if (w.events.some((e) => e.type === 'react' && e.t > w.t - 1.2)) return true;
      }
      return false;
    }, rounds);
  // Talk until someone reacts; the game draws it on its next frame. Some drivers never do (about half
  // the seeds), and new lines change which, so a quiet one is swapped for the next.
  let reacted = false;
  for (const seed of [7, 24, 10, 9, 1, 3, 6, 12]) {
    await page.evaluate((n) => window.__ci.start({ seed: n, driverMode: 'comply' }), seed);
    await noScript(page, true);
    await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
    await stopClock(page);
    reacted = await talk(6);
    if (reacted) break;
  }
  expect(reacted).toBe(true);
  const seen = await page.evaluate(
    () =>
      new Promise<{
        captions: string[];
        reactions: { t: number; text: string }[];
        lines: { t: number; text: string }[];
      }>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            done({
              captions: window.__ci.captions().map((c) => c.text),
              reactions: window.__ci.reactions(),
              lines: window.__ci.lines(),
            }),
          ),
        ),
      ),
  );
  const sim = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as FW;
    const at = (e: FW['events'][number]) => ({ t: Math.round(e.t * 1000) / 1000, text: e.text! });
    return {
      reacts: w.events.filter((e) => e.type === 'react').map(at),
      lines: w.events.filter((e) => ['ask', 'cmd', 'speak', 'radio'].includes(e.type)).map(at),
    };
  });
  expect(sim.reacts.length).toBeGreaterThan(0);
  expect(seen.reactions).toEqual(sim.reacts);
  expect(seen.captions).toContain(sim.reacts.at(-1)!.text);
  // The full lines were played on the sim's schedule, reactions or not.
  expect(seen.lines).toEqual(sim.lines.slice(0, seen.lines.length));
  expect(sim.lines.length - seen.lines.length).toBeLessThan(3);
  await page.screenshot({ path: 'test-results/floor-reaction.png' });
  expect(errors).toEqual([]);
});

/**
 * Step 4: asking over an answer is an interruption. The voice stops, the caption breaks off with a
 * dash, the question is on screen at once, and the person says what they think of it.
 */
test('a question over an answer cuts it off, and the person reacts', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 11, driverMode: 'comply' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await stopClock(page);
  const frame = <T>(read: () => T) =>
    page.evaluate(
      (src) =>
        new Promise<T>((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done((0, eval)(`(${src})()`) as T))),
        ),
      read.toString(),
    );
  const answer = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    w.driver.exitAt = 0;
    w.driver.beatAt = 9999;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.officer.pos = { x: w.driver.pos.x + 2.2, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    const look = { yaw, pitch: -0.05 };
    ci.input(look);
    for (let i = 0; i < 900; i++) {
      const f = w.floor;
      if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) break;
      ci.advance(1 / 30);
    }
    const replies = () => w.events.filter((e) => e.type === 'speak' && e.who === 'driver');
    const n = replies().length;
    ci.input({ ...look, ask: 'why' });
    ci.advance(1 / 30);
    ci.input(look);
    for (let i = 0; i < 600 && replies().length === n; i++) ci.advance(1 / 30);
    ci.advance(0.5);
    const a = replies().at(-1)!;
    return { text: a.text!, dur: a.dur!, t: a.t };
  });
  expect(answer.dur).toBeGreaterThan(1.5);
  expect((await frame(() => window.__ci.captions().map((c) => c.text))).map(bare)).toContain(answer.text);
  // Ask over it.
  const cut = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    const look = { yaw: w.officer.yaw, pitch: -0.05 };
    const at = w.t;
    ci.input({ ...look, ask: 'name' });
    ci.advance(1 / 30);
    ci.input(look);
    const stop = w.events.find((e) => e.type === 'cutOff' && e.t >= at);
    const q = w.events.find((e) => e.type === 'ask' && e.t >= at);
    return {
      at,
      stop: stop?.t,
      who: stop?.who,
      q: q?.t,
      interrupts: w.events.filter((e) => e.type === 'interrupt').length,
    };
  });
  // The voice was told to stop within a fifth of a second, and the question started with it.
  expect(cut.who).toBe('driver');
  expect(cut.stop! - cut.at).toBeLessThanOrEqual(0.2);
  expect(cut.q! - cut.at).toBeLessThanOrEqual(0.2);
  expect(cut.interrupts).toBe(1);
  const after = await frame(() => window.__ci.captions().map((c) => `${c.who}: ${c.text}`));
  expect(
    after.some((c) => c.endsWith('—') && answer.text.startsWith(bare(c.slice(c.indexOf(': ') + 2, -1)))),
  ).toBe(true);
  expect(after.at(-1)).toMatch(/^YOU: /);
  // The person's word about it arrives under the question.
  await page.evaluate(() => window.__ci.advance(1.2));
  const said = await frame(() => ({
    reactions: window.__ci.reactions(),
    sim: (window.__ci.world() as unknown as { events: { type: string; t: number; text?: string }[] }).events
      .filter((e) => e.type === 'react')
      .map((e) => ({ t: Math.round(e.t * 1000) / 1000, text: e.text! })),
  }));
  expect(said.sim.length).toBeGreaterThan(0);
  expect(said.sim.at(-1)!.t).toBeGreaterThanOrEqual(cut.q!);
  expect(said.reactions).toEqual(said.sim);
  await page.screenshot({ path: 'test-results/floor-interrupt.png' });
  expect(errors).toEqual([]);
});

/**
 * Step 5: saying nothing is a move. Ask one thing, then just look at them: after a few seconds
 * they say something about the quiet, and it is heard and captioned like any other line.
 */
test('left in silence after a question, the person says something about it', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 11, driverMode: 'comply' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await stopClock(page);
  const out = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as FW;
    w.driver.exitAt = 0;
    w.driver.beatAt = 9999;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.officer.pos = { x: w.driver.pos.x + 2.2, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    const look = { yaw, pitch: -0.05 };
    ci.input(look);
    const quiet = () => {
      for (let i = 0; i < 900; i++) {
        const f = w.floor;
        if (w.t >= f.freeAt.talk && !f.waiting.length && !Object.keys(f.held).length) break;
        ci.advance(1 / 30);
      }
    };
    quiet();
    ci.input({ ...look, ask: 'name' });
    ci.advance(1 / 30);
    ci.input(look);
    quiet();
    const answered = w.t;
    const moved = () => w.events.find((e) => e.type === 'silence');
    for (let i = 0; i < 30 * 14 && !moved(); i++) ci.advance(1 / 30);
    const at = moved()?.t;
    const line = w.events.find((e) => e.type === 'speak' && e.who === 'driver' && e.t === at);
    return { waited: (at ?? 0) - answered, text: line?.text };
  });
  expect(out.text).toBeTruthy();
  expect(out.waited).toBeGreaterThanOrEqual(5.5);
  expect(out.waited).toBeLessThan(13);
  const shown = await page.evaluate(
    () =>
      new Promise<string[]>((done) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() => done(window.__ci.captions().map((c) => c.text))),
        ),
      ),
  );
  expect(shown).toContain(out.text);
  expect((await page.evaluate(() => window.__ci.lines())).at(-1)!.text).toBe(out.text);
  expect(errors).toEqual([]);
});

test('a call talks to the officer, and the answers to pick from show up in the quick list', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 11, mission: 'traffic-stop', driverMode: 'comply' }));
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await stopClock(page);
  /** Which choice of the conversation is open, or null. */
  type SW = FW & { scene?: { on: number; node: string; forkAt: number } };
  const open = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as SW;
    // At the driver's window; say nothing until it is the officer's turn.
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z };
    const yaw = Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    ci.input({ yaw, pitch: -0.05 });
    for (let i = 0; i < 30 * 60 && !(w.scene && w.scene.forkAt >= 0); i++) ci.advance(1 / 30);
    return w.scene && w.scene.forkAt >= 0 ? w.scene.node : null;
  });
  expect(open).toBeTruthy();
  const choices = () =>
    page.evaluate(() => window.__ci.wheel().quick.lines.filter((id) => id.startsWith('ask:scene:')));
  // The list under the crosshair is refreshed when a frame is drawn.
  await expect.poll(async () => (await choices()).length).toBeGreaterThanOrEqual(2);
  const pick = (await choices())[1]!.slice('ask:'.length);
  const out = await page.evaluate((ask) => {
    const ci = window.__ci;
    const w = ci.world() as unknown as SW;
    const look = { yaw: w.officer.yaw, pitch: -0.05 };
    const n = w.events.length;
    ci.input({ ...look, ask });
    ci.advance(1 / 30);
    ci.input(look);
    ci.advance(10);
    const later = w.events.slice(n);
    const q = later.findIndex((e) => e.type === 'speak' && e.who === 'officer');
    return {
      asked: later[q]?.text,
      answered: q >= 0 && later.slice(q + 1).some((e) => e.type === 'speak' && e.who === 'driver'),
    };
  }, pick);
  expect(out.asked).toBeTruthy();
  expect(out.answered).toBe(true);
  expect(errors).toEqual([]);
});
