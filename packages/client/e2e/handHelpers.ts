import type { Browser, Page } from '@playwright/test';

/** Shared by the hand and taser specs: the quiet street, the driver to aim at, and the picture sheets. */
export type Pose = { shown: number; up: number; phase: string };
export type Hand = { hand(): Pose };
export type W = {
  t: number;
  officer: { pos: { x: number; z: number }; hp: number; fl?: boolean; ammo: number; taser: number };
  driver: { beatAt: number };
};
export const TOOLS = ['pistol', 'taser', 'pepper spray'] as const;

/** A quiet stretch of street at night with the flashlight on, nobody about to interrupt. */
export async function street(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply', levelId: 'neighborhood' });
    const w = ci.world() as unknown as W;
    w.officer.hp = 100000;
    w.driver.beatAt = w.t + 1000;
    w.officer.pos.x = 0;
    w.officer.pos.z = -42;
    ci.input({ yaw: 0, pitch: 0, flashlightToggle: !w.officer.fl });
    ci.advance(1 / 30);
    ci.input({ yaw: 0, pitch: 0 });
    ci.advance(0.2);
  });
  // Each new call shows the full controls list again: put it away.
  await page.keyboard.press('Tab');
}

/** Waits until the hand has finished moving. */
export async function settled(page: Page, shown: number): Promise<void> {
  await page.waitForFunction(
    (shown) => {
      const p = (window.__ci as unknown as Hand).hand();
      return p.phase === 'idle' && p.shown === shown;
    },
    shown,
    { timeout: 20_000 },
  );
}

/** The lower middle of the view, where the hands are, as a data URL. */
export async function tile(page: Page): Promise<string> {
  const buf = await page.screenshot({ clip: { x: 340, y: 240, width: 600, height: 480 } });
  return `data:image/png;base64,${buf.toString('base64')}`;
}

export async function saveSheet(
  browser: Browser,
  path: string,
  title: string,
  cols: number,
  tiles: { src: string; label: string }[],
): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  const cells = tiles
    .map((t) => `<figure><img src="${t.src}" width="380"><figcaption>${t.label}</figcaption></figure>`)
    .join('');
  await p.setContent(
    `<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif}h1{font-size:18px;margin:10px 12px}
     main{display:grid;grid-template-columns:repeat(${cols},max-content);gap:6px;padding:0 12px 12px}
     figure{margin:0}img{display:block}figcaption{padding:3px 0 6px;color:#bbb}</style>
     <h1>${title}</h1><main>${cells}</main>`,
  );
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  await p.locator('body').screenshot({ path });
  await ctx.close();
}

export type Taser = {
  taserLook(): {
    readout: string;
    arc: boolean;
    doors: boolean;
    wires: { oi: number; attached: boolean; held: boolean; live: boolean; a: number[]; b: number[] }[];
    lying: number;
    muzzle: number[];
  };
  driverHitParts(): { x: number; y: number; z: number }[];
};
export type TW = {
  t: number;
  officer: { pos: { x: number; y: number; z: number }; hp: number; taser: number };
  driver: {
    pos: { x: number; z: number };
    yaw: number;
    state: string;
    t: number;
    exitAt: number;
    beatAt: number;
  };
  equipment: { taser: { tasedFor: number } };
};

/** The driver out of his car and standing still three metres in front of you, the taser up and aimed at his chest. */
export async function faceDriver(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply', levelId: 'neighborhood' });
    const w = ci.world() as unknown as TW;
    w.officer.hp = 100000;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.driver.beatAt = w.t + 1000;
    w.driver.pos.x = 0;
    w.driver.pos.z = -45;
    w.officer.pos.x = 0;
    w.officer.pos.z = -42;
    ci.advance(0.1);
  });
  await page.keyboard.press('Tab');
}

/** Sets the aim at the driver's chest (or `up` radians above level), with any extra input, and runs the sim on. */
export const aimStep = (page: Page, input: Record<string, unknown>, seconds: number, up?: number) =>
  page.evaluate(
    ([input, seconds, up]) => {
      const ci = window.__ci;
      const w = ci.world() as unknown as TW;
      const c = (ci as unknown as Taser).driverHitParts()[1]!;
      const dx = c.x - w.officer.pos.x;
      const dz = c.z - w.officer.pos.z;
      const pitch = up ?? Math.atan2(c.y - 1.38, Math.hypot(dx, dz));
      ci.input({ yaw: Math.atan2(-dx, -dz), pitch, weapon: 2, ...input });
      ci.advance(seconds);
    },
    [input, seconds, up] as const,
  );
