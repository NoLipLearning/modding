import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '@ci/sim';
import { afterAll, beforeEach, expect, test, vi } from 'vitest';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { moves } from '../../client/src/render/moves';
import { frameAt } from '../../client/src/video/frames';
import type { BalanceHost } from '../bridge/balance';

afterAll(() => {
  vi.unstubAllGlobals();
  moves.body = undefined;
});
beforeEach(() => vi.resetModules());

const GAIT = { moving: false, phase: 0, speed: 0, run: 0, vx: 0, vz: 0 };

/**
 * Two seconds with a shove or a punch in them, by the real rules, watched at `pictures` a second (or with gaps). What the C# is
 * asked for (the body's number left out) is all that he is drawn from.
 */
async function watched(what: 'shove' | 'fire', pictures: number | 'stutter', swap = false) {
  const asked: string[] = [];
  const balance: BalanceHost = {
    Clear() {},
    Forget: () => void asked.push('forget'),
    Hit: (_, t, k, dx, dz, up, side) => void asked.push(['hit', t, k, dx, dz, up, side].join(' ')),
    Startle: (_, ...a) => void asked.push(['startle', ...a].join(' ')),
    Step: (_, t, from) => void asked.push(['step', t, ...from].join(' ')),
  };
  vi.stubGlobal('hosts', { balance });
  const { weigh } = await import('../bridge/balance');
  const incident = { ...IncidentSchema.parse(incidentJson), scenes: undefined };
  let w: World = createWorld(loadLevel(levelJson), incident, { seed: 2, driverMode: 'comply' });
  weigh(() => w);
  const him = (await import('../../client/src/render/moves')).moves.body!();
  let next = 0;
  for (let n = 0; n < 75; n++) {
    const { officer: o, driver: d } = w;
    if (n < 25) {
      Object.assign(d.pos, { x: o.pos.x, y: 0, z: o.pos.z - 1.05 });
      Object.assign(d, { state: 'standing', yaw: 0, t: 0, compliance: 60 });
    }
    o.weapon = 0;
    step(w, { ...emptyInput(w), yaw: 0, pitch: 0, [what]: n >= 30 && n < 33 });
    // A copy put right by the server: another world, the same film.
    if (swap && n === 34) w = { ...w };
    const { frames } = w;
    if (frames.length < 2) continue;
    const [a, b] = [frames.at(-2)!.t, frames.at(-1)!.t];
    const gap = pictures === 'stutter' ? [0.21, 0.02, 0.09, 0.3, 0.01][n % 5]! : 1 / pictures;
    for (next = Math.max(next, a); next <= b + 1e-9; next += gap) {
      const f = frameAt(frames, next)!.driver;
      const at = { t: next, who: 'suspect:0', x: f.pos.x, z: f.pos.z, yaw: f.yaw, lookAt: null };
      him.step(at, f.pose, GAIT as never);
    }
  }
  return { asked, w };
}

test.each(['shove', 'fire'] as const)('a %s looks the same at every picture speed', async (what) => {
  const one = await watched(what, 30);
  expect(one.w.events.some((e) => (e.type === 'shove' || (e.type === 'punch' && e.phase === 'land')) && e.hit)).toBe(true); // prettier-ignore
  expect(one.asked.filter((x) => x.startsWith('hit'))).toHaveLength(1);
  // From the blow until he sleeps again; a copy that stutters stops watching at another moment.
  const from = (all: string[]) => {
    const i = all.findIndex((x) => x.startsWith('hit'));
    return all.slice(i, i + 25);
  };
  for (const other of [
    await watched(what, 60),
    await watched(what, 125),
    await watched(what, 'stutter'),
    await watched(what, 60, true),
  ])
    // prettier-ignore
    expect(from(other.asked)).toEqual(from(one.asked));
});
