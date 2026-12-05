/**
 * The fresh-eyes run (`npm run firsthour`): a bot plays a brand-new player's first hour (the
 * ride-along, then three Patrol Shifts) through the real menus, at a reading pace, and writes a
 * report: a timeline, the first-hour targets filled in, quiet stretches, stuck points, a contact
 * sheet of screenshots and a check of small or faint text.
 *
 * FIRSTHOUR_OUT sets where the report goes (default: the project's plans/firsthour/<date>/ folder,
 * or test-results/firsthour when that folder isn't there). FIRSTHOUR_SEED picks the run (the bot's
 * choices and every call's seed follow from it), FIRSTHOUR_SHIFTS how many shifts (default 3).
 * FIRSTHOUR_PERSONA plays as one of the AI playtesters (friends-beta plan, B6): `green` (never
 * played a shooter), `impatient` (skims everything) or `reader` (reads every word). Their reports go
 * to plans/playtest/<date>/<persona>/ and end with a "Hard stops" list.
 */
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

const SEED = Number(process.env.FIRSTHOUR_SEED ?? 11);
const SHIFTS = Number(process.env.FIRSTHOUR_SHIFTS ?? 3);
/** Sim seconds per step of the run (the page draws a frame between steps). */
const CHUNK = 1;
/** A screenshot every this many seconds of play. */
const SHOT_EVERY = 20;
const PERSONA = process.env.FIRSTHOUR_PERSONA ?? 'rookie';
/** Words a second each persona reads a menu card at (matches the sim's PERSONAS). */
const PERSONA_WPS: Record<string, number> = { rookie: 4, green: 3, impatient: 10, reader: 2.2 };
/** A new player reads about four words a second. */
const WPS = PERSONA_WPS[PERSONA] ?? 4;
const QUIET = 45;

const day = new Date().toISOString().slice(0, 10);
const OUT =
  process.env.FIRSTHOUR_OUT ??
  (existsSync('/mnt/project-files/plans')
    ? PERSONA === 'rookie'
      ? `/mnt/project-files/plans/firsthour/${day}`
      : `/mnt/project-files/plans/playtest/${day}/${PERSONA}`
    : `test-results/firsthour${PERSONA === 'rookie' ? '' : `-${PERSONA}`}`);

type Hour = {
  mode: string;
  clock: number;
  stuck: { t: number; x: number; z: number; what: string }[];
  call: { id: string; seed: number; t: number; tut: number | null; steps: number } | null;
  events: { t: number; type: string; text?: string }[];
  shift: {
    t: number;
    length: number;
    ended: boolean;
    radio: { t: number; who: string; text: string }[];
    radioCount: number;
    calls: {
      n: number;
      kind: string;
      state: string;
      offeredAt: number;
      acceptedAt: number | null;
      startedAt: number | null;
      endedAt: number | null;
    }[];
  } | null;
  captions: { who: string; text: string }[];
  at: { x: number; z: number; seated: boolean } | null;
};
type Ci = {
  mode(): string;
  advance(s: number): void;
  autopilot(seed: number | null, persona?: string): void;
  pinSeeds(s: number[]): void;
  firstHour(since?: number, radioSince?: number): Hour;
  save(): { career: { xp: number } };
};
type Call = NonNullable<Hour['shift']>['calls'][number];
type Line = { at: number; kind: string; text: string };
type TextIssue = { text: string; px: number; contrast: number | null; where: 'hud' | 'page'; shot: number };

/** Records every string drawn on the bodycam canvas, with its font size, until the run reads them. */
function recordCanvasText(): void {
  const log: { text: string; font: string; fill: string }[] = [];
  (window as unknown as { __fillLog: typeof log }).__fillLog = log;
  const P = CanvasRenderingContext2D.prototype;
  const orig = P.fillText;
  P.fillText = function (this: CanvasRenderingContext2D, text: string, x: number, y: number, mw?: number) {
    if (this.canvas.id === 'screen' && log.length < 4000)
      log.push({ text: String(text), font: this.font, fill: String(this.fillStyle) });
    return mw === undefined ? orig.call(this, text, x, y) : orig.call(this, text, x, y, mw);
  };
}

const ci = (page: Page) => page.evaluateHandle(() => (window as unknown as { __ci: Ci }).__ci);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

