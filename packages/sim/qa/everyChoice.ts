import { expect, test } from 'vitest';
import { PERSONALITIES } from '../src/index';
import { CATALOG } from '../test/content';
import { neverReached } from './talkAt';

/**
 * Every choice in the ordinary calls comes up for somebody, is said, and leads where it is written to lead
 * (Dec 23). The quick check plays the calls with the most ways to go wrong; `EVERY_CHOICE=all npx vitest run
 * -c vitest.qa.config.ts everyChoice` plays all of them, about 20 minutes. Run it after rewriting a scene.
 */
type Way = NonNullable<Parameters<typeof neverReached>[2]>;
const grandson: Way = { site: '', doorsOpen: true, more: [{ twists: ['grandson'] }] };
const WAYS: Record<string, Way> = {
  'drunk-disorderly': { site: 'harbor-bar' },
  // Only for an officer who walks up to the rails to look, as the man asks.
  'stuck-at-crossing': { site: 'rail-crossing', except: ['Okay! I looked!', "It's still grass!"] },
  'pump-dispute': { site: 'gas-station' },
  'case-pump-three': { site: 'gas-station' },
  'gas-station-armed': { site: 'gas-station' },
  'test-drive': { site: 'dales-lot' },
  'person-in-crisis': { site: 'park' },
  // Woken by a siren or a shout before the officer is at the window.
  'slumped-driver': {
    site: 'main-st-south',
    except: ['Your eyes were closed, man', 'Go ahead and turn the car off'],
  },
  // Only for an officer who walked round her car first.
  'flamingo-violation': {
    site: '',
    except: ["What's in your car?"],
    found: [[], ['counted', 'fileFound', 'matFound']],
  },
  // Only for one who had the whole story of the name, and arrests him anyway.
  'aftermath-gnomes': { site: '', except: ['Sure. He can sit by me'] },
  // Only with the clerk close by; the officer here goes straight to the man.
  'case-captains-father': { site: '', except: ['Has he been here before?'] },
  // Only with the neighbor well out of earshot.
  'hedge-feud': { site: '', except: ['She asked you to cut it in half', 'On Thursday? Over the fence?'] },
  'donut-heist': { site: '', doorsOpen: true, found: [[], ['hatFound'], ['hatFound', 'debFound']] },
  'barricaded-man': { site: '', doorsOpen: true, found: [[], ['staplerFound']] },
  shoplifter: { site: '', doorsOpen: true, patience: 60 },
  'welfare-check': grandson,
  'case-the-will': grandson,
};
const QUICK = [
  'drunk-disorderly',
  'stuck-at-crossing',
  'pump-dispute',
  'case-pump-three',
  'gas-station-armed',
  'test-drive',
  'person-in-crisis',
  'welfare-check',
  'case-the-will',
  'donut-heist',
  'case-captains-father',
  'case-last-cruller',
  'case-mailbox-bandit',
  'bake-sale',
  'grill-incident',
  'aftermath-receipt',
];
const RECORD: Record<string, string> = { drunk: 'dui', wanted: 'warrant', stolencar: 'stolen' };
/** Talks that are not reached by walking up to one man: after a fight, or with somebody in another room. */
// The bank heist's are with the driver outside, the kid at the door and after the cuffs: `bankHeist.test.ts` plays them.
const ELSEWHERE = ['bank-heist', 'robbery-in-progress', 'cartel-shootout', 'domestic-3b'];
const calls = Object.values(CATALOG.incidents)
  .filter(
    (i) => !i.real && !ELSEWHERE.includes(i.id) && (process.env.EVERY_CHOICE ? true : QUICK.includes(i.id)),
  )
  .flatMap((i) =>
    (i.scenes ?? [])
      // A second talk needs a second officer: `besideChoices.qa.test.ts`.
      .filter((s) => !s.beside && s.nodes.some((n) => n.fork))
      .map((s) => [i.id, s.id] as const),
  );

/** Part `part` of eight, so the parts play side by side. */
export function everyChoice(part: number): void {
  test.each(calls.filter((_, n) => n % 8 === part))(
    '%s, %s: every choice is reached and answered',
    (id, scene) => {
      const who = id === 'traffic-stop' && PERSONALITIES.find((p) => p.id === scene)?.id;
      const type = who ? { personality: who, ...(RECORD[who] ? { record: RECORD[who] } : {}) } : {};
      const way: Way = who
        ? { site: '', more: [type, { ...type, storyVars: { reason: 'doing 58 in a 35', stop: 'patrol' } }] }
        : (WAYS[id] ?? { site: '', doorsOpen: true });
      expect(neverReached(id, scene, way)).toEqual([]);
    },
    300_000,
  );
}
