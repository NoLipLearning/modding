import { readFileSync } from 'node:fs';
import { IncidentSchema, LevelSchema, type SimEvent } from '@ci/shared';
import {
  computeReview,
  createWorld,
  emptyInput,
  step,
  toRecording,
  type Frame,
  type Recording,
  type World,
} from '@ci/sim';
import { describe, expect, test } from 'vitest';
import {
  buildAdaptivePlan,
  DOG_CHASE_LINES,
  DOG_PET_LINES,
  dogCut,
  skipAt,
  speedAt,
  type VideoPlan,
} from '../src/index';

/** Sergeant Biscuit's own camera in the incident video. */
const json = (dir: string, id: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const level = LevelSchema.parse(json('levels', 'route9'));
const incident = IncidentSchema.parse(json('incidents', 'traffic-stop'));
const wait = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
};
/** A real chase, played through: the driver runs, the dog is sent, he gets him. */
function chase(seed: number, k9 = true): Recording {
  const w = createWorld(level, incident, { seed, driverMode: 'flee', twists: 'none', k9 });
  w.officer.hp = 1e5;
  wait(w, 12);
  Object.assign(w.driver, { pos: { x: -2, y: 0, z: 14 }, fledOnce: true, state: 'flee', t: 0 });
  step(w, { ...emptyInput(w), interact: true });
  wait(w, 14);
  return toRecording(w);
}
const planOf = (rec: Recording): VideoPlan => buildAdaptivePlan(rec, computeReview(rec), incident.intro);
const k9Events = (rec: Recording, result: string) =>
  rec.events.filter((e) => e.type === 'k9' && e.result === result);
const dogLines = (p: VideoPlan) =>
  p.voiceovers.filter((v) => [...DOG_CHASE_LINES, ...DOG_PET_LINES].includes(v.text));

/** A made-up record: a frame every tenth of a second, the dog in each. */
const made = (events: object[], duration = 60, seed = 1, k9 = true): Recording =>
  ({
    seed,
    duration,
    events: events as SimEvent[],
    frames: Array.from({ length: duration * 10 + 1 }, (_, i) => ({
      t: i / 10,
      ...(k9 ? { k9: { dog: { pos: { x: 0, y: 0, z: 0 }, yaw: 0, mode: 'stand' } } } : {}),
    })) as unknown as Frame[],
  }) as Recording;
const ev = (t: number, result: string) => ({ t, type: 'k9', result });

describe('the dog camera', () => {
  test('a chase that ends in a grab is shown from his chest, up to just after the grab', () => {
    for (const seed of [1, 2, 3, 7, 11, 20]) {
      const rec = chase(seed);
      const grab = k9Events(rec, 'grab')[0]!;
      expect(grab, `seed ${seed}`).toBeDefined();
      const plan = planOf(rec);
      const [a, b] = plan.dogCut!;
      expect(b - a).toBeGreaterThanOrEqual(4);
      expect(b - a).toBeLessThanOrEqual(7);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThanOrEqual(rec.duration);
      expect(b).toBeGreaterThan(grab.t);
      expect(b - grab.t).toBeLessThan(1);
      // All of it plays, at normal speed, with no freeze frame or other camera in it.
      for (let t = a; t < b; t += 0.1) {
        expect(skipAt(plan, t)).toBeUndefined();
        expect(speedAt(plan, t)).toBe(1);
      }
      expect(plan.freezes.filter((f) => f.t > a && f.t < b)).toEqual([]);
      for (const [c, d] of [...plan.dashCuts, ...plan.secCuts!]) expect(c < b && d > a).toBe(false);
      expect(dogLines(plan)).toHaveLength(1);
      expect(planOf(rec)).toEqual(plan);
    }
  });

  test('a call without him has none, and neither has an old record without him in its frames', () => {
    const plan = planOf(chase(3, false));
    expect('dogCut' in plan).toBe(false);
    expect(dogLines(plan)).toEqual([]);
    const old = chase(3);
    for (const f of old.frames) delete f.k9;
    expect('dogCut' in planOf(old)).toBe(false);
  });

  test('sent but never got him: no chase shot', () => {
    expect(dogCut(made([ev(20, 'sent')]))).toBeNull();
    expect(dogCut(made([ev(20, 'arrived'), ev(25, 'clear')]))).toBeNull();
  });

  test('petted: a short shot on about half the calls, and only one however often', () => {
    const pets = [ev(20, 'pet'), ev(30, 'pet'), ev(40, 'pet')];
    let shown = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const d = dogCut(made(pets, 60, seed));
      if (!d) continue;
      shown++;
      expect(d.kind).toBe('pet');
      expect(d.cut[0]).toBeCloseTo(20);
      expect(d.cut[1]).toBeCloseTo(23);
    }
    expect(shown).toBeGreaterThan(70);
    expect(shown).toBeLessThan(130);
  });

  test('a chase beats a pet, and the shot stays inside the record and clear of freeze frames', () => {
    const both = [ev(5, 'pet'), ev(20, 'sent'), ev(24, 'grab')];
    expect(dogCut(made(both))?.kind).toBe('chase');
    const late = dogCut(made([ev(0.2, 'sent'), ev(3, 'grab')], 3))!;
    expect(late.cut).toEqual([0, 3]);
    expect(dogCut(made(both), [20.5])!.cut[0]).toBe(20.5);
    expect(dogCut(made(both, 60, 1, false))).toBeNull();
  });

  test('somebody nosed out of hiding is shown from his chest, with a line of its own', () => {
    const d = dogCut(made([ev(5, 'pet'), ev(12, 'track'), ev(30, 'found')]))!;
    expect(d.kind).toBe('find');
    expect(d.cut[0]).toBeLessThan(27);
    expect(d.cut[1]).toBeGreaterThan(31);
    expect(dogCut(made([ev(12, 'track'), ev(30, 'found'), ev(40, 'sent'), ev(44, 'grab')]))!.kind).toBe(
      'chase',
    );
  });
});
