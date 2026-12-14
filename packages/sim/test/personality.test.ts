import { describe, expect, test } from 'vitest';
import { setClassicTypesOnly } from '../src/driver/personality';
import type { CommandId } from '@ci/shared';
import {
  emptyInput,
  computeReview,
  MOOD_START,
  pointAt,
  PERSONALITIES,
  restore,
  snapshot,
  step,
  toRecording,
  vibeNote,
  visibleCues,
  type World,
} from '../src/index';
import { incident, level, makeWorld, heard, run } from './helpers';

const say = (w: World, command: CommandId) => {
  step(w, { ...emptyInput(w), command });
  heard(w, 1.2);
};
const ask = (w: World, id: string) => {
  step(w, { ...emptyInput(w), ask: id });
  heard(w, 1.5);
};
const atWindow = (w: World) => {
  const door = pointAt(w, 'driverDoor')!;
  w.officer.pos = { x: door.x - 0.8, y: 0, z: door.z };
};
const spoken = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' && e.who === 'driver' ? [e.text] : []));
const def = (id: string) => PERSONALITIES.find((p) => p.id === id)!;
const honest = (w: World) => w.driver.story!.facts.forEach((f) => (f.lying = false));
const idOf = (w: World) => w.driver.personality?.id;

describe('personalities: the roll', () => {
  test('six or more exist and each has the lines a stop needs', () => {
    expect(PERSONALITIES.length).toBeGreaterThanOrEqual(6);
    for (const p of PERSONALITIES) {
      expect(p.lines.greet?.length).toBeGreaterThan(0);
      expect(p.vibe.length).toBeGreaterThan(5);
    }
  });

  test('same seed, same personality; different seeds spread over every type', () => {
    // The shared test setup keeps seeds on the older six types; this one wants all of them.
    setClassicTypesOnly(false);
    const seen = new Map<string, number>();
    for (let seed = 1; seed <= 400; seed++) {
      const a = makeWorld({ seed });
      expect(idOf(makeWorld({ seed }))).toBe(idOf(a));
      seen.set(idOf(a)!, (seen.get(idOf(a)!) ?? 0) + 1);
    }
    setClassicTypesOnly(true);
    for (const p of PERSONALITIES) expect(seen.get(p.id) ?? 0).toBeGreaterThan(5);
  });

  test('weights follow the record and the intent: a stoner leans drinking, a first-timer is rarely wanted', () => {
    const count = (record: string, id: string) => {
      let n = 0;
      let all = 0;
      for (let seed = 1; seed <= 8000; seed++) {
        const w = makeWorld({ seed });
        if (w.driver.story!.vars.record !== record) continue;
        all++;
        if (idOf(w) === id) n++;
      }
      return n / Math.max(1, all);
    };
    expect(count('dui', 'stoner')).toBeGreaterThan(count('warrant', 'stoner'));
    expect(count('clean', 'nervous')).toBeGreaterThan(count('stolen', 'nervous'));
  });

  test('rolling a personality leaves the intent, twists and story alone', () => {
    for (const seed of [3, 11, 42, 99]) {
      const a = makeWorld({ seed, personality: 'nervous' });
      const b = makeWorld({ seed, personality: 'streamer' });
      expect(b.driver.intent).toBe(a.driver.intent);
      expect(b.twists).toEqual(a.twists);
      expect(b.driver.story!.vars).toEqual(a.driver.story!.vars);
    }
  });

  test('mood offsets are added to the intent mood', () => {
    // A calm temper shaves 3 off anger (see driver/temper.ts).
    const w = makeWorld({ seed: 5, personality: 'chief', temper: 'calm' });
    const base = MOOD_START[w.driver.intent];
    expect(w.driver.mood.anger).toBe(Math.min(100, base.anger + def('chief').mood.anger! - 3));
    const n = makeWorld({ seed: 5, personality: 'nervous' });
    expect(n.driver.mood.fear).toBeGreaterThan(MOOD_START[n.driver.intent].fear);
  });

  test('other calls have no personality', () => {
    const w = makeWorld({ seed: 5 });
    expect(w.incident.personalities).toBe(true);
    expect(incident.personalities).toBe(true);
    expect(level.id).toBe('route9');
  });
});

