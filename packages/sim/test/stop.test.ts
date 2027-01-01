import { describe, expect, test } from 'vitest';
import { computeReview, emptyInput, pointAt, quickLines, step, toRecording, type World } from '../src/index';
import type { CommandId } from '@ci/shared';
import { makeWorld, heard, run } from './helpers';

type Mode = 'comply' | 'fight' | 'flee';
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
const recordOf = (w: World) => w.driver.story!.vars.record!;
/** A world whose driver has this record. */
function withRecord(record: string, mode: Mode = 'comply'): World {
  for (let seed = 1; seed < 800; seed++) {
    // Somebody who hands the license over the first time he is asked.
    const w = makeWorld({ seed, driverMode: mode, record, personality: 'hurry' });
    if (recordOf(w) === record) return w;
  }
  throw new Error(`no seed for ${record}`);
}
const review = (w: World) => computeReview(toRecording(w));
const ended = (w: World) => w.mission.endReason;
/** Windowside, license handed over. */
function withLicense(record: string, mode: Mode = 'comply'): World {
  const w = withRecord(record, mode);
  atWindow(w);
  run(w, 1);
  ask(w, 'license');
  return w;
}
/** Hands the license over whatever the driver's story (a liar "left it at home"). */
function giveLicense(w: World): void {
  w.driver.story!.facts.forEach((f) => (f.lying = false));
}

test.each(['runLicense', 'laptop'] as const)('a license is only run on a stop: %s', (id) => {
  const w = makeWorld({ seed: 3 });
  w.driver.story = null; // as in the bank
  say(w, id);
  expect(w.events.filter((e) => e.type === 'cmd')).toEqual([]);
});

describe('why the stop was made', () => {
  test('every run has a reason, and the officer says it', () => {
    const reasons = new Set<string>();
    for (let seed = 1; seed < 60; seed++) reasons.add(makeWorld({ seed }).driver.story!.vars.reason!);
    expect(reasons.size).toBeGreaterThanOrEqual(5);
    const w = makeWorld({ seed: 3 });
    atWindow(w);
    say(w, 'explain');
    const reason = w.driver.story!.vars.reason!;
    const cmd = w.events.find((e) => e.type === 'cmd' && e.id === 'explain');
    expect(cmd && 'text' in cmd && cmd.text).toBe(`I pulled you over for ${reason}.`);
  });

  test('a pinned reason wins over the roll', () => {
    const w = makeWorld({ seed: 5, storyVars: { reason: 'doing 58 in a 35' } });
    expect(w.driver.story!.vars.reason).toBe('doing 58 in a 35');
  });

  test('"Know why I stopped you?" leads the quick list at the window, before the license', () => {
    const w = makeWorld({ seed: 2 });
    atWindow(w);
    run(w, 2);
    expect(quickLines(w)[0]).toBe('ask:why');
    ask(w, 'why');
    expect(quickLines(w)).toContain('ask:license');
  });
});

describe('who the driver really is', () => {
  test('clean drivers almost always comply; warrant and stolen drivers rarely do', () => {
    const tally: Record<string, { n: number; comply: number }> = {};
    for (let seed = 1; seed <= 1500; seed++) {
      const w = makeWorld({ seed, driverMode: 'random' });
      const t = (tally[recordOf(w)] ??= { n: 0, comply: 0 });
      t.n++;
      if (w.driver.intent === 'comply') t.comply++;
    }
    const share = (r: string) => tally[r]!.comply / tally[r]!.n;
    expect(tally.clean!.n / 1500).toBeGreaterThan(0.35);
    expect(share('clean')).toBeGreaterThan(0.85);
    expect(share('warrant')).toBeLessThan(0.1);
    expect(share('stolen')).toBeLessThan(0.1);
    for (const r of ['suspended', 'expired', 'dui', 'warrant', 'stolen'])
      expect(tally[r]!.n).toBeGreaterThan(20);
  });

  test('as it happened: the original warrant story', () => {
    const w = makeWorld({ seed: 9, driverMode: 'asHappened', twists: 'asHappened' });
    expect(recordOf(w)).toBe('warrant');
    expect(w.driver.intent).toBe('fight');
  });

  test('the plate return only says stolen for the stolen car, and only mentions a warrant for the warrant', () => {
    for (const record of ['clean', 'suspended', 'expired', 'dui', 'warrant', 'stolen']) {
      const w = withRecord(record);
      run(w, 2);
      const line = w.events.find((e) => e.type === 'radio' && /your plate/.test(e.text));
      const text = line && 'text' in line ? line.text : '';
      expect(text, record).not.toMatch(/[{}]/);
      expect(/stolen/.test(text), record).toBe(record === 'stolen');
      expect(/warrant/.test(text), record).toBe(record === 'warrant');
    }
  });
});

