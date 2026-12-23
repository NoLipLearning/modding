import { describe, expect, test } from 'vitest';
import { computeReview, emptyInput, step, toRecording, type Recording, type World } from '@ci/sim';
import { aimAtDriver, incident, makeWorld, run, runUntil } from '../../sim/test/helpers';
import {
  buildPlan,
  CUT_TARGET_S,
  cutFootage,
  INTRO_CARD_S,
  MAX_FREEZES,
  pick,
  sceneOf,
  skipAt,
  speechSeconds,
  speedAt,
} from '../src/index';

function scripted(intent: 'fight' | 'comply', shoot: boolean): World {
  const w = makeWorld({ driverMode: intent, seed: 3 });
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  step(w, { ...emptyInput(w), command: 'hands' });
  w.driver.beatAt = w.t;
  runUntil(w, (x) => x.driver.state === 'armed' || x.driver.state === 'holding', 4);
  if (shoot) {
    for (let i = 0; i < 8 && w.driver.state !== 'down'; i++) {
      run(w, 0.6, { ...aimAtDriver(w), aim: true });
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, fire: true });
    }
  }
  run(w, 3);
  return w;
}
function planFor(w: World) {
  const rec = toRecording(w);
  return buildPlan(rec, computeReview(rec), incident.intro);
}

const strings = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];

describe('buildPlan', () => {
  test('talks about the second suspect, and says she, when the event happened to a woman there', () => {
    const base = toRecording(scripted('comply', false));
    const said = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const rec: Recording = {
        ...base,
        seed,
        suspect: 'The Mailbox Bandit',
        extraSexes: ['f'],
        events: [
          ...base.events.filter((e) => e.type !== 'punch'),
          { t: 5, type: 'punch', by: 'officer', phase: 'land', hit: true, compliant: true, si: 1 } as never,
        ],
      };
      const plan = buildPlan(rec, computeReview(rec), incident.intro);
      for (const t of strings(plan)) said.add(t);
    }
    const all = [...said];
    expect(all.some((t) => /second suspect had her hands up/.test(t))).toBe(true);
    expect(all.filter((t) => /the the|bandit had her|second suspect had his/i.test(t))).toEqual([]);
  });

  test('an armed run freezes on the gun, the first round and a reconstruction angle, in time order', () => {
    const plan = planFor(scripted('fight', true));
    const labels = plan.freezes.map((f) => f.label);
    expect(labels).toContain('HANDGUN');
    expect(labels).toContain('FIRST ROUND FIRED');
    expect(plan.freezes.some((f) => f.orbit)).toBe(true);
    const ts = plan.freezes.map((f) => f.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
  });

  test('a phone run labels the item as unknown and later names it a cell phone', () => {
    const plan = planFor(scripted('comply', false));
    const f = plan.freezes.find((x) => x.label === 'UNKNOWN OBJECT');
    expect(f?.text).toContain('cell phone');
    expect(plan.summary.join(' ')).toContain('No weapon was recovered');
  });

  test('every freeze hold is finite and at most 16.4 s, so the video can never stall', () => {
    for (const w of [scripted('fight', true), scripted('comply', true)]) {
      for (const f of planFor(w).freezes) {
        expect(Number.isFinite(f.hold)).toBe(true);
        expect(f.hold).toBeLessThanOrEqual(16.4);
      }
    }
  });

  test('freezes planned after the recording ends are dropped', () => {
    const rec: Recording = {
      seed: 1,
      incidentId: 'traffic-stop',
      frames: [],
      duration: 10,
      intent: 'fight',
      aided: false,
      events: [{ t: 9.8, type: 'down', pos: { x: 0, y: 0, z: 0 }, dead: true, ragdoll: false }],
    };
    const plan = buildPlan(rec, computeReview(rec), incident.intro);
    expect(plan.freezes.every((f) => f.t <= rec.duration)).toBe(true);
  });

  test('playback runs at 1x around events and 4x in quiet stretches', () => {
    const plan = planFor(scripted('fight', true));
    const [a] = plan.windows[0]!;
    expect(speedAt(plan, a + 0.05)).toBe(1);
    const quiet = plan.windows.reduce((m, w) => Math.max(m, w[1]), 0) + 1;
    expect(speedAt(plan, quiet)).toBe(4);
  });
});

