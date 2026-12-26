import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { buildCatalog } from '@ci/shared';
import { CATALOG, contentFolder } from '../test/content';

/**
 * Eric, Dec 26 (from the game, reports 562 and 564): "police need to immediately call in when shots are fired
 * and EMS and backup immediately gets dispatched", "EMS too long out". Before, nobody came unless the player
 * found them in the radio menu, and the ambulance took 25 seconds.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const EVERY = [...CATALOG.incidents, ...REAL.incidents];
function call(id: string, opts: object = {}): World {
  const incident = EVERY.find((i) => i.id === id)!;
  const w = createWorld((REAL.levels[incident.level] ?? CATALOG.levels[incident.level])!, incident, {
    seed: 3,
    driverMode: incident.real ? 'asHappened' : 'comply',
    twists: 'none',
    ...opts,
  } as never);
  for (let i = 0; i < 90; i++) step(w, emptyInput(w));
  return w;
}
const run = (w: World, s: number, each?: (w: World) => void) => {
  for (let i = 0; i < s * 30; i++) {
    step(w, emptyInput(w));
    each?.(w);
  }
};
/** One shot into the sky with the pistol. */
function shoot(w: World): void {
  const o = w.officer;
  o.weapon = 1;
  for (let i = 0; i < 30 && !w.events.some((e) => e.type === 'shot'); i++)
    step(w, { ...emptyInput(w), yaw: o.yaw, pitch: 1.2, fire: i % 6 === 3 } as never);
  expect(w.events.some((e) => e.type === 'shot')).toBe(true);
}
const said = (w: World, re: RegExp) =>
  w.events.filter((e) => (e.type === 'cmd' || e.type === 'radio') && re.test(e.text));

const LEFT_OUT = EVERY.filter((i) => i.fpv || i.swarm || i.tutorial || i.serious).map((i) => i.id);
// (In the flood every shot is at raccoons.)
const ALL = EVERY.map((i) => i.id).filter((id) => !LEFT_OUT.includes(id) && !id.includes('raccoon'));

describe('the first shot is called in, and help is sent at once', () => {
  test.each(ALL)('%s', (id) => {
    const w = call(id);
    if (w.mission.ended) return;
    shoot(w);
    run(w, 1.2);
    expect(w.ems, 'an ambulance is on its way').toBeTruthy();
    expect(w.backup || w.officers.some((o) => o.ai), 'backup is on its way').toBeTruthy();
    run(w, 5);
    expect(said(w, /^Unit 12, shots fired! Shots fired!$/)).toHaveLength(1);
    expect(said(w, /^All units, shots fired\. Units/)).toHaveLength(1);
  });

  test('once a call, however many shots', () => {
    const w = call('traffic-stop');
    shoot(w);
    w.officer.weapon = 1;
    for (let i = 0; i < 450; i++) step(w, { ...emptyInput(w), pitch: 1.2, fire: i % 20 === 3 } as never);
    expect(w.events.filter((e) => e.type === 'shot').length).toBeGreaterThan(3);
    expect(said(w, /shots fired/i)).toHaveLength(2);
  });

  test('not in the ride-along, the drone calls or the serious one', () => {
    for (const id of LEFT_OUT) {
      const w = call(id);
      w.events.push({ t: w.t, type: 'shot', by: 'driver', weapon: 'pistol' } as never);
      run(w, 3);
      expect(w.mission.shots, id).toBeUndefined();
    }
  });

  test('missing a raccoon brings nobody, shooting the lady brings everybody', () => {
    const w = call('real-raccoon-flood');
    w.officer.weapon = 1;
    for (let i = 0; i < 200; i++) step(w, { ...emptyInput(w), pitch: 1.2, fire: i % 20 === 3 } as never);
    expect(w.critters).toBeTruthy();
    expect(w.events.filter((e) => e.type === 'shot').length).toBeGreaterThan(3);
    expect(w.mission.shots).toBeUndefined();
    const hit = { kind: 'driver', zone: 'leg' };
    w.events.push({ t: w.t, type: 'shot', by: 'officer', weapon: 'pistol', hit } as never);
    run(w, 3);
    expect(w.ems).toBeTruthy();
  });

  test('Budget Cuts still means nobody comes to help', () => {
    const w = call('traffic-stop', { mods: ['budget'] });
    shoot(w);
    run(w, 14);
    expect(w.backup).toBeFalsy();
    expect(w.ems).toBeTruthy();
    expect(said(w, /Budget cuts/)).toHaveLength(1);
  });

  test('the two cars do not drive into each other, and both are there inside 20 seconds', () => {
    for (const id of ['traffic-stop', 'real-ten-dollars-of-regular', 'slumped-driver', 'gas-station-armed']) {
      const w = call(id);
      shoot(w);
      const t0 = w.t;
      let near = 99;
      let there = 0;
      run(w, 24, (x) => {
        const a = x.cars.find((c) => c.ambulance);
        const b = x.cars.find((c) => c.id === 'backup');
        if (a && b) near = Math.min(near, Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z));
        if (!there && a && x.ems!.phase !== 'enRoute' && x.ems!.phase !== 'driving') there = x.t - t0;
      });
      expect(near, `${id}: room between them`).toBeGreaterThan(2.6);
      expect(there, `${id}: ambulance`).toBeGreaterThan(5);
      expect(there, `${id}: ambulance`).toBeLessThan(20);
    }
  });
});
