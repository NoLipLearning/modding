import { dist2d, type BeatName, type HandName, type LineBeat } from '@ci/shared';
import { autoBeats, joinBeats, strokeAt, wordTime } from '../beats';
import { officerDoes } from '../officerActing';
import { otherBody, otherOf, talkingMedic } from '../others';
import { windingUp } from '../tells';
import { actBeat, personOf } from '../stage';
import type { Civilian, Driver, DriverState, World } from '../types';
import { holdStill } from './takes';
import { speakerNow } from './attention';

/**
 * Hands and heads on ordinary lines (docs/staging.md, "Beats"): every spoken line of every call gets a
 * gesture or two from its own words, and the person asked shows that they are listening. Scenes with
 * their own acting are left to the scene.
 *
 * A suspect's hands are how the player reads danger, so they never do anything that could pass for a
 * reach: no hand to the chest or over the shoulder, and nothing at all while something real is
 * happening. Hands that are up stay up while the head talks, and whatever a scene has someone doing comes first.
 */
type Spoken = {
  type: string;
  who?: string;
  civ?: string;
  si?: number;
  id?: string;
  text: string;
  dur?: number;
  /** Which officer is speaking, in co-op. */
  oi?: number;
};
export type LineAct = {
  at: number;
  who: string;
  do?: BeatName;
  hands?: HandName;
  hand?: 'left';
  hold?: number;
  oi?: number;
};

/** What to do instead of the ones that look like going for something. */
const SAFE: Partial<Record<BeatName, BeatName>> = { self: 'palm', thumb: 'outThere', slap: 'chop' };
/** The same for a suspect only: a hand behind the head, down low or thrown up in a start says something else there. */
const SAFE_SUSPECT: Partial<Record<BeatName, BeatName>> = {
  scratch: 'shrug',
  rubNeckOnce: 'lookDown',
  watch: 'lookDown',
  pointDown: 'chop',
  flinch: 'drawBack',
  recoil: 'drawBack',
  puff: 'chinUp',
};
/** A gesture as this person may do it: nobody seems to go for something they have on them. */
export function safeBeat(who: string, beat: BeatName): BeatName {
  const safe = SAFE[beat] ?? beat;
  return who === 'driver' || who.startsWith('extra') ? (SAFE_SUSPECT[safe] ?? safe) : safe;
}
const TALKS: readonly DriverState[] = ['in_car', 'standing', 'hands_up', 'kneeling'];
const CIV_TALKS: readonly Civilian['state'][] = ['idle', 'argue', 'film', 'cower'];
/** Shorter than this, a line is over before a hand gets anywhere (seconds). */
const SHORT = 0.7;
const MOST = 2;
/** The officer's hands on the words of an order set off at least this long into it (seconds). */
const OWN_LATE = 0.8;
const SMALL_TALK: readonly HandName[] = ['point', 'palm', 'self', 'chop', 'chops'];
const EARSHOT = 6;
/** Calls where stillness is the point: a person in crisis is not a comedy of hands. */
const STILL = ['person-in-crisis'];

/** Able to do what a scene's line asks. Full or held hands are no bar: layBeats uses whatever is free. */
export function canAct(world: World, who: string): boolean {
  const p = personOf(world, who);
  if (!p || p.hp <= 0) return false;
  if (!('temper' in p)) return world.driver.brawl !== (p as Civilian).id;
  return !p.ragdoll && !p.slump && !p.fight?.stage && !p.walkBack && !windingUp(p);
}

/** Whether this person is only talking, so a gesture has room. */
export function canGesture(world: World, who: string): boolean {
  if (otherOf(world, who)) return !!otherBody(world, who);
  const p = personOf(world, who);
  // What the scene set comes first: something in hand, arms that are doing something, a walk, a look.
  const s = p?.stage;
  if (!p || (s && (s.hold || s.once || s.walk || s.look || s.move))) return false;
  if (
    s?.busy &&
    (s.arms !== 'free' || !['stand', 'sit', 'lean', 'slouch', 'sitForward', 'sitCross'].includes(s.body))
  )
    return false;
  if (!('state' in p) || !('temper' in p)) return CIV_TALKS.includes((p as Civilian).state) && world.driver.brawl !== (p as Civilian).id; // prettier-ignore
  const d = p as Driver;
  return TALKS.includes(d.state) && d.hp > 0 && !d.ragdoll && !d.slump && !d.fight?.stage && !d.walkBack && !windingUp(d); // prettier-ignore
}

const speaker = (world: World, e: Spoken): string =>
  e.type === 'speak' && e.who === 'civilian'
    ? (e.civ ?? '')
    : e.type === 'speak' && e.who === 'driver'
      ? e.si
        ? `extra${e.si}`
        : 'driver'
      : e.type === 'speak' && e.who === 'medic' && !world.incident.real
        ? talkingMedic(world)
        : 'officer';

