import { describe, expect, test } from 'vitest';
import type { SimEvent, Temper } from '@ci/shared';
import {
  createWorld,
  emptyInput,
  OVERSHARE_ODDS,
  PROMPT_EVERY,
  PROMPT_MAX,
  PROMPT_S,
  SILENCE_CALM_S,
  SILENCE_MOOD,
  SILENCE_S,
  stateHash,
  step,
  type World,
} from '../src/index';
import { quietLines, STRAIGHT_CALLS } from '../src/dialogue/silence';
import { COMMON } from '../src/dialogue/story';
import { CATALOG } from './content';
import { aimAtDriver, heard, makeWorld, run } from './helpers';

const TEMPERS: Temper[] = ['calm', 'nervous', 'drunk', 'hostile'];
const of = <T extends SimEvent['type']>(w: World, type: T) =>
  w.events.filter((e): e is Extract<SimEvent, { type: T }> => e.type === type);
const unslur = (w: World, lists: readonly string[]) => (w.driver.temper.kind === 'drunk' ? null : lists);

/** Out of the car, face to face, nothing being said. */
function talking(temper: Temper, seed = 1): World {
  const w = makeWorld({ seed, temper });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  // Silence on its own: the things they bring up themselves (step 6) are tested in unasked.test.ts.
  w.floor.unasked.nextAt = 9999;
  heard(w, 0, true);
  return w;
}
const look = (w: World) => ({ ...emptyInput(w), ...aimAtDriver(w) });
/**
 * Looks at them and says nothing for `seconds`. People calm down when nothing is happening, which
 * would change the mood under test, so `pin` holds it.
 */
function stare(w: World, seconds: number, pin?: Temper): void {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) {
    if (pin) w.driver.temper.kind = pin;
    // No idle remark of their own in the meantime: that would fill the quiet first.
    w.driver.speakAt = 1e9;
    step(w, look(w));
  }
}
/** Asks one thing, hears the answer out, then just looks at them. */
function askThenStare(w: World, seconds: number, pin?: Temper, ask = 'name'): void {
  step(w, { ...look(w), ask });
  heard(w);
  stare(w, seconds, pin);
}

describe('silence is a move', () => {
  for (const temper of TEMPERS) {
    test(`a ${temper} person with nothing to hide answers the quiet the ${temper} way`, () => {
      const w = talking(temper);
      for (const f of w.driver.story!.facts) f.lying = false;
      const mood = { ...w.driver.mood };
      const wait = temper === 'calm' ? SILENCE_CALM_S : SILENCE_S;
      askThenStare(w, wait - 0.5, temper);
      expect(of(w, 'silence')).toEqual([]);
      const before = { ...w.driver.mood };
      stare(w, 1, temper);
      expect(of(w, 'silence')).toMatchObject([{ kind: 'move', mood: temper }]);
      const line = w.events.at(-1)!;
      expect(line).toMatchObject({ type: 'speak', who: 'driver' });
      const list = unslur(w, quietLines(w.incident.id, temper));
      if (list) expect(list).toContain((line as { text: string }).text);
      expect(w.driver.mood.anger - before.anger).toBeGreaterThanOrEqual(SILENCE_MOOD[temper].anger - 1);
      if (temper === 'hostile') expect(w.driver.mood.anger).toBeGreaterThan(mood.anger);
      // Once per thing asked: more staring gets no second one.
      stare(w, 8, temper);
      expect(of(w, 'silence').filter((e) => e.kind === 'move')).toHaveLength(1);
    });
  }

  test('in 200 seeded calls a lying nervous person fills the silence at the tuned rate', () => {
    let lied = 0;
    let overshared = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const w = talking('nervous', seed);
      const f = w.driver.story!.facts.find((x) => x.id === 'from') ?? w.driver.story!.facts[0]!;
      f.lying = true;
      f.said = true;
      f.caught = false;
      step(w, { ...look(w), ask: 'name' });
      heard(w);
      const answered = w.events.length;
      stare(w, SILENCE_S + 1, 'nervous');
      const s = of(w, 'silence');
      // No quiet to fill if they bolt, or come out with a remark of their own first.
      const chatted = w.events.slice(answered).some((e) => e.type === 'speak' && e.who === 'driver');
      if (!s.length && (w.driver.state !== 'standing' || chatted)) continue;
      lied++;
      expect(s, `seed ${seed}, ${w.driver.state}`).toHaveLength(1);
      if (s[0]!.overshare) {
        overshared++;
        // Filling the silence is a tell the player can see, from the liar's own lines.
        expect(of(w, 'tell').some((t) => t.kind === 'overshare' && t.t === s[0]!.t)).toBe(true);
        const line = w.events.find((e) => e.type === 'speak' && e.t === s[0]!.t) as { text: string };
        expect(COMMON.silence.liar).toContain(line.text);
      }
    }
    expect(lied).toBeGreaterThan(150);
    const rate = overshared / lied;
    expect(rate).toBeGreaterThan(OVERSHARE_ODDS.nervous - 0.08);
    expect(rate).toBeLessThan(OVERSHARE_ODDS.nervous + 0.08);
  });

  test('an honest person never overshares, and a hostile liar does it least', () => {
    const rate = (temper: Temper, lying: boolean) => {
      let n = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const w = talking(temper, seed);
        for (const f of w.driver.story!.facts) {
          f.lying = lying;
          f.said = lying;
          f.caught = false;
        }
        askThenStare(w, SILENCE_CALM_S + 1, temper);
        if (of(w, 'silence')[0]?.overshare) n++;
      }
      return n / 60;
    };
    expect(rate('nervous', false)).toBe(0);
    expect(rate('hostile', true)).toBeLessThan(rate('nervous', true));
  });

  test('it only counts face to face: looking away or walking off is not a silence', () => {
    const away = talking('nervous');
    step(away, { ...look(away), ask: 'name' });
    heard(away);
    run(away, SILENCE_S + 2, { yaw: aimAtDriver(away).yaw + Math.PI, pitch: 0 });
    expect(of(away, 'silence').filter((e) => e.kind === 'move')).toEqual([]);
    const far = talking('nervous');
    step(far, { ...look(far), ask: 'name' });
    heard(far);
    far.officer.pos = { x: far.driver.pos.x + 20, y: 0, z: far.driver.pos.z };
    run(far, 40, aimAtDriver(far));
    expect(of(far, 'silence')).toEqual([]);
  });

  test('saying something before the six seconds are up is just a conversation', () => {
    const w = talking('nervous');
    for (const q of ['name', 'from', 'headed', 'owner']) {
      step(w, { ...look(w), ask: q });
      heard(w);
      run(w, 2, aimAtDriver(w));
    }
    expect(of(w, 'silence')).toEqual([]);
  });
});