describe('video v2 plan', () => {
  test('slow motion precedes freezes, ring highlights mark the key moments, dispatch is the first radio call', () => {
    const plan = planFor(scripted('fight', true));
    const f = plan.freezes.find((x) => !x.orbit)!;
    expect(speedAt(plan, f.t - 0.5)).toBe(0.35);
    expect(plan.highlights.map((h) => h.label)).toContain('Officer fires');
    expect(plan.highlights.some((h) => /reaches|visible/.test(h.label))).toBe(true);
    const ph = planFor(scripted('comply', false));
    expect(ph.highlights.map((h) => h.label)).toContain('Object later identified as a cell phone');
    if (plan.dispatch) expect(plan.dispatch.hold).toBeGreaterThan(plan.dispatch.lines[0]!.at);
  });

  test('timeline has event ticks and ordered chapters starting at Dispatch', () => {
    const plan = planFor(scripted('fight', true));
    expect(plan.markers.map((m) => m.kind)).toEqual(expect.arrayContaining(['command', 'shot']));
    expect(plan.chapters[0]).toEqual({ name: 'Dispatch', t: 0 });
    const ts = plan.chapters.map((c) => c.t);
    expect(ts).toEqual([...ts].sort((a, b) => a - b));
    expect(plan.chapters.map((c) => c.name)).toContain('Escalation');
  });

  test('narration varies by scene and by run', () => {
    expect(sceneOf('welfare-check')).toBe('welfare');
    expect(sceneOf('slumped-driver')).toBe('slumped');
    const seen = new Set([1, 2, 3, 4, 5, 6].map((s) => pick(s, 'k', ['a', 'b', 'c'])));
    expect(seen.size).toBeGreaterThan(1);
    expect(pick(3, 'k', ['a', 'b', 'c'])).toBe(pick(3, 'k', ['a', 'b', 'c']));
  });
});

describe('speechSeconds', () => {
  test('scales with word count and is clamped', () => {
    expect(speechSeconds('one')).toBe(2);
    expect(speechSeconds(Array(26).fill('word').join(' '))).toBeCloseTo(26 / 2.3 + 0.8, 5);
    expect(speechSeconds(Array(500).fill('word').join(' '))).toBe(16);
  });
});

describe('review fixes', () => {
  test('the reconstruction freeze holds long enough for its narration', () => {
    const plan = planFor(scripted('fight', true));
    const orbit = plan.freezes.find((f) => f.orbit)!;
    expect(orbit.hold).toBeGreaterThanOrEqual(speechSeconds(orbit.text) + 0.4 - 1e-9);
  });
});

describe('mission 2 narration', () => {
  test('a knife call names the suspect and the knife, and uses the call clock', async () => {
    const { IncidentSchema, loadLevel } = await import('@ci/shared');
    const { createWorld } = await import('@ci/sim');
    const apartment = loadLevel((await import('../../../content/levels/apartment.json')).default);
    const domestic = IncidentSchema.parse(
      (await import('../../../content/incidents/domestic-3b.json')).default,
    );
    const w = createWorld(apartment, domestic, { seed: 4, driverMode: 'asHappened' });
    w.officer.pos = { x: 2, y: 0, z: 0.9 };
    const face = (x: World) => ({
      yaw: Math.atan2(-(x.driver.pos.x - 2), -(x.driver.pos.z - 0.9)),
      pitch: 0,
    });
    // He talks first (his scene), then runs out of patience with an officer who says nothing.
    runUntil(w, (x) => x.events.some((e) => e.type === 'stab' && e.hit), 140, face);
    for (let i = 0; i < 8 && w.driver.state !== 'down'; i++) {
      run(w, 0.6, { ...aimAtDriver(w), aim: true });
      step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, fire: true });
    }
    run(w, 2);
    const rec: Recording = toRecording(w);
    const plan = buildPlan(rec, computeReview(rec), domestic.intro);
    const labels = plan.freezes.map((f) => f.label);
    expect(labels).toContain('KNIFE');
    expect(labels).toContain('SUSPECT ATTACKS');
    expect(labels.some((l) => l.includes('DRIVER') || l.includes('VEHICLE'))).toBe(false);
    expect(plan.freezes.map((f) => f.text).join(' ')).not.toMatch(/driver|vehicle/i);
    expect(plan.summary).toContain('A kitchen knife was recovered.');
    expect(plan.clock).toBe('23:40:12');
  });
});

