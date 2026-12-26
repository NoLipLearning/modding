import { describe, expect, it } from 'vitest';
import { contentFolder } from './content';

/**
 * Eric, Dec 26: "make sure future calls are built with coop in mind as well, but always able to play solo".
 * A new call fails here until it has something for a second, third and fourth officer to do.
 * How: "The rules for every new call" in docs/scenes.md.
 */

/** From before the rule. Take a call off this list when it is given something; never add one. */
const OLDER = `
  aftermath-drive-through aftermath-receipt birch-produce cartel-shootout case-karaoke-night gamer-welfare
  drunk-disorderly free-refill grill-incident noise-complaint spin-cycle aftermath-flip-flops aftermath-gnomes alley-prowler bake-sale bank-heist barricaded-man
  case-bake-sale-cartel case-captains-father case-chiefs-parking-spot case-complaint-unit-12 case-do-not-disturb
  case-duck-pond-accords case-hoa-standoff case-influencer-hostage case-last-cruller case-mailbox-bandit
  case-pump-three case-the-will case-union-party checkout-time data-center donut-heist end-of-the-pier
  evidence-return flamingo-violation gas-station-armed hedge-feud motel-noise park-streaker person-in-crisis
  pump-dispute report-an-officer robbery-in-progress room-four shoplifter slumped-driver stuck-at-crossing
  test-drive traffic-stop unit-13 welfare-check
`
  .trim()
  .split(/\s+/);
/** Alone on purpose. */
const ALONE = ['ride-along'];
/** The crew's part is in the game's code and not in the call's file: a raccoon on your camera, a drone each, the fire extinguisher. */
const IN_CODE = ['real-raccoon-flood', 'real-drone-shoplifters', 'real-ten-dollars-of-regular'];

/** What a call's file says when it has something for more than one officer. */
const FOR_A_CREW = [
  /"crew":\s*\{/, // things to find, a fight to pull apart, people to mind
  /"together":\s*\[/, // a choice that needs several pairs of hands
  /"beside":/, // a second talk at the same time
  /"mate":/, // a goal of the partner's own
  /"!?(coop|crew:\d)"/, // steps that only a crew gets
];
const texts = (folder: string) =>
  (contentFolder(folder) as { id?: string }[]).flatMap((c) =>
    c.id ? [{ id: c.id, text: JSON.stringify(c) }] : [],
  );
const CALLS = [...texts('incidents'), ...texts('real')];
const has = (text: string) => FOR_A_CREW.some((r) => r.test(text));

describe('every new call has something for a crew', () => {
  it('a call that is not on the old list gives the other officers something to do', () => {
    const missing = CALLS.filter((c) => ![...OLDER, ...ALONE, ...IN_CODE].includes(c.id) && !has(c.text));
    expect(
      missing.map((c) => c.id),
      'nothing here for a second, third or fourth officer: see "The rules for every new call" in docs/scenes.md',
    ).toEqual([]);
  });

  it('the old list only gets shorter', () => {
    expect(OLDER.length).toBeLessThanOrEqual(52);
    const ids = CALLS.map((c) => c.id);
    expect(OLDER.filter((id) => !ids.includes(id) || has(CALLS.find((c) => c.id === id)!.text))).toEqual([]);
  });
});
