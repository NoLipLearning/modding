import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, dist2d } from '@ci/shared';
import { createWorld, emptyInput, issueCommand, step } from '../src/index';
import { EMS_ETA } from '../src/ems';
import { CATALOG } from './content';
import { pointAt } from '../src/points';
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

describe('E.M.S. with no road to the door', () => {
  // The motion watchdog (tools/motion): both stood still in the hall, three metres off, and were gone.
  for (const [id, exit] of [
    ['domestic-3b', 'hallExit'],
    ['case-union-party', 'hallExit'],
  ] as const)
    test(`${id}: the crew walks out of the door with him, and is not gone before that`, () => {
      const inc = CATALOG.incidents.find((x) => x.id === id)!;
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed: 3,
        driverMode: 'comply',
        twists: 'none',
      });
      for (let i = 0; i < 60; i++) step(w, emptyInput(w));
      Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
      issueCommand(w, 'ems');
      const door = pointAt(w, exit)!;
      const left: number[] = [];
      for (let i = 0; i < 6000 && left.filter((d) => d !== undefined).length < 2; i++) {
        step(w, emptyInput(w));
        w.ems?.medics.forEach((m, n) => {
          if (m.gone && left[n] === undefined) left[n] = dist2d(m.pos, door);
        });
      }
      expect(left).toHaveLength(2);
      for (const d of left) expect(d).toBeLessThan(1);
    });
});
