import { expect, test } from 'vitest';
import { ON_THE_WAY } from '../src/dialogue/floor';
import { GENTLE, MOST_OVER } from '../src/dialogue/pace';
import { CATALOG } from '../test/content';
import { talkAt } from './talkAt';

/**
 * Talk flows (Eric, Dec 24): replies come at different speeds, people sometimes start before the other has
 * finished, nothing is lost under it, no stale radio news after the call, and an extra question the player
 * picks never leads into the answer to a different one.
 */
const SITES: Record<string, string> = {
  'drunk-disorderly': 'harbor-bar',
  'traffic-stop': 'elm-motel',
  'gas-station-armed': 'gas-station',
  'person-in-crisis': 'park',
};
/** People arguing with each other here, so they must also be heard stepping on each other's words. */
const ROWS = ['traffic-stop', 'drunk-disorderly', 'grill-incident', 'hedge-feud', 'shoplifter'];
/** One of each other kind of call: every ordinary call has the same timing. */
const OTHERS = [
  'gas-station-armed',
  'person-in-crisis',
  'barricaded-man',
  'checkout-time',
  'case-karaoke-night',
  'aftermath-receipt',
  'unit-13',
];
type Said = { t: number; end: number; who: string; text: string };

function play(id: string): { lines: Said[]; stale: string[]; lost: string[] } {
  const more = id === 'traffic-stop' ? { personality: 'chief' as const } : {};
  const site = SITES[id] ?? '';
  const w = talkAt(id, (o) => o[0]!.id, 'comply', 'clean', site, { seed: 5, briefed: true, ...more }, !site);
  const lines: Said[] = [];
  const stale: string[] = [];
  const lost: string[] = [];
  const over = w.events.find((e) => e.type === 'end')?.t ?? Infinity;
  for (const e of w.events) {
    if (e.type === 'cutOff' && !e.radio) {
      const l = lines.at(-1);
      // The shouting before the officer has arrived may be cut; the conversation may not.
      if (l && l.end > e.t && lines.length > 3) lost.push(l.text);
    }
    if (e.type === 'radio' && !e.heard && e.t > over && ON_THE_WAY.test(e.text)) stale.push(e.text);
    if (e.type !== 'speak' && e.type !== 'ask' && e.type !== 'cmd') continue;
    if (!e.text) continue;
    const who = e.type === 'speak' ? `${e.who}${e.si ?? ''}${e.civ ?? ''}` : 'officer';
    lines.push({ t: e.t, end: e.t + (e.dur ?? 0), who, text: e.text });
  }
  return { lines, stale, lost };
}

test.each([...ROWS, ...OTHERS])('%s: replies come at a human pace and nothing is lost', (id) => {
  const { lines, stale, lost } = play(id);
  // What the officer says waits for the player to pick it; the others answer by themselves.
  const gaps = lines
    .slice(1)
    .map((l, i) => ({ l, last: lines[i]! }))
    .filter(({ l, last }) => l.who !== last.who && l.who !== 'officer')
    .map(({ l, last }) => l.t - last.end);
  expect(gaps.length).toBeGreaterThan(8);
  const same = gaps.filter((g) => g > 0.3 && g < 0.5).length / gaps.length;
  expect(same, 'replies on the same beat').toBeLessThan(0.35);
  const over = gaps.filter((g) => g < -0.05).length;
  if (GENTLE.includes(id)) expect(over, 'nobody talks over him').toBe(0);
  else expect(over, 'talking over each other').toBeGreaterThan(ROWS.includes(id) ? 1 : 0);
  expect(Math.min(...gaps)).toBeGreaterThan(-MOST_OVER - 0.1);
  expect(stale).toEqual([]);
  expect(lost).toEqual([]);
});

/** call, scene, the extra question's reply, and the answer to another question that used to follow it. */
const DETOURS = [
  ['traffic-stop', 'streamer', 'openC_1a', 'openC_2'],
  ['traffic-stop', 'drunk', 'drink_whoseideawasit_1b', 'drink_whoseideawasit_2'],
  ['traffic-stop', 'drunk', 'walk_6a', 'walk_7'],
  ['traffic-stop', 'nervous', 'lean_maamthisisthep_1b', 'lean_maamthisisthep_2'],
  ['traffic-stop', 'stoner', 'hold_2a', 'hold_3'],
  ['traffic-stop', 'stoner', 'hold_2b', 'hold_3'],
  ['traffic-stop', 'stoner', 'openC_5a', 'openC_6'],
  ['traffic-stop', 'chief', 'susp_2a', 'susp_3'],
  ['traffic-stop', 'traveler', 'choice2_6a', 'choice2_7'],
  ['shoplifter', 'bag', 'cold2_6a', 'cold2_6z'],
  ['grill-incident', 'brisket', 'pushed_1a', 'pushed_1z'],
] as const;

test('an extra question never leads into the answer to another one', () => {
  const nodes = (id: string, scene: string) =>
    Object.values(CATALOG.incidents)
      .find((i) => i.id === id)!
      .scenes!.find((s) => s.id === scene)!.nodes;
  const wrong = DETOURS.filter(
    ([id, scene, from, to]) => nodes(id, scene).find((n) => n.id === from)!.next === to,
  );
  expect(wrong).toEqual([]);
  const text = (id: string, scene: string, node: string) =>
    JSON.stringify(nodes(id, scene).find((n) => n.id === node)!.steps);
  expect(text('drunk-disorderly', 'wedding', 'tonight_3')).toContain('the little ones');
  expect(text('drunk-disorderly', 'wedding', 'banned_1b')).toContain("So why's he in here?");
  expect(text('traffic-stop', 'theater', 'openA_2a')).toContain('Is that blood?');
  expect(text('traffic-stop', 'bored', 'patrol_0b')).toContain('how fast');
});

test('once a call is over the radio drops only help on its way, never real news', () => {
  for (const old of [
    'Unit 14 is two minutes out.',
    "Backup's two minutes out. They had to stop for gas.",
    "Unit 12, K9 Unit 9 is coming to you. That's him barking.",
    'K9 Unit 9 on scene. Sergeant Biscuit is gonna take a walk around the car.',
  ])
    expect(ON_THE_WAY.test(old), old).toBe(true);
  for (const news of [
    "K9 Unit 9: my dog's been shot! I need a vet out here, right now!",
    'K9 Unit 9: Biscuit found the gun. Can somebody with thumbs come and get it?',
    "K9 Unit 9: positive alert on the driver's side.",
  ])
    expect(ON_THE_WAY.test(news), news).toBe(false);
});
