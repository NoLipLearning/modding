import type { Driver, World } from '../types';
import type { SpokenEvent } from './floor';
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
    } else if (q === 'check:truth') {
      name = angry || rude > 0.7 ? 'offended' : nervous > 0.6 ? 'sheepish' : 'sideeye';
      finish = bold > 0.7 ? 'deadpan' : 'embarrassed';
    } else if (q === 'check:worry') {
      name = stressed ? 'trembling' : 'confused';
      finish = nervous > 0.6 ? 'pleading' : 'sheepish';
    } else if (
      q === 'check:need' ||
      q === 'check:reset' ||
      q === 'check:resume' ||
      q === 'check:help' ||
      q === 'check:heard'
    ) {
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
    name = expressionFor(turn.line);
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
export function reactToTurn(world: World, e: SpokenEvent, duration: number) {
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
  const cue = nextReaction(d, world.t, duration, turn);
  if (cue) d.reaction = cue;
}

// Release a cut line promptly without mutating a cue already stored in replay frames.
export function stopReaction(w: World, index: number, from: number) {
  const d = index === w.si ? w.driver : w.extras[(index || w.si) - 1];
  const old = d?.reaction;
  if (d && old?.from === from) d.reaction = { ...old, release: w.t + 0.22, challenged: false };
}
