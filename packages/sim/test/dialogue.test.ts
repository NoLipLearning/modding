import { describe, expect, test } from 'vitest';
import { IncidentSchema } from '@ci/shared';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import { computeReview, createWorld, emptyInput, step, toRecording, type World } from '../src/index';
import { level, heard, run } from './helpers';
import { quickLines, visibleCues } from '../src/menu';

// The plain stop: here a test asks the questions, not the driver's own conversation.
const traffic = IncidentSchema.parse({ ...trafficJson, scenes: undefined });
const world = (seed: number, driverMode: 'fight' | 'comply' | 'flee' = 'comply', personality?: string) =>
  createWorld(level, traffic, { seed, driverMode, ...(personality ? { personality } : {}) });

/** The driver out of the car, hands up, the officer a step away: ready to talk. */
function face(w: World): void {
  w.driver.exitAt = 0;
  w.driver.beatAt = 9999;
  run(w, 3);
  w.driver.state = 'hands_up';
  w.driver.compliance = 80;
  w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
  w.officer.yaw = Math.atan2(1.2, 0);
}
function ask(w: World, id: string): void {
  step(w, { ...emptyInput(w), ask: id });
  heard(w, 1.5);
}
const said = (w: World) =>
  w.events.filter((e) => e.type === 'speak' && e.who === 'driver').map((e) => (e as { text: string }).text);
const fact = (w: World, id: string) => w.driver.story!.facts.find((f) => f.id === id)!;
/** First seed whose story fits. */
function seedWhere(pred: (w: World) => boolean, mode: 'fight' | 'comply' | 'flee' = 'comply'): number {
  for (let s = 1; s < 400; s++) if (pred(world(s, mode))) return s;
  throw new Error('no seed fits');
}

describe('stories', () => {
  test('every driver gets a story; the same seed always tells the same one', () => {
    const a = world(7).driver.story!;
    const b = world(7).driver.story!;
    expect(a.facts.map((f) => [f.id, f.claim])).toEqual(b.facts.map((f) => [f.id, f.claim]));
    expect(a.facts.map((f) => f.id)).toEqual([
      'name',
      'car',
      'reason',
      'from',
      'going',
      'drinking',
      'stash',
      'record',
    ]);
    // The plate came back over the radio before the stop: whose car it is, is known already.
    expect(a.facts.find((f) => f.id === 'car')!.ev[0]!.text).toMatch(/^(Registered to|Reported stolen)/);
  });

  test('a man with a warrant lies about his name far more often than a clean driver', () => {
    let wantedLies = 0;
    let wanted = 0;
    let cleanLies = 0;
    for (let s = 1; s < 300; s++) {
      const story = world(s, 'fight').driver.story!;
      const n = story.facts.find((f) => f.id === 'name')!;
      if (story.vars.record === 'warrant') {
        wanted++;
        if (n.lying) wantedLies++;
      }
      if (story.vars.record === 'clean' && n.lying) cleanLies++;
    }
    expect(wanted).toBeGreaterThan(30);
    expect(wantedLies / wanted).toBeGreaterThan(0.6);
    expect(cleanLies).toBe(0);
  });
});

describe('asking, lying and getting caught', () => {
  test('an honest answer gives the real name, and the license backs it up', () => {
    const w = world(
      seedWhere((x) => !fact(x, 'name').lying),
      undefined,
      'nervous', // hands it over the first time he is asked
    );
    face(w);
    ask(w, 'name');
    expect(said(w).some((t) => t.includes(fact(w, 'name').truth))).toBe(true);
    ask(w, 'license');
    expect(fact(w, 'name').ev.map((e) => e.src)).toContain('license');
    expect(quickLines(w).some((id) => id.startsWith('ask:callout'))).toBe(false);
  });

  test('a fake name, no license, then the pat-down finds his ID: call it out and he owns up', () => {
    const w = world(
      seedWhere((x) => fact(x, 'name').lying, 'comply'),
      'comply',
    );
    face(w);
    ask(w, 'name');
    const f = fact(w, 'name');
    expect(f.said).toBe(true);
    expect(said(w).some((t) => t.includes(f.claim))).toBe(true);
    ask(w, 'license');
    // Someone hiding his name won't hand over the ID that shows it.
    expect(f.ev).toEqual([]);
    step(w, { ...emptyInput(w), command: 'search' });
    run(w, 1.5);
    expect(f.ev.map((e) => e.src)).toEqual(['search']);
    expect(quickLines(w)).toContain('ask:callout:name');
    ask(w, 'callout:name');
    expect(f.caught).toBe(true);
    const c = w.events.find((e) => e.type === 'caught');
    expect(c).toMatchObject({ fact: 'name' });
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t, p]) => /Caught the suspect lying \(name\)/.test(t) && p === 5)).toBe(true);
  });

  test('"Are you lying?" to an honest driver makes him angry and costs points on the review', () => {
    const w = world(seedWhere((x) => x.driver.story!.facts.every((f) => !f.lying)));
    face(w);
    ask(w, 'name');
    const anger = w.driver.mood.anger;
    ask(w, 'accuse');
    expect(w.events.some((e) => e.type === 'accused' && e.honest)).toBe(true);
    expect(w.driver.mood.anger).toBeGreaterThan(anger);
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t, p]) => /truthful answer a lie/.test(t) && p < 0)).toBe(true);
  });

  test('lies come with tells far more often than the truth does', () => {
    let lieTells = 0;
    let lies = 0;
    let truthTells = 0;
    let truths = 0;
    for (let s = 1; s < 200; s++) {
      const w = world(s, s % 2 ? 'flee' : 'comply');
      face(w);
      w.driver.mood.panic = 20;
      const n = w.events.length;
      ask(w, 'name');
      const tell = w.events.slice(n).some((e) => e.type === 'tell' && !('who' in e));
      if (fact(w, 'name').lying) {
        lies++;
        if (tell) lieTells++;
      } else {
        truths++;
        if (tell) truthTells++;
      }
    }
    expect(lies).toBeGreaterThan(5);
    expect(lieTells / lies).toBeGreaterThan(0.5);
    expect(truthTells / truths).toBeLessThan(0.1);
  });

  test('a tell shows in the cue bar while it lasts', () => {
    for (let s = 1; s < 200; s++) {
      const w = world(s, 'comply');
      face(w);
      step(w, { ...emptyInput(w), ask: 'name' });
      run(w, 0.5);
      if (!w.driver.tell) continue;
      expect(visibleCues(w).some((c) => /hesitates|looks away|fidgeting|over-explaining/.test(c))).toBe(true);
      // It lasts through the question and the start of the answer, then goes.
      // (Not much longer: a liar left in silence starts over-explaining, which is a new tell.)
      run(w, 7);
      expect(w.driver.tell).toBeNull();
      return;
    }
    throw new Error('no tell in 200 calls');
  });

  test('up close, a drinker smells of alcohol, and "nothing to drink" can be called out', () => {
    const w = world(seedWhere((x) => fact(x, 'drinking').lying));
    face(w);
    ask(w, 'drinking');
    run(w, 0.2);
    expect(fact(w, 'drinking').ev[0]?.text).toBe('Smells of alcohol');
    expect(quickLines(w)).toContain('ask:callout:drinking');
  });

  test("the officer's questions go on the record, and co-op inputs carry them", () => {
    const w = world(3);
    face(w);
    ask(w, 'from');
    expect(w.events.some((e) => e.type === 'ask' && e.id === 'from')).toBe(true);
  });
});
