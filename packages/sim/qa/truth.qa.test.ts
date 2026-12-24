import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  addOfficer,
  computeReview,
  createWorld,
  headlineFor,
  toRecording,
  type Recording,
} from '../src/index';
import { matchesWhen } from '../src/cases';
import { shiftAwards } from '../src/awards';
import { hitCivilian, tasePartner } from '../src/combat';
import { officerFalls } from '../src/officerDown';
import { CATALOG } from '../test/content';
import { run } from './people';
import { play } from './personas';

/**
 * The review, the paper and Internal Affairs may spin what happened, but not make it up (Dec 24: found by
 * players who shoot everybody, spray everybody or walk off, `personas.ts`).
 */
const rec = (events: SimEvent[], more: Partial<Recording> = {}): Recording => ({
  seed: 1,
  incidentId: 'traffic-stop',
  frames: [],
  events: [{ t: 1, type: 'cmd', id: 'hands', text: 'Hands!' }, ...events],
  duration: 60,
  intent: 'comply',
  aided: false,
  ...more,
});
const v = { x: 0, y: 0, z: 0 };
const texts = (r: Recording) =>
  computeReview(r)
    .items.map(([t]) => t)
    .join(' | ');
/** The same call with the suspect found on his feet. */
const onFoot = (more: Partial<Recording>) =>
  rec([], {
    frames: [{ t: 0, driver: {} } as Recording['frames'][number]],
    levelId: 'neighborhood',
    ...more,
  });

const shop = () =>
  createWorld(
    CATALOG.levels.neighborhood!,
    CATALOG.incidents.find((i) => i.id === 'shoplifter')!,
    {
      seed: 5,
      driverMode: 'comply',
    },
  );

describe('force is force', () => {
  const punch: SimEvent = { t: 5, type: 'punch', by: 'officer', hand: 'R', phase: 'land', hit: true };
  test.each<[string, SimEvent]>([
    ['pepper spray', { t: 5, type: 'spray', hit: true, a: v, b: v }],
    ['a punch', punch],
  ])('%s is not "No force used", in the review, the paper or the cover story', (_, e) => {
    const r = computeReview(rec([e, { t: 9, type: 'cuffed' }]));
    expect(r.verdict.text).toBe('Use of force: within policy');
    expect(r.ia!.cover).not.toMatch(/No force|Nothing happened|without incident/);
    for (let seed = 0; seed < 60; seed++)
      expect(headlineFor({ ...r, seed }).headline).not.toMatch(/Calm Voice|Uses Words|Without Incident/);
  });

  test('a justified round or a missed dart is not a fist', () => {
    const shot: SimEvent = { t: 5, type: 'shot', by: 'officer', weapon: 'pistol', from: v, dir: v, justified: true, reason: '', state: 'holding', hit: null }; // prettier-ignore
    for (let seed = 0; seed < 20; seed++) {
      const cover = computeReview(rec([shot, { t: 9, type: 'cuffed' }], { seed })).ia!.cover;
      expect(cover).toMatch(/Force was used/);
    }
  });

  test('a round into a raccoon is not a shooting', () => {
    const shot: SimEvent = { t: 5, type: 'shot', by: 'officer', weapon: 'pistol', from: v, dir: v, justified: true, reason: '', state: 'holding', hit: null, critter: true }; // prettier-ignore
    const r = computeReview(rec([shot, { t: 9, type: 'cuffed' }]));
    expect(r.verdict.text).toBe('No force used');
    expect(headlineFor(r).bucket).not.toBe('goodShoot');
    expect(matchesWhen({ cuffed: true, shotsMax: 0 }, r)).toBe(true);
    expect(r.items.map(([t]) => t)).toContain('Resolved without deadly force');
  });
});

describe('what he had', () => {
  test.each<[string, Partial<Recording>]>([
    ['never drew', { intent: 'fight', weapon: 'gun' }],
    ['ran', { intent: 'flee', weapon: 'gun' }],
  ])('a man on foot who %s had no car, seat or traffic stop', (_, more) => {
    expect(computeReview(onFoot(more)).truth.text).not.toMatch(/seat|the car|the stop|warrant/);
  });
  test('somebody who only ever had a phone is not given a handgun', () => {
    expect(computeReview(onFoot({ intent: 'fight', weapon: 'phone' })).truth.text).toBe('no weapon.');
  });
});

