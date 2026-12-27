import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  addOfficer,
  BEATS,
  createWorld,
  emptyInput,
  FLOOR_GAP,
  INTERRUPT_GRACE,
  issueCommand,
  LIE_BEAT,
  lineSeconds,
  REMARK_KEEP,
  stateHash,
  step,
  stepAll,
  type World,
} from '../src/index';
import { say } from '../src/dialogue/floor';
import { driverSay } from '../src/driver/actions';
import { heard, incident, level, makeWorld, run } from './helpers';

type Spoken = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' | 'radio' }>;
const lines = (w: World) =>
  w.events.filter((e): e is Spoken => ['speak', 'cmd', 'ask', 'radio'].includes(e.type));
const isRadio = (e: Spoken) => e.type === 'radio' || (e.type === 'speak' && e.who === 'dispatch');
/** Pairs of lines in the same lane (the scene, or the radio) that are being said at the same moment. */
function overlaps(w: World): [Spoken, Spoken][] {
  const cuts = w.events.filter((e) => e.type === 'cutOff');
  const end = (e: Spoken) => {
    const cut = cuts.find((c) => c.t > e.t && c.t < e.t + e.dur! && !!c.radio === isRadio(e));
    return cut ? cut.t : e.t + e.dur!;
  };
  const out: [Spoken, Spoken][] = [];
  const all = lines(w);
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) if (isRadio(a) === isRadio(b) && b.t < end(a) - 1e-6) out.push([a, b]);
  });
  return out;
}
/** The driver out of the car, the officer at arm's length, nobody mid-line. */
function talking(opts: Parameters<typeof makeWorld>[0] = {}): World {
  const w = makeWorld(opts);
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  heard(w, 0, true);
  return w;
}

describe('line lengths', () => {
  test('a recorded line is as long as its clip, any other line as long as its words take', () => {
    // "Police! Show me your hands!" has an officer clip of about one and a half seconds (VoxCPM, Dec 23).
    expect(lineSeconds('Police! Show me your hands!', 'officer')).toBeGreaterThan(1.2);
    expect(lineSeconds('Police! Show me your hands!', 'officer')).toBeLessThan(4);
    const made = 'a line nobody has ever recorded for this game at all';
    expect(lineSeconds(made, 'driver')).toBeCloseTo(11 / 2.7 + 0.35, 1);
    expect(lineSeconds('Zzq.', 'driver')).toBe(0.9); // a short line nobody recorded gets the 0.9 s floor
  });

  test('every spoken event says how long it lasts', () => {
    const w = talking();
    step(w, { ...emptyInput(w), ask: 'name' });
    heard(w);
    expect(lines(w).length).toBeGreaterThan(2);
    for (const e of lines(w)) expect(e.dur, e.text).toBeGreaterThan(0);
  });
});

