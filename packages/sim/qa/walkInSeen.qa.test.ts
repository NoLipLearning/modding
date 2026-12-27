import { dist2d } from '@ci/shared';
import { expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, POSES, step } from '../src/index';
import { inSight } from '../src/backup';
import { CATALOG } from '../test/content';

/** In the data center the medics came out of thin air five metres in front of the officer. */
test.each(['data-center', 'noise-complaint', 'motel-noise', 'welfare-check'])(
  '%s: medics who walk in do not appear in front of the officer',
  (id) => {
    const inc = CATALOG.incidents.find((x) => x.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', twists: 'none', boom: 0 }); // prettier-ignore
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    // Beside the patient, where an officer who called them stands.
    const d = w.driver;
    Object.assign(d, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
    Object.assign(w.officer.pos, { x: d.pos.x + 1, z: d.pos.z });
    issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 60 && !w.ems?.medics.length; i++) step(w, emptyInput(w));
    const m = w.ems!.medics[1]!;
    if (m.seat) return;
    expect(inSight(w, m.pos, 10), `seen from ${dist2d(m.pos, w.officer.pos).toFixed(1)} m`).toBe(false);
  },
);
