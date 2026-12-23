import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

type Coop = {
  status: string;
  code: string;
  me: number;
  names: string[];
  host: boolean;
  players: string[];
};
type CoopCI = {
  coop(): Coop;
  viewTeammates(): ({ visible: boolean; x: number; z: number } | null)[];
  world(): { tick: number; officers: { pos: { x: number; z: number }; name?: string }[] };
  mode(): string;
  input(p: object): void;
};
const ci = (page: Page) => page.evaluate(() => (window.__ci as unknown as CoopCI).coop());
const officers = (page: Page) =>
  page.evaluate(() => (window.__ci as unknown as CoopCI).world().officers.map((o) => o.pos));

/** CI runs two pages on one slow runner: give the co-op round trips plenty of time. */
const poll = <T>(fn: () => Promise<T>) => expect.poll(fn, { timeout: 60_000 });

async function open(page: Page, query = ''): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

test('two players: host a room, join by link, play the same call and see each other', async ({ browser }) => {
  test.slow();
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));

  await open(a);
  await a.locator('#menu .home [data-go=coop]').click();
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await poll(async () => (await ci(a)).code).toMatch(/^[A-HJ-NP-Z]{4}$/);
  const code = (await ci(a)).code;
  await expect(a.locator('#lobbyCode')).toHaveText(code);

  // The invite link fills the code in for the second player.
  await open(b, `&room=${code}`);
  await expect(b.locator('#joinCode')).toHaveValue(code);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2);
  await expect(b.locator('#coopStart')).toBeHidden();
  await expect(b.locator('#lobbyNote')).toContainText('Waiting for the host');

  await a.click('#coopStart');
  await poll(() => a.evaluate(() => window.__ci.mode())).toBe('play');
  await poll(() => b.evaluate(() => window.__ci.mode())).toBe('play');
  expect((await ci(b)).me).toBe(1);
  expect((await ci(a)).names).toEqual(['Eric', 'Sam']);
  await expect(a.locator('#coopHud')).toContainText(`Room ${code}`);

  // Sam walks ahead; both pages see him go, and Eric's screen shows his body there.
  const start = (await officers(a))[1]!;
  // The guest's page steps its input loop on animation frames, so keep it in front while it moves.
  await b.bringToFront();
  await b.evaluate(() => window.__ci.input({ move: { x: 0, z: -1 } }));
  await poll(async () => {
    const p = (await officers(a))[1]!;
    return Math.hypot(p.x - start.x, p.z - start.z);
  }).toBeGreaterThan(2);
  await b.evaluate(() => window.__ci.input({}));
  // Once he stops, both copies of the call agree on where he is.
  await poll(async () => {
    const [pa, pb] = [(await officers(a))[1]!, (await officers(b))[1]!];
    return Math.hypot(pa.x - pb.x, pa.z - pb.z);
  }).toBeLessThan(0.01);
  const sam = (await officers(a))[1]!;
  await poll(async () => {
    const v = (await a.evaluate(() => (window.__ci as unknown as CoopCI).viewTeammates()))[1];
    return v && v.visible ? Math.hypot(v.x - sam.x, v.z - sam.z) : 99;
  }).toBeLessThan(0.3);
  await a.waitForTimeout(300);
  await a.screenshot({ path: 'test-results/coop-teammate.png' });
  // Eric's own body isn't drawn on his screen, and Sam has no body for himself either.
  expect((await a.evaluate(() => (window.__ci as unknown as CoopCI).viewTeammates()))[0]).toBeNull();
  expect((await b.evaluate(() => (window.__ci as unknown as CoopCI).viewTeammates()))[1]).toBeNull();

  // Sam fires his taser at nothing: Eric's screen shows the wires hanging from Sam's taser, and
  // left on the ground once he puts it away.
  type Wires = { taserLook(): { wires: { oi: number; held: boolean; a: number[] }[]; lying: number } };
  const wires = () => a.evaluate(() => (window.__ci as unknown as Wires).taserLook());
  await b.evaluate(() => window.__ci.input({ weapon: 2 }));
  await b.waitForTimeout(800);
  await b.evaluate(() => window.__ci.input({ weapon: 2, pitch: 0.4, fire: true }));
  await poll(async () => (await wires()).wires.length).toBe(1);
  await b.evaluate(() => window.__ci.input({ weapon: 2, pitch: 0.4 }));
  const hung = (await wires()).wires[0]!;
  expect(hung).toMatchObject({ oi: 1, held: true });
  const at = (await officers(a))[1]!;
  expect(Math.hypot(hung.a[0]! - at.x, hung.a[2]! - at.z)).toBeLessThan(1.5);
  await b.evaluate(() => window.__ci.input({ weapon: 0 }));
  await poll(async () => (await wires()).wires.length).toBe(0);
  expect((await wires()).lying).toBe(1);

  // Sam's hand shows the tool he holds on Eric's screen: nothing, then the spray can, then the
  // pistol, which swings up as he draws it and kicks as he fires. Eric hears the draw.
  type Mate = { tool: number; rise: number; kick: number; shown: boolean } | null;
  const sams = () => a.evaluate(() => (window.__ci as unknown as { mateTools(): Mate[] }).mateTools()[1]!);
  await poll(async () => (await sams()).shown).toBe(false);
  await b.evaluate(() => window.__ci.input({ weapon: 3 }));
  await poll(async () => (await sams()).tool).toBe(3);
  expect((await sams()).shown).toBe(true);
  await b.evaluate(() => window.__ci.input({ weapon: 1 }));
  await poll(async () => (await sams()).tool).toBe(1);
  await poll(async () => (await sams()).rise).toBe(1);
  expect(await a.evaluate(() => window.__ci.audio())).toContain('tool:draw');
  // The kick is over in a few frames, so Eric's page watches every frame while Sam fires.
  const kicked = a.evaluate(
    () =>
      new Promise<number>((done) => {
        const t0 = performance.now();
        const look = () => {
          const k = (window.__ci as unknown as { mateTools(): Mate[] }).mateTools()[1]!.kick;
          if (k > 0 || performance.now() - t0 > 30_000) done(k);
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
  await b.evaluate(() => window.__ci.input({ weapon: 1, pitch: 0.4, fire: true }));
  expect(await kicked).toBeGreaterThan(0);
  await b.evaluate(() => window.__ci.input({}));

  // Both players hear the same conversation: every line starts at the same call second on both
  // screens (the sim times the lines; the sound side only plays them).
  type Lines = { lines(): { t: number; text: string }[] };
  const heard = (p: Page) => p.evaluate(() => (window.__ci as unknown as Lines).lines());
  await a.bringToFront();
  await a.evaluate(() => window.__ci.input({ command: 'hands' }));
  await poll(async () => (await heard(a)).some((l) => /hands/i.test(l.text))).toBe(true);
  await a.evaluate(() => window.__ci.input({}));
  await b.bringToFront();
  await poll(async () => (await heard(b)).some((l) => /hands/i.test(l.text))).toBe(true);
  const [allA, allB] = [await heard(a), await heard(b)];
  // A page that came to the call late does not replay what was said before: compare from there on.
  const from = Math.max(allA[0]!.t, allB[0]!.t) - 0.05;
  const [la, lb] = [allA, allB].map((l) => l.filter((x) => x.t >= from)) as [typeof allA, typeof allB];
  const n = Math.min(la.length, lb.length);
  expect(n).toBeGreaterThan(1);
  for (let i = 0; i < n; i++) {
    expect(lb[i]!.text).toBe(la[i]!.text);
    expect(Math.abs(lb[i]!.t - la[i]!.t)).toBeLessThan(0.1);
  }

  // The pause screen shows how the connection is doing, with the server's own numbers.
  await a.bringToFront();
  await a.keyboard.press('Escape');
  await expect(a.locator('#pauseLag')).toBeVisible();
  await expect(a.locator('#pauseLagBox')).toContainText(/Ping\s*\d+ ms/, { timeout: 20_000 });
  await expect(a.locator('#pauseLagBox')).toContainText(/Server\s*[\d.]+ ms a tick/, { timeout: 20_000 });
  await a.screenshot({ path: 'test-results/coop-lag.png' });
  await a.locator('#copyLagBtn').click();
  await expect(a.locator('#copyLagBtn')).toHaveText(/Copied|Copy failed/);
  await a.keyboard.press('Escape');

  // Leaving drops the connection; the other player sees the room shrink.
  await b.close();
  await poll(async () => (await ci(a)).players.length).toBe(1);
  expect(errors).toEqual([]);
});
