import { describe, expect, test } from 'vitest';
import {
  createShift,
  createWorld,
  emptyInput,
  rookieBot,
  shiftWorld,
  step,
  stepShift,
  type DriverMode,
  type World,
} from '../src/index';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The man asleep in a car that is in drive (Dec 23): pills, whiskey or low blood sugar. */
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));
const call = callOf('slumped-driver');
const PILLS = 'flee';
const WHISKEY = 'comply';
const SUGAR = 'fight';
const play = (want: string | string[], mode: DriverMode, site?: string) =>
  talkAt('slumped-driver', want, mode, 'clean', site ?? 'main-st-south');

/** What has to be picked earlier for a choice to come up at all. */
const BEFORE: Record<string, string[]> = { 'Get medical here now': ['Give me a second'] };

describe('the slumped driver', () => {
  test('every choice is reached and answered', () => {
    const scene = call.scenes![0]!;
    for (const n of scene.nodes)
      for (const c of n.fork?.choices ?? []) {
        if (!c.say) continue;
        const heard = ([PILLS, WHISKEY, SUGAR] as const).some((m) =>
          said(
            play(
              [...(BEFORE[c.label] ?? []), ...(n.id === 'shake' ? ['Try to wake him again'] : []), c.label],
              m,
            ),
          ).includes(c.say!),
        );
        expect(heard, `${n.id}: ${c.label}`).toBe(true);
      }
  }, 120_000);

  test('woken with the car in drive, it rolls; put in park first, it does not', () => {
    for (const mode of [WHISKEY, SUGAR, PILLS] as const) {
      const woken = play('Wake him up', mode);
      expect(woken.mission.flags, mode).toContain('left:roll');
      expect(said(woken).join(' '), mode).toMatch(/in park/);
      const parked = play('Put it in park first', mode);
      expect(parked.mission.flags, mode).not.toContain('left:roll');
    }
  });

  test('a man who took pills says nothing until he is given Narcan', () => {
    const w = play('Try to wake him again', PILLS);
    const aid = w.events.find((e) => e.type === 'aid')!.t;
    const first = w.events.find((e) => e.type === 'speak' && e.who === 'driver')!.t;
    expect(first).toBeGreaterThan(aid + 3);
    expect(w.driver.slump).toBeNull();
    expect(w.events.filter((e) => e.type === 'revived')).toHaveLength(1);
  });

  test('he can sit down on the curb at every place it can happen', () => {
    const sites = (CATALOG.levels.neighborhood!.sites ?? []).filter((s) => s.kinds?.includes('slumped'));
    expect(sites.length).toBeGreaterThan(4);
    for (const { id } of sites) {
      const w = play(['Step out of the car', 'Come sit on the curb'], WHISKEY, id);
      const bag = w.site!.adds!.props!.find((p) => p.id === 'bag')!.pos;
      expect(w.driver.stage?.body, id).toBe('sitFloor');
      expect(Math.hypot(w.driver.pos.x - bag.x, w.driver.pos.z - bag.z), id).toBeLessThan(1.3);
    }
  }, 60_000);

  test('left alone he never wakes by himself with the officer far off', () => {
    const w = createWorld(CATALOG.levels.neighborhood!, call, { seed: 4, driverMode: WHISKEY });
    for (let i = 0; i < 30 * 30; i++) step(w, emptyInput(w));
    expect(w.driver.slump).toBe('drunk');
  });
});

/** Found by the practice shifts: the car that had rolled stood in the road for good, and wedged the patrol car. */
test('after the call his car is not left standing on the town map', () => {
  const incidents = CATALOG.incidents.filter((i) => i.site && !i.tutorial && !i.case);
  const s = createShift(CATALOG.levels.neighborhood!, { seed: 5, incidents, firstShift: true, length: 900 });
  const bot = rookieBot(5);
  let rolled = false;
  for (let i = 0; i < 30 * 420 && !s.ended; i++) {
    stepShift(s, [bot.input(s, shiftWorld(s))]);
    const w = shiftWorld(s);
    if (w !== s.patrol) rolled ||= w.cars.some((c) => c.id === 'sedan');
    else expect(s.patrol.cars.some((c) => c.id === 'sedan')).toBe(false);
  }
  expect(rolled).toBe(true);
}, 60_000);