describe('the twenty-second prompt', () => {
  test('someone left standing with nothing said asks what happens now, then again, then gives up', () => {
    for (const temper of TEMPERS) {
      const w = talking(temper);
      // The clock runs from when an officer last spoke; start it here.
      w.floor.silence.from = w.t;
      const from = w.t;
      stare(w, PROMPT_S - 1, temper);
      expect(of(w, 'silence')).toEqual([]);
      stare(w, 3, temper);
      const first = of(w, 'silence');
      expect(first).toMatchObject([{ kind: 'prompt', mood: temper }]);
      expect(first[0]!.t - from).toBeGreaterThanOrEqual(PROMPT_S - 0.1);
      const list = unslur(w, COMMON.prompts[temper]);
      if (list)
        expect(list).toContain(
          (w.events.find((e) => e.t === first[0]!.t && e.type === 'speak') as { text: string }).text,
        );
      stare(w, 200, temper);
      const all = of(w, 'silence').filter((e) => e.kind === 'prompt');
      expect(all).toHaveLength(PROMPT_MAX);
      for (let i = 1; i < all.length; i++)
        expect(all[i]!.t - all[i - 1]!.t).toBeGreaterThanOrEqual(PROMPT_EVERY - 0.1);
    }
  });

  test('a bot that walks up and says nothing is prompted on every call where the person can talk', () => {
    const catalog = CATALOG;
    const quiet: string[] = [];
    let checked = 0;
    for (const incident of catalog.incidents) {
      const level = catalog.levels[incident.level];
      if (!level || incident.id === 'ride-along') continue;
      const w = createWorld(level, incident, { seed: 3, driverMode: 'comply' });
      for (let i = 0; i < 30 * 60; i++) {
        const d = w.driver;
        w.officer.pos = { x: d.pos.x + 2, y: w.officer.pos.y, z: d.pos.z + 0.5 };
        step(w, { ...emptyInput(w), ...aimAtDriver(w) });
      }
      const able = ['in_car', 'standing', 'hands_up', 'kneeling', 'prone', 'cuffed', 'holding'].includes(
        w.driver.state,
      );
      if (!able || w.driver.slump) continue;
      checked++;
      if (!of(w, 'silence').some((e) => e.kind === 'prompt')) quiet.push(incident.id);
    }
    expect(checked).toBeGreaterThan(10);
    expect(quiet).toEqual([]);
  }, 120_000);

  test('the same seed gives the same silences', () => {
    const play = () => {
      const w = talking('nervous', 5);
      askThenStare(w, 45);
      return w;
    };
    const a = play();
    const b = play();
    expect(a.events).toEqual(b.events);
    expect(stateHash(a)).toBe(stateHash(b));
  });

  test('looney talk can come from anyone, but never on a call about someone in real trouble', () => {
    const looney = Object.values(COMMON.looney).flat();
    for (const temper of TEMPERS) {
      expect(quietLines('traffic-stop', temper)).toEqual(expect.arrayContaining(COMMON.looney[temper]));
      for (const id of STRAIGHT_CALLS) {
        expect(CATALOG.incidents.some((i) => i.id === id)).toBe(true);
        expect(quietLines(id, temper).filter((l) => looney.includes(l))).toEqual([]);
      }
    }
    // Nor from a passer-by wandering into the park.
    expect(CATALOG.incidents.find((i) => i.id === 'person-in-crisis')!.walkOns).toBe(false);
  });
});
