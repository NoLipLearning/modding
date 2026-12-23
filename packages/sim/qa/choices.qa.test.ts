import { describe, expect, it } from 'vitest';
import type { SceneNode, SceneScript } from '@ci/shared';
import { CATALOG } from '../test/content';

/**
 * The player does the talking (Eric, Dec 23: "it just plays without me"). In every ordinary call the
 * officer's side is the player's: a choice comes early, comes often, always has something to choose
 * between, and nobody answers it for them. The Real Calls play a real video and keep their own rules.
 */
const FIRST = 13; // seconds of talk before the first choice
const LONGEST = 36; // seconds of talk without one
/** Calls the choices have not been written for yet. Only ever take calls off this list. */
const TO_DO: string[] = [
  'bake-sale',
  'bar-fight',
  'barricaded-man',
  'birch-produce',
  'cartel-shootout',
  'case-bake-sale-cartel',
  'case-captains-father',
  'case-chiefs-parking-spot',
  'case-complaint-unit-12',
  'case-do-not-disturb',
  'case-duck-pond-accords',
  'case-hoa-standoff',
  'case-influencer-hostage',
  'case-karaoke-night',
  'case-last-cruller',
  'case-mailbox-bandit',
  'case-pump-three',
  'case-the-will',
  'case-union-party',
  'checkout-time',
  'domestic-3b',
  'donut-heist',
  'drunk-disorderly',
  'end-of-the-pier',
  'evidence-return',
  'flamingo-violation',
  'free-refill',
  'gamer-welfare',
  'gas-station-armed',
  'grill-incident',
  'hedge-feud',
  'motel-noise',
  'noise-complaint',
  'park-streaker',
  'person-in-crisis',
  'pump-dispute',
  'report-an-officer',
  'robbery-in-progress',
  'room-four',
  'shoplifter',
  'slumped-driver',
  'spin-cycle',
  'stuck-at-crossing',
  'test-drive',
  'unit-13',
  'welfare-check',
];

const RECORD = 'var:record=';
/** Whether something can happen when the name comes back from dispatch as `record`: it is only one thing at a time. */
const can = (cond: string | string[] | undefined, record: string): boolean =>
  [cond ?? []].flat().every((w) => !w.startsWith(RECORD) || w === RECORD + record);
const long = (n: SceneNode, record: string): number =>
  n.steps.reduce((t, s) => {
    if (!can(s.if, record)) return t;
    if ('say' in s) return t + 0.35 + Math.max(0.8, [s.say].flat()[0]!.length / 15);
    return t + ('wait' in s ? s.wait : 0);
  }, 0);
const after = (n: SceneNode, record: string): string[] =>
  n.next
    ? [n.next]
    : [...(n.branch ?? []).filter((b) => can(b.if, record)).map((b) => b.next), ...(n.random ?? [])];

/** Seconds of talk along every way from `from` until the next choice or the end of the scene. */
function stretches(scene: SceneScript, from: string): number[] {
  const out: number[] = [];
  const walk = (id: string, t: number, seen: string[], record: string): void => {
    if (seen.includes(id)) return;
    const n = scene.nodes.find((x) => x.id === id)!;
    const now = t + long(n, record);
    const to = n.fork ? [] : after(n, record);
    if (!to.length) out.push(now);
    for (const next of to) walk(next, now, [...seen, id], record);
  };
  const records = [...JSON.stringify(scene).matchAll(/"var:record=(\w+)"/g)].map((m) => m[1]!);
  for (const record of new Set(['', ...records])) walk(from, 0, [], record);
  return out;
}

const scenes = Object.values(CATALOG.incidents)
  .filter((i) => !i.real)
  .flatMap((i) => (i.scenes ?? []).map((scene) => ({ call: i.id, scene })))
  // A short word in passing (a witness pointing the way) has nothing to choose.
  .filter(({ scene }) => scene.nodes.some((n) => n.fork));

describe('the player says the officer’s lines', () => {
  it.each(scenes.map((s) => [`${s.call}/${s.scene.id}`, s] as const))('%s', (_, { call, scene }) => {
    const wrong: string[] = [];
    for (const t of stretches(scene, scene.start))
      if (t > FIRST) wrong.push(`first choice after ${t.toFixed(0)} s`);
    for (const n of scene.nodes) {
      if (!n.fork) continue;
      if (n.fork.silence) wrong.push(`${n.id}: goes on without the player`);
      if (n.fork.choices.length < 2) wrong.push(`${n.id}: nothing to choose between`);
      if (n.fork.choices.every((c) => c.once)) wrong.push(`${n.id}: every choice can run out`);
      for (const c of n.fork.choices)
        for (const t of stretches(scene, c.next))
          if (t > LONGEST) wrong.push(`${n.id} "${c.label}": ${t.toFixed(0)} s of talk without a choice`);
    }
    const found = [...new Set(wrong)];
    if (TO_DO.includes(call)) return;
    expect(found).toEqual([]);
  });
});
