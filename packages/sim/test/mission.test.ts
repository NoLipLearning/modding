import { describe, expect, test } from 'vitest';
import { IncidentSchema, type Incident, type SimEvent } from '@ci/shared';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import {
  checkCondition,
  computeReview,
  createWorld,
  emptyInput,
  endMission,
  step,
  toRecording,
  type World,
} from '../src/index';
import { level, makeWorld, run } from './helpers';

const objectives = (w: World) =>
  w.events.flatMap((e) => (e.type === 'objective' ? [`${e.id}:${e.status}`] : []));

function withData(extra: Partial<Incident>): Incident {
  return IncidentSchema.parse({ ...incidentJson, ...extra });
}

function cuffProne(w: World): void {
  w.driver.state = 'prone';
  w.driver.pos = { x: 0, y: 0, z: 5 };
  w.officer.pos = { x: 0, y: 0, z: 4 };
  run(w, 1.7, { interact: true });
  expect(w.driver.state).toBe('cuffed');
}

describe('scenario data', () => {
  test('bad conditions are caught when the content loads', () => {
    expect(() =>
      withData({ objectives: [{ id: 'x', text: 'x', done: { event: 'nope' } }] } as never),
    ).toThrow();
    expect(() => withData({ triggers: [{ id: 't', when: { after: 1 }, do: [] }] })).toThrow();
  });

  test('unknown spawn points are a content error', () => {
    const inc = withData({ roles: { driver: { exitAfter: [22, 30], seat: 'roof' } } });
    expect(() => createWorld(level, inc, { seed: 1, driverMode: 'comply' })).toThrow(/roof/);
  });

  test('roles can start at other level points', () => {
    const inc = withData({ roles: { driver: { exitAfter: [22, 30] }, officer: { start: 'driverStand' } } });
    const w = createWorld(level, inc, { seed: 1, driverMode: 'comply' });
    expect(w.officer.pos).toEqual(level.points.driverStand);
  });
});

describe('conditions', () => {
  const push = (w: World, e: SimEvent) => w.events.push(e);

  test('events match by type, fields and count', () => {
    const w = makeWorld();
    const cmd = (id: 'out' | 'license', group: 'order' | 'talk'): SimEvent => ({
      t: 0,
      type: 'cmd',
      id,
      text: '',
      group,
    });
    expect(checkCondition(w, { event: 'cmd' })).toBe(false);
    push(w, cmd('out', 'order'));
    expect(checkCondition(w, { event: 'cmd', where: { group: 'talk' } })).toBe(false);
    expect(checkCondition(w, { event: 'cmd', where: { group: 'order', id: 'out' } })).toBe(true);
    expect(checkCondition(w, { event: 'cmd', count: 2 })).toBe(false);
    push(w, cmd('license', 'talk'));
    expect(checkCondition(w, { event: 'cmd', count: 2 })).toBe(true);
  });

  test('time, state, place, flags and logic', () => {
    const w = makeWorld();
    expect(checkCondition(w, { after: 1 })).toBe(false);
    run(w, 1.1);
    expect(checkCondition(w, { after: 1 })).toBe(true);
    expect(checkCondition(w, { state: ['in_car'] })).toBe(true);
    expect(checkCondition(w, { near: 'playerStart', radius: 0.5 })).toBe(true);
    expect(checkCondition(w, { near: 'driverSeat', radius: 0.5 })).toBe(false);
    expect(checkCondition(w, { near: 'noSuchPoint', radius: 99 })).toBe(false);
    expect(checkCondition(w, { flag: 'x' })).toBe(false);
    w.mission.flags.push('x');
    expect(checkCondition(w, { all: [{ flag: 'x' }, { after: 1 }] })).toBe(true);
    expect(checkCondition(w, { any: [{ flag: 'y' }, { state: ['fleeing'] }] })).toBe(false);
    expect(checkCondition(w, { not: { flag: 'y' } })).toBe(true);
  });
});

describe('triggers', () => {
  test('fire once, in order, and can set flags, talk and end the call', () => {
    const inc = withData({
      triggers: [
        { id: 'a', when: { after: 0.5 }, do: [{ flag: 'early' }, { radio: 'Unit 12, check in.' }] },
        { id: 'b', when: { flag: 'early' }, do: [{ say: { who: 'driver', text: 'Is there a problem?' } }] },
        { id: 'c', when: { after: 2 }, do: [{ end: 1, reason: 'timeUp' }] },
      ],
    });
    const w = createWorld(level, inc, { seed: 1, driverMode: 'comply' });
    run(w, 1);
    const fired = w.events.flatMap((e) => (e.type === 'trigger' ? [e.id] : []));
    expect(fired).toEqual(['a', 'b']);
    expect(w.events.some((e) => e.type === 'radio' && e.text === 'Unit 12, check in.')).toBe(true);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(true);
    run(w, 1.2);
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endReason).toBe('timeUp');
    run(w, 3);
    expect(w.events.filter((e) => e.type === 'trigger')).toHaveLength(3);
  });

  test('the traffic stop backup update plays once if the call is still going', () => {
    const w = makeWorld();
    w.driver.exitAt = 999;
    w.driver.beatAt = 999;
    run(w, 140);
    const lines = w.events.filter((e) => e.type === 'radio' && e.text.startsWith('Unit 14 is two'));
    expect(lines).toHaveLength(1);
  });
});

describe('objectives', () => {
  test('a clean arrest completes every objective and the review lists them', () => {
    const w = makeWorld();
    step(w, { ...emptyInput(w), command: 'out' });
    run(w, 0.2);
    expect(objectives(w)).toEqual(['contact:done']);
    cuffProne(w);
    step(w, { ...emptyInput(w), command: 'search' });
    run(w, 1);
    step(w, { ...emptyInput(w), clear: true });
    run(w, 1);
    expect(w.mission.endReason).toBe('cleared');
    expect(objectives(w)).toEqual(['contact:done', 'custody:done', 'search:done', 'home:done']);
    const r = computeReview(toRecording(w));
    expect(r.objectives.map((o) => o.status)).toEqual(['done', 'done', 'done', 'done']);
    expect(r.objectives[1]!.text).toBe('Take the driver into custody');
  });

  test('an officer death fails what is left; so does a failed optional one', () => {
    const w = makeWorld();
    w.officer.hp = 0;
    w.officer.alive = false;
    w.events.push({ t: w.t, type: 'officerDown' });
    endMission(w, 5, 'officerDown');
    run(w, 0.1);
    expect(objectives(w)).toEqual(['custody:failed', 'search:failed', 'home:failed', 'contact:failed']);
  });

  test('skipping an optional objective leaves it open, not failed', () => {
    const w = makeWorld();
    step(w, { ...emptyInput(w), command: 'out' });
    cuffProne(w);
    step(w, { ...emptyInput(w), clear: true });
    run(w, 1);
    const r = computeReview(toRecording(w));
    expect(r.objectives.find((o) => o.id === 'search')!.status).toBe('open');
    expect(r.objectives.find((o) => o.id === 'home')!.status).toBe('done');
  });

  test('objectives never change the score', () => {
    const w = makeWorld();
    step(w, { ...emptyInput(w), command: 'out' });
    cuffProne(w);
    step(w, { ...emptyInput(w), clear: true });
    run(w, 1);
    const rec = toRecording(w);
    const plain = { ...rec, events: rec.events.filter((e) => e.type !== 'objective'), objectives: [] };
    expect(computeReview(rec).score).toBe(computeReview(plain).score);
  });
});
