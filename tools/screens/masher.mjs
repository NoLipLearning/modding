/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Presses the wrong thing at the wrong moment, with real key and mouse events, and checks that the
 * game is still in the player's hands afterwards.
 *   node tools/screens/masher.mjs [--only name,name] [--random 3]
 */
import { arg, launch, openPage, OUT, save } from './lib.mjs';

const browser = await launch();
const results = [];
const only = arg('only') ? arg('only').split(',') : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Skips the first-run extras (the ride-along) so the menu starts a shift at once. */
const OLD_HAND = { version: 3, career: { calls: 9, shifts: 5, xp: 4000 }, tutorials: { rideAlong: true } };

async function scenario(name, opts, run) {
  if (only && !only.includes(name)) return;
  const P = await openPage(browser, opts);
  const bad = [];
  const ok = (cond, text) => {
    if (!cond) bad.push(text);
  };
  try {
    await Promise.race([
      run(P.page, ok, P),
      sleep(100_000).then(() => {
        throw new Error('took over 100 s');
      }),
    ]);
  } catch (e) {
    bad.push(`threw: ${e.message.split('\n')[0]}`);
  }
  bad.push(...new Set(P.errors));
  if (bad.length)
    await P.page.screenshot({ path: `${OUT}/masher-${name}.png`, timeout: 15000 }).catch(() => {});
  results.push({ name, bad });
  console.log(bad.length ? 'BAD ' : 'ok  ', name, bad.length ? `\n      ${bad.join('\n      ')}` : '');
  save('masher', results);
  await P.ctx.close();
}
const ci = (page, f, a) => page.evaluate(f, a);
const mode = (page) => ci(page, () => window.__ci.mode());
const start = (page, o = {}) =>
  ci(page, (o) => window.__ci.start({ mission: 'traffic-stop', seed: 5, driverMode: 'comply', ...o }), o);
