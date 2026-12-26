import { describe, expect, test } from 'vitest';
import {
  addOfficer,
  checkCondition,
  computeReview,
  createWorld,
  emptyInput,
  focusOfficer,
  fromWire,
  predictOfficer,
  toWire,
  viewAs,
  MAX_OFFICERS,
  OFFICER_RADIUS,
  removeOfficer,
  restore,
  snapshot,
  stateHash,
  step,
  stepAll,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { driverReady, incident, level, makeWorld } from './helpers';

const idle = (w: World) => w.officers.map((_o, i) => emptyInput(w, i));
function runAll(w: World, seconds: number, inputs: (w: World) => Partial<PlayerInput>[] = () => []): void {
  for (let k = 0; k < Math.round(seconds * 30); k++)
    stepAll(
      w,
      idle(w).map((base, i) => ({ ...base, ...(inputs(w)[i] ?? {}) })),
    );
}
const dist = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

describe('co-op: several officers on one call', () => {
  test('up to five officers join, each on a clear spot of their own', () => {
    const w = makeWorld();
    for (let i = 1; i < MAX_OFFICERS; i++) expect(addOfficer(w)).toBe(i);
    expect(() => addOfficer(w)).toThrow(/at most 5/);
    expect(w.officers.map((o) => o.name)).toEqual([undefined, 'Unit 2', 'Unit 3', 'Unit 4', 'Unit 5']);
    for (let i = 0; i < w.officers.length; i++)
      for (let j = i + 1; j < w.officers.length; j++)
        expect(dist(w.officers[i]!.pos, w.officers[j]!.pos)).toBeGreaterThan(0.6);
    expect(w.officer).toBe(w.officers[0]);
  });

  test('one officer through stepAll is exactly the solo step', () => {
    const a = makeWorld({ seed: 7, driverMode: 'fight' });
    const b = makeWorld({ seed: 7, driverMode: 'fight' });
    for (let i = 0; i < 400; i++) {
      const input = {
        ...emptyInput(a),
        move: { x: 0, z: i < 60 ? -1 : 0 },
        command: i === 90 ? ('out' as const) : undefined,
      };
      step(a, input);
      stepAll(b, [input]);
    }
    expect(stateHash(b)).toBe(stateHash(a));
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
  });

  test('each officer moves on their own input, and they never walk through each other', () => {
    const w = makeWorld();
    addOfficer(w, 'Ramirez');
    const start = w.officers.map((o) => ({ ...o.pos }));
    runAll(w, 1, () => [{ move: { x: 0, z: -1 } }, {}]);
    expect(dist(w.officers[0]!.pos, start[0]!)).toBeGreaterThan(1);
    expect(dist(w.officers[1]!.pos, start[1]!)).toBeLessThan(0.01);
    // Walk the second officer straight into the first.
    const o0 = w.officers[0]!;
    const o1 = w.officers[1]!;
    o1.pos = { x: o0.pos.x + 1.5, y: 0, z: o0.pos.z };
    o1.yaw = Math.PI / 2; // facing -x, toward officer 0
    runAll(w, 1.5, (x) => [{}, { move: { x: 0, z: 1 }, yaw: x.officers[1]!.yaw }]);
    expect(dist(o0.pos, o1.pos)).toBeGreaterThanOrEqual(OFFICER_RADIUS * 2 - 1e-6);
  });

  test('what the second officer does is tagged as theirs', () => {
    const w = makeWorld();
    addOfficer(w);
    runAll(w, 0.1, () => [{}, { command: 'out' }]);
    const cmd = w.events.find((e) => e.type === 'cmd');
    expect(cmd?.oi).toBe(1);
    runAll(w, 3);
    runAll(w, 0.1, () => [{ command: 'hands' }, {}]);
    const mine = w.events.filter((e) => e.type === 'cmd').pop();
    expect(mine?.oi).toBeUndefined();
  });

  test('the suspect turns on the nearest officer, and the call goes on while one is still up', () => {
    const w = driverReady('fight', 'armed');
    addOfficer(w);
    const far = w.officers[0]!;
    const near = w.officers[1]!;
    far.pos = { x: w.driver.pos.x - 12, y: 0, z: w.driver.pos.z + 6 };
    near.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z - 2 };
    near.hp = 1;
    expect(focusOfficer(w)).toBe(1);
    for (let k = 0; k < 20 * 30 && near.alive; k++) stepAll(w, idle(w));
    expect(near.alive).toBe(false);
    expect(far.alive).toBe(true);
    const down = w.events.find((e) => e.type === 'officerFell');
    expect(down?.oi).toBe(1);
    expect(near.down).toBeDefined();
    expect(w.mission.ended).toBe(false);
    // Now he turns on the one left; when they go down too, the call is lost.
    expect(focusOfficer(w)).toBe(0);
    far.hp = 1;
    far.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z + 2 };
    for (let k = 0; k < 20 * 30 && far.alive; k++) stepAll(w, idle(w));
    expect(far.alive).toBe(false);
    // Both on the ground with nobody to help: the call is lost once they are out (here they give up).
    expect(w.mission.ended).toBe(false);
    stepAll(
      w,
      idle(w).map((i) => ({ ...i, clear: true })),
    );
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endReason).toBe('officerDown');
  });

  test('"near" conditions count any officer on the call', () => {
    const w = makeWorld();
    addOfficer(w);
    const car = w.officers[0]!.pos;
    w.officers[0]!.pos = { x: car.x + 40, y: 0, z: car.z };
    w.officers[1]!.pos = { ...car };
    expect(checkCondition(w, { near: 'playerStart', radius: 1 })).toBe(true);
  });

  test('the recording carries every bodycam and the officers names', () => {
    const w = makeWorld();
    addOfficer(w, 'Ramirez');
    addOfficer(w);
    runAll(w, 0.5);
    const rec = toRecording(w);
    expect(rec.officers).toEqual(['Unit 1', 'Ramirez', 'Unit 3']);
    const f = rec.frames[rec.frames.length - 1]!;
    expect(f.others).toHaveLength(2);
    expect(f.others![0]!.pos).toEqual(w.officers[1]!.pos);
    // A solo recording stays as it was.
    const solo = makeWorld();
    step(solo, emptyInput(solo));
    expect(toRecording(solo).officers).toBeUndefined();
    expect(solo.frames[0]!.others).toBeUndefined();
  });

  test('a co-op snapshot restores with the host still the acting officer, and resumes exactly', () => {
    const a = makeWorld({ seed: 3, driverMode: 'fight' });
    a.driver.exitAt = 2;
    addOfficer(a);
    addOfficer(a);
    const script = (w: World): Partial<PlayerInput>[] => [
      { move: { x: 0, z: -1 } },
      { move: { x: 0.5, z: -1 }, yaw: w.officers[1]!.yaw },
      { command: w.tick % 90 === 0 ? 'hands' : undefined },
    ];
    runAll(a, 3, script);
    const snap = JSON.parse(JSON.stringify(snapshot(a))) as ReturnType<typeof snapshot>;
    const b = restore(level, incident, snap);
    expect(b.officer).toBe(b.officers[0]);
    expect(b.officers).toHaveLength(3);
    runAll(a, 4, script);
    runAll(b, 4, script);
    expect(stateHash(b)).toBe(stateHash(a));
    expect(JSON.stringify(b.events)).toBe(JSON.stringify(a.events));
  });

  test('a player who leaves is taken off the call; the host stays', () => {
    const w = createWorld(level, incident, { seed: 1, driverMode: 'comply' });
    addOfficer(w);
    addOfficer(w);
    removeOfficer(w, 1);
    expect(w.officers).toHaveLength(2);
    expect(w.officers[1]!.name).toBe('Unit 3');
    expect(() => removeOfficer(w, 0)).toThrow();
    runAll(w, 0.2);
    expect(w.frames[w.frames.length - 1]!.others).toHaveLength(1);
  });
});