describe('who has the floor', () => {
  test('an answer starts when the question has been asked, a breath later', () => {
    const w = talking();
    const from = w.events.length;
    step(w, { ...emptyInput(w), ask: 'name' });
    heard(w);
    const [q, a] = lines(w).filter((e) => w.events.indexOf(e) >= from);
    expect(q!.type).toBe('ask');
    expect(a).toMatchObject({ type: 'speak', who: 'driver' });
    // The pause before it is the person's own (step 3): never shorter than a breath.
    const [lo, hi] = BEATS[w.driver.temper.kind];
    expect(a!.t).toBeGreaterThanOrEqual(q!.t + q!.dur! + Math.min(lo, FLOOR_GAP) - 0.04);
    expect(a!.t).toBeLessThan(q!.t + q!.dur! + hi + LIE_BEAT[1] + 0.1);
    // The answer was ready the moment he was asked; it waited for its turn.
    expect(a!.wait).toBeGreaterThan(1);
  });

  test('the dead say nothing: a line waiting or coming from a dead suspect is dropped', () => {
    const w = talking();
    heard(w);
    driverSay(w, 'Can I go now?');
    driverSay(w, 'Seriously, officer?');
    w.driver.hp = 0;
    const from = w.events.length;
    run(w, 10);
    driverSay(w, 'Hello?');
    run(w, 10);
    expect(
      lines(w).filter((e) => w.events.indexOf(e) >= from && e.type === 'speak' && e.who === 'driver'),
    ).toEqual([]);
  });

  test('two people at the scene never talk at once, whatever is thrown at them', () => {
    const w = talking();
    const ids = ['name', 'license', 'from', 'why', 'whose', 'drink'];
    for (let i = 0; i < 40 * 30; i++) {
      const press = i % 40 === 0 ? { ask: ids[(i / 40) % ids.length]! } : {};
      step(w, { ...emptyInput(w), ...press });
      if (i % 150 === 75) driverSay(w, 'Can I go now?');
    }
    heard(w, 0, true);
    expect(overlaps(w)).toEqual([]);
  });

  test('the radio is its own lane: dispatch can talk while people at the scene do', () => {
    const w = talking();
    say(w, { type: 'radio', text: 'Unit 12, status check.' });
    say(w, { type: 'speak', who: 'driver', text: 'Is that about me?' });
    const [r, d] = lines(w).slice(-2);
    expect(r!.t).toBe(d!.t);
    // A second radio call waits for the first.
    say(w, { type: 'radio', text: 'Unit 12, respond.' });
    heard(w, 0, true);
    const last = lines(w).at(-1)!;
    expect(last.t).toBeGreaterThanOrEqual(r!.t + r!.dur!);
  });

  test('dispatch does not say the ambulance is en route once the medics are standing there', () => {
    const said = (lines: number) => {
      const w = makeWorld({ driverMode: 'comply' });
      run(w, 2);
      for (let i = 0; i < lines; i++)
        say(w, { type: 'radio', text: `Dispatch reads out line number ${i} of the plates.` });
      issueCommand(w, 'ems');
      run(w, 90);
      expect(w.events.some((e) => e.type === 'emsArrived')).toBe(true);
      return w.events.some((e) => e.type === 'radio' && /Medic 7 is en route/.test(e.text));
    };
    expect(said(1)).toBe(true);
    // Ten lines take longer than the ambulance.
    expect(said(10)).toBe(false);
  });

  test('a passing remark is said if a gap comes soon, and let go if it does not', () => {
    const w = talking();
    w.k9 = null; // a K9 unit calling in would fill the gap
    const long = 'word '.repeat(60).trim();
    say(w, { type: 'speak', who: 'driver', text: long });
    say(w, { type: 'speak', who: 'civilian', civ: 'x', text: 'Never mind me.' }, { how: 'remark' });
    heard(w);
    expect(lineSeconds(long, 'driver')).toBeGreaterThan(REMARK_KEEP);
    expect(w.floor.dropped).toBeGreaterThanOrEqual(1);
    expect(lines(w).some((e) => e.text === 'Never mind me.')).toBe(false);
    // With room, it is said.
    say(w, { type: 'speak', who: 'driver', text: 'Short one.' });
    say(w, { type: 'speak', who: 'civilian', civ: 'x', text: 'Never mind me.' }, { how: 'remark' });
    heard(w);
    expect(lines(w).some((e) => e.text === 'Never mind me.')).toBe(true);
  });

  test('a shouted order cuts in: the speaker stops mid-word and what was waiting is dropped', () => {
    const w = talking();
    say(w, { type: 'speak', who: 'driver', text: 'word '.repeat(40).trim() });
    say(w, { type: 'speak', who: 'civilian', civ: 'x', text: 'And another thing.' });
    run(w, 1.5);
    const before = w.events.length;
    step(w, { ...emptyInput(w), command: 'hands' });
    const made = w.events.slice(before);
    expect(made.find((e) => e.type === 'cutOff')).toMatchObject({ who: 'driver' });
    expect(lines(w).some((e) => e.text === 'And another thing.')).toBe(false);
    const order = made.find((e) => e.type === 'cmd')!;
    expect(order.t).toBe(w.t);
    expect(w.floor.cuts).toBe(1);
    heard(w);
    expect(lines(w).some((e) => e.text === 'And another thing.')).toBe(false);
    expect(overlaps(w)).toEqual([]);
  });

  test('a key pressed while the officer is still talking is kept and said when he finishes', () => {
    const w = talking();
    step(w, { ...emptyInput(w), ask: 'name' });
    run(w, 0.3);
    step(w, { ...emptyInput(w), ask: 'from' });
    expect(lines(w).filter((e) => e.type === 'ask')).toHaveLength(1);
    heard(w);
    const asks = lines(w).filter((e) => e.type === 'ask');
    expect(asks.map((e) => (e as { id: string }).id)).toEqual(['name', 'from']);
    // Question, answer, question, answer: each pair stays together.
    const scene = lines(w).filter((e) => !isRadio(e));
    const first = scene.indexOf(asks[0]!);
    expect(
      scene
        .slice(first, first + 4)
        .map((e) => (e.type === 'ask' ? 'ask' : `${e.type}:${'who' in e ? e.who : ''}`)),
    ).toEqual(['ask', 'speak:driver', 'ask', 'speak:driver']);
  });

  test('a question over an answer cuts in at once (step 4); with a moment left he lets them finish', () => {
    const w = talking();
    say(w, { type: 'speak', who: 'driver', text: 'word '.repeat(40).trim() });
    run(w, 1);
    step(w, { ...emptyInput(w), ask: 'name' });
    expect(lines(w).filter((e) => e.type === 'ask')).toHaveLength(1);
    expect(w.events.some((e) => e.type === 'cutOff' && e.who === 'driver')).toBe(true);
    heard(w);
    expect(overlaps(w)).toEqual([]);
    // The last half second of a line is not worth cutting off.
    const cuts = w.events.filter((e) => e.type === 'cutOff').length;
    say(w, { type: 'speak', who: 'driver', text: 'One two three.' });
    const line = lines(w).at(-1)!;
    run(w, line.dur! - INTERRUPT_GRACE + 0.1);
    w.mission.cmdReadyAt = 0;
    step(w, { ...emptyInput(w), ask: 'from' });
    expect(w.events.filter((e) => e.type === 'cutOff')).toHaveLength(cuts);
    heard(w);
    const asked = [...lines(w)].reverse().find((e) => e.type === 'ask')!;
    expect(asked.t).toBeGreaterThanOrEqual(line.t + line.dur!);
    expect(overlaps(w)).toEqual([]);
  });

  test('a pat-down or a radio call happens at once even mid-sentence; only the words wait', () => {
    const w = talking();
    step(w, { ...emptyInput(w), ask: 'name' });
    run(w, 0.2);
    w.mission.cmdReadyAt = 0;
    step(w, { ...emptyInput(w), command: 'backup' });
    expect(w.proc.backupCalled).toBe(true);
    expect(w.floor.waiting.some((x) => x.e.type === 'cmd')).toBe(true);
  });
});

