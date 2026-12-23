import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { expect, openGame, test } from './fixtures';

/**
 * Proof pictures (`npm run proof -- <scene>`, see docs/testing.md): sets a named moment up in the
 * real game on a fixed seed, takes pictures from fixed spots, and writes what was heard and how much
 * memory the graphics card holds. Run it before and after a change to get a before/after picture.
 * Only runs when asked for:
 *
 *   PROOF=<scene>[,<scene>]  which scenes ("all" for every one)
 *   PROOF_OUT=<dir>          where to write <scene>.png and <scene>.json
 *   PROOF_BEFORE=<dir>       an earlier run's folder: also writes <scene>-before-after.png
 *
 * Adding a scene: a `setup` that puts the moment together through `window.__ci`, and the `shots`
 * to take of it. Copy one of the scenes below.
 */
declare const process: { env: Record<string, string | undefined> };
const WANT = process.env.PROOF;
const OUT = process.env.PROOF_OUT ?? 'proof-out';
const BEFORE = process.env.PROOF_BEFORE;

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: { pos: V; hp: number; fl?: boolean };
  driver: { pos: V; yaw: number; state: string; exitAt: number; beatAt: number; tasedCount?: number };
  cars: {
    id: string;
    pos: V;
    yaw: number;
    speed: number;
    lights: boolean;
    siren: boolean;
    police: boolean;
  }[];
  events: { type: string }[];
};
type Ci = {
  world(): W;
  advance(s: number): void;
  input(p: Record<string, unknown>): void;
  start(o: Record<string, unknown>): void;
  officerEye(): V | null;
  driverHitParts(): V[];
  stats(): { memory: { geometries: number; textures: number; programs: number } };
  sound: { summary(): unknown; clear(): void };
};

/** A picture to take: where the camera stands relative to a target, and at which moments. */
type Shot = {
  label: string;
  /** Run before this picture (after the scene's own setup). */
  before?: (page: Page) => Promise<void>;
  /** What to look at: the suspect's chest, his feet, or a fixed point. */
  at: 'chest' | 'body' | 'officer' | V;
  /** Metres from the target, and the angle round it (0 = in front of the suspect, or from +z for a point). */
  dist: number;
  angle: number;
  height?: number;
  light?: boolean;
  /** Seconds of game time to run on before each picture (several = a strip of the same view over time). */
  times?: number[];
};
type Scene = { name: string; title: string; setup: (page: Page) => Promise<void>; shots: Shot[] };

const EYE = 1.38;

/** The traffic stop driver out of his car and standing still on an empty stretch of Main St. */
async function standingDriver(page: Page, mode: 'comply' | 'fight', seed = 3, car = false): Promise<void> {
  await page.evaluate(
    ([mode, seed, car]) => {
      const ci = window.__ci as unknown as Ci;
      ci.start({ seed, mission: 'traffic-stop', driverMode: mode, levelId: 'neighborhood', car });
      const w = ci.world();
      w.officer.hp = 100000;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      w.driver.beatAt = w.t + 1000;
      w.driver.pos.x = 0;
      w.driver.pos.z = -45;
      w.officer.pos.x = 0;
      w.officer.pos.z = -42;
      ci.advance(0.1);
    },
    [mode, seed, car] as const,
  );
  await page.keyboard.press('Tab');
}

/** Aims at the suspect's chest from where the officer stands, with any extra input, and runs on. */
const aimAtChest = (page: Page, input: Record<string, unknown>, seconds: number) =>
  page.evaluate(
    ([input, seconds, eye]) => {
      const ci = window.__ci as unknown as Ci;
      const w = ci.world();
      const c = ci.driverHitParts()[1]!;
      const from = ci.officerEye() ?? { x: w.officer.pos.x, y: eye, z: w.officer.pos.z };
      const dx = c.x - from.x;
      const dz = c.z - from.z;
      ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(c.y - from.y, Math.hypot(dx, dz)), ...input });
      ci.advance(seconds);
    },
    [input, seconds, EYE] as const,
  );

