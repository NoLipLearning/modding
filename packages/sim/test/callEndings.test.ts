import { describe, expect, test } from 'vitest';
import { callEnding, endingsFound, matchesWhen, stampCase, type Review } from '../src/index';
import { ALL_INCIDENTS } from './content';

/** A clean review; each case below changes what it cares about. */
const base = (o: Partial<Review> = {}): Review => ({
  score: 90,
  grade: 'A',
  items: [],
  outcome: 'Call cleared',
  verdict: { text: '', tone: 'none' },
  truth: { label: '', text: '' },
  duration: 60,
  cmds: 3,
  shots: 0,
  hits: 0,
  dead: false,
  injured: false,
  fled: false,
  officerDown: false,
  cuffed: false,
  unjustified: 0,
  tased: false,
  sprayed: 0,
  driverShots: 0,
  objectives: [],
  civilians: [],
  civiliansHitByOfficer: 0,
  ...o,
});

/** The ways a call commonly ends, as reviews. */
const WAYS: Review[] = [
  base(),
  base({ outcome: 'Medical aid given, EMS en route' }),
  base({ outcome: 'Suspect in custody', cuffed: true }),
  base({ outcome: 'Suspect fled', fled: true, score: 40, grade: 'D' }),
  base({ outcome: 'Suspect deceased', dead: true, shots: 3, hits: 2, score: 10, grade: 'F' }),
  base({ outcome: 'Warning issued' }),
  base({ outcome: 'Citation issued' }),
  base({ outcome: 'Arrested for DUI', cuffed: true }),
];

const everyday = ALL_INCIDENTS.filter((i) => !i.case && !i.tutorial);

describe('everyday call endings', () => {
  test('every everyday call has its own named endings, unique ids and a catch-all last', () => {
    expect(everyday.length).toBeGreaterThan(20);
    for (const inc of everyday) {
      const list = inc.endings;
      expect(list, inc.id).toBeDefined();
      expect(list!.length, inc.id).toBeGreaterThanOrEqual(4);
      expect(new Set(list!.map((e) => e.id)).size, inc.id).toBe(list!.length);
      expect(Object.keys(list!.at(-1)!.when), inc.id).toEqual([]);
      for (const e of list!) expect(e.text.length, `${inc.id}.${e.id}`).toBeGreaterThan(20);
    }
  });

  test('the common ways a call ends reach at least three different endings on every call', () => {
    for (const inc of everyday) {
      const found = new Set(WAYS.map((r) => callEnding(inc, r)?.id));
      expect(found.has(undefined), inc.id).toBe(false);
      expect(found.size, inc.id).toBeGreaterThanOrEqual(3);
    }
  });

  test('every ending of a call is reachable by some common way to end it', () => {
    for (const inc of everyday)
      for (const e of inc.endings!)
        expect(
          // An ending that needs something said or done in the call's own scene: the scene must have it.
          // The drones raise their own when the building goes dark.
          (e.when.flag &&
          (JSON.stringify(inc.scenes ?? []).includes(`"flag":"${e.when.flag}"`) ||
            (inc.swarm && e.when.flag === 'dataDown'))
            ? WAYS.map((r) => ({ ...r, flags: [e.when.flag!] }))
            : WAYS
          ).some((r) => matchesWhen(e.when, r) && callEnding(inc, r)?.id === e.id),
          `${inc.id}.${e.id}`,
        ).toBe(true);
  });

  test('a call built on another keeps its own endings, not its base call’s', () => {
    const motel = everyday.find((i) => i.id === 'motel-noise')!;
    const noise = everyday.find((i) => i.id === 'noise-complaint')!;
    expect(motel.endings![0]!.text).not.toBe(noise.endings![0]!.text);
  });

  test('stamping counts each ending once', () => {
    const inc = everyday.find((i) => i.id === 'room-four')!;
    const fled = base({ fled: true, outcome: 'Suspect fled' });
    let s = stampCase(undefined, fled, callEnding(inc, fled)!.id);
    s = stampCase(s, fled, callEnding(inc, fled)!.id);
    expect(endingsFound(inc.endings!, s)).toBe(`1 of ${inc.endings!.length} endings found`);
  });
});
