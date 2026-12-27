import { test as base, expect, type Page } from '@playwright/test';

/** Shape of the `window.__ci` test hook (only present with ?test=1). */
export type TestWorld = {
  t: number;
  seed: number;
  officer: { pos: { x: number; z: number }; hp: number; yaw: number; weapon: number; strip?: boolean };
  driver: {
    state: string;
    pos: { x: number; z: number };
    exitAt: number;
    beatAt: number;
    tasedCount: number;
    ragdoll: object | null;
  };
  events: { t: number; type: string }[];
  civilians: { id: string; state: string; pos: { x: number; z: number } }[];
  level: { id: string };
  site: { id: string } | null;
  mission: { ended: boolean; endAt: number; tut?: { step: number } };
  rooms: { id: string; cleared: boolean }[];
};
type P3 = { x: number; y: number; z: number };
/** The Patrol Shift under way (only what the tests touch). */
export type TestShift = {
  t: number;
  length: number;
  nextCallAt: number;
  nextOnViewAt: number;
  ended: boolean;
  call: TestWorld | null;
  patrol: TestWorld;
  calls: {
    n: number;
    state: string;
    incidentId: string;
    place: string;
    at: { x: number; z: number };
    result?: { grade: string; score: number };
  }[];
  radio: { who: string; text: string }[];
};
export type CI = {
  start(o: object): void;
  advance(s: number): void;
  input(p: object): void;
  world(): TestWorld;
  mode(): string;
  shift(): TestShift | null;
  editor: {
    info(): {
      level: { id: string; interior?: { furniture: { kind: string; pos: P3; rotY?: number }[] } };
      pick: { t: string; i?: number } | null;
      label: string;
    };
    toScreen(x: number, z: number): { x: number; y: number };
  };
  toMenu(): void;
  /** Key hint on screen, what the use outline is on, the ride-along step, and the save. */
  hint(): { id: string; key: string; text: string } | null;
  strips(): { laid: number; ghost: boolean };
  crashes(): number;
  useTarget(): { kind: string; id: string } | null;
  tutorial(): { id: string; n: number } | null;
  rideAlong(): void;
  /** Hands the controls to the new-player bot (null hands them back). */
  autopilot(seed: number | null): void;
  skipRideAlong(): void;
  save(): { tutorials: Record<string, boolean | number> };
  menuScreen(): string | null;
  paused(): boolean;
  secretLook(x: number, z: number, dx: number, dz: number, seconds: number): void;
  wheel(): {
    open: boolean;
    page: string;
    hover: number | null;
    gear: boolean;
    quick: { lines: string[]; sel: number };
  };
  audio(): string[];
  sound: {
    ledger(): { kind: string; speaker: string; text?: string; key?: string; side?: string }[];
    clear(): void;
    summary(since?: number): {
      real: number;
      fallback: number;
      speakers: Record<string, { real: number; fallback: number }>;
      fallbacks: { speaker: string; text: string; kind: string }[];
    };
  };
  soundScene(): { scene: string; ambience: number; music: number; musicLoaded: boolean };
  clips(): { listed: number; ready: number };
  programs(): number;
  /** Builds ahead what the drive to a call would, and says how long each frame's share took. */
  warmAll(): number[];
  programNames(): string[];
  /** Every lamp the shaders reckon with now. */
  lamps(): string[];
  memory(): { geometries: number; textures: number; objects: number; heap: number };
  /** Captions showing now. */
  captions(): { who: string; text: string }[];
  /** Every line the game has timed so far on this call, with the call second it started. */
  lines(): { t: number; text: string }[];
  /** Short reactions heard so far (they never hold the floor). */
  reactions(): { t: number; text: string }[];
  perf(): { avgMs: number; quality: string | null };
  renderInfo(
    frames?: number,
    at?: { x: number; y: number; z: number; yaw: number },
    opts?: { cars?: boolean; people?: boolean },
  ): { calls: number; triangles: number; shadowCalls: number; lights: number; ms: number };
  /** Caps a share clip's footage to this many seconds (0 = no cap). */
  clipMax(seconds: number): number;
  clipFail(on: boolean): boolean;
  clipPrep(): void;
  clipPrepState(): 'ready' | 'making' | 'idle';
  sounds(): { listed: number; ready: number; played: string[] };
  stats(): { decals: number; events: number };
  videoShot(): 'body' | 'dash' | 'sec' | 'fall';
  videoAdvance(s: number): void;
  driverPelvis(): P3 | null;
  viewDriverHips(): P3;
  video(): {
    phase: string;
    t: number;
    duration: number;
    maxRunSeconds: number;
    eventCount: number;
    frozen: string | null;
    damage: number;
    faceBlurred: boolean;
    introText: string;
    nextFreeze: number | null;
    highlight: string | null;
    angle: string;
    hasDash: boolean;
    dashOn: boolean;
    frameDriverPelvis: P3 | null;
  };
};
declare global {
  interface Window {
    __ci: CI;
  }
}

