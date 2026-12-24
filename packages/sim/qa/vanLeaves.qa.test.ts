import { expect, test } from 'vitest';
import { createWorld, emptyInput, eyeOf, issueCommand, lineOfSight, POSES, step } from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Found by the motion watchdog: an ambulance that drove off was taken off the road 33 to 39 m away, in
 * plain sight. It goes on while there is road, and at the end of it waits until nobody looks.
 */
for (const id of ['report-an-officer', 'case-pump-three', 'traffic-stop'])
  test(`${id}: the ambulance does not vanish while somebody is looking at it`, () => {
    const inc = CATALOG.incidents.find((x) => x.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply', twists: 'none' });
    for (let i = 0; i < 60; i++) step(w, emptyInput(w));
    const d = w.driver;
    if (d.state === 'in_car') d.pos = { ...w.officer.pos, z: w.officer.pos.z + 3 };
    Object.assign(d, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
    issueCommand(w, 'ems');
    const o = w.officer;
    let was: { x: number; z: number } | null = null;
    let since = 0;
    for (let i = 0; i < 30 * 130; i++) {
      const v = w.cars.find((c) => c.ambulance);
      if (!v && was) break;
      was = v ? { x: v.pos.x, z: v.pos.z } : null;
      if (w.ems?.phase === 'leaving') {
        since ||= w.t;
        // Watching it go for 20 s, then turning round.
        o.yaw = Math.atan2(o.pos.x - v!.pos.x, o.pos.z - v!.pos.z) + (w.t - since > 20 ? Math.PI : 0);
      }
      step(w, emptyInput(w));
    }
    expect(was).not.toBeNull();
    const far = Math.hypot(was!.x - o.pos.x, was!.z - o.pos.z);
    const watched = w.t - since < 20 && far < 80 && lineOfSight(w, eyeOf(o), { x: was!.x, y: 2, z: was!.z });
    expect(watched, `gone ${far.toFixed(1)} m away after ${(w.t - since).toFixed(1)} s`).toBe(false);
    expect(w.t - since).toBeLessThan(22);
  });