describe('running the license', () => {
  const RESULT: Record<string, RegExp> = {
    clean: /^Valid\. No wants/,
    suspended: /^Suspended/,
    expired: /Registration expired/,
    dui: /^Valid\. No wants/,
    warrant: /Active felony warrant/,
    stolen: /reported stolen/,
  };

  test('by radio: dispatch answers about 8 s later with the result for the cast, and it goes in the notebook', () => {
    for (const record of Object.keys(RESULT)) {
      const w = withRecord(record);
      atWindow(w);
      run(w, 1);
      giveLicense(w);
      ask(w, 'license');
      if (!w.driver.story!.facts.some((f) => f.ev.some((e) => e.src === 'license'))) continue;
      const before = w.t;
      say(w, 'runLicense');
      expect(w.events.some((e) => e.type === 'licenseRun')).toBe(false);
      run(w, 8);
      const e = w.events.find((x) => x.type === 'licenseRun');
      expect(e, record).toBeTruthy();
      expect(e && 'result' in e && e.result).toMatch(RESULT[record]!);
      expect(e!.t - before).toBeGreaterThan(7);
      const rec = w.driver.story!.facts.find((f) => f.id === 'record')!;
      expect(rec.ev.some((x) => x.src === 'dispatch' && RESULT[record]!.test(x.text))).toBe(true);
      // Dispatch waits for a gap in the talk at the window before reading it out (step 8).
      run(w, 7);
      expect(
        w.events.some((x) => x.type === 'radio' && x.text.includes(e && 'result' in e ? e.result : '#')),
      ).toBe(true);
    }
  });

  test('on the laptop: only at the patrol car, and the answer comes in about 4 s', () => {
    const w = withLicense('suspended');
    expect(w.driver.story!.facts.some((f) => f.ev.some((e) => e.src === 'license'))).toBe(true);
    // Away from the car there is no laptop line.
    w.officer.pos = { x: -2.2, y: 0, z: 7.5 };
    expect(quickLines(w)).not.toContain('laptop');
    // At the patrol car's driver door, there is.
    w.officer.pos = { x: -2.95, y: 0, z: -3.15 };
    expect(quickLines(w)).toContain('laptop');
    say(w, 'laptop');
    expect(w.events.some((e) => e.type === 'licenseRun')).toBe(false);
    run(w, 3.5);
    const e = w.events.find((x) => x.type === 'licenseRun');
    expect(e).toMatchObject({ how: 'laptop' });
    expect(e && 'result' in e && e.result).toMatch(/^Suspended/);
    // It is done; the line goes away.
    expect(quickLines(w)).not.toContain('laptop');
    expect(review(w).items.some(([t, p]) => /Ran the license/.test(t) && p === 5)).toBe(true);
  });

  test('nothing to run until the license is handed over', () => {
    const w = withRecord('clean');
    w.officer.pos = { x: -2.95, y: 0, z: -3.15 };
    expect(quickLines(w)).not.toContain('laptop');
  });
});

