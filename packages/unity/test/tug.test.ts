import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '@ci/sim';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { holds } from '../../client/src/render/holds';
import { frameAt } from '../../client/src/video/frames';
import type { TugHost } from '../bridge/tug';

const clean = () =>
  Object.assign(holds, { body: undefined, pull: undefined, grabbed: undefined, hauled: undefined });
afterAll(() => {
  vi.unstubAllGlobals();
  clean();
});
beforeEach(() => {
  vi.resetModules();
  clean();
});

/** The fight over the gun by the real rules, watched at `pictures` a second. What the C# is asked is all it is drawn from. */
async function watched(pictures: number, tap: boolean, swap = false) {
  const asked: string[] = [];
  const grip: TugHost = {
    TugClear() {},
    Yanked: (...a) => void asked.push(['yank', ...a].join(' ')),
    Tug(...a) {
      const to = a.pop() as Float32Array;
      asked.push(['tug', ...a].join(' '));
      to.fill(0);
      to[13] = a[1] ? 1 : 0;
    },
  };
  vi.stubGlobal('hosts', { grip });
  const { tug } = await import('../bridge/tug');
  const { holds: h } = await import('../../client/src/render/holds');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  let w: World = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  tug(() => w);
  let next = 0;
  let shown = 0;
  let fought = 0;
  for (let n = 0; n < 200; n++) {
    const { officer: o, driver: d } = w;
    o.weapon = 1;
    if (n < 25) {
      Object.assign(d.pos, { x: o.pos.x, y: 0, z: o.pos.z - 0.95 });
      Object.assign(d, { state: 'standing', yaw: 0, intent: 'fight', compliance: 5 });
    }
    if (n === 25)
      w.grab = { phase: 'tell', at: w.t, bar: 0.6, tool: 1, oi: 0, held: false, len: 0.6 } as never;
    step(w, {
      ...emptyInput(w),
      yaw: 0,
      pitch: 0,
      interact: tap && w.grab?.phase === 'struggle' && n % 4 < 2,
    });
    if (w.grab?.phase === 'struggle') fought++;
    // A copy put right by the server: another world, the same film.
    if (swap && n === 60) w = { ...w };
    const { frames } = w;
    if (frames.length < 2) continue;
    const [a, b] = [frames.at(-2)!.t, frames.at(-1)!.t];
    for (next = Math.max(next, a); next <= b + 1e-9; next += 1 / pictures)
      if (h.pull!(0, frameAt(frames, next)!)) shown++;
  }
  return { asked, w, shown, fought };
}

test.each([true, false])('the fight over the gun looks the same to everybody (won: %s)', async (tap) => {
  const one = await watched(30, tap);
  expect(one.fought).toBeGreaterThan(20);
  expect(one.shown).toBeGreaterThan(20);
  if (!tap) expect(one.asked.some((x) => x.startsWith('yank'))).toBe(true);
  // Over with it, nobody asks any more.
  expect(one.w.grab ?? null).toBeNull();
  expect(one.asked.at(-1)!.split(' ')[2]).toBe('0');
  for (const other of [await watched(60, tap), await watched(125, tap), await watched(60, tap, true)])
    expect(other.asked).toEqual(one.asked);
});
