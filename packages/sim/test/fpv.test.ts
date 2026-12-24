import { describe, expect, it } from 'vitest';
import { levelGeometry } from '@ci/shared';
import { emptyInput, stateHash, step, type PlayerInput, type World } from '../src/index';
import { TOUR_S, tourDrone, tourRunner } from '../src/fpvTour';
import { cabins } from '../src/fpv';
import { fpvCall, landed } from './fpvCall';

/** Turns the drone at runner `i` and pushes the stick, the way a player does who wants to buzz them. */
const chaser = (w: World, i: 0 | 1, sprint = false): PlayerInput => {
  const f = w.fpv!;
  const d = i ? w.extras[0]! : w.driver;
  const [dx, dy, dz] = [d.pos.x - f.pos.x, d.pos.y + 1.7 - f.pos.y, d.pos.z - f.pos.z];
  const near = Math.hypot(dx, dz);
  const yaw = near < 1.6 ? f.yaw : Math.atan2(-dx, -dz);
  return { ...emptyInput(w), yaw, pitch: Math.atan2(dy, Math.max(near, 2)), move: { x: 0, z: 1 }, sprint };
};
const tour = (w: World) => {
  while (w.fpv!.phase === 'tour') step(w, emptyInput(w));
};

describe('the drone call', () => {
  it('has a first flight that goes through nothing, with both of them always walkable', () => {
    const { level } = fpvCall(1);
    const { colliders, solids } = levelGeometry(level);
    for (let t = 0; t <= TOUR_S; t += 1 / 30) {
      const p = tourDrone(t);
      expect(p.y, `low at ${t}`).toBeGreaterThan(0.6);
      for (const c of [...colliders, ...cabins(level)]) {
        const out = Math.hypot(
          Math.max(0, Math.abs(p.x - c.center.x) - c.half.x),
          Math.max(0, Math.abs(p.y - c.center.y) - c.half.y),
          Math.max(0, Math.abs(p.z - c.center.z) - c.half.z),
        );
        expect(out, `drone in a ${c.tag} at ${t.toFixed(1)}`).toBeGreaterThan(0.2);
      }
      for (const i of [0, 1] as const) {
        const r = tourRunner(i, t);
        expect(r.speed, `runner ${i} at ${t.toFixed(1)}`).toBeLessThan(4.6);
        for (const s of solids) {
          const out = Math.hypot(
            Math.max(0, s.minX - r.x, r.x - s.maxX),
            Math.max(0, s.minZ - r.z, r.z - s.maxZ),
          );
          expect(out, `runner ${i} in something at ${t.toFixed(1)}`).toBeGreaterThan(0.3);
        }
      }
    }
  });

  it('goes over a parked car or into its side, never in through the glass', () => {
    const w = fpvCall(2);
    tour(w);
    for (const c of cabins(w.level))
      for (const [side, y] of [
        [-1, 1.5],
        [1, 1.6],
      ] as const) {
        const f = w.fpv!;
        f.spareAt = 0;
        f.battery = 1;
        f.pos = { x: c.center.x + side * 1.6, y, z: c.center.z };
        f.vel = { x: 0, y: 0, z: 0 };
        for (let k = 0; k < 40; k++) {
          step(w, { ...emptyInput(w), yaw: (side * Math.PI) / 2, move: { x: 0, z: 1 } });
          const [dx, dz] = [Math.abs(f.pos.x - c.center.x), Math.abs(f.pos.z - c.center.z)];
          expect(dx < c.half.x - 0.05 && dz < c.half.z - 0.05 && f.pos.y < 1.7, 'inside a car').toBe(false);
        }
      }
  });

  it('flies itself first, hands over, and buzzing them empties the bags', () => {
    const w = fpvCall(3);
    tour(w);
    expect(w.t).toBeGreaterThan(TOUR_S - 0.2);
    expect(w.fpv!.phase).toBe('fly');
    for (let k = 0; k < 30 * 130 && w.fpv!.phase === 'fly'; k++)
      step(w, chaser(w, (Math.floor(w.t / 6) % 2) as 0 | 1));
    const swipes = w.events.filter((e) => e.type === 'fpvSwipe');
    expect(swipes.length).toBeGreaterThan(5);
    // Nobody remarks on their mood from the air.
    expect(w.events.some((e) => e.type === 'speak' && (e.tag || /calming down/.test(e.text)))).toBe(false);
    expect(w.litter!.length).toBeGreaterThan(5);
    for (let k = 0; k < 30 * 12 && w.fpv!.phase !== 'done'; k++) step(w, emptyInput(w));
    expect(w.fpv!.phase).toBe('done');
    expect([w.driver.state, w.extras[0]!.state]).toEqual(['hands_up', 'hands_up']);
    expect(w.driver.hp).toBe(100);
  });

  it('lets an impatient player take over early, but not at once', () => {
    const w = fpvCall(4);
    for (let k = 0; k < 60; k++) step(w, { ...emptyInput(w), interact: true });
    expect(w.fpv!.phase).toBe('tour');
    for (let k = 0; k < 75; k++) step(w, { ...emptyInput(w), interact: true });
    expect(w.fpv!.phase).toBe('fly');
  });

  it('hovers when nothing is pressed, and ends by itself when the battery is flat', () => {
    const w = fpvCall(5);
    tour(w);
    const y = w.fpv!.pos.y;
    for (let k = 0; k < 90; k++) step(w, emptyInput(w));
    expect(Math.abs(w.fpv!.pos.y - y)).toBeLessThan(0.8);
    for (let k = 0; k < 30 * 125 && w.fpv!.phase !== 'done'; k++) step(w, emptyInput(w));
    expect(w.fpv!.phase).toBe('done');
    expect(w.mission.flags).toContain('batteryDead');
  });

  it('breaks on a wall, and a spare goes up', () => {
    const w = fpvCall(6);
    tour(w);
    for (let k = 0; k < 30 * 8 && !w.fpv!.lost; k++)
      step(w, { ...emptyInput(w), yaw: Math.PI / 2, move: { x: 0, z: 1 }, sprint: true, pitch: 0.05 });
    expect(w.fpv!.lost).toBe(1);
    for (let k = 0; k < 60; k++) step(w, emptyInput(w));
    expect(w.fpv!.spareAt).toBe(0);
    expect(w.fpv!.pos.y).toBeGreaterThan(3);
  });

  it('never touches anybody, however it is flown', () => {
    const w = fpvCall(7);
    tour(w);
    for (let k = 0; k < 30 * 60 && w.fpv!.phase === 'fly'; k++) {
      step(w, chaser(w, 0, true));
      if (w.fpv!.spareAt || w.driver.ragdoll) continue;
      const [f, d] = [w.fpv!.pos, w.driver.pos];
      const dy = Math.max(0, f.y - (d.y + 1.5));
      expect(Math.hypot(f.x - d.x, dy, f.z - d.z)).toBeGreaterThan(0.55);
    }
  });

  it('plays the same for the same seed and the same keys', () => {
    const play = () => {
      const w = fpvCall(8);
      tour(w);
      for (let k = 0; k < 900 && w.fpv!.phase === 'fly'; k++) step(w, chaser(w, 1));
      return stateHash(w);
    };
    expect(play()).toBe(play());
  });

  it.each([0.5, -0.5, 0.02])('nobody stands in front of the camera while you talk to the other (%f)', (x) => {
    const w = fpvCall(3);
    landed(w);
    const [lorna, keith] = [w.driver, w.extras[0]!];
    const at = { ...lorna.pos };
    // He is in the way, half a metre off.
    Object.assign(w.officer.pos, { x: at.x, z: at.z + 2.4 });
    Object.assign(keith.pos, { x: at.x + x, z: at.z + 1.9 });
    const look = { ...emptyInput(w), yaw: 0, pitch: 0 };
    for (let k = 0; k < 60; k++) step(w, look);
    expect(Math.hypot(keith.pos.x - w.officer.pos.x, keith.pos.z - w.officer.pos.z)).toBeGreaterThan(1.6);
    expect(Math.hypot(keith.pos.x - lorna.pos.x, keith.pos.z - lorna.pos.z)).toBeGreaterThan(0.7);
    expect(Math.hypot(lorna.pos.x - at.x, lorna.pos.z - at.z)).toBeLessThan(0.05);
  });
});
