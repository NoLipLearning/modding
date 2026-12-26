import { dist2d, type BeatName, type FaceName, type HandName } from '@ci/shared';
import { officerBeat, type FreeArms } from './beats';
import { NO_JOKE } from './dialogue/takes';
import type { Cue } from './othersActing';
import { officerWho } from './others';
import { actBeat } from './stage';
import type { Officer, World } from './types';

/**
 * What the officers look like from outside: a co-op partner, Unit 14, and your own officer in the
 * incident video. The player decides where they stand and look; the face and the small moves are here.
 */

/** The officer's hands as the bodycam shows them, and the gesture anybody else sees the officer make. */
const SEEN_AS: Record<HandName, BeatName> = {
  point: 'point',
  pointHip: 'point',
  pointDown: 'pointDown',
  pointAway: 'outThere',
  thumbBack: 'thumb',
  stop: 'stop',
  stopBoth: 'whoa',
  handsUp: 'openUp',
  turnRound: 'roll',
  keyTwist: 'roll',
  wheel: 'openUp',
  dropIt: 'pointDown',
  crossWrists: 'sweep',
  beckon: 'beckon',
  crook: 'beckon',
  shoo: 'wave',
  easyNow: 'whoa',
  palm: 'palm',
  shrug: 'shrug',
  fling: 'fling',
  chop: 'chop',
  chops: 'chops',
  self: 'self',
  slap: 'slap',
  count: 'count',
  wag: 'noNo',
  watching: 'point',
  hello: 'stop',
  thumbsUp: 'nods',
  okay: 'nod',
  followFinger: 'point',
  knock: 'fistShake',
  radio: 'radio',
  handOut: 'give',
  license: 'paper',
  notebook: 'write',
  ticket: 'paper',
  watch: 'watch',
  gloves: 'rubHands',
  knuckles: 'rubHands',
  dustOff: 'sweep',
  plant: 'palm',
  plantTip: 'palm',
};

/** The hands an order or a question opens with: in front of the bodycam, and on the officer's body. */
export const ORDER_HANDS: Readonly<Record<string, HandName>> = {
  license: 'handOut',
  ticket: 'ticket',
  stop: 'stop',
  hands: 'handsUp',
  getBack: 'stop',
  leave: 'shoo',
  drop: 'dropIt',
  engine: 'keyTwist',
  wheel: 'wheel',
  comeHere: 'beckon',
  walkback: 'beckon',
  out: 'pointAway',
  turn: 'turnRound',
  knees: 'pointDown',
  ground: 'pointDown',
  behind: 'crossWrists',
  calm: 'easyNow',
  explain: 'count',
  warn: 'wag',
  arrest: 'crossWrists',
  sobriety: 'followFinger',
  whose: 'point',
  weapons: 'self',
};

/** An order's opening gesture, for whoever is looking at the officer. */
export function officerOrders(world: World, id: string, oi = 0): void {
  if (Object.hasOwn(ORDER_HANDS, id)) actBeat(world, officerWho(oi), { do: SEEN_AS[ORDER_HANDS[id]!] });
}

/** The officer (`oi`) does something on a word: their own hands in the bodycam, and their body for the rest. */
export function officerDoes(world: World, b: { do?: BeatName; hands?: HandName }, oi = 0): void {
  officerBeat(world, b, oi);
  const seen = b.do ?? (b.hands && SEEN_AS[b.hands]);
  if (seen) actBeat(world, officerWho(oi), { do: seen });
}

/** Near enough to somebody to be dealing with them (metres). */
const DEALING = 7;
const HURT_HP = 40;
const RUNNING = 3.4;

export function officerCue(world: World, o: Officer): Cue {
  const busy = o.weapon || o.seated || o.carry || o.strip || o.cuffProg > 0;
  const hands: FreeArms = busy ? 'none' : 'both';
  const cue = (key: string, faces: readonly FaceName[], idle?: readonly BeatName[], every?: number): Cue => ({
    key,
    faces,
    hands,
    ...(idle ? { idle } : {}),
    ...(every ? { every } : {}),
  });
  const grave = !!world.incident.serious || NO_JOKE.includes(world.incident.id);
  if (o.away) return cue('away', ['spacedOut']);
  if (world.officers.some((x) => x !== o && (x.down ?? !x.alive)))
    return cue('partnerDown', ['panicked', 'alarmed', 'pleading'], undefined, 2.6);
  if (o.hp < HURT_HP) return cue('hurt', ['wincing', 'hurt', 'bitingBack'], undefined, 3);
  if (o.weapon)
    return o.aimBlend > 0.5
      ? cue('aim', ['stubborn', 'snarling', 'alarmed'], undefined, 3)
      : cue('armed', ['alarmed', 'suspicious', 'stubborn'], undefined, 3.5);
  if (o.cuffProg > 0) return cue('cuff', grave ? ['stubborn'] : ['stubborn', 'smug'], undefined, 1.6);
  if (Math.hypot(o.vel.x, o.vel.z) > RUNNING)
    return cue('run', ['alarmed', 'stubborn', 'exhausted'], undefined, 3);
  if (o.seated) return cue('ride', grave ? ['listening'] : ['bored', 'spacedOut', 'remembering']);
  const near = [world.driver, ...world.extras].find((d) => dist2d(d.pos, o.pos) < DEALING);
  if (near && !world.opts.patrol) {
    if (near.hp <= 0) return cue('dead', ['dreading', 'resigned', 'disbelief'], ['lookDown', 'shake']);
    if (near.state === 'cuffed')
      return cue('caught', grave ? ['resigned', 'exhausted'] : ['proud', 'exhausted', 'smug'], [
        'nod',
        'puff',
      ]);
    return grave
      ? cue('hear', ['listening', 'dreading'], ['slowNod', 'nod'])
      : cue('hear', ['listening', 'skeptical', 'suspicious', 'judgmental'], ['nod', 'cock', 'chinUp', 'slowNod']); // prettier-ignore
  }
  return grave
    ? cue('about', ['listening', 'stubborn'], ['nod', 'shift'])
    : cue('about', ['stubborn', 'bored', 'proud', 'spacedOut', 'amused'], ['shift', 'puff', 'watch', 'nod', 'rubHands']); // prettier-ignore
}
