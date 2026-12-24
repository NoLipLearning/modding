import { expect, test } from 'vitest';
import { PERSONALITIES } from '../src/index';
import { CATALOG } from '../test/content';
import { neverReached } from './talkAt';

/**
 * Every choice in the ordinary calls comes up for somebody, is said, and leads where it is written to lead
 * (Dec 23). The quick check plays the calls with the most ways to go wrong; `EVERY_CHOICE=all npx vitest run
 * -c vitest.qa.config.ts everyChoice` plays all of them, about eight minutes. Run it after rewriting a scene.
 */
type Way = NonNullable<Parameters<typeof neverReached>[2]>;
const grandson: Way = { site: '', doorsOpen: true, more: [{ twists: ['grandson'] }] };
const WAYS: Record<string, Way> = {
  'drunk-disorderly': { site: 'harbor-bar' },
  'stuck-at-crossing': { site: 'rail-crossing' },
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
  'welfare-check': grandson,
  'case-the-will': grandson,
};
const QUICK = [
  ...Object.keys(WAYS).filter((id) => id !== 'slumped-driver'),
  'donut-heist',
  'case-captains-father',
  'case-last-cruller',
  'case-mailbox-bandit',
  'bake-sale',
  'grill-incident',
  'aftermath-receipt',
];
const RECORD: Record<string, string> = { drunk: 'dui', wanted: 'warrant', stolencar: 'stolen' };
const calls = Object.values(CATALOG.incidents)
  .filter((i) => !i.real && (process.env.EVERY_CHOICE ? true : QUICK.includes(i.id)))
  .flatMap((i) =>
    (i.scenes ?? []).filter((s) => s.nodes.some((n) => n.fork)).map((s) => [i.id, s.id] as const),
  );

test.each(calls)(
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
