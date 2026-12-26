import { expect, test } from 'vitest';
import { CATALOG } from '../test/content';
import { playBar, theBar } from './barCase';

const BAR = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
const NOSE = 'The one with the nose';
const ELSE = 'Somebody else';
/** Who really started it, how many officers, who they charge, and the ending that is true of it. */
// (With three or more, the boy and the fish may have walked out by then.)
const CASES: [string, number, string[], string][] = [
  ['swung', 3, ['The big guy'], 'himRight'],
  ['shoved', 2, ['The big guy'], 'himShoved'],
  ['cake', 2, [ELSE, 'The birthday boy'], 'boyRight'],
  ['shoved', 4, [NOSE, 'You with the nose. Outside'], 'noseRight'],
  ['cake', 1, [NOSE], 'noseWrong'],
  ['swung', 1, [ELSE, 'The guy with the fish'], 'fishCharged'],
];
test.each(CASES)('%s, %i officers, %j: %s', (version, officers, picks, ending) => {
  const w = theBar(officers, version);
  const flags = playBar(w, picks);
  expect(flags).toEqual(
    expect.arrayContaining(['brokenUp', 'apart', 'heardHis', 'heardNose', 'settled', ending]),
  );
  // The big guy rightly charged is still an ordinary arrest, so that one ends in cuffs like it always did.
  const named = BAR.endings!.find((e) => e.when.flag && flags.includes(e.when.flag))?.id;
  expect(named).toBe(ending === 'himRight' ? undefined : ending);
  // In that order, and the two of them well away from each other while they tell it.
  expect(flags.indexOf('apart')).toBeLessThan(flags.indexOf('heardHis'));
  // Nobody got a bad word in the review for it: the call was simply closed.
  expect(w.mission.objectives[BAR.objectives!.findIndex((o) => o.id === 'custody')]).toBe('done');
  expect(w.t).toBeLessThan(290);
});
test.each([1, 2, 4])('%i officers who walk off in the middle of a talk can still charge somebody', (n) => {
  const w = theBar(n, 'shoved');
  expect(playBar(w, [NOSE], 300, true)).toContain('noseRight');
  expect(w.t).toBeLessThan(290);
});
test('nobody charged is still the ending it was', () => {
  const w = theBar(1, 'cake');
  expect(playBar(w, ['Nobody'])).toContain('settled');
  expect(w.mission.endReason).toBe('warned');
});