/** What people will do on the words of a line that starts now. */
export function lineActs(world: World, e: Spoken): LineAct[] {
  const secs = e.dur ?? 0;
  if (secs < SHORT || STILL.includes(world.incident.id)) return [];
  const who = speaker(world, e);
  const to = who === 'officer' ? (e.si ? `extra${e.si}` : 'driver') : undefined;
  let beats: LineBeat[] = autoBeats(e.text, who, secs, to);
  // An order opens with hands of its own (commandGesture), so its words wait for a later moment. Hands
  // that only go with a "you" or an "I" come on every other line, and all of them need empty hands.
  // They listen only to someone near enough to be talking to them.
  if (who === 'officer') {
    const near = personOf(world, to!);
    const from = world.officers[e.oi ?? 0] ?? world.officer;
    const lead = e.type === 'cmd' ? OWN_LATE : -1;
    const own = (b: LineBeat) =>
      !from.weapon &&
      wordTime(e.text, b.on, secs) - strokeAt(b) > lead &&
      (!SMALL_TALK.includes(b.hands!) || e.text.length % 2 === 0);
    // One of their own a line, so the one listening gets a turn.
    const mine = beats.find((b) => !b.who && own(b));
    beats = near && dist2d(near.pos, from.pos) < EARSHOT ? beats.filter((b) => b.who || b === mine) : [];
  }
  const acts = beats.slice(0, MOST).map((b) => {
    const by = b.who ?? who;
    if (b.hands)
      return {
        at: world.t + Math.max(0, wordTime(e.text, b.on, secs) - strokeAt(b)),
        who: 'officer',
        hands: b.hands,
        ...(e.oi ? { oi: e.oi } : {}),
      };
    const p = personOf(world, by);
    const name = SAFE[b.do!] ?? (p && 'temper' in p ? SAFE_SUSPECT[b.do!] : undefined) ?? b.do!;
    return {
      at: world.t + Math.max(0, wordTime(e.text, b.on, secs) - strokeAt({ do: name })),
      who: by,
      do: name,
      // In a car the left hand is the one at the window.
      ...(personOf(world, by) === world.driver && world.driver.state === 'in_car'
        ? { hand: 'left' as const }
        : {}),
    };
  });
  return joinBeats<LineAct>(acts);
}

/** What people do with themselves while nobody is talking to them: by mood, and never near a pocket. */
const FIDGETS = {
  bystander: ['shift', 'scan', 'rubNeckOnce', 'watch', 'scratch', 'lookDown', 'shift', 'lookAway', 'sag'],
  calm: ['shift', 'lookDown', 'scan', 'shift', 'sag'],
  nervous: ['scan', 'shift', 'lookDown', 'scan', 'lookAway'],
  hostile: ['twist', 'chinUp', 'headBack', 'shift', 'cock'],
  drunk: ['shift', 'sag', 'lookUp', 'lookDown', 'scan'],
} as const satisfies Record<string, readonly BeatName[]>;
/** Everyone does one about this often (seconds), each at their own moment. */
const FIDGET_S = 7;

/**
 * Somebody standing about shifts, looks round, checks a watch. Picked from the clock and who they are,
 * not the dice, so it changes nothing else and co-op players see the same.
 */
function fidget(world: World): void {
  // A scene that acts for itself says who does what.
  const scene = world.incident.scenes?.[world.scene?.on ?? -1];
  if (holdStill(world)) return;
  if (STILL.includes(world.incident.id) || scene?.acted || world.scene?.acts?.length) return;
  const tick = Math.round(world.t * 30);
  const every = FIDGET_S * 30;
  const everyone = ['driver', ...world.extras.map((_, i) => `extra${i + 1}`), ...world.civilians.map((c) => c.id)]; // prettier-ignore
  everyone.forEach((who, n) => {
    if (tick < 60 || (tick + n * 67) % every) return;
    const p = personOf(world, who);
    if (!p || !canGesture(world, who) || p.stage?.beats || world.floor.acts?.some((a) => a.who === who))
      return;
    const d = 'temper' in p ? (p as Driver) : null;
    if (d ? d.state !== 'standing' : (p as Civilian).state !== 'idle') return;
    const list = FIDGETS[d ? d.temper.kind : 'bystander'];
    const turn = (tick + n * 67) / every;
    actBeat(world, who, { do: list[(turn * 7 + n * 3 + who.length) % list.length]! });
  });
}

/** Once a tick: the gestures whose word has come. */
export function doLineActs(world: World): void {
  fidget(world);
  sayActs(world);
}
/** The same on patrol, where nobody is waiting about for the officer. */
export function sayActs(world: World): void {
  const acts = world.floor.acts;
  if (!acts) return;
  // While somebody holds a take, only the one talking still moves their hands.
  const still = holdStill(world);
  const talker = still ? speakerNow(world) : undefined;
  for (const a of acts) {
    if (world.t < a.at) continue;
    if (a.hands) officerDoes(world, a, a.oi);
    else if (canGesture(world, a.who) && (!still || a.who === talker)) actBeat(world, a.who, a);
  }
  const left = acts.filter((a) => world.t < a.at);
  if (left.length) world.floor.acts = left;
  else delete world.floor.acts;
}
