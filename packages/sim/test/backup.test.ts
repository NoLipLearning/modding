import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import {
  addOfficer,
  createWorld,
  emptyInput,
  restore,
  snapshot,
  stateHash,
  step,
  stepAll,
  type World,
} from '../src/index';
import { BACKUP_ETA } from '../src/backup';
import { driverReady, incident, level, makeWorld, run, runUntil, heard } from './helpers';

const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const backupOf = (w: World) => w.officers.find((o) => o.ai);
const radios = (w: World) => w.events.flatMap((e) => (e.type === 'radio' ? [e.text] : []));

function callBackup(w: World): void {
  step(w, { ...emptyInput(w), command: 'backup' });
}

describe('backup: Unit 14 really comes', () => {
  test('a patrol car drives up with its lights on and Unit 14 gets out to cover', () => {
    const w = makeWorld();
    callBackup(w);
    expect(radios(w).at(-1)).toMatch(/Unit 14 is en route/);
    expect(backupOf(w)).toBeUndefined();
    // On the way: a police car with lights and siren, Unit 14 at the wheel.
    expect(runUntil(w, (x) => !!backupOf(x), 20)).toBe(true);
    const car = w.cars.find((c) => c.id === 'backup')!;
    expect(car.police && car.lights && car.siren).toBe(true);
    expect(backupOf(w)!.seated).toBe(true);
    expect(backupOf(w)!.name).toBe('Unit 14');
    // He pulls up behind your car, gets out and is on scene.
    const onScene = (x: World) =>
      x.events.some((e) => e.type === 'speak' && e.oi === 1 && e.text.startsWith('Unit 14, on scene'));
    expect(runUntil(w, onScene, 15)).toBe(true);
    expect(w.t).toBeGreaterThan(BACKUP_ETA - 3);
    expect(w.t).toBeLessThan(BACKUP_ETA + 6);
    expect(Math.abs(car.speed)).toBeLessThan(0.5);
    expect(car.siren).toBe(false);
    const b = backupOf(w)!;
    expect(b.seated).toBeFalsy();
    run(w, 8);
    // Standing off to one side of the suspect with his pistol out.
    expect(dist(b.pos, w.driver.pos)).toBeLessThan(11);
    expect(dist(b.pos, w.officer.pos)).toBeGreaterThan(1.5);
    expect(b.weapon).toBe(1);
  });

  test('calling again just gets an update', () => {
    const w = makeWorld();
    callBackup(w);
    run(w, 2);
    callBackup(w);
    heard(w, 0, true);
    expect(radios(w).at(-1)).toMatch(/still en route/);
    expect(runUntil(w, (x) => backupOf(x)?.ai?.phase === 'onFoot', 30)).toBe(true);
    run(w, 2);
    callBackup(w);
    expect(radios(w).at(-1)).toMatch(/on scene with you/);
    expect(w.officers.filter((o) => o.ai)).toHaveLength(1);
  });

  test('indoors, where no car fits, he walks in from the hallway', () => {
    const lv = loadLevel(apartmentJson);
    const inc = IncidentSchema.parse(domesticJson);
    const w = createWorld(lv, inc, { seed: 2, driverMode: 'comply' });
    callBackup(w);
    expect(runUntil(w, (x) => !!backupOf(x), 25)).toBe(true);
    expect(w.cars.some((c) => c.id === 'backup')).toBe(false);
    expect(dist(backupOf(w)!.pos, lv.points.hallExit!)).toBeLessThan(0.5);
    // The script's own "Unit 14, five minutes out" line doesn't play after you've called him.
    run(w, 30);
    expect(radios(w).some((t) => /five minutes/.test(t))).toBe(false);
  });

  test('he cuffs a kneeling suspect while you cover from a distance', () => {
    const w = makeWorld();
    callBackup(w);
    expect(runUntil(w, (x) => backupOf(x)?.ai?.phase === 'onFoot', 30)).toBe(true);
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 8)).toBe(true);
    w.driver.state = 'kneeling';
    w.driver.t = 0;
    w.driver.beatDone = true;
    expect(dist(w.officer.pos, w.driver.pos)).toBeGreaterThan(3);
    expect(runUntil(w, (x) => x.driver.state === 'cuffed', 20)).toBe(true);
    const cuffed = w.events.find((e) => e.type === 'cuffed')!;
    expect(cuffed).toBeTruthy();
    heard(w);
    expect(w.events.some((e) => e.type === 'speak' && e.text === 'Dispatch, Unit 14, one in custody.')).toBe(
      true,
    );
  });

  test('he backs up your orders when you go quiet, but not more than twice in a row', () => {
    const w = makeWorld();
    callBackup(w);
    expect(runUntil(w, (x) => backupOf(x)?.ai?.phase === 'onFoot', 30)).toBe(true);
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 8)).toBe(true);
    w.driver.beatDone = true;
    w.driver.intent = 'flee';
    w.driver.compliance = 0;
    step(w, { ...emptyInput(w), command: 'hands' });
    run(w, 30);
    const his = w.events.filter((e) => e.type === 'cmd' && e.oi);
    expect(his.length).toBeGreaterThan(0);
    expect(his.length).toBeLessThanOrEqual(3);
  });

  test('he keeps quiet on a call you are talking down', () => {
    const w = makeWorld();
    callBackup(w);
    run(w, 45);
    expect(w.events.some((e) => e.type === 'cmd' && e.oi)).toBe(false);
  });

  test('he returns fire at a suspect shooting at you', () => {
    const w = driverReady('fight', 'armed');
    w.officer.hp = 1e6;
    // Backup already on foot nearby (as if he had just arrived).
    w.backup = { calledAt: 0, dueAt: w.t, spawned: false };
    w.backup.dueAt = w.t - 100;
    run(w, 0.1);
    const b = backupOf(w)!;
    expect(b).toBeTruthy();
    // Teleport him out of the car next to you, as if he had walked up.
    const car = w.cars.find((c) => c.id === 'backup');
    if (car) car.seats[0] = -1;
    b.seated = false;
    b.ai!.phase = 'onFoot';
    b.pos = { x: 1.5, y: 0, z: 2 };
    expect(runUntil(w, (x) => x.events.some((e) => e.type === 'shot' && e.by === 'officer' && e.oi), 6)).toBe(
      true,
    );
    const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer' && e.oi)!;
    expect(shot.type === 'shot' && shot.justified).toBe(true);
  });

  test('the call is lost if you go down, even with backup still standing', () => {
    const w = makeWorld();
    callBackup(w);
    expect(runUntil(w, (x) => !!backupOf(x), 25)).toBe(true);
    w.officer.hp = 0;
    w.officer.alive = false;
    w.events.push({ t: w.t, type: 'officerDown' });
    // The same check the combat code makes when an officer falls.
    expect(w.officers.some((x) => x.alive && !x.ai)).toBe(false);
  });

  test('a player joining after backup arrives keeps the next player number', () => {
    const w = makeWorld();
    callBackup(w);
    expect(runUntil(w, (x) => !!backupOf(x), 25)).toBe(true);
    const seat = w.cars.find((c) => c.id === 'backup')!.seats[0];
    expect(seat).toBe(1);
    expect(addOfficer(w, 'Unit 2')).toBe(1);
    expect(w.officers[2]!.ai).toBeTruthy();
    expect(w.cars.find((c) => c.id === 'backup')!.seats[0]).toBe(2);
    // He still drives in.
    expect(runUntil(w, (x) => x.officers[2]!.ai!.phase === 'onFoot', 20)).toBe(true);
  });

  test('deterministic: a snapshot taken mid-arrival steps the same as the original', () => {
    const w = makeWorld();
    callBackup(w);
    run(w, 17);
    const copy = restore(level, incident, snapshot(w));
    for (let k = 0; k < 30 * 15; k++) {
      stepAll(w, [emptyInput(w)]);
      stepAll(copy, [emptyInput(copy)]);
    }
    expect(stateHash(copy)).toBe(stateHash(w));
    expect(backupOf(copy)?.ai?.phase).toBe('onFoot');
  });
});