describe('highlight cut', () => {
  /** Four minutes of a calm stop: a question or an order every ten seconds, then an arrest. */
  function longTalk(): World {
    const w = makeWorld({ driverMode: 'comply', seed: 5 });
    w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
    w.driver.exitAt = 0;
    w.driver.beatAt = 1e9;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    const lines = ['license', 'name', 'car', 'from', 'going', 'drinking', 'stash'];
    for (let i = 0; i < 24; i++) {
      step(w, { ...emptyInput(w), ...(i % 3 ? { ask: lines[i % lines.length]! } : { command: 'calm' }) });
      run(w, 10);
    }
    step(w, { ...emptyInput(w), command: 'hands' });
    run(w, 3);
    return w;
  }

  test('a long, talky call is cut down to about a minute of footage', () => {
    const w = longTalk();
    const plan = planFor(w);
    expect(plan.duration).toBeGreaterThan(200);
    expect(plan.skips.length).toBeGreaterThan(0);
    expect(cutFootage(plan)).toBeLessThanOrEqual(CUT_TARGET_S + 15);
    // It still opens on the arrival and ends on the last moment.
    expect(skipAt(plan, 1)).toBeUndefined();
    expect(skipAt(plan, plan.duration - 1)).toBeUndefined();
  });

  test('action and freeze frames are never cut', () => {
    const plan = planFor(scripted('fight', true));
    for (const f of plan.freezes) expect(skipAt(plan, f.t), f.label).toBeUndefined();
    for (const s of plan.shots) expect(skipAt(plan, s.t)).toBeUndefined();
  });
});

describe('a short video (Dec 8 playtest: it was boring and too long)', () => {
  test('the title card is brief, nothing plays on black, and the footage is cut to the target', () => {
    for (const w of [scripted('fight', true), scripted('comply', false)]) {
      const plan = planFor(w);
      expect(plan.intro.hold).toBeLessThanOrEqual(INTRO_CARD_S);
      expect(plan.dispatch).toBeUndefined();
      expect(plan.freezes.length).toBeLessThanOrEqual(MAX_FREEZES);
      const stops = plan.freezes.reduce((s, f) => s + f.hold, 0);
      // Title card, footage and freeze frames: about a minute at most before the summary card.
      expect(plan.intro.hold + cutFootage(plan) + stops).toBeLessThan(75);
    }
  });

  test('getting out of the car only stops the video when nothing bigger happens', () => {
    const quiet = planFor(scripted('comply', false));
    const loud = planFor(scripted('fight', true));
    expect(loud.freezes.map((f) => f.label)).not.toContain('DRIVER EXITS VEHICLE');
    // It is still said, over the moving footage.
    expect(
      loud.voiceovers.some((v) =>
        /gets? out|steps? out|exits|leaves the vehicle|decides to get out/.test(v.text),
      ),
    ).toBe(true);
    expect(quiet.freezes.length).toBeGreaterThan(0);
  });
});

test('reconstruction freezes exactly on the logged shot before subsequent movement', () => {
  const w = scripted('fight', true);
  const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer')!;
  expect(planFor(w).freezes.find((f) => f.orbit)?.t).toBe(shot.t);
});

test('first-shot snapshot survives damage, followed by the actual drop', () => {
  const w = scripted('fight', true);
  const shot = w.events.find((e) => e.type === 'shot' && e.by === 'officer')!;
  const f = w.frames.find((x) => x.t === shot.t)!;
  expect(f.atShot?.driver.gunOut).toBe(true);
  expect(f.atShot?.groundGun.visible).toBe(false);
  expect(w.frames.some((x) => x.t >= shot.t && !x.driver.gunOut && x.groundGun.visible)).toBe(true);
});