const SCENES: Scene[] = [
  {
    name: 'person',
    title: 'A standing suspect, front, side and back (night, flashlight)',
    setup: (page) => standingDriver(page, 'comply'),
    shots: [
      { label: 'front', at: 'body', dist: 3, angle: 0, light: true },
      { label: 'his left', at: 'body', dist: 3, angle: Math.PI / 2, light: true },
      { label: 'back', at: 'body', dist: 3, angle: Math.PI, light: true },
      { label: 'face', at: { x: 0, y: 1.72, z: -45 }, dist: 0.8, angle: Math.PI, light: true },
    ],
  },
  {
    name: 'taser',
    title: 'Tased: the wires, the fall, and on the ground',
    setup: async (page) => {
      await standingDriver(page, 'comply');
      await page.evaluate(() => {
        // A calm body that stays down for the pictures (see the taser struggle notes).
        (window.__ci as unknown as Ci).world().driver.tasedCount = 30;
      });
      await aimAtChest(page, { weapon: 2, aim: true }, 0.8);
      await aimAtChest(page, { weapon: 2, aim: true, fire: true }, 1 / 30);
      await aimAtChest(page, { weapon: 2, aim: true }, 0.2);
    },
    shots: [
      { label: 'from the gun', at: 'chest', dist: 3, angle: 0, times: [0, 0.4, 1.2] },
      { label: 'from the side', at: 'body', dist: 3.5, angle: Math.PI / 2, light: true, times: [0.5] },
      { label: 'on the ground', at: 'body', dist: 2.2, angle: 0.6, height: 2.2, light: true, times: [1] },
    ],
  },
  {
    name: 'shot',
    title: 'One round in the chest, then three: the wound close up',
    setup: async (page) => {
      await standingDriver(page, 'fight');
      for (let i = 0; i < 3; i++) {
        await aimAtChest(page, { weapon: 1, aim: true }, i ? 0.3 : 0.6);
        await aimAtChest(page, { weapon: 1, aim: true, fire: true }, 1 / 30);
        await aimAtChest(page, { weapon: 1, aim: false }, 0.1);
      }
    },
    shots: [
      { label: 'impact', at: 'chest', dist: 2.5, angle: 0, light: true },
      { label: 'wound close up', at: 'chest', dist: 0.9, angle: 0.4, light: true, times: [1.5] },
      { label: 'on the ground', at: 'body', dist: 2.4, angle: 0.8, height: 2.2, light: true, times: [2] },
    ],
  },
  {
    name: 'lightbar-window',
    title: 'Patrol car lights on beside a house window, across the flash cycle',
    setup: async (page) => {
      await standingDriver(page, 'comply', 3, true);
      await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci;
        const w = ci.world();
        // The house at (-40, 78) on Main St's north side: the car parks beside it, lights on.
        const car = w.cars.find((c) => c.id === 'unit') ?? w.cars.find((c) => c.police);
        if (!car) throw new Error('no patrol car on this call');
        car.pos.x = -40;
        car.pos.z = 87;
        car.yaw = Math.PI / 2;
        car.speed = 0;
        car.lights = true;
        w.driver.pos.x = -30;
        w.driver.pos.z = 95;
        ci.advance(0.2);
      });
    },
    shots: [
      {
        label: 'the house front',
        at: { x: -40, y: 1.8, z: 82 },
        dist: 14,
        angle: Math.PI,
        times: [0, 0.15, 0.3, 0.45],
      },
      { label: 'from the side', at: { x: -40, y: 1.8, z: 82 }, dist: 12, angle: 2.4, times: [0, 0.2] },
    ],
  },
  {
    name: 'punch',
    title: "Plan 13: the officer's pitcher hook from the bodycam (nothing drawn, click)",
    setup: async (page) => {
      await standingDriver(page, 'comply');
      await page.evaluate(() => {
        (window.__ci as unknown as { freeze(on: boolean): void }).freeze(true);
        const w = (window.__ci as unknown as Ci).world();
        w.officer.pos.z = -44;
      });
      await aimAtChest(page, { weapon: 0 }, 0.2);
      await aimAtChest(page, { weapon: 0, fire: true }, 1 / 30);
    },
    shots: [
      {
        label: 'bodycam',
        at: 'chest',
        dist: 1.0,
        angle: 0,
        light: true,
        times: [0.05, 0.2, 0.3, 0.34, 0.38, 0.5],
      },
    ],
  },
  {
    name: 'armed',
    title: 'A suspect who grabbed the officer pistol: the gun must show in his hand',
    setup: async (page) => {
      await standingDriver(page, 'fight');
      await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci & { freeze(on: boolean): void };
        const w = ci.world() as unknown as {
          driver: { gunOut: boolean; fireCd: number; state: string };
          officer: { weapon: number; disarmed?: boolean };
        };
        w.officer.weapon = 0;
        w.officer.disarmed = true;
        w.driver.gunOut = true;
        w.driver.fireCd = 1000;
        w.driver.state = 'armed';
        ci.advance(0.5);
        ci.freeze(true);
      });
    },
    shots: [
      { label: 'front', at: 'body', dist: 2.5, angle: 0, light: true },
      { label: 'his right', at: 'body', dist: 2, angle: -Math.PI / 2, light: true },
    ],
  },
  {
    name: 'hands',
    title: 'First-person hands up close (1 m from the suspect) and from 3 m (day)',
    setup: async (page) => {
      await standingDriver(page, 'comply');
      await page.evaluate(() => {
        (window.__ci as unknown as { freeze(on: boolean): void }).freeze(true);
        (window.__ci as unknown as Ci).world().officer.pos.z = -43;
      });
    },
    shots: [
      {
        label: 'pistol aimed, 1 m',
        before: (p) => aimAtChest(p, { weapon: 1, aim: true }, 0.8),
        at: 'chest',
        dist: 1,
        angle: 0,
        light: true,
        times: [0],
      },
      {
        label: 'pistol low, 1 m',
        before: (p) => aimAtChest(p, { weapon: 1, aim: false }, 0.8),
        at: 'chest',
        dist: 1,
        angle: 0,
        light: true,
        times: [0],
      },
      {
        label: 'taser aimed, 1 m',
        before: (p) => aimAtChest(p, { weapon: 2, aim: true }, 0.8),
        at: 'chest',
        dist: 1,
        angle: 0,
        light: true,
        times: [0],
      },
      {
        label: 'pistol aimed, 3 m',
        before: (p) => aimAtChest(p, { weapon: 1, aim: true }, 0.8),
        at: 'chest',
        dist: 3,
        angle: 0,
        light: true,
        times: [0],
      },
    ],
  },
  {
    name: 'gestures',
    title: "Plan 13 step 5: the officer's arms at the moment of contact (bodycam, nothing drawn)",
    setup: async (page) => {
      await standingDriver(page, 'comply');
      await page.evaluate(() => {
        (window.__ci as unknown as { freeze(on: boolean): void }).freeze(true);
        (window.__ci as unknown as Ci).world().officer.pos.z = -43;
      });
      await aimAtChest(page, { weapon: 0 }, 0.1);
    },
    shots: (
      [
        ['doorPush', 0.4],
        ['doorPull', 0.4],
        ['rattle', 0.5],
        ['knock', 0.35],
        ['kick', 0.42],
        ['radio', 0.5],
        ['cuff', 0.6],
        ['pickUp', 0.45],
        ['point', 0.5],
        ['pointDown', 0.5],
        ['pointAway', 0.5],
        ['thumbBack', 0.6],
        ['stop', 0.5],
        ['stopBoth', 0.5],
        ['handsUp', 0.55],
        ['turnRound', 0.5],
        ['keyTwist', 0.6],
        ['wheel', 0.5],
        ['dropIt', 0.55],
        ['crossWrists', 0.5],
        ['beckon', 0.35],
        ['crook', 0.5],
        ['shoo', 0.55],
        ['easyNow', 0.5],
        ['palm', 0.5],
        ['self', 0.5],
        ['slap', 0.45],
        ['count', 0.7],
        ['wag', 0.4],
        ['watching', 0.35],
        ['followFinger', 0.5],
        ['patdown', 0.45],
        ['handOut', 0.5],
        ['license', 0.6],
        ['notebook', 0.5],
        ['ticket', 0.4],
        ['trunk', 0.6],
        ['bandage', 0.5],
        ['revive', 0.45],
        ['spikeLay', 0.45],
        ['mantle', 0.35],
        ['watch', 0.5],
        ['gloves', 0.45],
        ['knuckles', 0.5],
        ['dustOff', 0.4],
      ] as const
    ).map(([id, k]) => ({
      label: id,
      before: (page: Page) =>
        page.evaluate(
          ([id, k]) => (window.__ci as unknown as { gesture(id: string, k: number): void }).gesture(id, k),
          [id, k] as const,
        ),
      at: 'chest' as const,
      dist: 2.0,
      angle: 0,
      light: true,
    })),
  },
  {
    name: 'hook',
    title: "Plan 13: a fighty suspect's pitcher hook (wind-up is the tell), seen from the side",
    setup: async (page) => {
      await standingDriver(page, 'fight', 4);
      await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci;
        (ci as unknown as { freeze(on: boolean): void }).freeze(true);
        const w = ci.world() as unknown as {
          officer: { pos: V };
          driver: { mood: { anger: number } };
          events: { type: string; by?: string }[];
        };
        w.officer.pos.z = -44;
        w.driver.mood.anger = 95;
        const n = w.events.length;
        for (let i = 0; i < 120; i++) {
          ci.advance(1 / 30);
          if (w.events.slice(n).some((e) => e.type === 'punch' && e.by === 'driver')) break;
        }
      });
    },
    shots: [
      {
        label: 'side',
        at: 'body',
        dist: 3.2,
        angle: Math.PI / 2,
        light: true,
        times: [0.1, 0.3, 0.45, 0.55, 0.7, 1.0],
      },
      { label: 'bodycam', at: 'chest', dist: 1.0, angle: 0, light: true, times: [0] },
    ],
  },
  {
    name: 'horde',
    title: 'Plan 13: Mandatory Overtime, the hidden horde arena (wave 2, crowd ring and attackers)',
    setup: async (page) => {
      await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci & { freeze(on: boolean): void };
        ci.start({ seed: 5, horde: true, driverMode: 'comply' });
        ci.freeze(true);
        const w = ci.world() as unknown as { officer: { hp: number }; horde: { wave: number } };
        w.officer.hp = 1e9;
        for (let i = 0; i < 400 && w.horde.wave < 2; i++) ci.advance(0.1);
        ci.advance(6);
      });
    },
    shots: [
      { label: 'ahead', at: 'officer', dist: 0, angle: 0, times: [0] },
      { label: 'left', at: 'officer', dist: 0, angle: Math.PI / 2, times: [0.5] },
      { label: 'behind', at: 'officer', dist: 0, angle: Math.PI / 2, times: [1] },
      { label: 'right', at: 'officer', dist: 0, angle: Math.PI / 2, times: [1.5] },
    ],
  },
  {
    name: 'cartel',
    title: 'Ridgeview Commerce Park: the cartel yard at the top of Main St, shootout under way',
    setup: async (page) => {
      await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci;
        ci.start({ seed: 3, mission: 'cartel-shootout', driverMode: 'asHappened' });
        ci.world().officer.hp = 100000;
        ci.advance(3);
      });
    },
    shots: [
      { label: 'from the gate', at: { x: 34, y: 1.6, z: 98 }, dist: 26, angle: Math.PI / 2, light: true },
      { label: 'the warehouse', at: { x: 50.8, y: 3.5, z: 98.5 }, dist: 15, angle: Math.PI / 2, light: true },
      {
        label: 'the back fence',
        at: { x: 30, y: 1.2, z: 92 },
        dist: 9,
        angle: Math.PI,
        light: true,
        times: [1],
      },
    ],
  },
];

