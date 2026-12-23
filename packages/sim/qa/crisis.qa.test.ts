import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type DriverMode, type World, type WorldOpts } from '../src/index';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The man by the pond (Dec 23), played straight: every choice, the box cutter put down, and room to breathe. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const talk = (want: string | string[], mode?: DriverMode, more: Partial<WorldOpts> = {}) =>
  talkAt('person-in-crisis', want, mode, undefined, 'park', more);
const ASK = 'Are you thinking about suicide?';
const MEDICS = "Let's wait here for the medics.";
const at = (w: World, text: string) => w.events.findIndex((e) => 'text' in e && e.text === text);

/** Stands `m` metres from him (his far side from the water), saying nothing, for `secs`. */
function stand(m: number, secs: number, mode: DriverMode = 'comply', back?: number): World {
  const w = createWorld(CATALOG.levels['neighborhood']!, callOf('person-in-crisis'), {
    seed: 2,
    driverMode: mode,
    site: 'park',
  });
  for (let i = 0; i < 30 * secs && !w.mission.ended; i++) {
    const far = back !== undefined && at(w, 'Can you go back a little? Please.') >= 0 ? back : m;
    if (w.driver.state !== 'flee') {
      w.officer.pos = { ...w.officer.pos, x: w.driver.pos.x + far * 0.6, z: w.driver.pos.z - far * 0.8 };
    }
    const input = emptyInput(w);
    input.yaw = Math.atan2(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z);
    step(w, input);
  }
  return w;
}

describe('the man by the pond', () => {
  const pond = callOf('person-in-crisis').scenes!.find((s) => s.id === 'pond')!;
  test('every choice is reached and answered', () => {
    for (const n of pond.nodes)
      for (const c of n.fork?.choices ?? []) {
        if (!c.say) continue;
        const w = talk([c.label]);
        expect(said(w), c.label).toContain(c.say);
      }
  });
  test('talked to, he puts it down; medics or the walk to the car both end it well', () => {
    for (const last of [MEDICS, 'Do you want to call her?']) {
      const w = talk([ASK, last]);
      expect(w.mission.flags, last).toContain('bladeDown');
      expect(w.mission.endReason, last).toBe('cleared');
      expect(w.events.some((e) => e.type === 'reach')).toBe(false);
    }
  });
  test('the medics are asked to come in quiet', () => {
    expect(said(talk([ASK, MEDICS]))).toContain('Copy, twelve. Quiet.');
  });
  test('told he has a lot to live for, he says so, and the question comes round again', () => {
    const w = talk(["You've got a lot to live for.", ASK, MEDICS]);
    expect(at(w, 'Yeah. I was. Earlier.')).toBeGreaterThan(at(w, "You don't know me, man."));
    expect(w.mission.flags).toContain('bladeDown');
  });
  test('a man set on fighting only reaches after the wrong thing is said', () => {
    expect(talk([ASK, MEDICS], 'fight').mission.flags).toContain('bladeDown');
    const w = talk(["You've got a lot to live for.", ASK], 'fight');
    expect(w.events.some((e) => e.type === 'reach')).toBe(true);
  });
  test('crowded, he asks for room and goes quiet; given it, he goes on sooner', () => {
    const next = (w: World) => {
      const line = w.events.filter((e) => 'text' in e && e.text);
      const i = line.findIndex((e) => (e as { text: string }).text === 'Can you go back a little? Please.');
      expect(i).toBeGreaterThanOrEqual(0);
      return line[i + 1]!.t - line[i]!.t;
    };
    const stay = next(stand(1.9, 60));
    expect(stay).toBeGreaterThan(6);
    expect(next(stand(1.9, 60, 'comply', 4))).toBeLessThan(stay);
  });
  test('one set on leaving goes when the officer stays on top of him', () => {
    expect(stand(1.9, 40, 'flee').events.some((e) => e.type === 'flee')).toBe(true);
  });
  test('nobody makes a joke of it: no passers-by, whatever the shift rolls', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const w = createWorld(CATALOG.levels['neighborhood']!, callOf('person-in-crisis'), {
        seed,
        driverMode: 'comply',
        site: 'park',
        twists: 'random',
      });
      expect(w.civilians.map((c) => c.id)).toEqual(['jogger']);
    }
  });
});
