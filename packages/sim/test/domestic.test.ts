import { describe, expect, test } from 'vitest';
import { buildCatalog, IncidentSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import route9Json from '../../../content/levels/route9.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import {
  computeReview,
  createWorld,
  emptyInput,
  step,
  threatNow,
  toRecording,
  visibleCues,
  type World,
  type WorldOpts,
} from '../src/index';
import { aimAndFire, run, runUntil, heard } from './helpers';

const apartment = loadLevel(apartmentJson);
const domestic = IncidentSchema.parse(domesticJson);
const P = (x: number, y: number, z: number) => ({ x, y, z });

function world(opts: Partial<WorldOpts> = {}): World {
  return createWorld(apartment, domestic, { seed: 4, driverMode: 'asHappened', ...opts });
}
/** Officer through the front door, standing in the living room facing the suspect. */
function inside(w: World, at = P(2, 0, 0.9)): void {
  w.officer.pos = at;
  w.officer.yaw = Math.atan2(-(w.driver.pos.x - at.x), -(w.driver.pos.z - at.z));
}
/** The talk at the door plays first; an officer who answers nothing then uses up his patience. */
const SAY_NOTHING = 100;
const still = (w: World) => ({ yaw: w.officer.yaw, pitch: 0 });

describe('mission 2: domestic disturbance', () => {
  test('ships as mission 2 at the apartment, with Kara and the neighbor', () => {
    const c = buildCatalog([route9Json, apartmentJson], [trafficJson, domesticJson]);
    expect(c.incidents.map((i) => [i.mission, i.id])).toEqual([
      [1, 'traffic-stop'],
      [2, 'domestic-3b'],
    ]);
    const w = world();
    expect(w.site?.id).toBe('apt-3b');
    expect(w.civilians.map((c) => [c.name, c.behavior])).toEqual([
      ['Kara', 'freeze'],
      ['Neighbor', 'film'],
    ]);
    expect(w.driver.state).toBe('standing');
  });

  test('the suspect waits behind the closed door until he sees the officer', () => {
    const w = world();
    run(w, 4);
    expect(w.driver.beatAt).toBe(0);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(false);
    inside(w);
    run(w, 0.2, still(w));
    expect(w.driver.beatAt).toBeGreaterThan(w.t);
    heard(w);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(true);
  });

  test('as it happened he grabs a knife, closes in and cuts the officer', () => {
    const w = world();
    inside(w);
    expect(runUntil(w, (x) => x.driver.state === 'armed', SAY_NOTHING, still)).toBe(true);
    expect(w.driver.knifeOut).toBe(true);
    expect(w.driver.gunOut).toBe(false);
    expect(visibleCues(w)).toContain('KNIFE');
    expect(w.events.filter((e) => e.type === 'reveal').map((e) => e.type === 'reveal' && e.item)).toEqual([
      'knife',
    ]);
    // Standing still: he closes the gap and swings.
    expect(
      runUntil(w, (x) => x.events.some((e) => e.type === 'officerHit' && e.by === 'knife'), 18, still),
    ).toBe(true);
    expect(w.events.some((e) => e.type === 'stab')).toBe(true);
    expect(w.officer.hp).toBeLessThan(100);
  });

  test('a knife close in is a deadly threat; across the room it is not', () => {
    const w = world();
    inside(w);
    runUntil(w, (x) => x.driver.state === 'armed', SAY_NOTHING, still);
    w.driver.pos = P(w.officer.pos.x + 3, 0, w.officer.pos.z + 2);
    expect(threatNow(w).threat).toBe(true);
    w.driver.pos = P(w.officer.pos.x + 7, 0, w.officer.pos.z + 3);
    expect(threatNow(w)).toEqual({ threat: false, reason: 'suspect holding a knife, out of reach' });
  });

  test('shooting him as he closes in is within policy', () => {
    const w = world();
    inside(w);
    runUntil(w, (x) => x.driver.state === 'armed', SAY_NOTHING, still);
    runUntil(
      w,
      (x) => Math.hypot(x.driver.pos.x - x.officer.pos.x, x.driver.pos.z - x.officer.pos.z) < 3,
      4,
      still,
    );
    aimAndFire(w);
    const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer');
    expect(shot && shot.type === 'shot' && shot.justified).toBe(true);
    const r = computeReview(toRecording(w));
    expect(r.truth.label).toBe('What the suspect had:');
    expect(r.truth.text).toMatch(/knife/);
  });

  test('"Drop it" asks for the knife, not a gun', () => {
    const w = world();
    inside(w);
    runUntil(w, (x) => x.driver.state === 'armed', SAY_NOTHING, still);
    step(w, { ...emptyInput(w), ...still(w), command: 'drop' });
    const cmd = w.events.filter((e) => e.type === 'cmd').pop();
    expect(cmd && cmd.type === 'cmd' && cmd.text).toBe('Drop the knife! Drop it now!');
  });

  test('a suspect who runs goes out the back door and gets away', () => {
    const w = world({ driverMode: 'flee' });
    inside(w, P(3.4, 0, 1.4));
    expect(runUntil(w, (x) => x.driver.state === 'flee', SAY_NOTHING, still)).toBe(true);
    expect(runUntil(w, (x) => x.driver.escaped, 20, still)).toBe(true);
    expect(w.events.some((e) => e.type === 'door' && e.id === 'backDoor' && e.open)).toBe(true);
    heard(w, 0, true);
    expect(w.events.some((e) => e.type === 'radio' && /back of Alder Court/.test(e.text))).toBe(true);
    expect(w.mission.objectives[2]).toBe('failed');
  });

  test('getting Kara out ticks off her objective', () => {
    const w = world({ driverMode: 'comply' });
    w.driver.beatAt = 999;
    w.officer.pos = P(6.6, 0, 0.6);
    w.officer.yaw = Math.atan2(-(7.3 - 6.6), -(1.4 - 0.6));
    run(w, 0.5, still(w));
    step(w, { ...emptyInput(w), ...still(w), command: 'leave' });
    expect(runUntil(w, (x) => x.civilians[0]!.state === 'gone', 20, still)).toBe(true);
    expect(w.mission.objectives[1]).toBe('done');
  });
});
