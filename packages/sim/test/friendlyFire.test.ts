import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, type Intent } from '@ci/shared';
import { createWorld, emptyInput, issueCommand, step, type World } from '../src/index';
import { computeReview } from '../src/review';
import { toRecording } from '../src/recorder';
import { raycast } from '../src/raycast';
import { hitCivilian } from '../src/combat';
import { rollFinds } from '../src/search';

/** Friendly fire on the ambulance crew (playtest Dec 10: everyone can be shot). */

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

describe('friendly fire on medics', () => {
  test('a round finds a medic, he goes down, the crew stops work and the review counts it', () => {
    const w = shotDriver();
    issueCommand(w, 'ems');
    expect(runUntil(w, () => has(w, 'emsArrived'), 80)).toBe(true);
    run(w, 1);
    const m = w.ems!.medics[0]!;
    const from = { x: m.pos.x + 4, y: 1.3, z: m.pos.z };
    const hit = raycast(w, from, { x: -1, y: 0, z: 0 }, 10, { shooter: 0 });
    expect(hit).toMatchObject({ kind: 'civilian', id: 'medic:0' });
    hitCivilian(w, 'medic:0', 'torso', 80, 'officer');
    expect(m.down).toBe(true);
    const at = { ...m.pos };
    const phase = w.ems!.phase;
    run(w, 3);
    // A limp body rolls a little where it lands (Dec 23); nobody walks it off.
    expect(Math.hypot(m.pos.x - at.x, m.pos.z - at.z)).toBeLessThan(2.5);
    expect(w.ems!.phase).toBe(phase);
    expect(w.frames.at(-1)!.ems!.medics[0]!.down).toBe(true);
    expect(w.events.some((e) => e.type === 'radio' && /By police/.test(e.text))).toBe(true);
    const review = computeReview(toRecording(w));
    expect(review.items.map(([t]) => t)).toContain('Shot the ambulance crew (a paramedic)');
    // Internal Affairs: the one thing even Paid Leave PD can't spin.
    expect(review.ia?.consequence).toBe('Fired');
    expect(review.ia?.violations.some((v) => /ambulance crew/.test(v.text))).toBe(true);
    expect(review.ia?.fates.map((x) => x.who)).toContain('Medic 7');
  });
});

describe('Internal Affairs card', () => {
  test('a quiet call with nobody hurt is never a firing', () => {
    const w = call('traffic-stop', 'route9', 'comply');
    run(w, 5);
    const ia = computeReview(toRecording(w)).ia!;
    expect(['Promoted', 'Commended', 'Cleared', 'Paid leave']).toContain(ia.consequence);
    expect(ia.fates[0]!.fate.length).toBeGreaterThan(5);
  });
});

describe('K9 unit', () => {
  test('on a forced stop the dog sniffs round the car and its alert matches what the pat-down finds', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = createWorld(
        loadLevel(json('levels', 'route9')),
        IncidentSchema.parse(json('incidents', 'traffic-stop')),
        {
          seed,
          driverMode: 'comply',
          twists: 'none',
          k9: true,
        },
      );
      expect(runUntil(w, () => w.events.some((e) => e.type === 'k9' && e.result !== 'arrived'), 60)).toBe(
        true,
      );
      const res = w.events.find((e) => e.type === 'k9' && e.result !== 'arrived');
      const drugs = rollFinds(w, false).some((f) => f.kind === 'drugs');
      expect(res?.type === 'k9' && res.result).toBe(drugs ? 'alert' : 'clear');
      // No drugs: he stands there, now and then drooling over somebody's lunch.
      expect(drugs ? ['sit'] : ['stand', 'drool']).toContain(w.frames.at(-1)!.k9?.dog.mode);
    }
  });
});
