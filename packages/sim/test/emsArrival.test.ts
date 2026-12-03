import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, dist2d } from '@ci/shared';
import { createWorld, emptyInput, issueCommand, step } from '../src/index';
import { EMS_ETA } from '../src/ems';
import { patientPos, pickPatient } from '../src/emsPatient';

/** Playtest round 2: the medics parked far off (or walked in from the far door) and took ages. */

const json = (dir: string, id: string) =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));

describe('E.M.S. arrives close and quick', () => {
  for (const id of [
    'shoplifter',
    'traffic-stop',
    'bar-fight',
    'gas-station-armed',
    'domestic-3b',
    'slumped-driver',
  ])
    test(`${id}: the crew is on scene within ${EMS_ETA + 3} s and close to the patient`, () => {
      const ij = json('incidents', id);
      const w = createWorld(loadLevel(json('levels', ij.level)), IncidentSchema.parse(ij), {
        seed: 3,
        driverMode: 'comply',
        twists: 'none',
      });
      for (let i = 0; i < 60; i++) step(w, emptyInput(w));
      Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
      const t0 = w.t;
      issueCommand(w, 'ems');
      for (let i = 0; i < 4000 && !w.events.some((e) => e.type === 'emsArrived'); i++) step(w, emptyInput(w));
      expect(w.t - t0).toBeLessThan(EMS_ETA + 3);
      const p = patientPos(w, pickPatient(w));
      const nearest = Math.min(...w.ems!.medics.map((m) => dist2d(m.pos, p)));
      expect(nearest).toBeLessThan(13);
    });
});
