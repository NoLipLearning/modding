import { describe, expect, test } from 'vitest';
import { IncidentSchema, LevelSchema, type Incident, type Level } from '@ci/shared';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import caseJson from '../../../content/incidents/case-chiefs-parking-spot.json';
import { createWorld, matchingSites, pointAt, restore, snapshot, step, emptyInput } from '../src/index';
import { level, run } from './helpers';

const incident = (extra: Partial<Incident> = {}) => IncidentSchema.parse({ ...incidentJson, ...extra });

/** route9 plus a second roadside spot further up the road, with its own car points. */
function twoSites(): Level {
  const shift = (p: { x: number; y: number; z: number }) => ({ ...p, z: p.z + 40 });
  const pts = level.points;
  return LevelSchema.parse({
    ...level,
    sites: [
      { id: 'near', kinds: ['roadside'] },
      {
        id: 'far',
        kinds: ['roadside', 'park'],
        points: {
          playerStart: shift(pts.playerStart),
          driverSeat: shift(pts.driverSeat!),
          driverStand: shift(pts.driverStand!),
          driverDoor: shift(pts.driverDoor!),
        },
      },
      { id: 'yard', kinds: ['house'] },
    ],
  });
}

describe('incident sites', () => {
  test('a story call keeps the place it was written for: the first site of its kind', () => {
    const lv = twoSites();
    const story = incident({ case: caseJson.case as Incident['case'] });
    expect(matchingSites(lv, story).map((s) => s.id)).toEqual(['near']);
    for (let seed = 1; seed <= 8; seed++)
      expect(createWorld(lv, story, { seed, driverMode: 'comply' }).site?.id).toBe('near');
  });

  test('the call runs at the first site that fits, or the one asked for', () => {
    const lv = twoSites();
    const inc = incident();
    expect(matchingSites(lv, inc).map((s) => s.id)).toEqual(['near', 'far']);
    const near = createWorld(lv, inc, { seed: 1, driverMode: 'comply' });
    expect(near.site?.id).toBe('near');
    expect(near.officer.pos).toEqual(level.points.playerStart);
    const far = createWorld(lv, inc, { seed: 1, driverMode: 'comply', site: 'far' });
    expect(far.officer.pos.z).toBeCloseTo(level.points.playerStart.z + 40);
    expect(far.driver.pos.z).toBeCloseTo(level.points.driverSeat!.z + 40);
    // Site points win over the level's; names the site doesn't have fall through to the level.
    expect(pointAt(far, 'patrolCar')).toEqual(level.points.patrolCar);
  });

  test('a site that does not fit the kind, or a level with none that fit, is refused', () => {
    const lv = twoSites();
    expect(() => createWorld(lv, incident(), { seed: 1, driverMode: 'comply', site: 'yard' })).toThrow(
      /yard/,
    );
    expect(() =>
      createWorld(lv, incident({ site: { kind: 'gasStation' } }), { seed: 1, driverMode: 'comply' }),
    ).toThrow(/gasStation/);
  });

  test('the suspect in a far-site call steps out at that site', () => {
    const w = createWorld(twoSites(), incident(), { seed: 1, driverMode: 'comply', site: 'far' });
    w.driver.exitAt = 0.5;
    run(w, 3);
    expect(w.driver.state).not.toBe('in_car');
    expect(w.driver.pos.z).toBeCloseTo(level.points.driverStand!.z + 40, 1);
  });

  test('snapshots keep the site', () => {
    const lv = twoSites();
    const inc = incident();
    const w = createWorld(lv, inc, { seed: 4, driverMode: 'flee', site: 'far' });
    for (let i = 0; i < 40; i++) step(w, emptyInput(w));
    const snap = snapshot(w);
    expect(snap.siteId).toBe('far');
    const back = restore(lv, inc, snap);
    expect(back.site?.id).toBe('far');
    expect(() => restore(level, inc, snap)).toThrow(/far/);
  });
});

describe('suspects on foot', () => {
  test('start standing at their point with the beat already counting', () => {
    const inc = incident({ roles: { driver: { exitAfter: [22, 30], seat: 'driverStand', onFoot: true } } });
    const w = createWorld(level, inc, { seed: 2, driverMode: 'fight' });
    expect(w.driver.state).toBe('standing');
    expect(w.driver.pos).toEqual(level.points.driverStand);
    expect(w.driver.beatAt).toBeGreaterThanOrEqual(25);
    expect(w.driver.beatAt).toBeLessThanOrEqual(45);
    run(w, w.driver.beatAt + 0.2);
    expect(w.events.some((e) => e.type === 'reach')).toBe(true);
  });
});

describe('wheel choices per call', () => {
  test('an incident can narrow the talk and radio pages', async () => {
    const { talkFor, radioFor, TALK, RADIO } = await import('../src/index');
    // A call without a story (the traffic stop's story asks for the license its own way).
    const plain = createWorld(level, incident({ story: undefined, talk: undefined, radio: undefined }), {
      seed: 1,
      driverMode: 'comply',
    });
    expect(talkFor(plain)).toEqual(TALK);
    expect(radioFor(plain)).toEqual([...RADIO, 'ammo']);
    const narrow = createWorld(level, incident({ talk: ['calm', 'weapons'], radio: ['backup', 'ems'] }), {
      seed: 1,
      driverMode: 'comply',
    });
    expect(talkFor(narrow)).toEqual(['calm', 'weapons']);
    // Fleet services come to every ordinary call, whatever else its radio page leaves out.
    expect(radioFor(narrow)).toEqual(['backup', 'ems', 'ammo']);
  });
});
