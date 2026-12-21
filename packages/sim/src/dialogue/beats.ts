import { dist2d, suspectSlot, type Temper } from '@ci/shared';
import type { World } from '../types';
import { lineSeconds } from './floor';
import { COMMON } from './story';

/**
 * The rhythm of a conversation (plans/10-dialogue-flow.md, step 3): how long each kind of person
 * takes to start answering once the officer has finished, and the tiny reactions dropped in under
 * someone else's line. None of it uses the dice, so adding rhythm never changes how a call goes.
 */

/** Seconds between the end of the officer's line and the start of the reply, by mood. */
export const BEATS: Record<Temper, readonly [number, number]> = {
  hostile: [0.12, 0.35],
  calm: [0.35, 0.7],
  nervous: [0.5, 1.0],
  drunk: [0.9, 1.6],
};
/** Panicking, there is almost no pause at all, whoever they are. */
export const PANIC_BEAT: readonly [number, number] = [0.05, 0.2];
export const PANIC_AT = 70;
/** A lie takes a little longer to come out. */
export const LIE_BEAT: readonly [number, number] = [0.3, 0.6];
/** A bystander answering a question. */
export const BYSTANDER_BEAT: readonly [number, number] = [0.3, 0.7];

/** A number from 0 to 1 that is the same for the same call, tick and purpose (no dice rolled). */
export function chance(world: World, salt: number): number {
  let h = (world.seed ^ Math.imul(world.tick + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const within = (r: readonly [number, number], k: number) =>
  Math.round((r[0] + (r[1] - r[0]) * k) * 100) / 100;

/** How long the suspect in play takes to start an answer. */
export function replyBeat(world: World, lying = false): number {
  const d = world.driver;
  const base = d.mood.panic >= PANIC_AT ? PANIC_BEAT : BEATS[d.temper.kind];
  // Bias the existing mood window without advancing either random stream.
  const traits = d.brain?.traits;
  const bias = traits && base !== PANIC_BEAT ? (traits.nervous - traits.bold) * 0.35 : 0;
  const pause = within(base, Math.max(0, Math.min(1, chance(world, 1) + bias)));
  return (
    (world.floor.spokenAsk ? Math.min(0.36, pause) : pause) + (lying ? within(LIE_BEAT, chance(world, 2)) : 0)
  );
}
export const bystanderBeat = (world: World): number => within(BYSTANDER_BEAT, chance(world, 3));

/** The officer's line has to be at least this long for anyone to react during it. */
export const REACT_MIN_LINE = 2.5;
/** At least this long between two reactions. */
export const REACT_EVERY = 6;
/** How often each mood reacts to a line long enough to react to. */
export const REACT_ODDS: Record<Temper, number> = { calm: 0.45, nervous: 0.6, drunk: 0.55, hostile: 0.65 };
/** An answer this long gets an "Okay." from the officer if the player says nothing next. */
export const ACK_MIN_ANSWER = 2.5;
/** How long the player has to say something first, how often he bothers, and how far apart. */
export const ACK_AFTER = 0.6;
export const ACK_ODDS = 0.5;
export const ACK_EVERY = 8;
const LISTENING = ['in_car', 'standing', 'hands_up', 'kneeling', 'prone', 'cuffed', 'holding'];

/**
 * Once a tick: the suspect may drop a word in while an officer is talking to him, and the officer
 * acknowledges a long answer when nothing else follows it. A reaction is its own kind of event: it
 * is never in the queue, so it cannot delay a line or cut one off.
 */
export function updateReactions(world: World): void {
  const f = world.floor;
  const r = f.react;
  const now = f.now.talk;
  const d = world.driver;
  if (now && now.until > world.t && now.from !== r.seen) {
    r.seen = now.from;
    r.due = null;
    const dur = now.until - now.from;
    const oi = now.who.startsWith('officer:') ? Number(now.who.slice(8)) : -1;
    if (now.conv && oi >= 0) {
      // The suspect, part-way through the officer's line.
      const o = world.officers[oi] ?? world.officer;
      const can =
        (!f.exchange || f.exchange.until !== undefined) &&
        dur >= REACT_MIN_LINE &&
        world.t >= r.nextAt &&
        LISTENING.includes(d.state) &&
        !d.slump &&
        dist2d(o.pos, d.pos) < 10 &&
        chance(world, 4) < REACT_ODDS[d.temper.kind];
      if (can) {
        const lines = COMMON.reactions[d.temper.kind];
        const text = lines[Math.floor(chance(world, 5) * lines.length)];
        if (text)
          r.due = {
            at: now.from + dur * (0.4 + 0.25 * chance(world, 6)),
            who: 'driver',
            text,
            line: now.from,
          };
      }
    } else if (
      f.exchange?.until !== now.until &&
      now.who.startsWith('driver:') &&
      dur >= ACK_MIN_ANSWER &&
      world.t - r.askedAt < 30 &&
      chance(world, 8) < ACK_ODDS
    ) {
      // The officer who asked, just after a long answer.
      const lines = COMMON.reactions.officer;
      const text = lines[Math.floor(chance(world, 7) * lines.length)];
      if (text) r.due = { at: now.until + ACK_AFTER, who: 'officer', text, line: now.from, oi: r.askedBy };
    }
  }
  if (now?.conv && now.from === world.t) {
    r.askedAt = world.t;
    r.askedBy = Number(now.who.slice(8)) || 0;
  }
  const due = r.due;
  if (!due || world.t < due.at) return;
  r.due = null;
  if (!due.must && world.t < (due.who === 'driver' ? r.nextAt : r.ackAt)) return;
  const dur = reactSeconds(world, due);
  if (due.who === 'driver') {
    // Only under the line it was a reaction to, and done before that line is.
    if (!now || now.from !== due.line || (!due.must && now.until < world.t + dur)) return;
  } else {
    // Only into silence: nobody speaking, nothing waiting, no key held back.
    const quiet = !(now && now.until > world.t) && !f.waiting.some((w) => w.lane === 'talk');
    if (!quiet || Object.keys(f.held).length > 0 || !world.officers[due.oi ?? 0]?.alive) return;
  }
  if (due.who === 'driver') r.nextAt = world.t + REACT_EVERY;
  else r.ackAt = world.t + ACK_EVERY;
  world.events.push({
    t: world.t,
    type: 'react',
    who: due.who,
    text: due.text,
    dur,
    ...(due.oi ? { oi: due.oi } : {}),
  });
}

/**
 * How long a reaction line takes, by the voice that will really say it: a suspect cast with their
 * own actor is timed by that actor's take, not the generic recording (ChatGPT's bug list, Dec 19:
 * character recordings were cut short). The client plays a 'react' from the driver's slot.
 */
export function reactSeconds(world: World, due: { who: 'driver' | 'officer'; text: string }): number {
  return due.who === 'driver'
    ? lineSeconds(due.text, 'driver', suspectSlot(world.incident.id, 0, world.driver?.personality?.id))
    : lineSeconds(due.text, 'officer');
}
