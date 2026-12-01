import { describe, expect, test } from 'vitest';
import { IncidentSchema } from '@ci/shared';
import rideAlong from '../../../content/incidents/ride-along.json';
import { createWorld, emptyInput, step, type PlayerInput, type World } from '../src/index';
import { level } from './helpers';

const incident = IncidentSchema.parse(rideAlong);
const stepId = (w: World) => incident.tutorial![w.mission.tut!.step]?.id ?? 'done';
const mk = () => createWorld(level, incident, { seed: 7, driverMode: 'comply', twists: 'none' });

function tick(w: World, p: Partial<PlayerInput> = {}, n = 1): void {
  for (let i = 0; i < n; i++) step(w, { ...emptyInput(w), ...p });
}
const sec = (s: number) => Math.round(s * 30);

/** Plays the whole ride-along with the inputs a player would give; returns the step ids in order. */
function play(w: World): string[] {
  const seen: string[] = [];
  const log = () => {
    for (const e of w.events) if (e.type === 'tutorial' && !seen.includes(e.id)) seen.push(e.id);
  };
  const until = (id: string, p: () => Partial<PlayerInput>, max = 30) => {
    for (let i = 0; i < sec(max) && stepId(w) === id; i++) {
      tick(w, p());
      log();
    }
    expect(stepId(w), `stuck on ${id}`).not.toBe(id);
  };
  until('intro', () => ({}), 12);
  // Walk forward and turn.
  until('move', () => ({ move: { x: 0, z: 1 }, yaw: w.officer.yaw + 0.05 }), 30);
  until('light', () => ({ flashlightToggle: true }), 5);
  // Walk to the car: head for the driver's door.
  until(
    'approach',
    () => {
      const d = incident.roles ? level.points.driverDoor! : level.points.driverDoor!;
      const dx = d.x - w.officer.pos.x;
      const dz = d.z - w.officer.pos.z;
      const yaw = Math.atan2(-dx, -dz);
      return { yaw, move: { x: 0, z: 1 } };
    },
    30,
  );
  until('order', () => ({ command: 'engine' }), 4);
  until('license', () => ({ ask: 'license' }), 4);
  until('notes', () => ({ notes: true }), 4);
  until('pistol', () => ({ weapon: 1 }), 4);
  until('taser', () => ({ weapon: 2 }), 4);
  until('holster', () => ({ weapon: 0 }), 4);
  until('out', () => ({ command: 'out' }), 20);
  tick(w, {}, 2);
  log();
  until('knees', () => ({ command: w.driver.state === 'standing' ? 'knees' : undefined }), 40);
  // Walk up to him and hold the use key.
  until(
    'cuff',
    () => {
      const dx = w.driver.pos.x - w.officer.pos.x;
      const dz = w.driver.pos.z - w.officer.pos.z;
      return {
        yaw: Math.atan2(-dx, -dz),
        move: { x: 0, z: Math.hypot(dx, dz) > 1.2 ? 1 : 0 },
        interact: true,
      };
    },
    40,
  );
  // Cuffed is not the same as checked: pat him down.
  until('search', () => ({ command: 'search' }), 6);
  until('clear', () => ({ clear: true }), 10);
  tick(w, {}, 2);
  log();
  return seen;
}

describe('ride-along tutorial', () => {
  test('is a valid incident that stays out of the way of normal calls', () => {
    expect(incident.mission).toBeGreaterThan(50);
    expect(incident.tutorial!.length).toBeGreaterThan(8);
    expect(new Set(incident.tutorial!.map((s) => s.id)).size).toBe(incident.tutorial!.length);
  });

  test('starts on the first step and announces it once', () => {
    const w = mk();
    tick(w, {}, 3);
    expect(stepId(w)).toBe('intro');
    expect(w.events.filter((e) => e.type === 'tutorial')).toHaveLength(1);
  });

  test('each step waits for the player: nothing moves on by itself', () => {
    const w = mk();
    tick(w, {}, sec(60));
    expect(stepId(w)).toBe('move');
    tick(w, {}, sec(60));
    expect(stepId(w)).toBe('move');
  });

  test('walking alone is not enough: looking round counts too', () => {
    const w = mk();
    tick(w, {}, sec(8));
    tick(w, { move: { x: 0, z: 1 } }, sec(3));
    expect(w.mission.flags).toContain('did:moved');
    expect(stepId(w)).toBe('move');
    tick(w, { yaw: w.officer.yaw + 1 });
    tick(w, {}, sec(2));
    expect(stepId(w)).toBe('light');
  });

  test('walks a player from first steps to Code 4', () => {
    const w = mk();
    const seen = play(w);
    expect(seen).toEqual([
      'intro',
      'move',
      'light',
      'approach',
      'order',
      'license',
      'notes',
      'pistol',
      'taser',
      'holster',
      'out',
      'knees',
      'cuff',
      'search',
      'clear',
      'wrap',
    ]);
  });

  test('is deterministic: the same inputs give the same steps', () => {
    const a = play(mk());
    const b = play(mk());
    expect(a).toEqual(b);
  });
});
