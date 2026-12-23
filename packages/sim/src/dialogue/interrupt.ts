import { dist2d, type Temper } from '@ci/shared';
import type { World } from '../types';
import { bump } from '../driver/mood';
import { chance } from './beats';
import { say } from './floor';
import { COMMON } from './story';

/**
 * Interruptions (plans/10-dialogue-flow.md, step 4). The officer can always speak: a question over
 * someone's answer stops them mid-word (floor.ts does that part) and here the person takes it the
 * way their mood says. Two moods also cut into the officer's longer lines now and then. Like the
 * beats, none of it uses the dice.
 */

/** What being talked over does to them: a little anger for everyone, more for some. */
export const INTERRUPT_MOOD: Record<Temper, { anger: number; panic: number }> = {
  calm: { anger: 1, panic: 0 },
  nervous: { anger: 1, panic: 4 },
  drunk: { anger: 0, panic: 0 },
  hostile: { anger: 5, panic: 0 },
};
/** How far into the officer's line their word comes: the drunk one takes a while to notice. */
const NOTICE: Record<Temper, number> = { calm: 0.3, nervous: 0.2, hostile: 0.12, drunk: 0.9 };
/** How often a flustered (nervous) person has to find their place before the next answer. */
export const LOST_PLACE_ODDS = 0.5;

/**
 * The officer's line has to be this long for anyone to cut into it. Was 2.8 until his VoxCPM voice, which
 * talks faster: the same share of his lines (about 6 in 10) is long enough at 2.1.
 */
export const BUTT_MIN_LINE = 2.1;
/** How often the two moods that do it cut in, and the least time between two. */
export const BUTT_ODDS: Partial<Record<Temper, number>> = { hostile: 0.3, drunk: 0.25 };
export const BUTT_EVERY = 25;
const LISTENING = ['in_car', 'standing', 'hands_up', 'kneeling', 'prone', 'cuffed', 'holding'];

const pick = (world: World, lines: readonly string[], salt: number): string | undefined =>
  lines[Math.floor(chance(world, salt) * lines.length)];

/** Once a tick, after the floor and the reactions. */
export function updateInterruptions(world: World): void {
  const f = world.floor;
  const d = world.driver;
  const now = f.now.talk;

  // The officer just cut in on the suspect's line.
  const c = f.cutIn;
  f.cutIn = null;
  if (c && c.who.startsWith('driver:') && now) {
    const mood = d.temper.kind;
    const m = INTERRUPT_MOOD[mood];
    if (m.anger) bump(world, 'anger', m.anger);
    if (m.panic) bump(world, 'panic', m.panic);
    world.events.push({ t: world.t, type: 'interrupt', by: 'officer', mood, ...(c.by ? { oi: c.by } : {}) });
    const text = pick(world, COMMON.interruptions[mood], 11);
    // Their word lands under the line that cut them off; it holds nothing up.
    if (text)
      f.react.due = {
        at: world.t + Math.min(NOTICE[mood], Math.max(0.1, now.until - world.t - 0.3)),
        who: 'driver',
        text,
        line: now.from,
        must: true,
      };
  }

  // A hostile or drunk person cutting into a long line of the officer's.
  if (now && now.conv && now.from === world.t) {
    f.butt = null;
    const dur = now.until - now.from;
    const odds = BUTT_ODDS[d.temper.kind];
    const o = world.officers[Number(now.who.slice(8)) || 0] ?? world.officer;
    if (
      odds !== undefined &&
      (!f.exchange || f.exchange.until !== undefined) &&
      !c &&
      dur >= BUTT_MIN_LINE &&
      world.t >= f.buttAt &&
      LISTENING.includes(d.state) &&
      !d.slump &&
      dist2d(o.pos, d.pos) < 10 &&
      chance(world, 13) < odds
    ) {
      const text = pick(world, COMMON.buttIn[d.temper.kind as 'hostile' | 'drunk'], 14);
      if (text) f.butt = { at: now.from + dur * (0.5 + 0.2 * chance(world, 15)), line: now.from, text };
    }
  }
  const b = f.butt;
  if (!b || world.t < b.at) return;
  f.butt = null;
  // Only into the line it was aimed at, while he is still saying it and they are still listening.
  if (!now || now.from !== b.line || now.until - world.t < 0.5 || !LISTENING.includes(d.state) || d.slump)
    return;
  f.buttAt = world.t + BUTT_EVERY;
  f.react.due = null;
  world.events.push({ t: world.t, type: 'interrupt', by: 'driver', mood: d.temper.kind });
  say(world, { type: 'speak', who: 'driver', text: b.text }, { how: 'butt' });
}