test(`a new player (${PERSONA}) plays their first hour`, async ({ page }) => {
  mkdirSync(join(OUT, 'shots'), { recursive: true });
  await page.addInitScript(recordCanvasText);
  await page.addInitScript(() => {
    // Every run starts as a brand-new player.
    if (!sessionStorage.getItem('fh')) {
      localStorage.clear();
      sessionStorage.setItem('fh', '1');
    }
  });
  const timeline: Line[] = [];
  const shots: { n: number; at: number; file: string; label: string }[] = [];
  const texts = new Map<string, TextIssue>();
  const quiet: { from: number; to: number; where: string }[] = [];
  const stuck: { at: number; what: string; where: string }[] = [];
  const measures: Record<string, number | string> = {};
  /** The run's own clock: seconds a person would have spent, menus and reading included. */
  let clock = 0;
  let lastSaid = 0;
  let nextShot = 0;
  const say = (kind: string, text: string) => {
    timeline.push({ at: clock, kind, text });
    if (clock - lastSaid > QUIET) quiet.push({ from: lastSaid, to: clock, where: lastWhere });
    lastSaid = clock;
  };
  let lastWhere = 'menu';

  const t0 = Date.now();
  await page.goto('/?test=1');
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 120_000 });
  measures.menu = (Date.now() - t0) / 1000;
  const api = await ci(page);
  // Every call and shift seed follows from the run's seed, so two runs play the same hour.
  await page.evaluate(
    ([c, s, p]) => {
      c.pinSeeds(Array.from({ length: 12 }, (_, i) => s * 1000 + i + 1));
      c.autopilot(s, p);
    },
    [api, SEED, PERSONA] as const,
  );

  /** Screenshot plus the text check, numbered on the contact sheet. */
  async function shot(label: string): Promise<void> {
    const n = shots.length + 1;
    const file = `shots/${String(n).padStart(3, '0')}.jpg`;
    await page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 70 });
    shots.push({ n, at: clock, file, label });
    const found = await page.evaluate(() => {
      const out: { text: string; px: number; contrast: number | null; where: 'hud' | 'page' }[] = [];
      const screen = document.querySelector<HTMLCanvasElement>('#screen')!;
      const scale = screen.clientWidth / screen.width;
      const w = window as unknown as { __fillLog: { text: string; font: string }[] };
      for (const f of w.__fillLog.splice(0)) {
        const px = Number(/(\d+(?:\.\d+)?)px/.exec(f.font)?.[1] ?? 0) * scale;
        if (f.text.trim() && px) out.push({ text: f.text.trim(), px, contrast: null, where: 'hud' });
      }
      const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r = 0, g = 0, b = 0]: number[]) => {
        const ch = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const text = node.textContent?.trim();
        const el = node.parentElement;
        if (!text || !el) continue;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.visibility === 'hidden' || r.bottom < 0 || r.top > innerHeight)
          continue;
        if (el.closest('[hidden]') || Number(cs.opacity) === 0) continue;
        // The first opaque background up the tree; none means the text sits on the bodycam view.
        let bg: number[] | null = null;
        for (let a: HTMLElement | null = el; a; a = a.parentElement) {
          const c = rgb(getComputedStyle(a).backgroundColor);
          if (c.length >= 3 && (c[3] ?? 1) > 0.85) {
            bg = c;
            break;
          }
        }
        const fg = lum(rgb(cs.color));
        const contrast = bg ? (Math.max(fg, lum(bg)) + 0.05) / (Math.min(fg, lum(bg)) + 0.05) : null;
        out.push({ text, px: parseFloat(cs.fontSize), contrast, where: 'page' });
      }
      return out;
    });
    for (const f of found) {
      if (f.px >= 16 && (f.contrast === null || f.contrast >= 4.5)) continue;
      const key = `${f.where}:${f.text.replace(/\d+/g, '#').slice(0, 60)}`;
      if (!texts.has(key)) texts.set(key, { ...f, text: f.text.slice(0, 80), shot: n });
    }
  }

  /** Waits like a reader on whatever menu card is up, then presses its button. */
  async function readAndClick(sel: string, card: string, label: string): Promise<void> {
    await expect(page.locator(sel)).toBeVisible({ timeout: 60_000 });
    const text =
      (await page
        .locator(card)
        .innerText()
        .catch(() => '')) ?? '';
    const secs = Math.min(40, Math.max(PERSONA === 'impatient' ? 1 : 3, words(text) / WPS));
    lastWhere = label;
    await shot(label);
    clock += secs;
    say('menu', `${label}: read for ${Math.round(secs)} s, then ${sel}`);
    await page.locator(sel).click();
  }

  // Plays until the mode leaves 'play'; logs everything said, every prompt, every call change.
  let since = 0;
  let radioSince = 0;
  let callKey = '';
  let lastTut: number | null = null;
  const callState = new Map<number, string>();
  const prompts = new Set<string>();
  let stuckSeen = 0;
  let moved: number | null = null;
  let firstAt: { x: number; z: number } | null = null;
  async function play(label: string, maxSecs: number): Promise<Hour> {
    let h: Hour | null = null;
    const start = clock;
    while (clock - start < maxSecs) {
      h = await page.evaluate(
        ([c, s, r, chunk]) => {
          if (c.mode() === 'play') c.advance(chunk);
          return c.firstHour(s, r);
        },
        [api, since, radioSince, CHUNK] as const,
      );
      if (h.mode !== 'play') break;
      clock += CHUNK;
      const key = h.call ? `${h.call.id}#${h.call.seed}#${h.shift?.calls.length ?? 0}` : '';
      if (key !== callKey) {
        callKey = key;
        since = 0;
        h = await page.evaluate(([c, r]) => c.firstHour(0, r), [api, radioSince] as const);
      }
      since += h.events.length;
      if (h.at) {
        lastWhere = `${label} at (${Math.round(h.at.x)}, ${Math.round(h.at.z)})${h.at.seated ? ', driving' : ''}`;
        firstAt ??= h.at;
        if (moved === null && Math.hypot(h.at.x - firstAt.x, h.at.z - firstAt.z) > 1) moved = clock;
      }
      for (const e of h.events)
        if (e.text) say(e.type, e.text);
        else if (/cuffed|takedown|shot|tased|flee|secret|clear|ended|hit|down/.test(e.type))
          say('event', e.type);
      if (h.shift) {
        radioSince = h.shift.radioCount;
        for (const r of h.shift.radio) say(`radio:${r.who}`, r.text);
        for (const c of h.shift.calls)
          if (callState.get(c.n) !== c.state) {
            callState.set(c.n, c.state);
            say('call', `call ${c.n} (${c.kind}) ${c.state}`);
          }
      }
      if (h.call && h.call.tut !== lastTut && h.call.steps) {
        lastTut = h.call.tut;
        say('tutorial', `step ${(h.call.tut ?? 0) + 1} of ${h.call.steps}`);
      }
      for (const c of h.captions) {
        const k = `${c.who}: ${c.text}`;
        if (!prompts.has(k)) {
          prompts.add(k);
          timeline.push({ at: clock, kind: 'caption', text: k });
        }
      }
      for (const s of h.stuck.slice(stuckSeen))
        stuck.push({ at: clock, what: s.what, where: `(${Math.round(s.x)}, ${Math.round(s.z)})` });
      stuckSeen = h.stuck.length;
      // A shift's opening card waits for Space, like a player who has read it.
      if (await page.locator('#shiftCard').isVisible()) {
        const text = await page.locator('#shiftCard').innerText();
        clock += Math.max(2, words(text) / WPS);
        await shot(`${label}: shift card`);
        await page.keyboard.press('Space');
      }
      if (clock >= nextShot) {
        nextShot = clock + SHOT_EVERY;
        await shot(label);
      }
    }
    // The review shows on the next drawn frame.
    await expect.poll(() => page.evaluate((c) => c.mode(), api), { timeout: 60_000 }).not.toBe('play');
    return h!;
  }

  // 1. The ride-along: Play starts it for a new hire.
  const tPlay = Date.now();
  await shot('title screen');
  await page.locator('#playBtn').click();
  await expect.poll(() => page.evaluate((c) => c.mode(), api), { timeout: 120_000 }).toBe('play');
  measures.playLoad = (Date.now() - tPlay) / 1000;
  const tutStart = clock;
  await play('ride-along', 20 * 60);
  measures.tutorial = clock - tutStart;
  measures.playToMoving = moved === null ? 'never' : (measures.playLoad as number) + (moved - tutStart);
  await readAndClick('#menuBtn', '#review', 'ride-along review');
  await readAndClick('#playBtn', '#menu', 'title screen');
  await readAndClick('#shiftBtn', '#menu', 'play screen');

  // 2. Three shifts, each started the way the shift report offers.
  const shiftsOut: { n: number; length: number; calls: Call[]; xp: number }[] = [];
  for (let n = 1; n <= SHIFTS; n++) {
    await expect.poll(() => page.evaluate((c) => c.mode(), api), { timeout: 120_000 }).toBe('play');
    callState.clear();
    callKey = '';
    radioSince = 0;
    const xp0 = await page.evaluate((c) => c.save().career.xp, api);
    const h = await play(`shift ${n}`, 45 * 60);
    const xp = (await page.evaluate((c) => c.save().career.xp, api)) - xp0;
    const s =
      (await page.evaluate(([c, r]) => c.firstHour(0, r), [api, radioSince] as const)).shift ?? h.shift;
    shiftsOut.push({ n, length: s?.length ?? 0, calls: s?.calls ?? [], xp });
    say('shift', `shift ${n} over: +${xp} XP`);
    await readAndClick(n < SHIFTS ? '#againBtn' : '#menuBtn', '#review', `shift ${n} report`);
  }
  await shot('the end');

  // 3. The report.
  const s1 = shiftsOut[0];
  const firstOffer = s1?.calls[0]?.offeredAt ?? null;
  const drives = shiftsOut.flatMap((s) =>
    s.calls
      .filter((c) => c.acceptedAt !== null && c.startedAt !== null)
      .map((c) => c.startedAt! - c.acceptedAt!),
  );
  const s1Drives = (s1?.calls ?? [])
    .filter((c) => c.acceptedAt !== null && c.startedAt !== null)
    .map((c) => c.startedAt! - c.acceptedAt!);
  const s1Done = (s1?.calls ?? []).filter((c) => c.state === 'done').length;
  const longestQuiet = quiet.reduce((m, q) => Math.max(m, q.to - q.from), 0);
  const smallest = [...texts.values()].reduce((m, t) => Math.min(m, t.px), 99);
  const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
  const row = (moment: string, target: string, value: string, ok: boolean | null) =>
    `| ${moment} | ${target} | ${value} | ${ok === null ? 'needs a person' : ok ? 'pass' : '**fail**'} |`;
  const targets = [
    '| Moment | Target | This run | Result |',
    '|---|---|---|---|',
    row(
      'Menu showing after opening the link',
      '10 s or less',
      `${(measures.menu as number).toFixed(1)} s (local preview, not the hosted server)`,
      (measures.menu as number) <= 10,
    ),
    row(
      'Pressing Play to moving the officer',
      '20 s or less',
      typeof measures.playToMoving === 'number' ? `${measures.playToMoving.toFixed(1)} s` : 'never moved',
      typeof measures.playToMoving === 'number' && measures.playToMoving <= 20,
    ),
    row(
      'Tutorial, start to finish',
      '6 min or less',
      mmss(measures.tutorial as number),
      (measures.tutorial as number) <= 360,
    ),
    row(
      'First shift: first call offered',
      '12 s or less',
      firstOffer === null ? 'none' : `${firstOffer.toFixed(0)} s`,
      firstOffer !== null && firstOffer <= 12,
    ),
    row(
      'First shift: accepting a call to arriving',
      '90 s or less',
      s1Drives.length
        ? `average ${avg(s1Drives).toFixed(0)} s, longest ${Math.max(...s1Drives).toFixed(0)} s (all shifts: average ${avg(drives).toFixed(0)} s)`
        : 'no drives',
      s1Drives.length > 0 && avg(s1Drives) <= 90,
    ),
    row('First shift: calls finished', '4 or more', `${s1Done}`, s1Done >= 4),
    row(
      'Longest stretch with nothing said or happening',
      '45 s',
      `${longestQuiet.toFixed(0)} s (${quiet.length} stretches over 45 s)`,
      longestQuiet <= 45,
    ),
    row(
      'End of a call to back in control',
      '15 s or less, 2 clicks or fewer',
      'see the timeline (calls end straight back to patrol in a shift)',
      null,
    ),
    row(
      'Smallest text a player must read',
      '16 px',
      smallest === 99
        ? 'none under 16 px'
        : `${smallest.toFixed(1)} px (${texts.size} strings under 16 px or under 4.5:1)`,
      smallest >= 16,
    ),
    row(
      'First shift ends with a rank-up, an unlock and a thing for tomorrow',
      'all three',
      `+${s1?.xp ?? 0} XP`,
      null,
    ),
    row(
      'Jokes heard or read per shift',
      '6 or more, 1 in the first 3 min',
      `${timeline.filter((l) => l.kind !== 'menu' && l.kind !== 'call' && l.kind !== 'tutorial' && l.kind !== 'event').length} lines heard in all`,
      null,
    ),
  ];

  const hardStops: string[] = [];
  if (measures.playToMoving === 'never') hardStops.push('Never moved the officer in the ride-along.');
  if ((measures.tutorial as number) > 600)
    hardStops.push(`The ride-along took ${mmss(measures.tutorial as number)}.`);
  for (const s of stuck)
    hardStops.push(`Stuck at ${mmss(s.at)}: ${s.what} at ${s.where} (a friend had to help).`);
  for (const q of quiet)
    if (q.to - q.from >= 60)
      hardStops.push(
        `Nothing happened for ${Math.round(q.to - q.from)} s from ${mmss(q.from)} (${q.where}).`,
      );
  for (const s of shiftsOut)
    if (!s.calls.some((c) => c.state === 'done')) hardStops.push(`Shift ${s.n} ended with no call finished.`);

  const md: string[] = [
    PERSONA === 'rookie' ? `# First-hour run, ${day}` : `# AI playtester: ${PERSONA}, ${day}`,
    '',
    `Seed ${SEED}, ${SHIFTS} shifts. Played by the ${PERSONA} bot at about ${WPS} words a second of reading. Times are the run's own clock: what a person would have spent, menus and reading included (not the machine's time).`,
    '',
    '## Targets',
    '',
    ...targets,
    '',
    '## Shifts',
    '',
    '| Shift | Length | Calls finished | Calls in all | XP |',
    '|---|---|---|---|---|',
    ...shiftsOut.map(
      (s) =>
        `| ${s.n} | ${mmss(s.length)} | ${s.calls.filter((c) => c.state === 'done').length} | ${s.calls.length} | +${s.xp} |`,
    ),
    '',
    '## Quiet stretches (over 45 s)',
    '',
    ...(quiet.length
      ? quiet.map((q) => `- ${mmss(q.from)} to ${mmss(q.to)} (${Math.round(q.to - q.from)} s), ${q.where}`)
      : ['None.']),
    '',
    '## Stuck points (the bot needed more than 60 s, and a friend took the mouse)',
    '',
    ...(stuck.length ? stuck.map((s) => `- ${mmss(s.at)}: ${s.what} at ${s.where}`) : ['None.']),
    '',
    '## Small or faint text',
    '',
    'Under 16 px on a 1280 by 720 window, or under 4.5 to 1 against its own background. HUD text on the bodycam view has no fixed background, so only its size is checked.',
    '',
    '| Text | Where | Size | Contrast | Shot |',
    '|---|---|---|---|---|',
    ...[...texts.values()]
      .sort((a, b) => a.px - b.px)
      .map(
        (t) =>
          `| ${t.text.replace(/\|/g, '/')} | ${t.where} | ${t.px.toFixed(1)} px | ${t.contrast === null ? '-' : `${t.contrast.toFixed(1)}:1`} | ${t.shot} |`,
      ),
    '',
    '## Hard stops',
    '',
    'Things that would make a friend put the game down: never moving, a tutorial over 10 minutes, a stuck point, a minute or more with nothing happening, or a shift with no call finished.',
    '',
    ...(hardStops.length ? hardStops.map((h) => `- ${h}`) : ['None.']),
    '',
    '## Timeline',
    '',
    ...timeline.map((l) => `- ${mmss(l.at)} ${l.kind}: ${l.text.replace(/\n/g, ' ')}`),
  ];
  writeFileSync(join(OUT, 'report.md'), md.join('\n'));
  writeFileSync(
    join(OUT, 'run.json'),
    JSON.stringify(
      {
        seed: SEED,
        persona: PERSONA,
        hardStops,
        measures,
        shifts: shiftsOut,
        quiet,
        stuck,
        texts: [...texts.values()],
        timeline,
      },
      null,
      1,
    ),
  );

  // The contact sheet: numbered thumbnails, 5 across, 30 to a page.
  for (let p = 0; p * 30 < shots.length; p++) {
    const page30 = shots.slice(p * 30, p * 30 + 30);
    const html = `<!doctype html><meta charset="utf-8"><style>
      body{margin:0;background:#111;color:#eee;font:13px system-ui;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:4px}
      figure{margin:0} img{width:100%;display:block} figcaption{padding:2px 4px}
    </style>${page30
      .map(
        (s) =>
          `<figure><img src="${s.file}"><figcaption><b>${s.n}</b> ${mmss(s.at)} ${s.label}</figcaption></figure>`,
      )
      .join('')}`;
    const file = join(OUT, `sheet-${p + 1}.html`);
    writeFileSync(file, html);
    const sheet = await page.context().newPage();
    await sheet.setViewportSize({ width: 1600, height: 900 });
    await sheet.goto(`file://${resolve(file)}`);
    await sheet.screenshot({ path: join(OUT, `sheet-${p + 1}.png`), fullPage: true });
    await sheet.close();
  }
  expect(shots.length).toBeGreaterThan(0);
});
