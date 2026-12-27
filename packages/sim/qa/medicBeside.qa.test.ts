// Medics kneel beside the person on the ground, never on them, and put their bag where nobody lies (Eric's report 587).
import { expect, it } from 'vitest';
import { createWorld, emptyInput, forwardKinematics, issueCommand, step, type World } from '../src/index';
import { CATALOG } from '../test/content';

type P = { x: number; z: number };
const hood = CATALOG.levels.neighborhood!;
const inc = CATALOG.incidents.find((i) => i.id === 'welfare-check')!;
const sites = hood.sites!.filter((s) => s.kinds?.includes(inc.site!.kind));

/** From a spot to the nearest part of somebody lying down (m), seen from above. */
function toBody(w: World, p: P, arms: boolean): number {
  const d = w.driver;
  const s = forwardKinematics(d.pose, d.pos, d.yaw);
  const lines: [P, P][] = [
    [s.neck.p, s.hips.p],
    [s.hipL.p, s.footL.p],
    [s.hipR.p, s.footR.p],
  ];
  // The head sticks out past the neck.
  const [nx, nz] = [s.neck.p.x - s.hips.p.x, s.neck.p.z - s.hips.p.z];
  const n = Math.hypot(nx, nz) || 1;
  lines.push([s.neck.p, { x: s.neck.p.x + (nx / n) * 0.3, z: s.neck.p.z + (nz / n) * 0.3 }]);
  if (arms) lines.push([s.shoulderL.p, s.elbowL.p], [s.elbowL.p, s.handL.p], [s.shoulderR.p, s.elbowR.p], [s.elbowR.p, s.handR.p]); // prettier-ignore
  return Math.min(
    ...lines.map(([a, b]) => {
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(p.x - a.x - dx * k, p.z - a.z - dz * k);
    }),
  );
}

/** Where the officer stands when the crew comes in: a step off on every side. */
it.each([0, 1, 2, 3])('beside him in every flat, whichever side the officer is on (%i)', (side) => {
  expect(sites.length).toBeGreaterThan(2);
  const wrong: string[] = [];
  for (const site of sites) {
    const w = createWorld(hood, inc, { seed: 3, driverMode: 'comply', twists: 'none', site: site.id });
    const d = w.driver;
    const a = d.yaw + (side * Math.PI) / 2;
    const at = { x: d.pos.x + Math.sin(a) * 1.1, y: 0, z: d.pos.z + Math.cos(a) * 1.1 };
    let [kneels, bag, over, face, treated] = [9, 9, 0, 9, false];
    for (let i = 0; i < 30 * 75 && !w.ems?.held; i++) {
      w.officer.pos = { ...at };
      for (const door of w.doors) Object.assign(door, { locked: false, open: 1 });
      if (i === 20) issueCommand(w, 'ems');
      step(w, emptyInput(w));
      const e = w.ems;
      if (!e) continue;
      if (e.phase === 'treat') treated = true;
      if (e.kit) bag = Math.min(bag, toBody(w, e.kit, true));
      for (const m of e.medics) {
        const gap = toBody(w, m.pos, false);
        if (m.act === 'walk' && gap < 0.2) over += 1 / 30;
        if (['check', 'press', 'wrap', 'mask', 'legs', 'comfort'].includes(m.act)) {
          kneels = Math.min(kneels, gap);
          face = Math.min(face, Math.hypot(m.pos.x - at.x, m.pos.z - at.z));
        }
      }
    }
    const say = `${site.id}: `;
    if (!treated) wrong.push(say + 'never treated');
    if (kneels < 0.42) wrong.push(`${say}a medic kneels ${kneels.toFixed(2)} m from the middle of him`);
    if (bag < 0.28) wrong.push(`${say}the bag is ${bag.toFixed(2)} m from him`);
    // (A step over his legs is all right where the officer fills the only gap.)
    if (over > 1) wrong.push(`${say}walks over him for ${over.toFixed(1)} s`);
    if (face < 0.55) wrong.push(`${say}a medic kneels ${face.toFixed(2)} m from the officer`);
  }
  expect(wrong).toEqual([]);
});

it('nobody asks the old man where he is: the talk only starts at his side', () => {
  const floor = inc.scenes!.find((s) => s.id === 'floor')!;
  expect(floor.within).toBeLessThan(4);
  const said = JSON.stringify(floor.nodes);
  expect(said).not.toMatch(/where are you\?|police\. anybody home|i'm coming to you|"in here/i);
});