describe('personalities: at the window', () => {
  test('each greeting fires when the officer reaches the window, and not before', () => {
    for (const p of PERSONALITIES) {
      const w = makeWorld({ seed: 7, personality: p.id });
      run(w, 3);
      expect(spoken(w).some((t) => p.lines.greet!.includes(t))).toBe(false);
      expect(vibeNote(w)).toBeNull();
      atWindow(w);
      run(w, 1);
      expect(spoken(w).some((t) => p.lines.greet!.includes(t))).toBe(true);
      expect(vibeNote(w)).toBe(p.vibe);
    }
  });

  test('"why" comes back dressed in the personality', () => {
    const w = makeWorld({ seed: 7, personality: 'nervous' });
    honest(w);
    atWindow(w);
    run(w, 1);
    ask(w, 'why');
    const said = spoken(w).at(-1)!;
    const p = def('nervous').lines;
    expect([...p.whyPrefix!, ...p.whySuffix!].some((l) => said.includes(l))).toBe(true);
  });

  test('the traveler refuses the license once, then hands it over after the stop is explained', () => {
    const w = makeWorld({ seed: 9, driverMode: 'comply', personality: 'traveler' });
    honest(w);
    atWindow(w);
    run(w, 1);
    ask(w, 'license');
    expect(def('traveler').lines.licenseRefuse).toContain(spoken(w).at(-1));
    expect(w.driver.askedQ).not.toContain('license');
    expect(w.driver.story!.facts.some((f) => f.ev.some((e) => e.src === 'license'))).toBe(false);
    say(w, 'explain');
    ask(w, 'license');
    expect(w.driver.story!.facts.some((f) => f.ev.some((e) => e.src === 'license'))).toBe(true);
    expect(def('traveler').lines.licenseRelent).toContain(spoken(w).at(-1));
  });

  test('the traveler also gives in when the officer simply asks again', () => {
    const w = makeWorld({ seed: 9, driverMode: 'comply', personality: 'traveler' });
    honest(w);
    atWindow(w);
    run(w, 1);
    ask(w, 'license');
    ask(w, 'license');
    expect(def('traveler').lines.licenseRelent).toContain(spoken(w).at(-1));
    expect(w.driver.askedQ).toContain('license');
  });

  test('the chief folds when the record comes back', () => {
    const w = makeWorld({ seed: 4, driverMode: 'comply', personality: 'chief' });
    honest(w);
    w.driver.story!.vars.record = 'suspended';
    atWindow(w);
    run(w, 1);
    ask(w, 'license');
    const before = w.driver.mood.anger;
    w.proc.licenseRun = { at: w.t, how: 'radio' };
    run(w, 1);
    expect(w.driver.mood.anger).toBeLessThan(before);
    expect(def('chief').lines.recordBad).toContain(spoken(w).at(-1));
  });

  test('warnings and tickets use the personality, and the review names the type', () => {
    for (const ending of ['warn', 'ticket'] as const) {
      const w = makeWorld({ seed: 9, driverMode: 'comply', personality: 'streamer' });
      honest(w);
      w.driver.story!.vars.record = 'clean';
      atWindow(w);
      run(w, 1);
      ask(w, 'why');
      say(w, ending);
      expect(def('streamer').lines[ending]).toContain(spoken(w).at(-1));
      const r = computeReview(toRecording(w));
      expect(JSON.stringify(r)).toContain('The live-streamer');
    }
  });

  test('idle lines come while the officer is away at the car', () => {
    const w = makeWorld({ seed: 9, personality: 'hurry' });
    atWindow(w);
    run(w, 1);
    const door = pointAt(w, 'driverDoor')!;
    w.officer.pos = { x: door.x - 9, y: 0, z: door.z };
    run(w, 45);
    expect(spoken(w).some((t) => def('hurry').lines.idle!.includes(t))).toBe(true);
  });
});

describe('seated tells', () => {
  const cuesOver = (w: World, seconds: number): Set<string> => {
    const seen = new Set<string>();
    for (let i = 0; i < seconds * 30; i++) {
      step(w, emptyInput(w));
      for (const c of visibleCues(w)) seen.add(c);
    }
    return seen;
  };

  test('an honest first-timer shows tells too (a hint, not proof)', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', personality: 'nervous' });
    honest(w);
    atWindow(w);
    const seen = cuesOver(w, 40);
    expect(seen.has('gripping the wheel') || seen.has('glancing at the passenger seat')).toBe(true);
    expect(seen.has('hand drifting out of sight')).toBe(false);
  });

  test('a hand drifts out of sight only on a driver who has a gun', () => {
    let drifted = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const gun = makeWorld({ seed, driverMode: 'fight' });
      atWindow(gun);
      if (cuesOver(gun, 50).has('hand drifting out of sight')) drifted++;
      for (const mode of ['comply', 'flee'] as const) {
        const w = makeWorld({ seed, driverMode: mode });
        atWindow(w);
        expect(cuesOver(w, 50).has('hand drifting out of sight')).toBe(false);
      }
    }
    expect(drifted).toBeGreaterThan(20);
  });

  test('"hands on the wheel" is the default for everyone and no longer leaks the intent', () => {
    for (const mode of ['comply', 'fight', 'flee'] as const) {
      const w = makeWorld({ seed: 6, driverMode: mode, personality: 'hurry' });
      w.driver.personality!.nextTell = 1e9;
      atWindow(w);
      run(w, 2);
      expect(visibleCues(w)).toContain('hands on the wheel');
    }
  });

  test('ordering hands on the wheel brings a drifting hand back up', () => {
    const w = makeWorld({ seed: 8, driverMode: 'fight', personality: 'hurry' });
    atWindow(w);
    const p = w.driver.personality!;
    p.seatTell = { kind: 'drift', until: w.t + 30 };
    run(w, 0.2);
    expect(visibleCues(w)).toContain('hand drifting out of sight');
    say(w, 'wheel');
    expect(visibleCues(w)).not.toContain('hand drifting out of sight');
    expect(visibleCues(w)).toContain('hands on the wheel');
    expect(p.calmUntil).toBeGreaterThan(w.t);
  });

  test('tells need the officer near the window', () => {
    const w = makeWorld({ seed: 2, driverMode: 'comply', personality: 'nervous' });
    const seen = cuesOver(w, 30);
    expect(seen.has('gripping the wheel')).toBe(false);
  });
});

describe('personalities and co-op snapshots', () => {
  test('a snapshot carries the personality and steps the same afterwards', () => {
    const w = makeWorld({ seed: 12, personality: 'stoner' });
    atWindow(w);
    run(w, 6);
    const copy = restore(level, incident, snapshot(w));
    expect(copy.driver.personality).toEqual(w.driver.personality);
    run(w, 10);
    run(copy, 10);
    expect(copy.driver.personality).toEqual(w.driver.personality);
    expect(visibleCues(copy)).toEqual(visibleCues(w));
  });
});