/** Ends the call under way at once, and waits for its review. */
const toReview = async (page) => {
  await ci(page, () => {
    const w = window.__ci.world();
    window.__ci.advance(3);
    w.mission.ended = true;
    w.mission.endAt = w.t;
    window.__ci.advance(0.1);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review');
};
const shown = (page) =>
  ci(page, () =>
    ['menu', 'review', 'pause', 'videoUi', 'clipUi'].filter((i) => {
      const e = document.getElementById(i);
      return e && e.checkVisibility();
    }),
  );
const pos = (page) =>
  ci(page, () => {
    const o = window.__ci.world().officer;
    return { x: o.pos.x, y: o.pos.y, z: o.pos.z, yaw: o.yaw, weapon: o.weapon, fl: o.fl };
  });
const settings = (page) => ci(page, () => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}'));

await scenario('rebind-then-leave', { storage: { 'ci-save-v3': OLD_HAND } }, async (page, ok) => {
  await page.locator('#menu .home [data-go=settings]').click();
  await page.locator('#controlsBtn').click();
  await page.locator('.rebindRow[data-action=reload]').click();
  await page.locator('#menu section[data-screen=controls] .back').click();
  await start(page);
  await sleep(500);
  await page.keyboard.press('KeyW');
  ok(
    !(await settings(page)).keys?.reload,
    `walking forward rebound Reload to ${(await settings(page)).keys?.reload}: the "press a key" wait outlived its screen`,
  );
});
await scenario('rebind-clashes', {}, async (page, ok) => {
  await page.locator('#menu .home [data-go=settings]').click();
  await page.locator('#controlsBtn').click();
  const bind = async (a, k) => {
    await page.locator(`.rebindRow[data-action=${a}]`).click();
    await page.keyboard.press(k);
  };
  const map = () =>
    ci(page, () =>
      Object.fromEntries(
        [...document.querySelectorAll('.rebindRow')].map((r) => [
          r.dataset.action,
          r.querySelector('kbd').textContent,
        ]),
      ),
    );
  const dup = (m) => {
    const seen = {};
    for (const [a, k] of Object.entries(m)) (seen[k] ??= []).push(a);
    return Object.entries(seen).filter(([, v]) => v.length > 1);
  };
  for (const [a, k] of [
    ['reload', 'KeyW'],
    ['mic', 'KeyC'],
    ['forward', 'KeyV'],
    ['sprint', 'KeyT'],
    ['use', 'F8'],
    ['kick', 'Escape'],
    ['talk', 'Digit1'],
  ]) {
    await bind(a, k);
    const d = dup(await map());
    ok(!d.length, `after ${a} -> ${k}: one key, two jobs: ${JSON.stringify(d)}`);
  }
  ok((await map()).use !== 'F8', 'F8 (the bug report) can be bound to Use, and then never works as Use');
  await bind('mic', 'KeyN');
  ok((await map()).mic === 'N', `the mic key can't be put back on N: it is ${(await map()).mic}`);
});
await scenario('bug-report-over-video', {}, async (page, ok) => {
  await start(page);
  await toReview(page);
  await page.locator('#review button', { hasText: /watch/i }).first().click();
  await page.waitForFunction(() => window.__ci.mode() === 'video');
  await sleep(1500);
  await page.keyboard.press('F8');
  await page.locator('#bugText').waitFor();
  const before = await ci(page, () => window.__ci.video().t);
  await page.keyboard.type('the cop can 1 fly', { delay: 20 });
  await sleep(500);
  const typed = await page.locator('#bugText').inputValue();
  ok(
    typed === 'the cop can 1 fly',
    `typed "the cop can 1 fly" into the bug report over the video, got "${typed}"`,
  );
  ok(
    (await mode(page)) === 'video',
    `typing a bug report left the video: mode ${await mode(page)}, on show ${await shown(page)}`,
  );
  await page.keyboard.press('ArrowLeft');
  ok(
    (await ci(page, () => window.__ci.video().t)) >= before - 0.5,
    'the arrow keys in the text box wind the video back',
  );
});
await scenario('bug-report-over-review', {}, async (page, ok) => {
  await start(page);
  await toReview(page);
  await page.keyboard.press('F8');
  await page.locator('#bugText').waitFor();
  await page.keyboard.type('r c R stuck');
  ok(
    (await mode(page)) === 'review',
    `typing in the bug report over the review: mode is now ${await mode(page)}`,
  );
  await page.locator('#pause section[data-view=bug] .back').focus();
  await page.keyboard.press('KeyR');
  ok(
    (await mode(page)) === 'review',
    `R with the bug report open restarted the call: mode ${await mode(page)}, on show ${await shown(page)}`,
  );
});
await scenario('bug-report-over-menu', {}, async (page, ok) => {
  await page.keyboard.press('F8');
  await page.locator('#bugText').waitFor();
  await page.keyboard.type('a `quoted` word');
  ok(
    (await page.locator('#bugText').inputValue()) === 'a `quoted` word',
    `backticks lost: "${await page.locator('#bugText').inputValue()}"`,
  );
  ok(
    (await ci(page, () => window.__ci.menuScreen())) === 'home',
    `the menu behind moved to ${await ci(page, () => window.__ci.menuScreen())}`,
  );
  // Tab goes round every field, the text box too.
  const seen = new Set();
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press('Tab');
    seen.add(await ci(page, () => document.activeElement.id || document.activeElement.className));
  }
  ok(seen.has('bugText'), `Tab never comes back to the text box: ${[...seen]}`);
  await page.keyboard.press('Escape');
  ok(!(await shown(page)).includes('pause'), 'Esc does not close the bug report');
});
await scenario('blur-with-keys-held', {}, async (page, ok) => {
  await start(page);
  await sleep(1000);
  for (const k of ['KeyW', 'Space', 'KeyL', 'KeyT']) await page.keyboard.down(k);
  await sleep(250);
  // Alt-tab: the page loses focus and never hears the keys come up.
  await ci(page, () => {
    window.dispatchEvent(new Event('blur'));
  });
  await sleep(300);
  ok(await ci(page, () => window.__ci.paused()), 'alt-tab does not pause the call');
  await page
    .locator('#pauseResume')
    .click()
    .catch(() => {});
  await sleep(300);
  const a = await pos(page);
  let air = 0;
  for (let i = 0; i < 12; i++) {
    await sleep(120);
    if ((await pos(page)).y > a.y + 0.05) air++;
  }
  const b = await pos(page);
  ok(air === 0, `still jumping after alt-tab with Space held (${air} of 12 looks in the air)`);
  ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.3, 'still walking after alt-tab with W held');
  ok(!(await ci(page, () => window.__ci.wheel().open)), 'the talk wheel is still open after alt-tab');
});
await scenario('light-held-over-the-end', {}, async (page, ok) => {
  await start(page);
  await sleep(800);
  await page.keyboard.down('KeyL');
  await sleep(100);
  await toReview(page);
  await page.keyboard.up('KeyL');
  await start(page);
  const sirens = await ci(page, async () => {
    const w = window.__ci.world();
    const fl = w.officer.fl;
    await new Promise((r) => setTimeout(r, 1500));
    return {
      fl,
      now: w.officer.fl,
      ev: w.events.filter((e) => /siren|light/i.test(e.type)).map((e) => e.type),
    };
  });
  ok(
    sirens.fl === sirens.now && !sirens.ev.length,
    `the flashlight key held at the end of one call acts in the next: ${JSON.stringify(sirens)}`,
  );
});
await scenario('pause-in-a-choice', {}, async (page, ok) => {
  await start(page, { mission: 'case-the-will', driverMode: 'asHappened' });
  // Until a scene stops for the player.
  for (let i = 0; i < 120; i++)
    if (
      await ci(page, () => {
        window.__ci.advance(1);
        return (
          /choose|pick|scroll/i.test(
            window
              .__hudText()
              .map((r) => r.s)
              .join(' '),
          ) || window.__ci.wheel().quick.lines.length > 1
        );
      })
    )
      break;
  const n = await ci(page, () => window.__ci.wheel().quick.lines.length);
  await page.keyboard.press('Escape');
  await sleep(400);
  await page.mouse.wheel(0, 100);
  await page.keyboard.press('KeyT');
  await page.keyboard.press('Digit1');
  const t0 = await ci(page, () => [window.__ci.world().t, window.__ci.world().events.length]);
  await sleep(400);
  const t1 = await ci(page, () => [window.__ci.world().t, window.__ci.world().events.length]);
  ok(t0.join() === t1.join(), `the call moves while paused: ${t0} -> ${t1}`);
  await page.locator('#pauseResume').click();
  await sleep(500);
  ok((await ci(page, () => window.__ci.wheel().quick.lines.length)) === n, 'the choice changed over a pause');
  ok(!(await ci(page, () => window.__ci.paused())), 'Resume does not resume');
});
await scenario('escape-everywhere', { storage: { 'ci-save-v3': OLD_HAND } }, async (page, ok) => {
  for (const go of ['shift', 'real', 'coop', 'personnel', 'settings', 'credits']) {
    await page.locator(`#menu .home [data-go=${go}]`).first().click();
    await sleep(80);
    ok(
      (await page.locator('#menu section[data-screen]:not([hidden])').count()) === 1,
      `${go}: no screen on show`,
    );
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    const home = await page.locator('#menu section[data-screen=home]').isVisible();
    ok(home, `${go}: Esc does not lead home`);
    if (!home)
      await page
        .reload()
        .then(() => page.waitForFunction(() => window.__ci && !document.getElementById('boot')));
  }
  await start(page);
  for (const k of ['KeyB', 'KeyT']) {
    await page.keyboard.down(k);
    await sleep(500);
    await page.keyboard.press('Escape');
    await page.keyboard.up(k);
    await sleep(200);
    ok(!(await ci(page, () => window.__ci.paused())), `Esc on the open ${k} wheel also paused the call`);
  }
  await toReview(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter').catch(() => {});
  await sleep(300);
  ok(['review', 'menu', 'video'].includes(await mode(page)), `Esc on the review: mode ${await mode(page)}`);
});
await scenario('double-clicks', { storage: { 'ci-save-v3': OLD_HAND } }, async (page, ok) => {
  await page.locator('#playBtn').dblclick();
  await sleep(700);
  ok(
    (await mode(page)) === 'play' && !(await shown(page)).length,
    `double click on Start shift: mode ${await mode(page)}, on show ${await shown(page)}`,
  );
  await page.keyboard.press('Escape');
  await page.locator('#pauseRestart').click();
  await page
    .locator('#pauseYes')
    .dblclick()
    .catch((e) => ok(false, e.message.split('\n')[0]));
  await sleep(500);
  ok(
    (await mode(page)) === 'play' && !(await shown(page)).length,
    `double click on Restart: mode ${await mode(page)}, on show ${await shown(page)}`,
  );
  await start(page);
  await toReview(page);
  await page.locator('#review button', { hasText: /watch/i }).first().dblclick();
  await sleep(700);
  ok((await shown(page)).join() === 'videoUi', `double click on Watch: on show ${await shown(page)}`);
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await sleep(400);
  ok(
    (await shown(page)).join() === 'review',
    `Esc Esc Esc from the video: on show ${await shown(page)}, mode ${await mode(page)}`,
  );
});
await scenario('pointer-lock-lost', {}, async (page, ok) => {
  await start(page);
  await sleep(1200);
  const had = await ci(page, () => !!document.pointerLockElement);
  await ci(page, () => document.exitPointerLock());
  await sleep(400);
  if (had) ok((await shown(page)).join() === 'pause', `mouse taken away: on show ${await shown(page)}`);
  await page.keyboard.press('Escape');
  await sleep(1500);
  ok(!(await ci(page, () => window.__ci.paused())), 'Esc does not go back into the call');
  const a = await pos(page);
  await page.keyboard.down('KeyW');
  await sleep(700);
  await page.keyboard.up('KeyW');
  const b = await pos(page);
  ok(Math.hypot(a.x - b.x, a.z - b.z) > 0.2, 'keys dead after the mouse came back');
});
await scenario('resize-and-hide', {}, async (page, ok) => {
  await start(page);
  for (const [w, h] of [
    [600, 400],
    [1920, 500],
    [400, 900],
    [1280, 720],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await sleep(150);
  }
  const t = await ci(page, () => window.__ci.world().t);
  // The tab is put away: the browser stops drawing for a minute, then carries on.
  await ci(page, async () => {
    const raf = window.requestAnimationFrame;
    let held = [];
    window.requestAnimationFrame = (f) => (held.push(f), 0);
    await new Promise((r) => setTimeout(r, 3000));
    window.requestAnimationFrame = raf;
    held.forEach((f) => raf(f));
  });
  await sleep(300);
  const t2 = await ci(page, () => window.__ci.world().t);
  ok(t2 - t < 2.5, `the call ran ${(t2 - t).toFixed(1)} s ahead while the tab was hidden`);
  ok((await mode(page)) === 'play', `mode ${await mode(page)}`);
});
await scenario('old-clip', {}, async (page, ok) => {
  await start(page);
  await sleep(6000);
  await page.keyboard.press('F8');
  await page.locator('#bugText').waitFor();
  await page.waitForFunction(() => !/Saving/.test(document.getElementById('bugClipNote').textContent), null, {
    timeout: 20000,
  });
  const first = await page.locator('#bugClipNote').textContent();
  await page.keyboard.press('Escape');
  await page.locator('#pauseQuit').click();
  await page.locator('#pauseYes').click();
  await page.waitForFunction(() => window.__ci.mode() === 'menu');
  await page.keyboard.press('F8');
  await sleep(500);
  const note = await page.locator('#bugClipNote').textContent();
  ok(
    /Not in a call/.test(note),
    `a bug report from the menu carries the video of the call you quit: "${note}" (in the call it said "${first}")`,
  );
});
const CORRUPT = {
  'settings-not-json': { 'ci-settings-v1': '{"sens":' },
  'settings-wrong-types': {
    'ci-settings-v1': {
      sens: 'fast',
      fov: null,
      keys: ['a'],
      mutators: 'all',
      custom: 7,
      mission: 'no-such-call',
      textScale: 9,
      quality: 'custom',
      name: 5,
    },
  },
  'settings-array': { 'ci-settings-v1': [] },
  'settings-string': { 'ci-settings-v1': '"hello"' },
  'settings-double-keys': { 'ci-settings-v1': { keys: { reload: 'KeyW', nonsense: 'KeyQ', use: '' } } },
  'save-not-json': { 'ci-save-v3': 'oops' },
  'save-wrong-types': {
    'ci-save-v3': {
      version: 3,
      career: { calls: -4, xp: 'lots', best: [], days: 1e99, lastDay: 7 },
      history: {},
      shifts: [{ at: 1, duration: 5, calls: 1, score: 5, grades: ['A'] }],
      daily: [null, 4],
      campaign: { progress: 5, unlocked: {}, flags: null },
      personnel: { log: [{ kind: 'complaint', text: 'x', at: 9e99, incidentId: 'gone' }], commendations: 1 },
      cosmetics: { uniform: 'nope', livery: 3 },
      tutorials: 'x',
    },
  },
  'save-old-calls': {
    'ci-save-v3': {
      version: 3,
      career: {
        calls: 3,
        xp: 1e9,
        best: {
          'deleted-call': { incidentId: 'deleted-call', score: 5, grade: 'A', outcome: 'arrest', at: 1 },
        },
      },
      history: [{ incidentId: 'deleted-call', score: 5, grade: 'A', outcome: 'gone', at: 1 }],
      campaign: {
        progress: { 'case.deleted': { endings: 'x' }, cases: { x: 1 } },
        unlocked: ['x'],
        flags: {},
      },
    },
  },
  'save-from-the-future': { 'ci-save-v3': { version: 9, career: { calls: 80 } } },
  'save-v1': {
    'ci-save-v1': {
      version: 1,
      runs: 7,
      best: {
        'traffic-stop': {
          incidentId: 'traffic-stop',
          score: 50,
          grade: 'B',
          outcome: 'arrest',
          at: 1700000000000,
        },
      },
      history: [],
    },
  },
};
for (const [name, storage] of Object.entries(CORRUPT))
  await scenario(`storage-${name}`, { storage }, async (page, ok) => {
    for (const go of ['personnel', 'real', 'settings', 'shift']) {
      await page.locator(`#menu .home [data-go=${go}]`).first().click({ timeout: 5000 });
      for (const r of await ci(page, () => window.__dom().filter((r) => r.kind === 'placeholder')))
        ok(false, `${go}: "${r.a}"`);
      if (go === 'real') await page.locator('#menu section[data-screen=real] [data-go=cases]').click();
      if (go === 'personnel') await page.locator('#lockerBtn').click();
      for (const r of await ci(page, () => window.__dom().filter((r) => r.kind === 'placeholder')))
        ok(false, `${go}: "${r.a}"`);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
    }
    await start(page, { mission: undefined });
    await sleep(400);
    ok((await mode(page)) === 'play', `can't start a call: mode ${await mode(page)}`);
  });

/** Random keys and clicks, then: can a player still get back to the title screen with Esc and the buttons on show? */
for (let seed = 1; seed <= Number(arg('random', 3)); seed++)
  await scenario(`random-${seed}`, { storage: { 'ci-save-v3': OLD_HAND } }, async (page, ok) => {
    let s = seed * 7919;
    const rnd = (n) => (s = (s * 48271) % 2147483647) % n;
    const KEYS = [
      'Escape',
      'Escape',
      'Enter',
      'Space',
      'Tab',
      'Backquote',
      'F8',
      'KeyR',
      'KeyC',
      'KeyT',
      'KeyB',
      'KeyJ',
      'KeyF',
      'KeyZ',
      'KeyY',
      'KeyW',
      'KeyV',
      'Digit1',
      'Digit2',
      'Digit3',
      'ArrowLeft',
      'ArrowRight',
      'Backspace',
      'KeyH',
      'KeyX',
    ];
    const log = [];
    const until = Date.now() + 55_000;
    let starts = 0;
    while (Date.now() < until) {
      const k = rnd(10);
      if (k < 5) {
        const key = KEYS[rnd(KEYS.length)];
        log.push(key);
        await page.keyboard.press(key, { delay: rnd(4) ? 0 : 230 });
      } else if (k < 8) {
        const bs = await page.locator('button:visible, summary:visible').all();
        if (bs.length) {
          const b = bs[rnd(bs.length)];
          const txt = (await b.textContent({ timeout: 500 }).catch(() => '')).trim().slice(0, 20);
          if (/quit game/i.test(txt)) continue;
          log.push(`[${txt}]`);
          await b.click({ timeout: 700, clickCount: 1 + rnd(2) }).catch(() => {});
        }
      } else if (k === 8) {
        log.push('blur');
        await ci(page, () => window.dispatchEvent(new Event('blur')));
      } else if (starts++ < 6 || !rnd(4)) {
        const m = await mode(page);
        if (m === 'menu') {
          log.push('start');
          await start(page);
        } else if (m === 'play') {
          log.push('end');
          await toReview(page).catch(() => {});
        }
      }
      const m = await mode(page);
      const vis = await shown(page);
      const want = { menu: ['menu'], play: [], review: ['review'], video: ['videoUi'], clip: ['clipUi'] }[m];
      const extra = vis.filter((v) => v !== 'pause' && !want.includes(v));
      if (extra.length) {
        await sleep(300);
        const v2 = await shown(page);
        const m2 = await mode(page);
        if (m2 === m && v2.join() === vis.join()) {
          ok(false, `mode ${m} but on show: ${vis}; after ${log.slice(-6).join(' ')}`);
          break;
        }
      }
    }
    // The way home.
    for (let i = 0; i < 25; i++) {
      const m = await mode(page);
      if (m === 'menu' && !(await shown(page)).includes('pause')) break;
      if ((await shown(page)).includes('pause') && (await page.locator('#pauseQuit').isVisible())) {
        await page
          .locator('#pauseQuit')
          .click()
          .catch(() => {});
        await page
          .locator('#pauseYes')
          .click({ timeout: 2000 })
          .catch(() => {});
      } else if (m === 'review' && !(await shown(page)).includes('pause'))
        await page
          .locator('#review button', { hasText: /menu/i })
          .first()
          .click({ timeout: 2000 })
          .catch(() => {});
      else await page.keyboard.press('Escape');
      await sleep(350);
    }
    ok(
      (await mode(page)) === 'menu',
      `stuck in ${await mode(page)}, on show ${await shown(page)}; last presses: ${log.slice(-12).join(' ')}`,
    );
  });

console.log(`${results.length} scenarios, ${results.filter((r) => r.bad.length).length} bad`);
await browser.close();
