import { readFileSync, writeFileSync } from 'node:fs';
import { expect, openGame, test } from './fixtures';

/**
 * The town's frame budget, from fixed viewpoints on the patrol map (chest-cam height, the officer
 * standing there). Draw calls, triangles and lights that are on must stay inside what the town
 * rebuild allows over the baseline measured before it started (`town-baseline.json`):
 * draw calls at most 1.5x, at most 200k more triangles, at most 6 more lights.
 *
 *   TOWN_BASELINE=write   record a new baseline instead of checking against it
 *   TOWN_SHOTS=<dir>      also save a screenshot from each viewpoint
 */
const BASELINE = new URL('./town-baseline.json', import.meta.url);
type Info = { calls: number; triangles: number; lights: number; ms: number };

/** name, x, z, yaw (0 looks south, toward -z; PI north; -PI/2 east; PI/2 west). */
export const TOWN_VIEWS: [string, number, number, number][] = [
  ['1-shift-start-north', 6.8, -93, Math.PI],
  ['2-fifth-east', 0, -80, -Math.PI / 2],
  ['3-main-north', 0, -45, Math.PI],
  ['4-centre-north', 0, 0, Math.PI],
  ['4-centre-east', 0, 0, -Math.PI / 2],
  ['4-centre-south', 0, 0, 0],
  ['4-centre-west', 0, 0, Math.PI / 2],
  ['5-motel-southeast', 60, -50, -Math.PI / 4],
  ['6-harbor-east', 84, 0, -Math.PI / 2],
  ['7-birch-northwest', -56, 10, (Math.PI * 3) / 4],
  ['8-cedar-west', 0, 60, Math.PI / 2],
  ['8-cedar-east', 0, 60, -Math.PI / 2],
  ['9-pier-west', 99, 0, Math.PI / 2],
];

test('town viewpoints stay inside the frame budget', async ({ page }) => {
  test.slow();
  const write = process.env.TOWN_BASELINE === 'write';
  const shots = process.env.TOWN_SHOTS;
  const base = write ? {} : (JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, Info>);
  const seen: Record<string, Info> = {};
  for (const quality of ['low', 'high']) {
    await openGame(page);
    await page.evaluate((q) => {
      localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: q }));
    }, quality);
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
    await page.locator('#playBtn').waitFor();
    await page.evaluate(() => {
      const ci = window.__ci;
      ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
      const s = ci.shift()!;
      s.nextOnViewAt = 1e9;
      s.nextCallAt = 1e9;
      ci.advance(5);
    });
    await page.keyboard.press('Tab');
    for (const [name, x, z, yaw] of TOWN_VIEWS) {
      await page.evaluate(
        ({ x, z, yaw }) => {
          const ci = window.__ci;
          const o = ci.shift()!.patrol.officer;
          o.pos.x = x;
          o.pos.z = z;
          ci.input({ yaw, pitch: 0 });
          ci.advance(0.1);
        },
        { x, z, yaw },
      );
      await page.waitForTimeout(400);
      if (shots) await page.screenshot({ path: `${shots}/${quality}-${name}.png` });
      seen[`${quality}:${name}`] = await page.evaluate(
        ({ x, z, yaw }) => window.__ci.renderInfo(3, { x, y: 1.38, z, yaw }),
        { x, z, yaw },
      );
    }
  }
  if (write) {
    writeFileSync(BASELINE, `${JSON.stringify(seen, null, 1)}\n`);
    return;
  }
  const over: string[] = [];
  for (const [key, now] of Object.entries(seen)) {
    const was = base[key];
    if (!was) over.push(`${key}: not in the baseline`);
    else if (now.calls > Math.ceil(was.calls * 1.5))
      over.push(`${key}: ${now.calls} draw calls (was ${was.calls})`);
    else if (now.triangles > was.triangles + 200_000)
      over.push(`${key}: ${now.triangles} triangles (was ${was.triangles})`);
    else if (now.lights > was.lights + 6) over.push(`${key}: ${now.lights} lights (was ${was.lights})`);
  }
  console.log(
    Object.entries(seen)
      .map(([k, v]) => `${k} ${v.calls} ${v.triangles} ${v.lights}`)
      .join('\n'),
  );
  expect(over).toEqual([]);
});
