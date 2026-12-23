import { readFileSync } from 'node:fs';
import { IncidentSchema, LevelSchema, type Incident } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  ASLEEP_LINE,
  canCallDog,
  createShift,
  createWorld,
  emptyInput,
  endMission,
  pendingCall,
  radioFor,
  shiftWorld,
  stateHash,
  step,
  stepShift,
  useHint,
  WRONG_THINGS,
  type Shift,
  type World,
} from '../src';
import { CATALOG } from '../test/content';

/** Sergeant Biscuit finds what a runner threw, and comes when he is radioed for (Eric's K9 plan, step 3). */
const json = (dir: string, id: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const route9 = LevelSchema.parse(json('levels', 'route9'));
const hood = LevelSchema.parse(json('levels', 'neighborhood'));
const incident = (id: string): Incident => IncidentSchema.parse(json('incidents', id));
const stop = incident('traffic-stop');
const run = (w: World, s: number, until: () => boolean = () => false) => {
  for (let i = 0; i < s * 30 && !until(); i++) step(w, emptyInput(w));
  return until();
};
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;
const radioed = (w: World) => {
  step(w, { ...emptyInput(w), command: 'k9' });
  return w.k9Asked;
};

/** The driver runs, is stopped a few seconds later, and is cuffed well away from what he threw. */
function chased(seed: number, gun = false): World {
  const w = createWorld(route9, stop, { seed, driverMode: 'flee', twists: 'none', k9: true });
  run(w, 12);
  const d = w.driver;
  d.pos = { x: -2, y: 0, z: 14 };
  d.fledOnce = true;
  d.waistGun = gun;
  d.state = 'flee';
  d.t = 0;
  run(w, 3.2);
  d.state = 'cuffed';
  d.t = 0;
  if (w.tossed) d.pos = { x: w.tossed.to.x, y: 0, z: w.tossed.to.z + 7 };
  return w;
}

describe('the K9 finds what a runner threw', () => {
  test('some runners throw a baggie; he finds it, it is evidence, and he never jumps', () => {
    let threw = 0;
    let wrong = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const w = chased(seed);
      if (!w.tossed) continue;
      threw++;
      expect(w.litter![w.tossed.li]!.item).toBe('baggie');
      const before = did(w, 'alert');
      let far = 0;
      let carried = '';
      const met = () => !!w.k9!.found && !w.k9!.find;
      for (let i = 0; i < 30 * 120 && !met(); i++) {
        const was = { ...w.k9!.dog.pos };
        step(w, emptyInput(w));
        far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
        carried ||= w.frames.at(-1)!.k9?.dog.item ?? '';
        if (w.k9!.find?.leg === 'over')
          expect(Math.hypot(w.k9!.dog.pos.x - w.tossed.to.x, w.k9!.dog.pos.z - w.tossed.to.z)).toBeLessThan(
            1,
          );
      }
      expect(met(), `seed ${seed}`).toBe(true);
      expect(far, `seed ${seed}`).toBeLessThan(0.4);
      expect(did(w, 'alert') - before, `seed ${seed}`).toBeGreaterThan(0);
      if (carried) {
        wrong++;
        expect(Object.keys(WRONG_THINGS)).toContain(carried);
        expect(w.litter!.some((l) => l.item === carried)).toBe(true);
      }
      expect(w.litter!.some((l) => l.item === 'baggie')).toBe(false);
    }
    expect(threw).toBeGreaterThan(12);
    expect(threw).toBeLessThan(40);
    expect(wrong).toBeGreaterThan(1);
    expect(wrong).toBeLessThan(threw * 0.7);
  });

  test('a thrown gun is guarded until an officer secures it', () => {
    let seen = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const w = chased(seed, true);
      if (w.tossed?.what !== 'gun') continue;
      seen++;
      expect(w.driver.waistGun).toBe(false);
      expect(run(w, 120, () => w.k9!.find?.leg === 'over')).toBe(true);
      w.officer.pos.x = w.groundGun.pos.x + 0.8;
      w.officer.pos.z = w.groundGun.pos.z;
      expect(useHint(w)).toBe('F  Secure weapon');
      step(w, { ...emptyInput(w), interact: true });
      expect(w.events.some((e) => e.type === 'secured')).toBe(true);
      run(w, 1);
      expect(w.k9!.find).toBeUndefined();
    }
    expect(seen).toBeGreaterThan(3);
  });

  test('he stands still while anybody has a gun or a knife out', () => {
    const seed = [...Array(60).keys()].find((s) => chased(s).tossed)!;
    for (const out of ['gunOut', 'knifeOut'] as const) {
      const w = chased(seed);
      expect(run(w, 60, () => !!w.k9!.find)).toBe(true);
      w.driver[out] = true;
      step(w, emptyInput(w));
      const was = { ...w.k9!.dog.pos };
      run(w, 3);
      expect(w.k9!.dog.pos).toEqual(was);
    }
  });

  test('the same seed plays the same twice', () => {
    for (const seed of [3, 8, 14]) {
      const [a, b] = [chased(seed), chased(seed)];
      run(a, 30);
      run(b, 30);
      expect(a.k9).toEqual(b.k9);
      expect(stateHash(a)).toBe(stateHash(b));
    }
  });
});

