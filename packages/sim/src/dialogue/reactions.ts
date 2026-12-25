import type { Driver, World } from '../types';
import type { SpokenEvent } from './floor';
import { guessFace, plainFace } from './guessFace';
import { faceFresh, facePassing, faceUntil, personOf } from '../stage';
import { officerOrders } from '../officerActing';
import { officerWho, talkingMedic } from '../others';
import { expressionFor, type Expression, type ExpressionCue } from './expressions';

const endings: Partial<Record<Expression, Expression>> = {
  panicked: 'trembling',
  tearful: 'ashamed',
  innocent: 'forcedSmile',
  guilty: 'ashamed',
  embarrassed: 'sheepish',
  offended: 'judgmental',
  eyeRoll: 'deadpan',
  furious: 'resentful',
  impressed: 'amused',
  relieved: 'amused',
  sideeye: 'forcedSmile',
  sarcastic: 'eyeRoll',
};
const calmDown = new Set<Expression>([
  'terrified',
  'frozen',
  'panicked',
  'trembling',
  'pleading',
  'tearful',
  'guilty',
  'ashamed',
]);
const comic = new Set<Expression>(['goofy', 'amused', 'sarcastic', 'smug', 'innocent', 'deadpan', 'eyeRoll']);
const faceOfLine = (text: string) => expressionFor(text) ?? guessFace(text);
type Person = Pick<Driver, 'brain' | 'mood' | 'reaction'>;
// The caller supplies only the actual spoken turn. No private story flags or RNG.
export function nextReaction(
  d: Person,
  from: number,
  duration: number,
  turn: { ask: string } | { line: string },
): ExpressionCue | undefined {
  const old = d.reaction;
  const prev = old && (old.release ?? old.until) > from ? old : undefined;
  const { nervous = 0.5, rude = 0.5, bold = 0.5, weird = 0.5, chatty = 0.5 } = d.brain?.traits ?? {};
  const stressed = d.mood.panic > 58 || d.mood.fear > 65;
  const angry = d.mood.anger > 68;
  let name: Expression | undefined, finish: Expression | undefined;
  let challenged = false;
  if ('ask' in turn) {
    const q = turn.ask;
    if (q.startsWith('witness:')) return;
    if (q.startsWith('callout:') || q === 'accuse') {
      challenged = true;
      name = angry ? 'offended' : q === 'accuse' ? 'disbelief' : 'frozen';
      finish = angry
        ? 'furious'
        : stressed || nervous > 0.63
          ? 'panicked'
          : bold > 0.68
            ? 'forcedSmile'
            : 'evasive';
    } else if (q === 'check:resume' || q === 'check:help' || q === 'check:heard') {
      name = prev && calmDown.has(prev.name) ? 'trembling' : 'sheepish';
      finish = 'relieved';
    } else if (q === 'check:listen' || q === 'check:promise') {
      name = 'relieved';
      finish = chatty > 0.72 ? 'amused' : 'sheepish';
    } else if (q === 'check:close') {
      name = rude > 0.64 ? 'eyeRoll' : 'disappointed';
    } else if (q === 'car' && prev?.name === 'smug') {
      name = 'confused';
      finish = 'sideeye';
    } else if (
      q === 'check:open' ||
      q === 'check:detail' ||
      q === 'car' ||
      q === 'license' ||
      q === 'name' ||
      prev
    ) {
      name = angry
        ? 'irritated'
        : stressed
          ? 'trembling'
          : rude > 0.68
            ? 'judgmental'
            : nervous > 0.72
              ? 'trembling'
              : 'confused';
    }
  } else {
    name = faceOfLine(turn.line);
    if (prev?.challenged) {
      name = angry ? 'furious' : stressed || nervous > 0.63 ? 'panicked' : (name ?? 'evasive');
      finish = angry ? 'resentful' : bold > 0.7 ? 'forcedSmile' : 'guilty';
    } else if (!name && prev) {
      name = angry ? 'irritated' : stressed ? 'trembling' : (prev.finish ?? prev.name);
    }
    if (name && comic.has(name)) {
      if (stressed) name = 'trembling';
      else if (angry) name = 'irritated';
      else if (name === 'amused' && weird > 0.64) {
        name = 'amused';
        finish = 'laughing';
      } else if (name === 'smug' && weird > 0.78) finish = 'goofy';
    }
    if (name === 'evasive' && turn.line.includes('borrowed')) finish = 'sheepish';
  }
  if (!name) return;
  finish ??= endings[name];
  const drive = calmDown.has(name) ? nervous : comic.has(name) ? weird : Math.max(bold, rude);
  const emphasis = 'line' in turn && /[!?]/.test(turn.line) ? 0.13 : 0;
  const force =
    challenged || stressed || angry ? 1 : drive * 0.86 + emphasis + (prev?.name === name ? 0.14 : 0);
  const level = ([1, 2, 3, 4, 5] as const)[Math.min(4, Math.floor(force * 5))]!;
  const until = from + Math.max(0.32, duration);
  // Only retain one previous beat. Old frames may still reference its original object.
  const previous = prev
    ? {
        name: prev.name,
        from: prev.from,
        until: prev.until,
        ...(prev.release ? { release: prev.release } : {}),
        ...(prev.level ? { level: prev.level } : {}),
        ...(prev.finish ? { finish: prev.finish } : {}),
      }
    : undefined;
  return {
    name,
    level,
    from,
    until,
    release: until + 1.1,
    ...(challenged ? { challenged } : {}),
    ...(finish ? { finish } : {}),
    ...(previous ? { previous } : {}),
  };
}
/** How long a line's face outlasts the line (seconds). */
export const LINGER = 2.4;
/** What an officer's face does with a line of their own, and their hands as an order starts. */
function officerSays(world: World, e: SpokenEvent, duration: number): void {
  const oi = e.oi ?? 0;
  const who = officerWho(oi);
  if (e.type === 'cmd' || e.type === 'ask') officerOrders(world, e.id, oi);
  const loud = e.type === 'cmd' && e.text.endsWith('!');
  const name = loud ? 'yelling' : (faceOfLine(e.text) ?? plainFace(e.text));
  if (name && !faceFresh(world, who)) faceUntil(world, who, name, world.t + duration + (loud ? 0.4 : LINGER));
}
/** How long before the first word a face shows what it has just heard (Eric, Dec 25). */
export const FACE_FIRST = 0.45;
/** Who says a line, as the stage knows them ('' for somebody who isn't standing here). */
const speakerOf = (world: World, e: Pick<Extract<SpokenEvent, { type: 'speak' }>, 'who' | 'civ' | 'si'>) =>
  e.who === 'civilian'
    ? (e.civ ?? '')
    : e.who === 'driver'
      ? e.si
        ? `extra${e.si}`
        : 'driver'
      : e.who === 'medic'
        ? talkingMedic(world)
        : '';
