import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { buildCatalog } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import domesticJson from '../../../content/incidents/domestic-3b.json';
import {
  ALL_HEADLINES,
  banterLine,
  bucketOf,
  computeReview,
  createShift,
  emptyInput,
  headlineFor,
  shiftWorld,
  stepShift,
  type Recording,
  type Review,
} from '../src/index';
import { BANTER_EVERY } from '../src/banter';

const v = { x: 0, y: 0, z: 0 };
const cmd = (t: number): SimEvent => ({ t, type: 'cmd', id: 'hands', text: 'Police! Show me your hands!' });
const shot = (t: number, justified: boolean): SimEvent => ({
  t,
  type: 'shot',
  by: 'officer',
  weapon: 'pistol',
  from: v,
  dir: v,
  justified,
  reason: 'no threat',
  state: 'holding',
  hit: { kind: 'driver', zone: 'torso', part: 1, local: v, p: v, n: v },
});
const rec = (events: SimEvent[], over: Partial<Recording> = {}): Recording => ({
  seed: 7,
  incidentId: 'domestic-3b',
  frames: [],
  events,
  duration: 60,
  intent: 'comply',
  aided: false,
  ...over,
});
const review = (events: SimEvent[], over: Partial<Recording> = {}): Review =>
  computeReview(rec(events, over));
const clean = [cmd(5), cmd(7), { t: 9, type: 'kneel' } as SimEvent, { t: 14, type: 'cuffed' } as SimEvent];

describe('news headline', () => {
  test('the paper has 60+ headlines, all different', () => {
    expect(ALL_HEADLINES.length).toBeGreaterThanOrEqual(60);
    expect(new Set(ALL_HEADLINES.map((h) => h[0])).size).toBe(ALL_HEADLINES.length);
  });

  test('the same review always gets the same headline; other seeds can differ', () => {
    const a = headlineFor(review(clean));
    expect(headlineFor(review(clean))).toEqual(a);
    const seen = new Set<string>();
    for (let seed = 1; seed < 40; seed++) seen.add(headlineFor(review(clean, { seed })).headline);
    expect(seen.size).toBeGreaterThan(3);
  });

  test('the headline fits what happened', () => {
    expect(bucketOf(review([cmd(5), shot(10, false)]))).toBe('badShoot');
    expect(bucketOf(review([cmd(5), shot(10, false), { t: 11, type: 'down', dead: true } as SimEvent]))).toBe(
      'badShootDead',
    );
    expect(bucketOf(review([cmd(5), { t: 9, type: 'escaped' } as SimEvent]))).toBe('fled');
    expect(bucketOf(review([cmd(5), { t: 9, type: 'officerDown' } as SimEvent]))).toBe('officerDown');
    const tasedCiv = review(
      [
        cmd(5),
        { t: 9, type: 'civilianHit', id: 'x', by: 'officer', weapon: 'taser', dead: false } as SimEvent,
      ],
      { civilians: [{ id: 'x', name: 'Neighbor' }] },
    );
    expect(headlineFor(tasedCiv).bucket).toBe('bystanderTased');
    const shotCiv = review(
      [
        cmd(5),
        { t: 9, type: 'civilianHit', id: 'x', by: 'officer', weapon: 'pistol', dead: false } as SimEvent,
      ],
      { civilians: [{ id: 'x', name: 'Neighbor' }] },
    );
    expect(headlineFor(shotCiv).bucket).toBe('bystanderShot');
  });

  test('a clean arrest never gets a violent headline', () => {
    for (let seed = 1; seed < 60; seed++) {
      const h = headlineFor(review(clean, { seed, mods: ['fullMoon'] }));
      expect(['clean', 'call', 'mod']).toContain(h.bucket);
      expect(h.headline.length).toBeGreaterThan(10);
      expect(h.sub.length).toBeGreaterThan(5);
    }
  });

  test('a call can get its own jab and a shift modifier its own', () => {
    const buckets = new Set<string>();
    for (let seed = 1; seed < 200; seed++)
      buckets.add(headlineFor(review(clean, { seed, mods: ['donut'] })).bucket);
    expect(buckets.has('call')).toBe(true);
    expect(buckets.has('mod')).toBe(true);
  });
});

describe('dispatch banter', () => {
  const lines = (seed: number, seconds: number): { t: number; text: string }[] => {
    const out: { t: number; text: string }[] = [];
    for (let i = 1; i <= seconds * 30; i++) {
      const t = i / 30;
      const l = banterLine(seed, t, 1 / 30);
      if (l) out.push({ t, text: l });
    }
    return out;
  };

  test('is a pure function of the seed: same seed same chatter, other seeds differ', () => {
    expect(lines(5, 600)).toEqual(lines(5, 600));
    expect(lines(5, 600)).not.toEqual(lines(6, 600));
  });

  test('is occasional: one line per window, never in the first 25 seconds', () => {
    const l = lines(11, 900);
    expect(l.length).toBe(Math.floor(900 / BANTER_EVERY));
    expect(l.every((x) => x.t > 25)).toBe(true);
  });

  test('plays in a quiet patrol shift, the same way twice, and only after 8 quiet seconds', () => {
    const run = (): { t: number; text: string }[] => {
      const cat = buildCatalog(
        [
          route9Json,
          apartmentJson,
          houseJson,
          donutJson,
          motelJson,
          lobbyJson,
          bankJson,
          courthouseJson,
          jailJson,
          cartelJson,
          hoodJson,
        ],
        [trafficJson, domesticJson],
      );
      const s = createShift(cat.levels.neighborhood!, { seed: 10, incidents: cat.incidents, length: 900 });
      for (let i = 0; i < 30 * 900 && !s.ended; i++)
        stepShift(
          s,
          shiftWorld(s).officers.map((_o, k) => emptyInput(shiftWorld(s), k)),
        );
      return s.radio.map((l) => ({ t: l.t, text: l.text }));
    };
    const a = run();
    expect(run()).toEqual(a);
    // A line whose moment lands on a busy radio waits for a quiet stretch, so match by text.
    const due = new Set<string>();
    for (let i = 0; i < 30 * 900; i++) {
      const line = banterLine(10, i / 30, 1 / 30);
      if (line) due.add(line);
    }
    const chat = a.filter((l) => due.has(l.text));
    expect(chat.length).toBeGreaterThan(0);
    for (const l of chat) {
      const before = a.filter((x) => x.t < l.t).at(-1);
      expect(before === undefined || l.t - before.t > 8).toBe(true);
    }
  }, 60000);
});