/** Puts the officer's eye `dist` metres from the target at `angle`, looking at it, and runs `t` seconds on. */
async function place(page: Page, s: Shot, t: number): Promise<void> {
  await page.evaluate(
    ([s, t, eye]) => {
      const ci = window.__ci as unknown as Ci;
      const w = ci.world();
      if (s.at === 'officer') {
        // Look out from where the officer stands now, `angle` round from his current heading.
        const o = w.officer as unknown as { pos: V; yaw: number };
        const yaw = o.yaw + s.angle;
        ci.input({ yaw, pitch: -0.12 });
        ci.advance(Math.max(1 / 30, t));
        return;
      }
      const target =
        s.at === 'chest'
          ? ci.driverHitParts()[1]!
          : s.at === 'body'
            ? { x: w.driver.pos.x, y: 1.0, z: w.driver.pos.z }
            : s.at;
      const base = typeof s.at === 'string' ? w.driver.yaw : 0;
      const a = base + s.angle;
      w.officer.pos.x = target.x - Math.sin(a) * s.dist;
      w.officer.pos.z = target.z - Math.cos(a) * s.dist;
      const from = s.height ?? eye;
      const dx = target.x - w.officer.pos.x;
      const dz = target.z - w.officer.pos.z;
      const aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(target.y - from, Math.hypot(dx, dz)) };
      if (!!w.officer.fl !== !!s.light) {
        ci.input({ ...aim, flashlightToggle: true });
        ci.advance(1 / 30);
      }
      ci.input(aim);
      ci.advance(Math.max(1 / 30, t));
    },
    [s, t, EYE] as const,
  );
  // Let a couple of frames draw what the sim now says.
  await page.waitForTimeout(400);
}

