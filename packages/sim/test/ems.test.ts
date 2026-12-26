import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, type Intent } from '@ci/shared';
import { createWorld, emptyInput, issueCommand, step, type World } from '../src/index';
import { computeReview } from '../src/review';
import { toRecording } from '../src/recorder';
import { heard } from './helpers';

/** E.M.S. (src/ems.ts): the ambulance comes, the medics see to the patient, and the review credits it. */

const json = (dir: string, id: string) =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const call = (id: string, level: string, intent: Intent, seed = 3): World =>
  createWorld(loadLevel(json('levels', level)), IncidentSchema.parse(json('incidents', id)), {
    seed,
    driverMode: intent,
    twists: 'none',
  });

function run(w: World, s: number): void {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
}
function runUntil(w: World, pred: () => boolean, s: number): boolean {
  for (let i = 0; i < s * 30 && !pred(); i++) step(w, emptyInput(w));
  return pred();
}
const has = (w: World, type: string) => w.events.some((e) => e.type === type);

/** A traffic stop where the driver has been shot and is down by his car. */
function shotDriver(): World {
  const w = call('traffic-stop', 'route9', 'comply');
  w.driver.exitAt = 0;
  runUntil(w, () => w.driver.state === 'standing', 10);
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
  w.officer.pos = { x: w.driver.pos.x + 3, y: 0, z: w.driver.pos.z - 2 };
  return w;
}

describe('E.M.S.', () => {
  test('the ambulance drives up with its lights on, and the medics take the wounded driver to hospital', () => {
    const w = shotDriver();
    issueCommand(w, 'ems');
    heard(w, 0, true);
    expect(w.events.some((e) => e.type === 'radio' && /Medic 7 is en route/.test(e.text))).toBe(true);
    expect(runUntil(w, () => w.cars.some((c) => c.ambulance), 50)).toBe(true);
    const amb = w.cars.find((c) => c.ambulance)!;
    expect(amb.lights && amb.siren).toBe(true);
    expect(runUntil(w, () => has(w, 'emsArrived'), 30)).toBe(true);
    expect(amb.siren).toBe(false);
    expect(w.frames.at(-1)!.ems!.medics).toHaveLength(2);
    // The stretcher is still inside: it comes out of the back once the doors are open.
    expect(w.frames.at(-1)!.ems!.gurney).toBeNull();
    expect(runUntil(w, () => w.ems!.held, 60)).toBe(true);
    expect(w.frames.at(-1)!.ems!.gurney).not.toBeNull();
    const treat = w.events.find((e) => e.type === 'emsTreat');
    expect(treat).toMatchObject({ patient: 'driver', outcome: 'transport' });
    run(w, 2);
    expect(w.driver.pos.y).toBeGreaterThan(0.5);
    expect(runUntil(w, () => has(w, 'emsLeft'), 90)).toBe(true);
    expect(has(w, 'emsTransport')).toBe(true);
    expect(w.cars.some((c) => c.ambulance)).toBe(false);
    expect(w.driver.pos.y).toBeLessThan(-1);
    // The medics' care is not the officer's first aid; the review credits the handover.
    const review = computeReview(toRecording(w));
    expect(review.items.map(([t]) => t)).toContain('EMS took the driver to hospital');
    expect(review.items.map(([t]) => t)).not.toContain('Medical aid rendered and EMS requested');
    expect(review.outcome).toBe('Taken to hospital by EMS');
  });

  test('the officer starting first aid asks for an ambulance too', () => {
    const w = shotDriver();
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    run(w, 0.1);
    step(w, { ...emptyInput(w), aid: true });
    expect(w.driver.aided).toBe(true);
    expect(w.ems?.phase).toBe('enRoute');
  });

  test('the crew stages down the street while the suspect is still a threat', () => {
    const w = call('traffic-stop', 'route9', 'fight');
    w.officers[0]!.hp = 1e9;
    issueCommand(w, 'ems');
    w.driver.gunOut = true;
    expect(runUntil(w, () => has(w, 'emsArrived'), 70)).toBe(true);
    // The radio waits for a gap in the shouting at the scene, up to six seconds (step 8).
    run(w, 7);
    expect(w.ems!.staged).toBe(true);
    expect(w.events.some((e) => e.type === 'radio' && /staging/.test(e.text))).toBe(true);
    run(w, 20);
    expect(has(w, 'emsTreat')).toBe(false);
  });

  test('an overdose still in the car gets Narcan from the medics and comes round', () => {
    const w = call('slumped-driver', 'neighborhood', 'flee');
    expect(w.driver.slump).toBe('overdose');
    issueCommand(w, 'ems');
    expect(runUntil(w, () => has(w, 'revived'), 120)).toBe(true);
    expect(w.events.find((e) => e.type === 'emsTreat')).toMatchObject({ outcome: 'narcan' });
    expect(w.driver.aided).toBe(false);
  });

  test('in a bar fight they see to the man who took the beating', () => {
    const w = call('bar-fight', 'neighborhood', 'comply');
    run(w, 3);
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z };
    run(w, 1);
    expect(w.driver.brawl).toBeNull();
    const hit = w.events.find((e) => e.type === 'brawlHit' && e.by === 'driver');
    expect(hit).toBeDefined();
    issueCommand(w, 'ems');
    expect(runUntil(w, () => has(w, 'emsTreat'), 120)).toBe(true);
    expect(w.events.find((e) => e.type === 'emsTreat')).toMatchObject({
      patient: (hit as { id: string }).id,
      outcome: 'release',
    });
  });

  test('a dead man is left for the coroner', () => {
    const w = shotDriver();
    w.driver.hp = 0;
    issueCommand(w, 'ems');
    expect(runUntil(w, () => has(w, 'emsLeft'), 150)).toBe(true);
    expect(w.events.find((e) => e.type === 'emsTreat')).toMatchObject({ outcome: 'dead' });
    expect(has(w, 'emsTransport')).toBe(false);
  });

  test('where no ambulance fits, the medics walk in with the gurney, and wait at a locked door', () => {
    const w = call('welfare-check', 'apartment', 'comply');
    issueCommand(w, 'ems');
    expect(runUntil(w, () => has(w, 'emsArrived'), 50)).toBe(true);
    expect(w.cars.some((c) => c.ambulance)).toBe(false);
    run(w, 20);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'medic' && /locked/.test(e.text))).toBe(true);
    expect(has(w, 'emsTreat')).toBe(false);
    w.doors.forEach((d) => (d.locked = false));
    expect(runUntil(w, () => has(w, 'emsLeft'), 90)).toBe(true);
    expect(has(w, 'emsTransport')).toBe(true);
  });

  test('the same seed and inputs give the same ambulance run', () => {
    const a = shotDriver();
    const b = shotDriver();
    issueCommand(a, 'ems');
    issueCommand(b, 'ems');
    run(a, 90);
    run(b, 90);
    expect(JSON.stringify(a.ems)).toBe(JSON.stringify(b.ems));
  });
});