/** Blocks Google Fonts (no network in CI) and collects uncaught page errors. */
export const test = base.extend<{ errors: string[]; ownContexts: void }>({
  // Co-op tests open their own browser contexts, and Playwright leaves those open until the
  // worker ends: their pages kept running the game and slowed every later test (on CI, several
  // times over). This closes any context a test opened besides its own.
  ownContexts: [
    async ({ browser, context }, use) => {
      await use();
      for (const c of browser.contexts()) if (c !== context) await c.close();
    },
    { auto: true },
  ],
  errors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    await use(errors);
  },
});
export { expect };

export async function openGame(page: Page, init?: () => void): Promise<void> {
  if (init) await page.addInitScript(init);
  await page.goto('/?test=1');
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

/**
 * Waits until the game has drawn `n` more pictures. Use this and not a number of milliseconds: a busy
 * machine can take seconds for one picture, and a test that did not wait for it saw nothing happen.
 */
export async function drawnFrames(page: Page, n: number): Promise<void> {
  await page.evaluate(async (n) => {
    // One extra: the first may already have been under way.
    for (let i = 0; i <= n; i++) await new Promise((next) => requestAnimationFrame(next));
  }, n);
}

/** Mean luminance (0-255) of the centre third of the bodycam canvas. */
export async function centreLuminance(page: Page): Promise<number> {
  return page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#screen')!;
    const ctx = c.getContext('2d')!;
    const { data } = ctx.getImageData(c.width / 3, c.height / 3, c.width / 3, c.height / 3);
    let sum = 0;
    for (let i = 0; i < data.length; i += 4)
      sum += 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
    return sum / (data.length / 4);
  });
}

/** Opens one menu screen from the title screen the way a player does (the dev menu by its key). */
export async function menuTo(
  page: Page,
  screen:
    | 'calls'
    | 'real'
    | 'training'
    | 'coop'
    | 'settings'
    | 'controls'
    | 'dev'
    | 'personnel'
    | 'locker'
    | 'cases',
): Promise<void> {
  // Some screens sit one level down: Pick a call's tabs, Settings > Controls, Career > Locker.
  const parent = {
    calls: 'real',
    cases: 'real',
    training: 'real',
    controls: 'settings',
    locker: 'personnel',
  }[screen as string];
  if (screen === 'dev') await page.keyboard.press('Backquote');
  else if (parent) {
    await page.locator(`#menu .home [data-go=${parent}]`).click();
    await page.locator(`#menu section[data-screen=${parent}] [data-go=${screen}]`).click();
  } else await page.locator(`#menu .home [data-go=${screen}]`).click();
  await expect(page.locator(`#menu section[data-screen=${screen}]`)).toBeVisible();
  // Settings opens on its Quick tab; the tests work with every setting.
  if (screen === 'settings') await page.locator('#setTabAll').click();
}

/**
 * The call under way without its scripted conversation (docs/scenes.md), so a test decides who says
 * what: the same bench the sim's own tests use. Call it right after starting the call.
 * `smallTalk`: as one of the case calls, the ones whose people still check in and ask things back.
 */
export async function noScript(page: Page, smallTalk = false): Promise<void> {
  await page.evaluate((smallTalk) => {
    const w = window.__ci.world() as unknown as { incident: object; scene?: unknown };
    w.incident = { ...w.incident, scenes: undefined, ...(smallTalk ? { id: 'case-union-party' } : {}) };
    delete w.scene;
  }, smallTalk);
}
