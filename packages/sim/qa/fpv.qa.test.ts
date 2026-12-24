import { describe, expect, test } from 'vitest';
import { dist2d } from '@ci/shared';
import { emptyInput, sceneChoices, step, type PlayerInput, type World } from '../src/index';
import { fpvCall } from '../test/fpvCall';

/** The drone call from the first flight to every ending, the way a player goes through it. */
const flight = (w: World, nets: boolean): PlayerInput => {
  const f = w.fpv!;
  const idle = emptyInput(w);
  if (f.phase !== 'fly') return idle;
  const i = f.runners[0].net ? 1 : f.runners[1].net ? 0 : nets ? 0 : Math.floor(w.t / 5) % 2;
  const d = i ? w.extras[0]! : w.driver;
  const [dx, dz] = [d.pos.x - f.pos.x, d.pos.z - f.pos.z];
  const near = Math.hypot(dx, dz);
  return {
    ...idle,
    yaw: near < 1.6 ? f.yaw : Math.atan2(-dx, -dz),
    pitch: Math.atan2(d.pos.y + 1.75 - f.pos.y, Math.max(near, 2)),
    move: { x: 0, z: 1 },
    fire: nets && near < 9 && w.tick % 30 === 0,
  };
};
const land = (w: World, nets: boolean) => {
  while (w.fpv!.phase !== 'done' && w.t < 170) step(w, flight(w, nets));
};
/** Walks to Lorna and answers with `wants` when offered; cuffs whoever has turned round. */
const after = (w: World, wants: string[]) => {
  const till = w.t + 150;
  while (!w.mission.ended && w.t < till) {
    const input = emptyInput(w);
    const left = [w.driver, w.extras[0]!].filter((d) => d.state !== 'cuffed');
    const at = (left[0] ?? w.driver).pos;
    const o = w.officer.pos;
    const open = sceneChoices(w);

    const far = dist2d(at, o);
    input.yaw = Math.atan2(o.x - at.x, o.z - at.z);
    input.pitch = -0.1;
    if (far > (w.mission.flags.includes('turned') ? 1 : 1.9)) input.move = { x: 0, z: 1 };
    if (open.length)
      input.ask = (wants.map((x) => open.find((c) => c.choice.label === x)).find(Boolean) ?? open[0]!).id;
    else if (far < 1.6 && w.mission.flags.includes('turned')) input.interact = true;
    step(w, input);
  }
};

describe('the drone call, start to finish', () => {
  test.each([
    [1, false],
    [2, false],
    [3, true],
    [4, true],
    [5, true],
  ])('seed %i, nets %s: it ends with the two of them together, hands up', (seed, nets) => {
    const w = fpvCall(seed);
    land(w, nets);
    expect(w.fpv!.phase).toBe('done');
    expect([w.driver.state, w.extras[0]!.state]).toEqual(['hands_up', 'hands_up']);
    expect(dist2d(w.driver.pos, w.extras[0]!.pos)).toBeLessThan(2.2);
  });

  test.each([
    ['Pick it all up and go home', 'warned'],
    ["Run. I'll give you a head start", 'warned'],
    ['Turn around for me', 'cleared'],
  ])('"%s" ends the call', (want, reason) => {
    const w = fpvCall(2);
    land(w, false);
    after(w, [want]);
    expect(w.mission.ended).toBeTruthy();
    const end = w.events.find((e) => e.type === 'end');
    expect(end && 'reason' in end ? end.reason : '').toBe(reason);
  });

  test('saying nothing at all still gets to an end', () => {
    const w = fpvCall(6);
    land(w, false);
    const till = w.t + 200;
    while (!w.mission.ended && w.t < till) {
      const [o, d] = [w.officer.pos, w.driver.pos];
      step(w, {
        ...emptyInput(w),
        yaw: Math.atan2(o.x - d.x, o.z - d.z),
        move: { x: 0, z: dist2d(o, d) > 2 ? 1 : 0 },
      });
    }
    expect(w.mission.ended).toBeTruthy();
  });
});
