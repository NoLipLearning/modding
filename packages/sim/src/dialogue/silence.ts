import { dist2d, type Temper } from '@ci/shared';
import type { World } from '../types';
import { bump } from '../driver/mood';
import { chance } from './beats';
import { say } from './floor';
import { COMMON } from './story';

/**
 * Silence is a move (plans/10-dialogue-flow.md, step 5). An officer who asks something and then
 * just looks at the person gets a response to the quiet: a liar fills it, a nervous person asks if
 * they are in trouble, a hostile one takes it as a challenge, a calm one waits and then asks if
 * that is all. And when nothing has been said to them for a long while, they ask what happens now,
 * which is also the nudge for a new player who does not know what to do. No dice are rolled.
 */

/** Seconds of quiet after an exchange before the person does something about it. */
export const SILENCE_S = 6;
/** A calm person waits longer. */
export const SILENCE_CALM_S = 10;
/** How often a liar (someone who has told a lie that has not been caught) fills the silence, by mood. */
export const OVERSHARE_ODDS: Record<Temper, number> = { nervous: 0.8, drunk: 0.65, calm: 0.45, hostile: 0.3 };
/** What the quiet does to them when they do not overshare. */
export const SILENCE_MOOD: Record<Temper, { anger: number; panic: number }> = {
  calm: { anger: 0, panic: 0 },
  nervous: { anger: 0, panic: 4 },
  drunk: { anger: 0, panic: 0 },
  hostile: { anger: 3, panic: 0 },
};
/** Seconds with nothing said to them before they ask what happens now; then how long until they ask again. */
export const PROMPT_S = 20;
export const PROMPT_EVERY = 30;
export const PROMPT_MAX = 3;
/** In handcuffs there is nothing left to wait for: he starts sooner. */
export const CUFFED_S = 8;
/** They wait for this much quiet at the scene first, so the question is not lost in the noise. */
const PROMPT_GAP = 1.5;
/** How close an officer has to be for either, and how squarely he has to face them for silence to count. */
export const SILENCE_RANGE = 6;
const FACING = 0.7;
/** The cue for an oversharing liar stays up this long. */
const TELL_S = 2.6;
export const CAN_TALK = ['in_car', 'standing', 'hands_up', 'kneeling', 'prone', 'cuffed', 'holding'];

const pick = (world: World, lines: readonly string[], salt: number): string | undefined =>
  lines[Math.floor(chance(world, salt) * lines.length)];

export function speak(world: World, text: string, continuation?: number): void {
  say(world, {
    type: 'speak',
    who: 'driver',
    ...(continuation !== undefined ? { continuation } : {}),
    text,
  });
}

/** The nearest officer still standing: how far, whether he is looking at them, and what he is holding. */
export function officerNear(world: World): { near: number; facing: boolean; weapon: number } {
  const d = world.driver;
  let near = Infinity;
  let facing = false;
  let weapon = 0;
  for (const o of world.officers) {
    if (!o.alive) continue;
    const dd = dist2d(o.pos, d.pos);
    if (dd >= near) continue;
    near = dd;
    weapon = o.weapon;
    const dx = d.pos.x - o.pos.x;
    const dz = d.pos.z - o.pos.z;
    facing = dd < 0.5 || (-Math.sin(o.yaw) * dx - Math.cos(o.yaw) * dz) / dd > FACING;
  }
  return { near, facing, weapon };
}

/** After they have said something to the quiet, they do not start something else straight away. */
const THEN_WAIT = 10;

/** Let the suspect ask for direction before another idle remark. */
export function promptDue(world: World): boolean {
  const s = world.floor.silence;
  return (
    s.prompts < PROMPT_MAX &&
    world.t - s.from >= (s.prompts ? PROMPT_EVERY : world.driver.state === 'cuffed' ? CUFFED_S : PROMPT_S)
  );
}

/**
 * Not once it is over, and not from a man in the middle of a robbery: he has no question for the police
 * until one of them has spoken to him or he has given up.
 */
function wouldAsk(world: World): boolean {
  const d = world.driver;
  if (world.mission.ended) return false;
  if (
    !world.incident.shootout ||
    d.lastCmd > 0 ||
    ['hands_up', 'kneeling', 'prone', 'cuffed'].includes(d.state)
  )
    return true;
  return world.events.some((e) => e.type === 'speak' && e.who === 'officer' && e.to === 'driver');
}

/** Once a tick, after the floor. */
export function updateSilence(world: World): void {
  const f = world.floor;
  const s = f.silence;
  const exchange = f.exchange;
  if (
    exchange &&
    (exchange.until === undefined || (exchange.step !== 'done' && world.t <= exchange.until + 18))
  ) {
    s.from = world.t;
    s.moved = s.asked;
    return;
  }
  const d = world.driver;
  const now = f.now.talk;
  // An officer speaking (to anyone) starts the clock again.
  if (now && now.until > world.t && now.who.startsWith('officer:')) {
    s.from = now.until;
    if (now.conv) s.asked = now.from;
    return;
  }
  const { near, facing } = officerNear(world);
  const able = CAN_TALK.includes(d.state) && !d.slump && d.hide?.phase !== 'down';
  if (!able || near > SILENCE_RANGE) {
    // Not a conversation: nothing counts until they are face to face again.
    s.from = world.t;
    return;
  }
  // Only into real quiet: nobody at the scene speaking or about to.
  if ((now && now.until > world.t) || f.waiting.some((w) => w.lane === 'talk') || Object.keys(f.held).length)
    return;
  const mood = d.temper.kind;
  const quiet = world.t - Math.max(s.from, f.endedAt.talk);

  // Silence after an exchange: once for each thing the officer asked.
  if (
    s.asked >= 0 &&
    s.moved !== s.asked &&
    facing &&
    quiet >= (mood === 'calm' ? SILENCE_CALM_S : SILENCE_S)
  ) {
    s.moved = s.asked;
    const lying = !!d.story?.facts.some((x) => x.said && x.lying && !x.caught);
    const overshare = lying && chance(world, 21) < OVERSHARE_ODDS[mood];
    const text = pick(world, overshare ? COMMON.silence.liar : COMMON.silence[mood], 22);
    if (!text) return;
    if (overshare) {
      // Filling the silence is a tell, the same as over-explaining an answer.
      d.tell = { kind: 'overshare', until: world.t + TELL_S };
      world.events.push({ t: world.t, type: 'tell', kind: 'overshare' });
    } else {
      const m = SILENCE_MOOD[mood];
      if (m.anger) bump(world, 'anger', m.anger);
      if (m.panic) bump(world, 'panic', m.panic);
    }
    world.events.push({
      t: world.t,
      type: 'silence',
      kind: 'move',
      mood,
      ...(overshare ? { overshare } : {}),
    });
    f.unasked.nextAt = Math.max(f.unasked.nextAt, world.t + THEN_WAIT);
    speak(world, text);
    return;
  }

  // Nothing said to them for a long while: they ask what happens now.
  if (promptDue(world) && quiet >= PROMPT_GAP && wouldAsk(world)) {
    // "So can I go?" is no question from a man in handcuffs: he has his own (Eric, Dec 25).
    const text = pick(world, (d.state === 'cuffed' ? COMMON.cuffed : COMMON.prompts)[mood], 23);
    if (!text) return;
    s.prompts++;
    s.from = world.t;
    world.events.push({ t: world.t, type: 'silence', kind: 'prompt', mood });
    f.unasked.nextAt = Math.max(f.unasked.nextAt, world.t + THEN_WAIT);
    speak(world, text);
  }
}
