import { readFileSync, writeFileSync } from 'node:fs';
import { drawnFrames, expect, openGame, test } from './fixtures';

/**
 * The town's frame budget, from fixed viewpoints on the patrol map (chest-cam height, the officer
 * standing there). Draw calls, triangles and lights that are on must stay inside what the town
 * rebuild allows over the baseline measured before it started (`town-baseline.json`):
 * draw calls at most 1.5x, at most 200k more triangles, at most 6 more lights. Shadow-map draw calls
 * (the sun's by day on Medium and up) are reported apart: a view plus its shadows may cost at most
 * 1.5x the busiest night view of the same preset.
 *
 *   TOWN_BASELINE=write   record a new baseline instead of checking against it (add --workers=1)
 *   TOWN_SHOTS=<dir>      also save a screenshot from each viewpoint
 *   TOWN_TIMES=night,dusk,day   the times of day to check (default night and day)
 */
const BASELINE = new URL('./town-baseline.json', import.meta.url);
type Info = { calls: number; triangles: number; shadowCalls?: number; lights: number; ms: number };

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

// Two tests, so that a slow machine has time for each and two machines can share them.
test.describe.configure({ mode: 'parallel' });
for (const quality of ['low', 'high'])
  test(`town viewpoints stay inside the frame budget: ${quality} graphics`, async ({ page }) => {
    test.setTimeout(25 * 60_000);
    const write = process.env.TOWN_BASELINE === 'write';
    const shots = process.env.TOWN_SHOTS;
    // The counts are the same at any size: a small picture is all software drawing can manage 52 times over.
    if (!shots) await page.setViewportSize({ width: 320, height: 180 });
    const base = write ? {} : (JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, Info>);
    const seen: Record<string, Info> = {};
    // Every time of day is held to the night baseline of the same view (the town before the rebuild).
    const times = write ? ['night'] : (process.env.TOWN_TIMES ?? 'night,day').split(',');
    await openGame(page);
    await page.evaluate((q) => {
      localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: q }));
    }, quality);
    await page.reload();
    await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
    await page.locator('#playBtn').waitFor();
    for (const time of times) {
      await page.evaluate((time) => {
        const ci = window.__ci;
        ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', time });
        const s = ci.shift()!;
        s.nextOnViewAt = 1e9;
        s.nextCallAt = 1e9;
        ci.advance(5);
      }, time);
      // Space puts the shift card away, so it is not in the pictures.
      await page.keyboard.press('Space');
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
        await drawnFrames(page, 1);
        if (shots) await page.screenshot({ path: `${shots}/${time}-${quality}-${name}.png` });
        seen[write ? `${quality}:${name}` : `${quality}:${time}:${name}`] = await page.evaluate(
          // Without cars or people: traffic and walkers are wherever the seed puts them (a walker
          // is about 20k triangles, and seven in view once failed this), and the budget is for the
          // town itself.
          ({ x, z, yaw }) =>
            window.__ci.renderInfo(3, { x, y: 1.38, z, yaw }, { cars: false, people: false }),
          { x, z, yaw },
        );
      }
    }
    if (write) {
      const old = JSON.parse(readFileSync(BASELINE, 'utf8')) as Record<string, Info>;
      writeFileSync(BASELINE, `${JSON.stringify({ ...old, ...seen }, null, 1)}\n`);
      return;
    }
    const over: string[] = [];
    // The busiest night view per preset: a view plus its sun shadows may not cost more than 1.5x that.
    const worst: Record<string, number> = {};
    for (const [k, v] of Object.entries(base)) {
      const q = k.split(':')[0]!;
      worst[q] = Math.max(worst[q] ?? 0, v.calls);
    }
    for (const [key, now] of Object.entries(seen)) {
      const was = base[key.replace(/:(day|dusk|night):/, ':')];
      if (!was) over.push(`${key}: not in the baseline`);
      else if (now.calls > Math.ceil(was.calls * 1.5))
        over.push(`${key}: ${now.calls} draw calls (was ${was.calls})`);
      else if (now.triangles > was.triangles + 200_000)
        over.push(`${key}: ${now.triangles} triangles (was ${was.triangles})`);
      else if (now.lights > was.lights + 6) over.push(`${key}: ${now.lights} lights (was ${was.lights})`);
      else if (now.calls + (now.shadowCalls ?? 0) > Math.ceil(worst[key.split(':')[0]!]! * 1.5))
        over.push(`${key}: ${now.calls} + ${now.shadowCalls} shadow draw calls`);
    }
    console.log(
      Object.entries(seen)
        .map(([k, v]) => `${k} ${v.calls} ${v.triangles} ${v.lights} shadows ${v.shadowCalls}`)
        .join('\n'),
    );
    expect(over).toEqual([]);
  });
