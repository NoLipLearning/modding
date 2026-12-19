import type { CommandGroup, Temper } from '@ci/shared';
import type { World } from '../types';
import { driverSay } from '../driver/actions';
import { bump } from '../driver/mood';
import { atPatrolCar, canRunByRadio, hasLicense, isStop, licenseRan, recordOf, WANTED } from '../stop';
import { chance } from './beats';
import { COMMON } from './story';

/**
 * One key holds a conversation (plans/10-dialogue-flow.md, step 7). The line a tap of the talk key
 * says is the one a sensible officer would say next, so a new player can work a whole traffic stop
 * with one key: why I stopped you, license, run it, and then what the answer calls for. Holding
 * the key a moment longer says the same line firmly. Asking what was already answered gets told so.
 */

/**
 * The next step of a traffic stop with the driver still seated: the thing the stop is waiting on.
 * Null when there is nothing the stop itself needs (small talk fills the time), or off a stop.
 */
export function stopNext(w: World): string | null {
  const d = w.driver;
  if (!isStop(w) || w.mission.ended || !d.story || d.slump || d.state !== 'in_car') return null;
  const asked = (id: string) => d.askedQ.includes(id);
  if (!hasLicense(w) && !asked('why') && !asked('license') && !w.proc.explained) return 'ask:why';
  // A lie about drinking that the evidence caught out: he comes out of the car for the tests.
  if (d.story.facts.some((f) => f.id === 'drinking' && f.caught && f.lying)) return 'out';
  // No license in hand: ask once. Someone who "left it at home" is not asked for ever.
  if (!hasLicense(w)) return asked('license') ? null : 'ask:license';
  if (canRunByRadio(w)) return atPatrolCar(w) ? 'laptop' : 'runLicense';
  // Waiting on dispatch.
  if (!licenseRan(w)) return null;
  const record = recordOf(w);
  // Wanted, a stolen car or a drunk: he comes out of the car.
  if (WANTED.includes(record)) return 'out';
  if (!w.proc.explained) return 'explain';
  return record === 'clean' ? 'warn' : 'ticket';
}

/** What saying a line firmly does to each mood: nervous people jump to it, hostile ones bristle. */
export const FIRM: Record<Temper, { pressure: number; anger: number; panic: number }> = {
  calm: { pressure: 1.15, anger: 0, panic: 0 },
  nervous: { pressure: 1.5, anger: 0, panic: 4 },
  drunk: { pressure: 1.15, anger: 0, panic: 0 },
  hostile: { pressure: 1, anger: 6, panic: 0 },
};

/** A line said firmly: moves the mood, and gives back how much harder an order lands. */
export function firmly(world: World, group: CommandGroup | 'ask'): number {
  // The radio does not care how you say it.
  if (group === 'radio') return 1;
  const f = FIRM[world.driver.temper.kind];
  if (f.anger) bump(world, 'anger', f.anger);
  if (f.panic) bump(world, 'panic', f.panic);
  world.events.push({ t: world.t, type: 'firm', mood: world.driver.temper.kind });
  return group === 'order' ? f.pressure : 1;
}

/** How asking the same thing again lands, by mood. */
export const AGAIN_MOOD: Record<Temper, { anger: number; panic: number }> = {
  calm: { anger: 1, panic: 0 },
  nervous: { anger: 0, panic: 3 },
  drunk: { anger: 0, panic: 0 },
  hostile: { anger: 4, panic: 0 },
};

/** The officer asked something they have already answered: they say so, by mood. */
export function saidAlready(world: World): void {
  const mood = world.driver.temper.kind;
  const lines = COMMON.alreadyAsked[mood];
  const m = AGAIN_MOOD[mood];
  if (m.anger) bump(world, 'anger', m.anger);
  if (m.panic) bump(world, 'panic', m.panic);
  world.events.push({ t: world.t, type: 'again', mood });
  // Remember the last objection even if a different question came between repetitions.
  const previous = world.events
    .slice(-80)
    .reverse()
    .find(
      (e) => e.type === 'speak' && e.who === 'driver' && (e.si ?? 0) === world.si && lines.includes(e.text),
    );
  const fresh =
    previous?.type === 'speak' && lines.length > 1 ? lines.filter((text) => text !== previous.text) : lines;
  driverSay(world, fresh[Math.floor(chance(world, 41) * fresh.length)]!, true);
}