/**
 * The face hears it before the mouth answers: called when a line is about to start, `secs` before its end.
 * `acting`: the face the script gave the line. Returns false while an earlier face is too fresh to change.
 */
export function faceFirst(
  world: World,
  e: Omit<Extract<SpokenEvent, { type: 'speak' }>, 't'>,
  secs: number,
  acting?: Expression,
): boolean {
  if (world.incident.real) return true;
  const who = speakerOf(world, e);
  const p = who ? personOf(world, who) : undefined;
  if (!who || (p && p.hp <= 0)) return true;
  if (faceFresh(world, who)) return false;
  const guess = faceOfLine(e.text);
  const own = p && 'temper' in p ? p : undefined;
  if (own && guess && !acting) {
    if (own.slump) return true;
    const cue = nextReaction(own, world.t, secs, { line: e.text });
    if (cue) {
      own.reaction = cue;
      world.floor.led = { who, text: e.text };
    }
    return true;
  }
  const name = acting ?? guess ?? plainFace(e.text, own?.temper.kind);
  faceUntil(world, who, name, world.t + secs + LINGER);
  return true;
}
export function reactToTurn(world: World, e: SpokenEvent, duration: number) {
  if (e.type === 'cmd' || e.type === 'ask' || (e.type === 'speak' && e.who === 'officer'))
    officerSays(world, e, duration);
  if (e.type === 'speak' && !world.incident.real) {
    const who = speakerOf(world, e);
    // Still in the face of their last line: it goes on. A bystander's comes from the words.
    const p = who ? personOf(world, who) : undefined;
    const own = p && 'temper' in p ? p : undefined;
    const guess = faceOfLine(e.text);
    // A suspect's guessed face is his reaction's business (below); only plain talk needs one here.
    const face = own
      ? guess
        ? undefined
        : plainFace(e.text, own.temper.kind)
      : (guess ?? plainFace(e.text));
    const name = facePassing(world, who)?.name ?? face;
    if (who && name && !faceFresh(world, who)) faceUntil(world, who, name, world.t + duration + LINGER);
  }
  const turn =
    e.type === 'ask'
      ? { ask: e.id }
      : e.type === 'speak' && e.who === 'driver'
        ? { line: e.text }
        : undefined;
  if (!turn) return;
  const i = e.si ?? 0;
  const d = i === world.si ? world.driver : world.extras[(i || world.si) - 1];
  if (!d || d.hp <= 0 || d.slump) return;
  const led = world.floor.led;
  delete world.floor.led;
  if (
    led &&
    d.reaction &&
    'line' in turn &&
    led.text === turn.line &&
    led.who === (i ? `extra${i}` : 'driver')
  ) {
    // His face got there first: it goes on, for as long as the words take.
    const until = Math.max(d.reaction.until, world.t + duration);
    d.reaction = { ...d.reaction, until, release: until + 1.1 };
    return;
  }
  const cue = nextReaction(d, world.t, duration, turn);
  if (cue) d.reaction = cue;
}

// Release a cut line promptly without mutating a cue already stored in replay frames.
export function stopReaction(w: World, index: number, from: number) {
  const d = index === w.si ? w.driver : w.extras[(index || w.si) - 1];
  const old = d?.reaction;
  if (d && old?.from === from) d.reaction = { ...old, release: w.t + 0.22, challenged: false };
}