async function sheet(browser: Browser, path: string, title: string, tiles: { src: string; label: string }[]) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  const cells = tiles.map((t) => `<figure><img src="${t.src}"><figcaption>${t.label}</figcaption></figure>`);
  await p.setContent(
    `<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif}h1{font-size:18px;margin:10px 12px}
     main{display:grid;grid-template-columns:repeat(4,max-content);gap:6px;padding:0 12px 12px}
     figure{margin:0}img{display:block;width:380px}figcaption{padding:3px 0 6px;color:#bbb}</style>
     <h1>${title}</h1><main>${cells.join('')}</main>`,
  );
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  await p.locator('body').screenshot({ path });
  await ctx.close();
}

const dataUrl = (file: string) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

const chosen = !WANT ? [] : WANT === 'all' ? SCENES : SCENES.filter((s) => WANT.split(',').includes(s.name));

test.describe('proof pictures', () => {
  test.skip(!WANT, 'set PROOF=<scene> (or run `npm run proof -- <scene>`)');
  test.beforeAll(() => mkdirSync(OUT, { recursive: true }));

  test('the scenes asked for exist', () => {
    const unknown = WANT!.split(',').filter((n) => n !== 'all' && !SCENES.some((s) => s.name === n));
    expect(unknown, `known scenes: ${SCENES.map((s) => s.name).join(', ')}`).toEqual([]);
  });

  for (const scene of chosen)
    test(scene.name, async ({ page, browser, errors }) => {
      test.setTimeout(600_000);
      await openGame(page);
      await page.mouse.click(5, 5); // lets the browser start sound, so voices count
      // Voice clips load in the background; a line said before its clip is ready murmurs instead,
      // which would read as a missing recording. Wait (up to two minutes) until nearly all are in;
      // the notes say how many were ready, so a murmur can be told apart from a missing clip.
      const clips = () =>
        page.evaluate(() =>
          (window.__ci as unknown as { clips(): { listed: number; ready: number } }).clips(),
        );
      for (let i = 0; i < (process.env.PROOF_FAST ? 0 : 120); i++) {
        const c = await clips();
        if (c.listed > 0 && c.ready >= c.listed * 0.98) break;
        await page.waitForTimeout(1000);
      }
      await scene.setup(page);
      const tiles: { src: string; label: string }[] = [];
      for (const s of scene.shots) {
        const times = s.times ?? [0];
        let last = 0;
        if (s.before) await s.before(page);
        for (const t of times) {
          const { before: _b, ...flat } = s;
          await place(page, flat, t - last);
          last = t;
          const buf = await page.screenshot({ clip: { x: 160, y: 90, width: 960, height: 540 } });
          tiles.push({
            src: `data:image/png;base64,${buf.toString('base64')}`,
            label: times.length > 1 ? `${s.label}, +${t} s` : s.label,
          });
        }
      }
      const png = `${OUT}/${scene.name}.png`;
      await sheet(browser, png, scene.title, tiles);
      const facts = await page.evaluate(() => {
        const ci = window.__ci as unknown as Ci;
        return {
          voices: ci.sound.summary(),
          clipsReady: (ci as unknown as { clips(): unknown }).clips(),
          memory: ci.stats().memory,
          punches: ci.world().events.filter((e) => e.type === 'punch' || e.type === 'shove'),
        };
      });
      writeFileSync(
        `${OUT}/${scene.name}.json`,
        JSON.stringify({ scene: scene.name, ...facts, errors }, null, 1),
      );
      const before = BEFORE ? `${BEFORE}/${scene.name}.png` : null;
      if (before && existsSync(before)) {
        const ctx = await browser.newContext({ viewport: { width: 1700, height: 900 } });
        const p = await ctx.newPage();
        await p.setContent(
          `<style>body{margin:0;background:#111;color:#eee;font:16px sans-serif}h2{margin:8px 12px}
           img{display:block;max-width:1680px;margin:0 12px 12px}</style>
           <h2>Before</h2><img src="${dataUrl(before)}"><h2>After</h2><img src="${dataUrl(png)}">`,
        );
        await p.waitForFunction(() => [...document.images].every((i) => i.complete));
        await p.locator('body').screenshot({ path: `${OUT}/${scene.name}-before-after.png` });
        await ctx.close();
      }
      expect(errors).toEqual([]);
    });
});