describe('the same for every player', () => {
  const twoOfficers = (seed: number) => {
    const w = createWorld(level, incident, { seed, driverMode: 'comply' });
    addOfficer(w);
    w.driver.exitAt = 0;
    for (let i = 0; i < 120; i++) stepAll(w, [emptyInput(w, 0), emptyInput(w, 1)]);
    w.officers[0]!.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
    w.officers[1]!.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z - 0.6 };
    w.driver.beatAt = 9999;
    return w;
  };
  const script = (w: World) => {
    const ids = ['name', 'license', 'from', 'why'];
    for (let i = 0; i < 30 * 30; i++) {
      const a = { ...emptyInput(w, 0), ...(i % 70 === 10 ? { ask: ids[Math.floor(i / 70) % 4]! } : {}) };
      const b = { ...emptyInput(w, 1), ...(i % 110 === 50 ? { command: 'calm' as const } : {}) };
      stepAll(w, [a, b]);
    }
  };

  test('two runs of the same call start every line on the same tick, and the hashes match', () => {
    const a = twoOfficers(7);
    const b = twoOfficers(7);
    script(a);
    script(b);
    const sched = (w: World) => lines(w).map((e) => `${e.t.toFixed(3)} ${e.dur} ${e.oi ?? 0} ${e.text}`);
    expect(sched(a)).toEqual(sched(b));
    expect(sched(a).length).toBeGreaterThan(8);
    expect(stateHash(a)).toBe(stateHash(b));
    expect(overlaps(a)).toEqual([]);
  });

  test("the second officer's lines carry his number, also when they had to wait", () => {
    const w = twoOfficers(7);
    script(w);
    const calm = lines(w).filter((e) => e.type === 'cmd' && e.id === 'calm');
    expect(calm.length).toBeGreaterThan(0);
    for (const e of calm) expect(e.oi).toBe(1);
    expect(
      lines(w)
        .filter((e) => e.type === 'ask')
        .every((e) => !e.oi),
    ).toBe(true);
  });

  test('a world saved mid-conversation carries on exactly', () => {
    const w = talking();
    step(w, { ...emptyInput(w), ask: 'name' });
    run(w, 0.5);
    const copy = JSON.parse(JSON.stringify({ floor: w.floor })) as { floor: World['floor'] };
    expect(copy.floor.waiting.length).toBe(w.floor.waiting.length);
    expect(copy.floor.waiting.length).toBeGreaterThan(0);
  });
});
