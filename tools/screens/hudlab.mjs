/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * The HUD on a bench: plays every call in the sim (new-player bot, no 3D), draws the real HUD on an
 * empty canvas several times a second in every state (help list, notebook, wheels, big text, long
 * keys) and lists words that run over each other, off the picture, or are raw placeholders.
 * --snaps saves a picture of a state for before/after: call:second:mode[:text size], e.g. ride-along:3:wheel.
 *   node tools/screens/hudlab.mjs [--calls a,b] [--seconds 90] [--scales 1,1.5] [--seeds 1,2] [--shots 1]
 */
import { arg, launch, OUT, print, probes, save, tally, URL_BASE } from './lib.mjs';

const browser = await launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.addInitScript(probes);
await page.route('**/hudlab-blank', (r) =>
  r.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><body style="margin:0;background:#556"><canvas id="screen" width="1280" height="720"></canvas>',
  }),
);
await page.goto(`${URL_BASE}/hudlab-blank`);
await page.evaluate(async () => {
  await Promise.all([500, 600, 700].map((w) => import(`/@id/@fontsource/barlow-condensed/${w}.css`)));
  await Promise.all([500, 600].map((w) => import(`/@id/@fontsource/barlow/${w}.css`)));
  await Promise.all([500, 600].map((w) => import(`/@id/@fontsource/ibm-plex-mono/${w}.css`)));
  await Promise.all(
    ['"Barlow Condensed"', '"Barlow"', '"IBM Plex Mono"'].flatMap((f) =>
      [500, 600, 700].map((w) => document.fonts.load(`${w} 20px ${f}`)),
    ),
  );
  const [hud, draw, wheel, scale, content, keys, sim, hints] = await Promise.all(
    [
      '/src/hud/hud.ts',
      '/src/hud/draw.ts',
      '/src/hud/wheel.ts',
      '/src/hud/scale.ts',
      '/src/content.ts',
      '/src/keys.ts',
      '/@id/@ci/sim',
      '/src/hud/hints.ts',
    ].map((m) => import(m)),
  );
  const ctx = document.getElementById('screen').getContext('2d');
  const LONG_KEYS = {
    ...keys.DEFAULT_KEYS,
    talk: 'ShiftRight',
    use: 'ControlRight',
    codeFour: 'CapsLock',
    answer: 'BracketRight',
    notes: 'AltRight',
  };
  window.lab = {
    ids: () => [...content.CATALOG.incidents, ...content.REAL_CALLS].map((i) => i.id),
    run(id, { seconds, scales, seed, shot, snap }) {
      const inc = content.incidentById(id);
      const w = sim.createWorld(content.levelById(inc.level), inc, {
        seed,
        driverMode: 'random',
        twists: 'random',
        equipment: content.EQUIPMENT,
      });
      const bot = sim.rookieBot(seed);
      const wl = wheel.createWheel();
      const hint = hints.createHints({ enabled: () => true, uses: () => 0, use: () => {} });
      let caps = [];
      let seen = 0;
      const found = new Map();
      let frames = 0;
      const tools = {};
      const t0 = performance.now();
      for (let i = 0; w.t < seconds && !sim.isFinished(w) && performance.now() - t0 < 9000; i++) {
        sim.step(w, bot.input(null, w));
        for (; seen < w.events.length; seen++) {
          const e = w.events[seen];
          const label = e.si ? w.extras?.[e.si - 1]?.extra?.label : inc.roles.driver.label;
          const civ = w.civilians.find((c) => c.id === e.civ);
          if (e.type === 'speak' || e.type === 'cmd' || e.type === 'ask')
            caps.push({
              who: e.type === 'speak' ? draw.speakerName(e.who, civ?.name, label) : 'YOU',
              text: e.text,
              until: w.t + (e.dur ?? 3) + 0.6,
              ...(e.dur ? { from: w.t - 99, spoken: w.t + e.dur } : {}),
            });
          else if (e.type === 'radio')
            caps.push({
              who: (e.from ?? 'DISPATCH').toUpperCase(),
              text: e.text,
              until: w.t + (e.dur ?? 4) + 0.6,
            });
          if (caps.length > 3) caps.shift();
        }
        if (snap ? w.t < snap.t : i % 12) continue;
        const n = Math.floor(i / 12);
        const k = snap ? snap.k : scales[n % scales.length];
        const mode =
          snap?.mode ??
          ['plain', 'help', 'notes', 'wheel', 'gear', 'plain', 'longkeys'][Math.floor(n / scales.length) % 7];
        scale.setTextScale(k);
        wl.close();
        wl.gear.close();
        wl.quick.update(w, 0.4);
        if (n % 5 === 0) wl.quick.scroll(1);
        if (mode === 'wheel') wl.show();
        if (mode === 'gear') wl.gear.show();
        const map = mode === 'longkeys' ? LONG_KEYS : keys.DEFAULT_KEYS;
        ctx.fillStyle = '#556';
        ctx.fillRect(0, 0, 1280, 720);
        window.__hudStart();
        hud.drawPlayHud(ctx, w, {
          captions: caps,
          showHelp: mode === 'help',
          showNotes: mode === 'notes',
          paused: false,
          cueHints: n % 3 === 0,
          wheel: wl,
          keys: map,
          captionPx: Math.round((n % 4 === 3 ? 30 : 22) * k),
          hint: hint.update(w, 0.4, { keys: map, notesOpen: mode === 'notes', busy: false }),
          dark: sim.sceneDark?.(w) ?? false,
        });
        window.__hudEnd();
        if (snap) return { png: document.getElementById('screen').toDataURL('image/png') };
        frames++;
        // Big text leaves a part out when it has no room anywhere; the controls list must not be one of them.
        if (mode === 'help' && w.officer.alive && !window.__hudText().some((r) => r.s === 'YOU NEED THESE')) {
          const key = 'no-help';
          if (!found.has(key))
            found.set(key, {
              kind: 'no-help',
              a: 'controls list left out',
              at: `${id} ${w.t.toFixed(1)}s x${k}`,
              frames: 0,
            });
          found.get(key).frames++;
        }
        // Drawn and read in the same instant, so what it says must be what the sim says.
        window.__ci = { captions: () => caps };
        for (const r of window.__truth(w).filter((r) => /tool|ammo|hurt/.test(r.kind))) {
          const key = [r.kind, r.a, r.b].join('|').replace(/\d+/g, '#');
          if (!found.has(key)) found.set(key, { ...r, at: `${id} ${w.t.toFixed(1)}s ${mode}`, frames: 0 });
          found.get(key).frames++;
        }
        tools[w.officer.weapon] = (tools[w.officer.weapon] ?? 0) + 1;
        for (const r of window.__hud()) {
          const key = [r.kind, r.a, r.b].join('|').replace(/\d+/g, '#');
          if (!found.has(key))
            found.set(key, {
              ...r,
              at: `${id} ${w.t.toFixed(1)}s ${mode} x${k}`,
              frames: 0,
              ...(shot ? { png: document.getElementById('screen').toDataURL('image/jpeg', 0.8) } : {}),
            });
          found.get(key).frames++;
        }
      }
      return { rows: [...found.values()], tools, frames, t: w.t, ms: performance.now() - t0 };
    },
  };
});
if (arg('snaps')) {
  const { writeFileSync } = await import('node:fs');
  for (const one of arg('snaps').split(',')) {
    const [id, t, mode, k = 1] = one.split(':');
    const r = await page.evaluate(
      ([id, o]) => window.lab.run(id, o),
      [id, { seconds: 200, seed: 1, snap: { t: Number(t), mode, k: Number(k) } }],
    );
    writeFileSync(
      `${OUT}/snap-${id}-${mode}-${k}-${arg('tag', 'now')}.png`,
      Buffer.from(r.png.split(',')[1], 'base64'),
    );
  }
  await browser.close();
  process.exit(0);
}
const ids = arg('calls') ? arg('calls').split(',') : await page.evaluate(() => window.lab.ids());
const rows = [];
let frames = 0;
const tools = {};
const shot = !!arg('shots');
for (const seed of String(arg('seeds', '1')).split(',').map(Number))
  for (const id of ids) {
    const r = await page
      .evaluate(
        ([id, o]) => window.lab.run(id, o),
        [
          id,
          {
            seconds: Number(arg('seconds', 90)),
            scales: String(arg('scales', '1')).split(',').map(Number),
            seed,
            shot,
          },
        ],
      )
      .catch((e) => ({ rows: [{ kind: 'crash', a: e.message.slice(0, 200), at: id }], frames: 0 }));
    frames += r.frames;
    for (const [k, n] of Object.entries(r.tools ?? {})) tools[k] = (tools[k] ?? 0) + n;
    rows.push(...r.rows);
  }
if (shot) {
  const { writeFileSync } = await import('node:fs');
  const seen = {};
  for (const r of rows)
    if (r.png) {
      const n = (seen[r.kind] = (seen[r.kind] ?? 0) + 1);
      if (n <= 12) writeFileSync(`${OUT}/lab-${r.kind}-${n}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
      delete r.png;
    }
}
const t = tally(rows.map((r) => ({ ...r, a: r.a?.replace(/\d+/g, '#'), b: r.b?.replace(/\d+/g, '#') }))).sort(
  (a, b) => b.n - a.n,
);
save(`hudlab-${arg('tag', 'all')}`, t);
print(t);
console.log(
  `${ids.length} calls, ${frames} HUD frames read, ${t.length} different findings; frames with each tool in hand`,
  JSON.stringify(tools),
);
await browser.close();
