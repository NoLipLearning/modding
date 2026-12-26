import { wrapAngle } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, POSES, step } from '../src/index';
import { animate, goTo, newMedic } from '../src/emsCrew';
import { reel } from '../src/carHit';
import { CATALOG } from '../test/content';

/**
 * Found by the motion watchdog (tools/motion): getting in and out of the ambulance a medic jumped 1.3 m
 * and turned right round between two ticks, was shoved clear of the stretcher at 6.5 m/s, and the
 * patient sat up on the road was flat and facing the other way the moment they took hold.
 */
describe('a whole ambulance visit', () => {
  for (const [id, seed] of [
    ['traffic-stop', 3],
    ['park-streaker', 2],
    ['shoplifter', 4],
  ] as const)
    // prettier-ignore
    test(`${id}: nobody on the crew, and no patient, moves faster than a person can`, () => {
      const inc = CATALOG.incidents.find((x) => x.id === id)!;
      const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none', boom: 0 });
      for (let i = 0; i < 60; i++) step(w, emptyInput(w));
      const d = w.driver;
      if (d.state === 'in_car') d.pos = { ...w.officer.pos, z: w.officer.pos.z + 3 };
      Object.assign(d, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
      issueCommand(w, 'ems');
      const worst = { walk: 0, turn: 0, at: '' };
      let was: { x: number; z: number; yaw: number; up: number }[] = [];
      let lay: { yaw: number; pose: number[] } | null = null;
      for (let i = 0; i < 30 * 120 && w.ems?.phase !== 'gone'; i++) {
        step(w, emptyInput(w));
        const van = w.cars.find((c) => c.ambulance);
        const rolling = !!van && Math.abs(van.speed) > 0.01;
        const now = (w.ems?.medics ?? []).map((m) => ({ x: m.pos.x, z: m.pos.z, yaw: m.yaw, up: m.up ?? 0 }));
        now.forEach((m, n) => {
          const b = was[n];
          if (!b || rolling || w.ems!.medics[n]!.gone) return;
          const v = Math.hypot(m.x - b.x, m.z - b.z, m.up - b.up) * 30;
          const r = Math.abs(wrapAngle(m.yaw - b.yaw)) * 30;
          if (v > worst.walk) Object.assign(worst, { walk: v, at: `${n} ${w.ems!.phase} ${w.t.toFixed(2)}` });
          if (r > worst.turn) worst.turn = r;
        });
        was = now;
        // Limp, the body goes over to it by itself in the drawing; a pose has to get there.
        const lifting = !!w.ems?.lift && !!lay;
        if (lifting) expect(Math.abs(wrapAngle(d.yaw - lay!.yaw)) * 30).toBeLessThan(14);
        if (lifting) expect(Math.abs(d.pose[1]! - lay!.pose[1]!) * 30).toBeLessThan(10);
        lay = d.ragdoll ? null : { yaw: d.yaw, pose: d.pose.slice() };
      }
      expect(w.events.some((e) => e.type === 'emsArrived')).toBe(true);
      expect(worst.walk, worst.at).toBeLessThan(7);
      expect(worst.turn).toBeLessThan(19);
    });

  for (const who of [0, 1])
    test(`medic ${who} bumped while stepping out of the ambulance lands beside it, and the other one steps down`, () => {
      const inc = CATALOG.incidents.find((x) => x.id === 'traffic-stop')!;
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed: 3,
        driverMode: 'comply',
        twists: 'none',
      });
      for (let i = 0; i < 60; i++) step(w, emptyInput(w));
      const d = w.driver;
      d.pos = { ...w.officer.pos, z: w.officer.pos.z + 3 };
      Object.assign(d, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
      issueCommand(w, 'ems');
      const both = () => w.ems?.medics.filter((m) => m.hop && m.out).length === 2;
      for (let i = 0; i < 30 * 60 && !both(); i++) step(w, emptyInput(w));
      expect(both()).toBe(true);
      for (let i = 0; i < 4; i++) step(w, emptyInput(w));
      reel(w, `medic:${who}`, { x: 1, z: 0 }, 1);
      let most = 0;
      let was = w.ems!.medics.map((m) => ({ ...m.pos }));
      for (let i = 0; i < 30 * 4; i++) {
        step(w, emptyInput(w));
        w.ems!.medics.forEach((m, n) => {
          most = Math.max(most, Math.hypot(m.pos.x - was[n]!.x, m.pos.z - was[n]!.z));
          // (Their door opens first, then they step down.)
          if (i > 26) expect(m.up ?? 0, `medic ${n} in the air`).toBe(0);
        });
        was = w.ems!.medics.map((m) => ({ ...m.pos }));
      }
      expect(most).toBeLessThan(1.5);
    });

  test('a stretcher behind an open door gets out of the flat again', () => {
    const inc = CATALOG.incidents.find((x) => x.id === 'domestic-3b')!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply', twists: 'none' });
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    // Seen in a whole call: pushing on at a door leaf for ever, 45 cm in front of them.
    const m = newMedic({ x: 1.15, y: 0, z: 0.43 }, Math.PI / 2);
    for (const d of w.doors) Object.assign(d, { open: true, locked: false });
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    let there = false;
    for (let i = 0; i < 30 * 20 && !there; i++) {
      step(w, emptyInput(w));
      there = goTo(w, m, { x: -2.4, y: 0, z: -1.1 }, null, 40);
      animate(w, m, true);
    }
    expect(Math.hypot(m.pos.x + 2.4, m.pos.z + 1.1)).toBeLessThan(0.3);
  });
});
