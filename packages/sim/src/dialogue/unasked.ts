import type { QuestionBack } from '@ci/shared';
import type { World } from '../types';
import { driverSay } from '../driver/actions';
import { bump } from '../driver/mood';
import { defOf, hookOf } from '../driver/personality';
import { chance } from './beats';
import { say } from './floor';
import { CAN_TALK, officerNear, SILENCE_RANGE, speak } from './silence';
import { COMMON } from './story';
import { continuations } from './checkin';
import { ready } from './talk';

/**
 * People start things (plans/10-dialogue-flow.md, step 6). When the talk goes quiet, the person
 * brings something up on their own: a line nobody asked for, or a question for the officer, which
 * puts two or three quick answers on the player's list for a few seconds. They also remark on what
 * the officer does: a gun out on someone doing as they are told, backup being called, a search
 * that found nothing. All of it waits for real quiet, so it never talks over anyone, and no dice
 * are rolled: the same call always goes the same way.
 */

/** Seconds an officer has been with them before the first thing they bring up. */
export const UNASKED_FIRST = 8;
/** Seconds between the things they bring up. */
export const UNASKED_EVERY = 22;
/** Seconds of quiet at the scene before they start something. */
export const UNASKED_QUIET = 4;
/** Left to the silence rules first when the officer has just asked something. */
const AFTER_QUESTION = 12;
/** How long their question stays open for an answer. */
export const BACK_OPEN_S = 14;
/** A weapon out on a compliant person for this long gets a remark. */
export const DRAWN_S = 2;
/** A remark waits for this much quiet. */
const COMMENT_QUIET = 0.8;
const COMPLIANT = ['in_car', 'standing', 'hands_up', 'kneeling'];

export type CommentKind = keyof typeof COMMON.comments;

/** One of what is left, picked from the seed and the moment. */
function pickLeft(world: World, count: number, used: number[], salt: number): number {
  const left = Array.from({ length: count }, (_, i) => i).filter((i) => !used.includes(i));
  return left.length ? left[Math.floor(chance(world, salt) * left.length)]! : -1;
}

/** The question the person asked that is still open (null: none). */
export function openBack(world: World): QuestionBack | null {
  const b = world.floor.unasked.back;
  return b ? (defOf(world.driver)?.questionsBack?.[b.q] ?? null) : null;
}

/** The quick answers on offer right now. */
export const backAnswers = (world: World): QuestionBack['answers'] => openBack(world)?.answers ?? [];

/** The officer answers the person's question with one of the quick answers. */
export function answerBack(world: World, a: number): void {
  const u = world.floor.unasked;
  const ans = backAnswers(world)[a];
  if (!u.back || !ans || !ready(world)) return;
  say(world, { type: 'ask', id: `back:${a}`, text: ans.say }, { how: 'listen' });
  if (ans.anger) bump(world, 'anger', ans.anger);
  if (ans.panic) bump(world, 'panic', ans.panic);
  if (ans.fear) bump(world, 'fear', ans.fear);
  world.events.push({ t: world.t, type: 'answered', q: u.back.q, a });
  if (ans.reply) driverSay(world, ans.reply, true);
  u.back = null;
  u.nextAt = Math.max(u.nextAt, world.t + UNASKED_EVERY);
}

/** Reads what the officers have done since last tick and lines up the remark it earns. */
function notice(world: World, weapon: number): void {
  const u = world.floor.unasked;
  const d = world.driver;
  const want = (kind: CommentKind) => {
    if (!u.due && !u.comments.includes(kind)) u.due = kind;
  };
  for (; u.seen < world.events.length; u.seen++) {
    const e = world.events[u.seen]!;
    if (e.type === 'cmd' && e.id === 'backup') want('backup');
    else if (e.type === 'search' && !e.found) want('searchClean');
  }
  // A pistol out on someone who is doing as they are told.
  if (weapon === 1 && COMPLIANT.includes(d.state) && !d.gunOut) {
    if (u.drawnAt < 0) u.drawnAt = world.t;
    else if (world.t - u.drawnAt >= DRAWN_S) want('drawn');
  } else u.drawnAt = -1;
}

/** Once a tick, after the silence rules. */
export function updateUnasked(world: World): void {
  const f = world.floor;
  const u = f.unasked;
  const d = world.driver;
  const { near, weapon } = officerNear(world);
  notice(world, near <= SILENCE_RANGE ? weapon : 0);
  if (u.back && world.t > u.back.until) u.back = null;
  const able = CAN_TALK.includes(d.state) && !d.slump && d.hide?.phase !== 'down';
  if (!able || near > SILENCE_RANGE) {
    // Nobody to say it to: the remark is dropped, and the clock starts again when they are back.
    u.due = null;
    u.nextAt = Math.max(u.nextAt, world.t + UNASKED_FIRST);
    return;
  }
  // Only into real quiet: nobody at the scene speaking or about to, and no answer on its way.
  const now = f.now.talk;
  if ((now && now.until > world.t) || f.waiting.some((w) => w.lane === 'talk') || Object.keys(f.held).length)
    return;
  if (d.pending || world.t < f.convUntil) return;
  const quiet = world.t - f.endedAt.talk;
  const mood = d.temper.kind;

  if (u.due) {
    if (quiet < COMMENT_QUIET) return;
    const about = u.due as CommentKind;
    const lines = COMMON.comments[about][mood];
    u.due = null;
    u.comments.push(about);
    u.nextAt = Math.max(u.nextAt, world.t + UNASKED_EVERY / 2);
    f.silence.from = world.t;
    world.events.push({ t: world.t, type: 'unasked', kind: 'comment', about });
    speak(world, lines[Math.floor(chance(world, 33) * lines.length)]!);
    return;
  }

  // Things of their own: only people with a personality, once the officer has met them.
  const def = defOf(d);
  const p = d.personality;
  if (!def || !p || u.back || world.t < u.nextAt) return;
  if (d.state === 'in_car' && !p.greeted) return;
  const s = f.silence;
  const justAsked = s.asked >= 0 && s.moved !== s.asked;
  if (quiet < (justAsked ? AFTER_QUESTION : UNASKED_QUIET)) return;
  const lines = [...(def.unasked ?? []), ...(hookOf(d)?.unasked ?? [])];
  const questions = def.questionsBack ?? [];
  const li = pickLeft(world, lines.length, u.said, 31);
  const qi = pickLeft(world, questions.length, u.asked, 32);
  // Every second thing is a question, while there are both.
  const turn = u.said.length + u.asked.length;
  const question = qi >= 0 && (li < 0 || turn % 2 === 1);
  if (!question && li < 0) return;
  u.nextAt = world.t + UNASKED_EVERY;
  s.from = world.t;
  if (question) {
    u.asked.push(qi);
    u.back = { q: qi, until: world.t + BACK_OPEN_S };
    world.events.push({ t: world.t, type: 'unasked', kind: 'question', n: qi });
    speak(world, questions[qi]!.ask);
  } else {
    u.said.push(li);
    world.events.push({ t: world.t, type: 'unasked', kind: 'line' });
    const text = lines[li]!;
    const index = continuations.findIndex((t) => t.personality === p.id && t.open === text);
    speak(world, text, index < 0 || world.si ? undefined : index);
  }
}
