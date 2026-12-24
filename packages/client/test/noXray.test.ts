import { expect, test } from 'vitest';
import { buildAdaptivePlan } from '@ci/director';
import {
  commandTarget,
  computeReview,
  createWorld,
  emptyInput,
  eyeOf,
  lineOfSight,
  seesSuspect,
  someoneInView,
  step,
  toRecording,
  type World,
} from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { useTarget } from '../src/hud/outline';

/**
 * No x-ray (Eric, Dec 24): the glow outline, the words over the hint bar and the red circle in the video only
 * point at what can be seen. Before: a knife pulled behind a wall was circled at once.
 */
const at = (id: string): World => {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  return createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'fight', twists: 'none' });
};

/** Puts the suspect somewhere with a wall between him and the officer, close by, and looks straight at him. */
function behindWall(w: World): { hidden: { x: number; z: number }; open: { x: number; z: number } } {
  const o = w.officer;
  const spots: { x: number; z: number; d: number }[] = [];
  const b = w.level.bounds;
  for (let x = Math.max(b.minX, o.pos.x - 14); x < Math.min(b.maxX, o.pos.x + 14); x += 0.5)
    for (let z = Math.max(b.minZ, o.pos.z - 14); z < Math.min(b.maxZ, o.pos.z + 14); z += 0.5) {
      const d = Math.hypot(x - o.pos.x, z - o.pos.z);
      if (d > 2 && d < 8) spots.push({ x, z, d });
    }
  const rays = (p: { x: number; z: number }) =>
    [-0.5, 0, 0.5].flatMap((s) =>
      [0.3, 0.8, 1.3, 1.6].map((y) => lineOfSight(w, eyeOf(o), { x: p.x + s, y, z: p.z + s })),
    );
  const hidden = spots.find((p) => rays(p).every((r) => !r));
  const open = spots.find((p) => rays(p).every((r) => r));
  if (!hidden || !open) throw new Error('no such spots here');
  return { hidden, open };
}
function put(w: World, p: { x: number; z: number }): void {
  const o = w.officer;
  w.driver.pos = { x: p.x, y: 0, z: p.z };
  o.yaw = Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z));
  o.pitch = -0.1;
  // Facing the officer, so his own back is not in the way of his hand.
  w.driver.yaw = Math.atan2(o.pos.x - p.x, o.pos.z - p.z);
}

for (const id of ['domestic-3b', 'bar-fight'])
  test(`${id}: nothing points at a suspect behind a wall`, () => {
    const w = at(id);
    w.civilians.length = 0;
    w.driver.state = 'standing';
    const { hidden, open } = behindWall(w);
    put(w, hidden);
    expect(seesSuspect(w, w.driver)).toBe(false);
    expect(someoneInView(w)).toBe(false);
    expect(useTarget(w)?.kind).not.toBe('person');
    // Sitting in a car round the corner used to be outlined whatever stood between.
    w.driver.state = 'in_car';
    expect(someoneInView(w)).toBe(false);
    expect(useTarget(w)?.kind).not.toBe('person');
    w.driver.state = 'standing';
    put(w, open);
    expect(commandTarget(w).kind).toBe('driver');
    expect(seesSuspect(w, w.driver)).toBe(true);
    expect(useTarget(w)?.kind).toBe('person');
  });

test('a driver sitting in his car is still seen through its windows', () => {
  const w = at('traffic-stop');
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  expect(w.driver.state).toBe('in_car');
  const p = w.driver.pos;
  for (const [dx, dz] of [
    [2.2, 0.3],
    [-2.4, 0.3],
    [0.4, 5],
    [0.4, -5],
  ] as const) {
    w.officer.pos = { x: p.x + dx, y: 0, z: p.z + dz };
    expect(seesSuspect(w, w.driver), `from ${dx},${dz}`).toBe(true);
  }
});

const rings = (w: World, level = true) => {
  const rec = toRecording(w);
  const plan = buildAdaptivePlan(rec, computeReview(rec), '', level ? { level: w.level } : {});
  return {
    ring: plan.highlights.find((h) => /visible|identified/.test(h.label)),
    tick: plan.markers.find((m) => m.label === 'Reveals a knife'),
    stop: plan.freezes.find((f) => /^(KNIFE|HANDGUN|UNKNOWN OBJECT)$/.test(f.label)),
  };
};

/** Pulls a knife behind a wall for `hiddenS` seconds, then (or never) steps into the open with it. */
function pull(hiddenS: number, comesOut: boolean) {
  const w = at('domestic-3b');
  const { hidden, open } = behindWall(w);
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  const t0 = w.t;
  w.events.push({ t: w.t, type: 'reveal', item: 'knife' });
  let out = NaN;
  for (let i = 0; i < (hiddenS + 3) * 30; i++) {
    step(w, emptyInput(w));
    const shown = comesOut && w.t - t0 >= hiddenS;
    if (shown && Number.isNaN(out)) out = w.t;
    // The picture is what matters here, not what he would have done: the last frame is posed by hand.
    put(w, shown ? open : hidden);
    const f = w.frames.at(-1)!;
    Object.assign(f.driver, { pos: { ...w.driver.pos }, yaw: w.driver.yaw, knifeOut: true, ragdoll: null });
    Object.assign(f.officer, { yaw: w.officer.yaw, pitch: w.officer.pitch, pos: { ...w.officer.pos } });
  }
  return { w, t0, out };
}

test('the video circles a knife when it is on screen, not when it was pulled behind a wall', () => {
  const { w, t0, out } = pull(4, true);
  expect(rings(w, false).ring!.t).toBeCloseTo(t0, 1);
  const { ring, stop, tick } = rings(w);
  expect(ring!.t).toBeGreaterThanOrEqual(out - 0.05);
  expect(ring!.t).toBeLessThan(out + 0.5);
  expect(stop!.t).toBeGreaterThanOrEqual(out);
  // The tick on the play bar goes with it.
  expect(tick!.t).toBeCloseTo(ring!.t, 5);
});

test('a knife no camera ever saw is not circled', () => {
  const { w } = pull(4, false);
  expect(rings(w)).toEqual({ ring: undefined, stop: undefined, tick: undefined });
});