describe('radioing for the K9', () => {
  test('he comes to every kind of ordinary call, and never to the ones he stays out of', () => {
    let came = 0;
    for (const [n, inc] of CATALOG.incidents.entries()) {
      const w = createWorld(CATALOG.levels[inc.level]!, inc, {
        seed: n + 1,
        driverMode: 'comply',
        twists: 'none',
        k9: false,
      });
      step(w, emptyInput(w));
      const never =
        !!(inc.real || inc.trip || inc.tutorial || inc.site?.kind === 'barricade') ||
        inc.id === 'person-in-crisis';
      expect(canCallDog(w), inc.id).toBe(!never);
      expect(radioFor(w).includes('k9'), inc.id).toBe(!never);
      // Every third one is played until he is there.
      if (never || n % 3) continue;
      // Past any scene that holds the radio: ask the way the radio does.
      for (let i = 0; i < 30 * 40 && !w.k9Asked; i++) step(w, { ...emptyInput(w), command: 'k9' });
      expect(w.k9Asked, inc.id).toBeDefined();
      expect(canCallDog(w)).toBe(false);
      if (w.k9Asked === 'asleep') continue;
      let far = 0;
      for (let i = 0; i < 30 * 60 && !w.mission.ended && !did(w, 'arrived'); i++) step(w, emptyInput(w));
      if (!did(w, 'arrived')) continue;
      came++;
      for (let i = 0; i < 30 * 30 && !['result', 'gone'].includes(w.k9!.phase); i++) {
        const was = { ...w.k9!.dog.pos };
        step(w, emptyInput(w));
        far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
      }
      expect(w.k9!.phase, inc.id).toBe('result');
      expect(far, inc.id).toBeLessThan(0.4);
    }
    expect(came).toBeGreaterThan(8);
  });

  test('about one time in four he is asleep', () => {
    let asleep = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const w = createWorld(route9, stop, { seed, driverMode: 'comply', twists: 'none', k9: false });
      step(w, emptyInput(w));
      if (radioed(w) !== 'asleep') continue;
      asleep++;
      run(w, 25, () => w.events.some((e) => e.type === 'radio' && e.text === ASLEEP_LINE));
      expect(w.events.some((e) => e.type === 'radio' && e.text === ASLEEP_LINE)).toBe(true);
      expect(w.k9).toBeNull();
    }
    expect(asleep).toBeGreaterThan(15);
    expect(asleep).toBeLessThan(45);
  });

  test('once a shift, apart from his own visit, and never on a first shift', () => {
    const idle = (s: Shift) => shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i));
    const make = (firstShift: boolean) =>
      createShift(hood, {
        seed: 9,
        incidents: [stop],
        length: 1800,
        time: 'night',
        ...(firstShift ? { firstShift } : {}),
      });
    const nextCall = (s: Shift) => {
      for (let i = 0; i < 30 * 200 && pendingCall(s)?.state !== 'offered'; i++) stepShift(s, idle(s));
      const c = pendingCall(s)!;
      stepShift(
        s,
        idle(s).map((x) => ({ ...x, answer: true })),
      );
      s.patrol.officers[0]!.pos = { x: c.at.x + 3, y: 0, z: c.at.z };
      for (let i = 0; i < 30 && !s.call; i++) stepShift(s, idle(s));
      return s.call!;
    };
    expect(nextCall(make(true)).opts.k9Ask).toBe(false);

    const s = make(false);
    const w = nextCall(s);
    expect(w.opts.k9Ask).toBeUndefined();
    w.opts.k9 = false;
    delete w.k9;
    stepShift(s, idle(s));
    stepShift(
      s,
      idle(s).map((x) => ({ ...x, command: 'k9' as const })),
    );
    expect(w.k9Asked).toBeDefined();
    endMission(w, 0.1, 'cleared');
    for (let i = 0; i < 30 * 20 && s.call; i++) stepShift(s, idle(s));
    expect(s.calls[0]!.k9Asked).toBe(true);
    expect(s.calls[0]!.k9).toBeUndefined();
    const again = nextCall(s);
    expect(again.opts.k9Ask).toBe(false);
    expect(again.opts.k9).toBeUndefined();
  });
});
