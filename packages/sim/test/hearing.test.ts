import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { FAR_M } from '../src/dialogue/hearing';
import { paceGap } from '../src/dialogue/pace';
import { COMMON } from '../src/dialogue/story';
import { talkAt } from '../qa/talkAt';
import { CATALOG } from './content';
import { aimAtDriver, heard, makeWorld, run } from './helpers';

const HUH = ['Huh?', 'Sorry. What?', 'Say again?'];
const said = (w: World, from = 0) =>
  w.events.slice(from).flatMap((e) => (e.type === 'speak' && e.who === 'driver' ? [e.text] : []));
/** The driver out of the car, the officer `off` metres away and looking at him. */
function apart(off: number, seed = 1): World {
  const w = makeWorld({ seed, temper: 'calm' });
  w.driver.exitAt = 0;
  run(w, 4);
  w.driver.beatAt = 9999;
  w.floor.unasked.nextAt = 9999;
  w.officer.pos = { x: w.driver.pos.x + off, y: 0, z: w.driver.pos.z };
  heard(w, 0, true);
  return w;
}
const ask = (w: World, id: string): string[] => {
  const n = w.events.length;
  step(w, { ...emptyInput(w), ...aimAtDriver(w), ask: id });
  heard(w);
  return said(w, n);
};

describe('"Huh?"', () => {
  test('asked from far off he has not heard it: the question stays open, and the second time he answers', () => {
    const w = apart(FAR_M + 1.5);
    expect(HUH).toContain(ask(w, 'name')[0]);
    expect(w.driver.askedQ).not.toContain('name');
    const again = ask(w, 'name');
    expect(HUH).not.toContain(again[0]);
    expect(w.driver.askedQ).toContain('name');
  });

  test('up close he hears it the first time', () => {
    for (let seed = 1; seed < 6; seed++) expect(HUH).not.toContain(ask(apart(2, seed), 'name')[0]);
  });

  /** Plays a call at its door and gives back what he said and the choices taken. */
  const party = (id: string, seed: number) => {
    const picks: string[] = [];
    const first = (o: { id: string }[]) => (picks.push(o[0]!.id), o[0]!.id);
    const w = talkAt(id, first, 'comply', 'clean', '', { seed }, true);
    expect(w.scene!.done.some((d) => d.how === 'over')).toBe(true);
    return { w, picks, asked: said(w).filter((t) => HUH.includes(t)).length };
  };
  test('over the music at a party he asks once, the same choices are still there, and the talk goes on', () => {
    const runs = [1, 2, 3, 4].map((seed) => party('noise-complaint', seed));
    for (const r of runs) expect(r.asked).toBeLessThanOrEqual(1);
    const lost = runs.filter((r) => r.w.floor.huh);
    expect(lost.length).toBeGreaterThan(0);
    for (const r of lost) expect(r.picks.length).toBeGreaterThan(new Set(r.picks).size);
  });

  test('a call with the joke in its own words does not get it twice', () => {
    expect(party('case-union-party', 2).w.floor.huh).toBeUndefined();
  });
});

test('a slow answer is a clue: lies take clearly longer to come out than the truth', () => {
  const waits: Record<'lie' | 'truth', number[]> = { lie: [], truth: [] };
  for (let i = 0; i < 40; i++) {
    // The same twenty drivers, once telling the truth and once not.
    const w = apart(1.6, 1 + (i >> 1));
    const f = w.driver.story!.facts.find((x) => x.id === 'name')!;
    f.lying = i % 2 === 1;
    const n = w.events.length;
    ask(w, 'name');
    const talk = w.events.slice(n).filter((e) => e.type === 'ask' || e.type === 'speak');
    const [q, a] = [talk[0]!, talk.find((e) => e.type === 'speak' && e.who === 'driver')!];
    waits[f.lying ? 'lie' : 'truth'].push(a.t - q.t);
  }
  const mean = (l: number[]) => l.reduce((x, y) => x + y, 0) / l.length;
  expect(waits.lie.length).toBeGreaterThan(5);
  expect(mean(waits.lie) - mean(waits.truth)).toBeGreaterThan(0.8);
  // The same in the written talk: "How many people are in there?" "Like five."
  const q = { who: 'officer', text: 'How many people are in there?' };
  const five = (acting: string) => paceGap(q, { who: 'driver', text: 'Like five.', acting }, 1.5);
  expect(five('evasive, count')).toBeGreaterThan(1.1);
  expect(five('deadpan')).toBeLessThan(0.6);
});

describe('the quiet moments', () => {
  test('in handcuffs he has things to say about it, and never asks if he can go', () => {
    for (const temper of ['calm', 'nervous', 'drunk', 'hostile'] as const) {
      const w = makeWorld({ seed: 3, temper });
      w.driver.exitAt = 0;
      run(w, 4);
      w.driver.state = 'cuffed';
      w.driver.temper.kind = temper;
      w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z };
      w.floor.unasked.nextAt = 9999;
      heard(w, 0, true);
      const n = w.events.length;
      for (let i = 0; i < 30 * 45; i++) {
        w.driver.temper.kind = temper;
        w.driver.speakAt = 1e9;
        step(w, { ...emptyInput(w), ...aimAtDriver(w) });
      }
      const lines = said(w, n);
      expect(lines.length, temper).toBeGreaterThan(0);
      for (const t of lines) expect(COMMON.cuffed[temper], temper).toContain(t);
    }
  });

  test('left waiting over a choice he says something, once for each choice and twice in a call at most', () => {
    const call = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
    let spoke = 0;
    for (let seed = 1; seed < 7; seed++) {
      const w = createWorld(CATALOG.levels['neighborhood']!, call, {
        seed,
        driverMode: 'comply',
        site: 'elm-motel',
      });
      const stand = w.site!.points!.driverStand!;
      w.officer.pos = { x: stand.x + 0.5, y: 0, z: stand.z };
      for (let i = 0; i < 30 * 45; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w) });
      const lines = said(w).filter((t) => Object.values(COMMON.waiting).flat().includes(t));
      expect(lines.length).toBeLessThanOrEqual(2);
      spoke += lines.length;
    }
    expect(spoke).toBeGreaterThan(2);
  });
});
