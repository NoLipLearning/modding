import { describe, expect, test } from 'vitest';
import { IncidentSchema, LevelSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, emptyInput, PEEK_ANGLE, roomSamples, step, type World } from '../src/index';
import { run } from './helpers';

const apartment = loadLevel(apartmentJson);
const onFoot = IncidentSchema.parse({
  ...incidentJson,
  scenes: undefined,
  site: { kind: 'domestic' },
  roles: { driver: { exitAfter: [99, 99], seat: 'suspectStart', onFoot: true } },
});
const P = (x: number, y: number, z: number) => ({ x, y, z });
function world(level = apartment): World {
  const w = createWorld(level, onFoot, { seed: 1, driverMode: 'comply' });
  w.driver.beatAt = 999;
  return w;
}
const press = (w: World, p: Partial<ReturnType<typeof emptyInput>>) => {
  step(w, { ...emptyInput(w), ...p });
  run(w, 1);
};
const doorEvents = (w: World) =>
  w.events.flatMap((e) => (e.type === 'door' ? [`${e.id}:${e.open}:${e.how ?? 'use'}`] : []));
const cleared = (w: World) => w.events.flatMap((e) => (e.type === 'roomCleared' ? [e.id] : []));

describe('peek and kick', () => {
  test('G cracks a closed door a hand width and closes it again', () => {
    const w = world();
    w.officer.pos = P(1.95, 0, -0.7);
    press(w, { peek: true });
    expect(w.doors[0]!.angle).toBeCloseTo(-PEEK_ANGLE);
    press(w, { peek: true });
    expect(w.doors[0]!.angle).toBeCloseTo(0);
    expect(doorEvents(w)).toEqual(['frontDoor:true:peek', 'frontDoor:false:peek']);
  });

  test('F opens a cracked door the rest of the way', () => {
    const w = world();
    w.officer.pos = P(1.95, 0, -0.7);
    press(w, { peek: true });
    press(w, { interact: true });
    expect(w.doors[0]!.open).toBe(true);
    expect(w.doors[0]!.angle).toBeCloseTo(apartment.doors![0]!.openAngle);
  });

  test('a locked door rattles; a kick breaks it open fast and startles the suspect nearby', () => {
    const locked = LevelSchema.parse({
      ...apartment,
      doors: apartment.doors!.map((d, i) => (i === 0 ? { ...d, locked: true } : d)),
    });
    const w = world(locked);
    w.officer.pos = P(1.95, 0, -0.7);
    press(w, { interact: true });
    press(w, { peek: true });
    expect(w.doors[0]!.angle).toBe(0);
    expect(w.events.filter((e) => e.type === 'doorLocked')).toHaveLength(2);
    const fear = w.driver.mood.fear;
    step(w, { ...emptyInput(w), kick: true });
    run(w, 0.1);
    // Four times the normal swing: most of the way open in a tenth of a second.
    expect(Math.abs(w.doors[0]!.angle)).toBeGreaterThan(1.2);
    expect(w.doors[0]!.locked).toBe(false);
    expect(doorEvents(w)).toEqual(['frontDoor:true:kick']);
    expect(w.driver.mood.fear).toBeGreaterThan(fear);
    // No second kick on an open door.
    run(w, 1);
    step(w, { ...emptyInput(w), kick: true });
    expect(doorEvents(w)).toHaveLength(1);
  });
});

describe('room clearing', () => {
  test('rooms get floor samples; the hallway is not cleared', () => {
    const ids = roomSamples(apartment).map((r) => r.id);
    expect(ids).toEqual(['living', 'kitchen', 'bedroom', 'bathroom', 'backroom']);
    for (const r of roomSamples(apartment)) expect(r.points.length, r.id).toBeGreaterThan(4);
  });

  test('a room clears once seen with the suspect under control, and the officer calls it', () => {
    const w = world();
    // Suspect cuffed in the living room so it can clear.
    w.driver.state = 'cuffed';
    w.doors[0]!.open = true;
    w.officer.pos = P(1.95, 0, 0.5);
    w.officer.yaw = Math.PI;
    // Look around the living room: face +Z, then sweep left and right.
    for (const yaw of [Math.PI, Math.PI - 0.9, Math.PI + 0.9, Math.PI / 2 + 0.2])
      run(w, 0.5, { yaw, pitch: 0 });
    expect(cleared(w)).toContain('living');
    expect(w.events.some((e) => e.type === 'speak' && e.text === 'Living room clear!')).toBe(true);
    // Rooms behind closed doors aren't seen through them.
    expect(cleared(w)).not.toContain('bedroom');
  });

  test('a room with the suspect loose in it does not clear', () => {
    const w = world();
    w.doors[0]!.open = true;
    w.officer.pos = P(1.95, 0, 0.5);
    for (const yaw of [Math.PI, Math.PI - 0.9, Math.PI + 0.9, Math.PI / 2 + 0.2])
      run(w, 0.5, { yaw, pitch: 0 });
    expect(w.driver.state).toBe('standing');
    expect(cleared(w)).not.toContain('living');
    w.driver.state = 'prone';
    run(w, 0.2, { yaw: Math.PI, pitch: 0 });
    expect(cleared(w)).toContain('living');
  });

  test('roomCleared works as an objective condition', () => {
    const inc = IncidentSchema.parse({
      ...onFoot,
      objectives: [{ id: 'clear', text: 'Clear the apartment', done: { event: 'roomCleared', count: 5 } }],
    });
    const w = createWorld(apartment, inc, { seed: 1, driverMode: 'comply' });
    w.driver.state = 'cuffed';
    w.doors.forEach((d) => (d.open = true));
    // Step into each room and turn a full circle.
    const tour: [number, number][] = [
      [1.95, 0.5],
      [7.2, 1.2],
      [3.4, 5.8],
      [5.6, 5.7],
      [8.8, 5.8],
    ];
    for (const [x, z] of tour) {
      w.officer.pos = P(x, 0, z);
      for (let k = 0; k < 6; k++) run(w, 0.2, { yaw: (k * Math.PI) / 3, pitch: 0 });
    }
    expect(cleared(w).sort()).toEqual(['backroom', 'bathroom', 'bedroom', 'kitchen', 'living']);
    expect(w.mission.objectives[0]).toBe('done');
  });
});