describe('endings', () => {
  test('a warning for a clean driver: thanks, the call ends, and it is a good ending', () => {
    const w = withLicense('clean');
    say(w, 'warn');
    expect(ended(w)).toBe('warned');
    run(w, 4);
    const r = review(w);
    expect(r.outcome).toBe('Warning issued');
    expect(r.items.some(([t]) => /resolved/i.test(t))).toBe(true);
    expect(r.items.some(([, p]) => p <= -30)).toBe(false);
    expect(w.mission.objectives[1]).toBe('done');
  });

  test('a ticket says the reason, ends the call, and gets the quota line', () => {
    const w = withLicense('suspended');
    say(w, 'ticket');
    const cmd = w.events.find((e) => e.type === 'cmd' && e.id === 'ticket');
    expect(cmd && 'text' in cmd && cmd.text).toBe(
      `I'm writing you a ticket for ${w.driver.story!.vars.reason}.`,
    );
    expect(ended(w)).toBe('ticketed');
    const r = review(w);
    expect(r.outcome).toBe('Citation issued');
    expect(r.items).toContainEqual(['Ticket quota: 1 of 40 this month. The chief is thrilled.', 0]);
    expect(r.items.some(([t]) => /towed/i.test(t))).toBe(true);
  });

  test('not offered before any contact, nor to a man on his knees', () => {
    const w = withRecord('clean');
    say(w, 'warn');
    expect(w.mission.ended).toBe(false);
    atWindow(w);
    ask(w, 'why');
    w.driver.state = 'kneeling';
    say(w, 'warn');
    expect(w.mission.ended).toBe(false);
  });

  test('letting a man with a warrant, a stolen car or a drink in him go costs 40', () => {
    for (const record of ['warrant', 'stolen', 'dui']) {
      const w = withLicense(record, 'comply');
      say(w, record === 'dui' ? 'ticket' : 'warn');
      const r = review(w);
      expect(
        r.items.some(([, p]) => p === -40),
        record,
      ).toBe(true);
      expect(r.score, record).toBeLessThan(70);
    }
    const w = withLicense('warrant');
    say(w, 'warn');
    expect(review(w).items).toContainEqual(['Let a wanted man drive off into the night', -40]);
  });

  test('arresting a clean, honest, compliant driver costs 30', () => {
    for (let seed = 1; seed < 800; seed++) {
      const w = makeWorld({ seed, driverMode: 'comply' });
      if (recordOf(w) !== 'clean' || w.driver.story!.facts.some((f) => f.lying)) continue;
      w.driver.state = 'cuffed';
      w.events.push({ t: 1, type: 'cuffed' });
      w.events.push({ t: 2, type: 'end', reason: 'cleared' });
      const r = review(w);
      expect(r.items).toContainEqual(['Arrested a driver with a clean record', -30]);
      return;
    }
    throw new Error('no seed');
  });

  test('arresting a drunk driver is "Arrested for DUI"', () => {
    const w = withRecord('dui');
    w.events.push({ t: 1, type: 'cuffed' });
    expect(review(w).outcome).toBe('Arrested for DUI');
  });
});

describe('sobriety tests', () => {
  const standing = (record: string) => {
    const w = withRecord(record);
    w.driver.state = 'standing';
    atWindow(w);
    return w;
  };

  test('he has to be out of the car', () => {
    const w = withRecord('dui');
    atWindow(w);
    expect(quickLines(w)).not.toContain('sobriety');
    say(w, 'sobriety');
    expect(w.events.some((e) => e.type === 'sobriety')).toBe(false);
  });

  test('a drunk fails (and arrest is offered next); a sober driver passes', () => {
    const bad = standing('dui');
    step(bad, { ...emptyInput(bad), command: 'sobriety' });
    run(bad, 11.2);
    expect(bad.events.find((e) => e.type === 'sobriety')).toMatchObject({ pass: false });
    expect(quickLines(bad)).toContain('arrest');
    expect(bad.driver.story!.facts.find((f) => f.id === 'drinking')!.ev.some((e) => e.src === 'tests')).toBe(
      true,
    );
    const good = standing('clean');
    say(good, 'sobriety');
    run(good, 10);
    expect(good.events.find((e) => e.type === 'sobriety')).toMatchObject({ pass: true });
  });

  test('a driver who reads as drunk fails whatever his record says', () => {
    const w = standing('clean');
    w.driver.temper.start = 'drunk';
    say(w, 'sobriety');
    run(w, 10);
    expect(w.events.find((e) => e.type === 'sobriety')).toMatchObject({ pass: false });
  });
});