describe('who got hurt', () => {
  test('a bystander finished off on the ground is dead, not "recovered"', () => {
    const w = shop();
    const c = w.civilians[0]!;
    for (let k = 0; k < 6; k++) {
      hitCivilian(w, c.id, 'torso', 30, 'officer');
      run(w, 0.5);
    }
    expect(c.hp).toBeLessThanOrEqual(0);
    const r = computeReview(toRecording(w));
    expect(r.civilians[0]!.outcome).toBe('killed');
    // One person, one line: finishing them off is not a second bystander.
    expect(r.items.filter(([t]) => t.startsWith('Shot a bystander'))).toHaveLength(1);
  });

  test('a bystander the suspect wounded and the officer finished off is on the officer', () => {
    const w = shop();
    const c = w.civilians[0]!;
    hitCivilian(w, c.id, 'torso', 30, 'driver');
    run(w, 0.5);
    for (let k = 0; k < 5; k++) {
      hitCivilian(w, c.id, 'torso', 30, 'officer');
      run(w, 0.5);
    }
    const r = computeReview(toRecording(w));
    expect(r.items.filter(([t]) => t.startsWith('Shot a bystander'))).toHaveLength(1);
  });

  test('the suspect does not "die in hospital" because a bystander was taken there', () => {
    for (let seed = 0; seed < 40; seed++) {
      const r = computeReview(
        rec([{ t: 9, type: 'emsTransport', patient: 'kara' } as SimEvent, { t: 5, type: 'cuffed' }], {
          seed,
        }),
      );
      expect(r.ia!.fates[0]!.fate).not.toMatch(/hospital/);
    }
  });

  test('a medic who was killed did not survive', () => {
    const e: SimEvent = { t: 5, type: 'civilianHit', id: 'medic:0', zone: 'head', dead: true, by: 'officer', weapon: 'pistol' }; // prettier-ignore
    expect(computeReview(rec([e])).ia!.fates.find((f) => f.who === 'Medic 7')!.fate).toMatch(/Killed/);
  });

  test('a man arrested drunk at the wheel is not "innocent"', () => {
    for (let seed = 0; seed < 20; seed++) {
      const r = computeReview(rec([{ t: 5, type: 'cuffed' }], { seed, slump: 'drunk' }));
      expect(r.ia!.fates[0]!.fate).toMatch(/Convicted/);
    }
  });

  test('a man who put the officer down with a knife did not simply go home, innocent', () => {
    for (let seed = 0; seed < 20; seed++) {
      const r = computeReview(
        rec([{ t: 5, type: 'reveal', item: 'knife' }, { t: 7, type: 'stab', hit: true }, { t: 9, type: 'officerDown' }], { seed, intent: 'fight' }), // prettier-ignore
      );
      expect(r.ia!.fates[0]!.fate).toMatch(/at large|Never found/);
    }
  });

  test('a man shot down after he hurt the officer is not "at large"', () => {
    for (let seed = 0; seed < 20; seed++) {
      const r = computeReview(
        rec([{ t: 5, type: 'reveal', item: 'gun' } as SimEvent, { t: 7, type: 'down', pos: v, dead: false, ragdoll: true }, { t: 9, type: 'officerDown' }], { seed, intent: 'fight' }), // prettier-ignore
      );
      expect(r.ia!.fates[0]!.fate).not.toMatch(/at large|Never found/);
    }
  });

  test('nobody grades the search of a dead man', () => {
    const talk: SimEvent = { t: 2, type: 'cmd', id: 'explain', text: 'Hi', group: 'talk' };
    const down: SimEvent = { t: 8, type: 'down', pos: v, dead: true, ragdoll: true };
    expect(texts(rec([talk, { t: 5, type: 'cuffed' }, down]))).not.toMatch(/not searched/);
  });
});

describe('officers', () => {
  const two = () => {
    const w = shop();
    addOfficer(w, 'Bo');
    return w;
  };

  test('a winded officer alone is not "officer down", and nobody got them up', () => {
    const w = shop();
    officerFalls(w, w.officer, undefined, 2);
    run(w, 4);
    expect(w.officer.alive).toBe(true);
    expect(texts(toRecording(w))).not.toMatch(/Officer down|partner/);
  });

  test('tasing your partner is not shooting them, and they are not "down" for the rest of the call', () => {
    const w = two();
    tasePartner(w, 1, 0);
    run(w, 40);
    const t = texts(toRecording(w));
    expect(t).not.toMatch(/Shot a partner|wounded|Officer down/);
    expect(t).toMatch(/Roughed up a partner/);
    const why = shiftAwards([toRecording(w)], ['Ann', 'Bo'])
      .map((a) => a.why)
      .join(' ');
    expect(why).not.toMatch(/3\d seconds|4\d seconds/);
  });
});

describe('awkward players, whole calls', () => {
  test.each([
    ['bake-sale', 'sprays and punches'],
    ['shoplifter', 'shoots everybody'],
    ['gas-station-armed', 'talks to the wrong person'],
  ])('%s / %s: the review tells what happened', (id, who) => {
    expect(
      play(
        CATALOG.incidents.find((i) => i.id === id)!,
        who,
      ).bad,
    ).toEqual([]);
  });
});