describe('co-op: what a player sees between ticks', () => {
  test('viewAs points the HUD at your own officer, and the next tick is unaffected', () => {
    const a = makeWorld({ seed: 2 });
    const b = makeWorld({ seed: 2 });
    addOfficer(a);
    addOfficer(b);
    viewAs(b, 1);
    expect(b.officer).toBe(b.officers[1]);
    stepAll(a, idle(a));
    stepAll(b, idle(b));
    expect(stateHash(b)).toBe(stateHash(a));
  });

  test("predictOfficer moves a copy through inputs the server hasn't used, leaving the world alone", () => {
    const w = makeWorld();
    addOfficer(w);
    const before = stateHash(w);
    const at = { ...w.officers[1]!.pos };
    const walk = { ...emptyInput(w, 1), move: { x: 0, z: -1 } };
    const ghost = predictOfficer(w, 1, Array(15).fill(walk));
    expect(dist(ghost.pos, at)).toBeGreaterThan(0.5);
    expect(w.officers[1]!.pos).toEqual(at);
    expect(w.officer).toBe(w.officers[0]);
    expect(stateHash(w)).toBe(before);
    // The same inputs stepped for real land exactly where the prediction said.
    for (let k = 0; k < 15; k++) stepAll(w, [emptyInput(w, 0), walk]);
    expect(dist(w.officers[1]!.pos, ghost.pos)).toBeLessThan(1e-9);
  });

  test('a jump guessed ahead of the server leaves the world alone too, so it still happens', () => {
    const [w, server] = [makeWorld(), makeWorld()];
    for (const x of [w, server]) {
      addOfficer(x);
      stepAll(x, idle(x));
    }
    const jump = { ...emptyInput(w, 1), jump: true };
    // A few frames are drawn before the server's tick with the press in it comes back.
    for (let k = 0; k < 4; k++) expect(predictOfficer(w, 1, [jump, jump]).pos.y).toBeGreaterThan(0.05);
    expect(w.events.filter((e) => e.type === 'jump')).toHaveLength(0);
    for (const x of [w, server]) for (let k = 0; k < 3; k++) stepAll(x, [emptyInput(x, 0), jump]);
    expect(w.officers[1]!.pos.y).toBeGreaterThan(0.1);
    expect(w.officers[1]!.jump).toEqual(server.officers[1]!.jump);
    expect(w.events).toEqual(server.events);
    expect(stateHash(w)).toBe(stateHash(server));
  });

  test('inputs survive the trip over the wire', () => {
    const w = makeWorld();
    const input: PlayerInput = {
      ...emptyInput(w),
      move: { x: 0.5, z: -1 },
      yaw: 1.23456789,
      aim: true,
      fire: true,
      weapon: 2,
      command: 'hands',
      lean: -1,
      kick: true,
    };
    const back = fromWire(JSON.parse(JSON.stringify(toWire(input))) as ReturnType<typeof toWire>);
    expect(back).toEqual({ ...input, yaw: 1.2346 });
    expect(JSON.stringify(toWire(emptyInput(w))).length).toBeLessThan(25);
  });
});

describe('co-op: the review', () => {
  test('each officer is graded on what they did, under their name', () => {
    const w = driverReady('fight', 'armed');
    addOfficer(w, 'Sam');
    const d = w.driver.pos;
    const sam = w.officers[1]!;
    sam.pos = { x: d.x + 3, y: 0, z: d.z + 3 };
    const aim = () => {
      const dx = w.driver.pos.x - sam.pos.x;
      const dz = w.driver.pos.z - sam.pos.z;
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(0.82 - 1.38, Math.hypot(dx, dz)), aim: true };
    };
    runAll(w, 0.6, () => [{}, aim()]);
    runAll(w, 1 / 30, () => [{}, { ...aim(), fire: true }]);
    runAll(w, 0.2);
    const r = computeReview(toRecording(w));
    expect(r.officers?.map((o) => o.name)).toEqual(['Unit 1', 'Sam']);
    expect(r.officers![0]!.shots).toBe(0);
    expect(r.officers![1]!.shots).toBe(1);
    expect(r.shots).toBe(1);
    expect(computeReview(toRecording(makeWorld())).officers).toBeUndefined();
  });
});
