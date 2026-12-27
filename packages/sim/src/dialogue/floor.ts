import { noticed } from '../brain';
import { distraction } from './personal';
import { FACE_FIRST, faceFirst, reactToTurn, stopReaction } from './reactions';
import {
  actorFor,
  actorKey,
  voiceCast,
  speakerSlot,
  estimateLineSeconds,
  lineKey,
  takeKey,
  type SimEvent,
  type VoiceId,
} from '@ci/shared';
import lengthsJson from '../../../../content/dialogue/lineLengths.json' with { type: 'json' };
import type { World } from '../types';
import { sceneBegun, sceneSilences } from '../scene';
import { lineActs, type LineAct } from './gestures';
import { deliveryRate, inflection, radioHeld, sceneBusy, RADIO_ASIDE_KEEP } from './delivery';

/**
 * Who has the floor. The sim knows how long every line takes to say (content/dialogue/
 * lineLengths.json, made from the clips by `npm run line-lengths`), so it decides when each line
 * starts: one voice at a time at the scene, one at a time on the radio. A line that has to wait is
 * held here and its event is made when its turn comes, so every player hears the same conversation
 * at the same moment and the sound side just plays what it is given.
 */
const LENGTHS = (lengthsJson as { seconds: Record<string, number> }).seconds;

/** A breath between two speakers. */
export const FLOOR_GAP = 0.25;
/** How long a remark nobody asked for waits for a gap before it is not worth saying any more. */
export const REMARK_KEEP = 6;
/** How long after the officer's line a reply can start and still be part of the exchange. */
const REPLY_WINDOW = 1;
/** With less than this left of someone's line, the officer's question waits for it instead of cutting in. */
export const INTERRUPT_GRACE = 0.6;
/** "Never": an answer or a radio call waits as long as it takes. A plain number so the world stays JSON. */
const NEVER = 1e9;

/** Help or the dog announcing itself: no news once the call is over. What the dog found, or a dog hurt, still is. */
export const ON_THE_WAY =
  /\b(unit 14|fourteen|backup|counselor)\b.*\b(en route|minutes? out|on the way)\b|^K9 Unit \d( on scene|, we're here)|K9 Unit \d is coming/i;

export type SpokenEvent = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' | 'radio' }>;
/** A line to say: its event without the time, which the floor fills in. */
export type Line = SpokenEvent extends infer E ? (E extends SpokenEvent ? Omit<E, 't'> : never) : never;
type Lane = 'talk' | 'radio';
type Now = {
  checkin?: boolean;
  listenerIndex?: number;
  who: string;
  voice: VoiceId;
  civ?: string;
  from: number;
  until: number;
  conv?: boolean;
};
/** A talk or question key pressed mid-line. */
export type Held = { command?: string; ask?: string; spokenAsk?: boolean; firm?: boolean; at: number };
type Waiting = {
  e: SpokenEvent;
  asked: number;
  keepUntil: number;
  lane: Lane;
  beat?: number;
  aside?: boolean;
  briefing?: boolean;
  /** Their face has already answered (`faceFirst`). */
  led?: true;
};

export type Floor = {
  /** What people will still do on the words of the line being said (gestures.ts). */
  acts?: LineAct[];
  /** Whose face went ahead of the line they are about to say, and the line (`faceFirst`). */
  led?: { who: string; text: string };
  /** Who spoke last, and who before them (attention.ts): a speaker looks at whoever they answer. */
  heard?: { who: string; before?: string; until?: number };
  spokenAsk?: string;
  remark?: { index: number; end: number };
  exchange?: import('./checkin').Exchange;
  /** The line being said in each lane, until it ends. */
  now: { talk: Now | null; radio: Now | null };
  /** When each lane is free for the next speaker (the line's end plus a breath). */
  freeAt: { talk: number; radio: number };
  /** When the last line in each lane ended (or was cut off): a reply's pause is counted from here. */
  endedAt: { talk: number; radio: number };
  waiting: Waiting[];
  /**
   * What each officer pressed while still saying his last line: remembered, and said when he has
   * finished (the newest press wins). Keyed by the officer's place in `world.officers`.
   */
  held: Record<number, Held>;
  /** Lines that were never said because their moment passed, and lines cut off mid-word. */
  dropped: number;
  cuts: number;
  /** Short reactions (see beats.ts): the one that is due, and what keeps them rare. */
  react: {
    /** The line (by its start time) already considered for a reaction. */
    seen: number;
    nextAt: number;
    ackAt: number;
    due: {
      at: number;
      who: 'driver' | 'officer';
      text: string;
      line: number;
      oi?: number;
      must?: boolean;
    } | null;
    /** When an officer last asked or said something to the suspect, and which officer. */
    askedAt: number;
    askedBy: number;
  };
  /** The officer's question that just cut in on someone (see interrupt.ts), until it is dealt with. */
  cutIn: { at: number; who: string; by: number; left: number } | null;
  /** A flustered person's next answer starts by finding their place again. */
  lostPlace: boolean;
  /** The person cutting into a long line of the officer's: the one planned, and the rate cap. */
  butt: { at: number; line: number; text: string } | null;
  buttAt: number;
  /**
   * Silence (see silence.ts): since when no officer has spoken, the question last asked and the
   * one the person has already answered the quiet after, and how often they have asked what now.
   */
  silence: { from: number; asked: number; moved: number; prompts: number };
  /**
   * Things the person starts (see unasked.ts): when the next one may come, which lines and
   * questions are used up, the question waiting for the officer's answer, the remarks already made
   * and the one due, how far the event list has been read, and since when a weapon has been out.
   */
  unasked: {
    nextAt: number;
    said: number[];
    asked: number[];
    back: { q: number; until: number } | null;
    comments: string[];
    due: string | null;
    seen: number;
    drawnAt: number;
  };
  /** Who has already asked what the officer said (hearing.ts): everybody does it once. */
  huh?: string[];
  /** The last officer to ask or say something to the person, and when (see delivery.ts). */
  lastAsk: { by: number; at: number };
  /** Two officers asked at once: the person's next reply starts with "One at a time!". */
  confused: boolean;
  /** How each officer has been talking, firm and plain, for good cop, bad cop. */
  tone: Record<number, { firm: number; plain: number }>;
  /** An exchange is going on until here: the officer's question or calm word, then the reply to it. */
  convUntil: number;
  /**
   * The cast (plan S4): each person's voice in this call, as the recorded voice they use and how
   * fast it is played (a slightly higher or lower take on it). Given out in the order people first
   * speak, so two people sharing a recorded voice never sound the same.
   */
  cast?: Record<string, { voice: VoiceId; rate: number }>;
};

export const newFloor = (): Floor => ({
  now: { talk: null, radio: null },
  freeAt: { talk: 0, radio: 0 },
  endedAt: { talk: -99, radio: -99 },
  waiting: [],
  held: {},
  dropped: 0,
  cuts: 0,
  convUntil: 0,
  react: { seen: -1, nextAt: 0, ackAt: 0, due: null, askedAt: -99, askedBy: 0 },
  silence: { from: 0, asked: -1, moved: -1, prompts: 0 },
  // Nothing is brought up in the first seconds of a call (UNASKED_FIRST in unasked.ts).
  unasked: { nextAt: 8, said: [], asked: [], back: null, comments: [], due: null, seen: 0, drawnAt: -1 },
  cutIn: null,
  lastAsk: { by: 0, at: -99 },
  confused: false,
  tone: {},
  lostPlace: false,
  butt: null,
  buttAt: 0,
});

/**
 * The takes on one recorded voice, as playback rates: 1 is as recorded, the others a little higher or
 * lower. Small enough that nobody sounds sped up, far enough apart to tell two people apart.
 */
export const CAST_RATES = [1, 0.93, 1.07, 0.88, 1.12, 0.96, 1.04] as const;

/**
 * How fast this person's lines play, so they keep one voice all call and nobody else at the scene
 * shares it. Dispatch and radio calls keep their recorded voice.
 */
export function castRate(world: World, e: SpokenEvent): number {
  const voice = voiceOf(e);
  if (
    e.type === 'radio' ||
    voice === 'dispatch' ||
    actorFor(speakerSlot(world.incident.id, e, world.driver?.personality?.id))
  )
    return 1;
  const cast = (world.floor.cast ??= {});
  const key = whoOf(e);
  const had = cast[key];
  if (had) return had.rate;
  const taken = new Set(
    Object.values(cast)
      .filter((c) => c.voice === voice)
      .map((c) => c.rate),
  );
  const rate = CAST_RATES.find((r) => !taken.has(r)) ?? 1;
  cast[key] = { voice, rate };
  return rate;
}

/** The voice that says an event (the same choice the sound side makes). */
export function voiceOf(e: SpokenEvent): VoiceId {
  if (e.type === 'radio') return e.from ? 'civilian' : 'dispatch';
  if (e.type === 'cmd' || e.type === 'ask') return 'officer';
  return e.who === 'driver' || e.who === 'civilian' || e.who === 'medic' || e.who === 'dispatch'
    ? e.who
    : 'officer';
}

/** How long a line takes to say: its clip's length, or an estimate from its words. */
export function lineSeconds(text: string, voice: VoiceId, slot?: string, n = 1): number {
  const key = takeKey(lineKey(text), n);
  const take = actorKey(slot, voice, key);
  const secs = (take && voiceCast.seconds[take]) || LENGTHS[`${voice}/${key}`];
  if (secs) return secs;
  // That take isn't recorded: the nearest calmer one plays instead.
  return n > 1 ? lineSeconds(text, voice, slot, n - 1) : estimateLineSeconds(text);
}

const laneOf = (e: SpokenEvent): Lane => (voiceOf(e) === 'dispatch' || e.type === 'radio' ? 'radio' : 'talk');
const whoOf = (e: SpokenEvent): string =>
  e.type === 'radio'
    ? 'radio'
    : e.type === 'speak' && e.who !== 'officer'
      ? `${e.who}:${e.civ ?? ''}:${e.si ?? 0}`
      : `officer:${e.oi ?? 0}`;

/** The dead don't talk: a line from someone with no health left is never said (tased or down but alive is fine). */
/** About how long a line will take, before its delivery is known. */
export const roughSeconds = (world: World, e: SpokenEvent): number =>
  lineSeconds(e.text, voiceOf(e), speakerSlot(world.incident.id, e, world.driver?.personality?.id), e.take);

function speakerDead(world: World, e: SpokenEvent): boolean {
  if (e.type !== 'speak') return false;
  if (e.who === 'driver') return ((e.si ? world.extras[e.si - 1] : world.driver)?.hp ?? 1) <= 0;
  if (e.who === 'civilian') return (world.civilians.find((c) => c.id === e.civ)?.hp ?? 1) <= 0;
  // A medic line needs a medic still on their feet.
  if (e.who === 'medic' && world.ems) return !world.ems.medics.some((m) => !m.gone && !m.down);
  return false;
}

function start(world: World, e: SpokenEvent, lane: Lane, asked: number): void {
  const f = world.floor;
  e.t = world.t;
  e.dur = lineSeconds(
    e.text,
    voiceOf(e),
    speakerSlot(world.incident.id, e, world.driver?.personality?.id),
    e.take,
  );
  // Each person keeps their own take on their voice (the cast), and the main suspect's delivery
  // follows their state: quicker when panicking, slower when drunk.
  let rate = castRate(world, e);
  if (e.type === 'speak' && e.who === 'driver' && !e.si) rate *= deliveryRate(world);
  // Everyone at the scene says a shout like a shout and a stumble like a stumble.
  if (lane === 'talk') rate *= inflection(e.text);
  rate = Math.round(rate * 100) / 100;
  if (rate !== 1) {
    e.rate = rate;
    e.dur = Math.round((e.dur / rate) * 100) / 100;
  }
  // Mic input arrives on release. Only spend a tick acknowledging it, never replay it live.
  if (e.type === 'ask' && e.spoken) e.dur = 1 / 30;
  if (world.t - asked > 0.05) e.wait = Math.round((world.t - asked) * 100) / 100;
  if (lane === 'talk') reactToTurn(world, e, e.dur);
  f.now[lane] = {
    who: whoOf(e),
    ...((e.type === 'ask' && e.id.startsWith('check:')) || (e.type === 'speak' && e.checkin)
      ? { checkin: true }
      : {}),
    ...(e.type === 'ask' || (e.type === 'speak' && e.who === 'driver') ? { listenerIndex: e.si ?? 0 } : {}),
    voice: voiceOf(e),

    ...(e.type === 'speak' && e.civ ? { civ: e.civ } : {}),
    ...(e.type === 'ask' || (e.type === 'cmd' && e.group === 'talk') ? { conv: true } : {}),
    from: world.t,
    until: world.t + e.dur,
  };
  f.endedAt[lane] = world.t + e.dur;
  f.freeAt[lane] = world.t + e.dur + FLOOR_GAP;
  // The exchange lasts through the officer's line, a moment for the reply to start, and the reply.
  if (f.now[lane]!.conv) f.convUntil = world.t + e.dur + REPLY_WINDOW;
  else if (e.type === 'speak' && e.who === 'driver' && world.t <= f.convUntil) f.convUntil = world.t + e.dur;
  // A new speaker replaces the old conversational cue. Radio traffic does not.
  if (lane === 'talk') {
    delete f.remark;
    if (e.type === 'speak' && e.who === 'driver' && !e.si && e.continuation !== undefined)
      f.remark = { index: e.continuation, end: world.t + e.dur };
  }
  if (lane === 'talk' && f.exchange) {
    if (e.type === 'speak' && e.checkin && e.text === f.exchange.reply) {
      f.exchange.until = world.t + e.dur;
      f.unasked.nextAt = Math.max(f.unasked.nextAt, f.exchange.until + 18);
    } else if (e.type === 'cmd' || (e.type === 'ask' && !e.id.startsWith('check:')))
      f.exchange = { step: 'done', reply: '', until: world.t };
  }
  if (e.type === 'ask' && !e.si && world.driver.brain) {
    const kind =
      e.id === 'accuse' || e.id.startsWith('callout:')
        ? 'accuse'
        : e.id.startsWith('chat:')
          ? e.id.slice(5)
          : '';
    if (kind) noticed(world.driver.brain, 'dialogue:' + kind, world.t, String(e.oi ?? 0));
  }
  if (lane === 'talk') f.acts = lineActs(world, e);
  world.events.push(e);
}

/** Stops the line being said in a lane mid-word (an event the sound side hears), and frees the lane. */
function cut(world: World, lane: Lane): void {
  const f = world.floor;
  const n = f.now[lane];
  f.freeAt[lane] = world.t;
  f.endedAt[lane] = Math.min(f.endedAt[lane], world.t);
  if (!n || n.until <= world.t) return;
  if (lane === 'talk' && f.exchange && (f.exchange.until === undefined || f.exchange.until > world.t))
    f.exchange = { step: 'done', reply: '', until: world.t };
  if (lane === 'talk') {
    delete f.remark;
    delete f.acts;
  }
  if (n.listenerIndex !== undefined) stopReaction(world, n.listenerIndex, n.from);
  f.now[lane] = null;
  f.cuts++;
  const who = n.voice === 'dispatch' || n.voice === 'narrator' ? 'dispatch' : n.voice;
  world.events.push({
    t: world.t,
    type: 'cutOff',
    who,
    ...(n.civ ? { civ: n.civ } : {}),
    ...(lane === 'radio' ? { radio: true } : {}),
  });
}

/** A passing remark at the scene: it has a keep-by time and is not radio colour. */
const isRemark = (w: Waiting): boolean =>
  w.lane === 'talk' && !w.aside && w.keepUntil < NEVER && w.beat === undefined;
/** Whether dispatch is mid-line with more than a moment left. */
const radioSpeaking = (world: World): boolean => {
  const r = world.floor.now.radio;
  return !!r && r.until - world.t > 0.3;
};

/** Dispatch finishing up: with this much left (s), an answer waits for the last word instead of landing on it. */
const RADIO_TAIL = 1.2;
const underRadioTail = (world: World, e: SpokenEvent): boolean => {
  const r = world.floor.now.radio;
  const left = r ? r.until - world.t : 0;
  // A check-in is paced to the player's taps: it never waits.
  if (e.type !== 'speak' || e.who === 'officer' || e.checkin || laneOf(e) !== 'talk') return false;
  return left > 0 && left <= RADIO_TAIL;
};

export type SayOpts = {
  /**
   * `listen`: wait for the current speaker even when asking a question.
   * `wait` (default): takes its turn, however long. `remark`: said only if a gap comes within a
   * couple of seconds. `cut`: starts now, stopping whoever is speaking and anything waiting to be
   * said at the scene (the officer cutting in, a shouted order, "shots fired" on the radio).
   */
  how?: 'listen' | 'wait' | 'remark' | 'cut' | 'butt';
  /**
   * Radio only: colour, not news (a joke from dispatch, a word about the neighbourhood). It waits
   * for a real gap at the scene and is let go if none comes, so it never talks over anyone.
   */
  aside?: boolean;
  /** Dispatch saying what the call is: let go once the officer is in the middle of it. */
  briefing?: boolean;
  /**
   * The pause before this line once the last one has ended, when that is longer than a breath: how
   * long this person takes to answer (see beats.ts).
   */
  beat?: number;
};

/**
 * Says a scene script's line this instant, and returns how many seconds it takes (0 if they can't).
 * `over`: whoever is speaking at the scene carries on underneath, and the time is until both are done.
 */
export function sceneLine(world: World, line: Line, over = false): number {
  const e = { ...line, t: world.t } as SpokenEvent;
  if (speakerDead(world, e)) return 0;
  const lane = laneOf(e);
  const under = over && lane === 'talk' ? (world.floor.now.talk?.until ?? 0) : 0;
  if (under > world.t && e.type === 'speak') e.over = true;
  else cut(world, lane);
  start(world, e, lane, world.t);
  const n = world.floor.now[lane];
  if (n && under > n.until) {
    n.until = under;
    world.floor.endedAt[lane] = under;
    world.floor.freeAt[lane] = under + FLOOR_GAP;
  }
  return Math.max(e.dur ?? 0, under - world.t);
}

/**
 * Says a line: makes its event now if the floor is free, otherwise holds it until its turn. Every
 * spoken line in the sim goes through here. Returns whether it started right away.
 */
export function say(world: World, line: Line, opts: SayOpts = {}): boolean {
  const f = world.floor;
  const e = { ...line, t: world.t } as SpokenEvent;
  if (e.type === 'ask' && f.spokenAsk === e.id) e.spoken = true;
  // The suspect and officer the code is acting as, the way their wrappers tag events made now.
  if (world.si > 0 && (e.type === 'ask' || (e.type === 'speak' && e.who === 'driver'))) e.si = world.si;
  if (world.oiTag > 0) e.oi = world.oiTag;
  if (speakerDead(world, e)) {
    f.dropped++;
    return false;
  }
  const lane = laneOf(e);
  const how = opts.how ?? 'wait';
  // A scene is playing: only what it wrote is said, and news on the radio waits (see scene.ts).
  const hush = sceneSilences(world, e, how);
  if (hush === 'drop' || (hush === 'wait' && opts.aside)) {
    f.dropped++;
    return false;
  }
  if (how === 'cut') {
    if (lane === 'talk' && f.exchange) f.exchange = { step: 'done', reply: '', until: world.t };
    // What was waiting to be said at the scene belongs to the moment that just ended.
    const before = f.waiting.length;
    f.waiting = f.waiting.filter((w) => w.lane !== lane);
    f.dropped += before - f.waiting.length;
    cut(world, lane);
    start(world, e, lane, world.t);
    return true;
  }
  // The officer can always speak: a question or a calm word over someone's answer is an
  // interruption. They stop mid-word and what they had lined up is gone. With only a moment of
  // their line left he lets them finish instead.
  const n = f.now[lane];
  const conv = e.type === 'ask' || (e.type === 'cmd' && e.group === 'talk');
  // The player's line comes first: a passing remark still waiting for a gap gives way to it.
  if (conv && lane === 'talk') {
    const before = f.waiting.length;
    f.waiting = f.waiting.filter((w) => !isRemark(w));
    f.dropped += before - f.waiting.length;
  }
  if (how === 'wait' && conv && n && n.until - world.t > INTERRUPT_GRACE && !n.who.startsWith('officer:')) {
    const before = f.waiting.length;
    f.waiting = f.waiting.filter((w) => w.lane !== lane);
    f.dropped += before - f.waiting.length;
    if (f.exchange?.promised && n.checkin && world.driver.brain && f.exchange.owner === world.oiTag)
      noticed(world.driver.brain, 'dialogue:promise', world.t, String(world.oiTag));
    f.cutIn = { at: world.t, who: n.who, by: world.oiTag, left: n.until - world.t };
    // A nervous person may lose their place (the answer to this very question shows it).
    f.lostPlace = n.who.startsWith('driver:') && world.driver.temper.kind === 'nervous';
    cut(world, lane);
    start(world, e, lane, world.t);
    return true;
  }
  if (how === 'butt') {
    // Cutting into the officer's line: he stops, but whatever was due after him is still due.
    cut(world, lane);
    start(world, e, lane, world.t);
    return true;
  }
  // A line with a beat of its own starts that long after the last one ended, even under a breath.
  const beat = opts.beat;
  const readyAt = beat === undefined ? f.freeAt[lane] : f.endedAt[lane] + beat;
  // Routine radio traffic waits for a gap in the talk at the scene.
  const aside = lane === 'radio' && !!opts.aside;
  const busy =
    hush === 'wait' ||
    world.t < readyAt ||
    (how === 'remark' && lane === 'talk' && radioSpeaking(world)) ||
    underRadioTail(world, e) ||
    f.waiting.some((w) => w.lane === lane && (aside || !w.aside)) ||
    (lane === 'radio' && (aside ? sceneBusy(world) : radioHeld(world, world.t)));
  if (!busy) {
    start(world, e, lane, world.t);
    return true;
  }
  // A slow answer is still part of the exchange it answers.
  if (beat !== undefined && world.t < f.convUntil) f.convUntil = Math.max(f.convUntil, readyAt + 0.1);
  f.waiting.push({
    e,
    asked: world.t,
    keepUntil: aside ? world.t + RADIO_ASIDE_KEEP : how === 'remark' ? world.t + REMARK_KEEP : NEVER,
    lane,
    ...(aside ? { aside } : {}),
    ...(opts.briefing ? { briefing: true } : {}),
    ...(beat === undefined ? {} : { beat }),
  });
  return false;
}

// Distance and sudden commotion can suspend a reply once. A new order or topic replaces it.
function checkScene(world: World) {
  const f = world.floor,
    x = f.exchange;
  if (
    !x ||
    x.owner === undefined ||
    (!x.pausedUntil && x.step === 'done' && x.until !== undefined && x.until <= world.t)
  )
    return;
  const cause = distraction(world, x.owner);
  if (x.pausedUntil !== undefined) {
    if (x.pausedUntil < world.t || cause === 'end') f.exchange = { step: 'done', reply: '', until: world.t };
    return;
  }
  if (!cause || (x.until !== undefined && x.until <= world.t && cause !== 'end')) return;
  const before = f.waiting.length;
  f.waiting = f.waiting.filter(
    ({ e }) => !(e.type === 'ask' && e.id.startsWith('check:')) && !(e.type === 'speak' && e.checkin),
  );
  f.dropped += before - f.waiting.length;
  if (f.now.talk?.checkin) cut(world, 'talk');
  for (const [i, h] of Object.entries(f.held)) if (h.ask?.startsWith('check:')) delete f.held[Number(i)];
  f.exchange =
    cause === 'pause' && !x.resumed
      ? { ...x, pausedUntil: world.t + 12, until: world.t }
      : { step: 'done', reply: '', until: world.t };
}

/** The ambulance they were told about is here. */
const medicsHere = (w: World): boolean =>
  !!w.ems && w.ems.phase !== 'enRoute' && w.ems.phase !== 'driving' && !w.ems.again;

/** Once a tick: lines whose turn has come are said, and remarks that waited too long are let go. */
export function updateFloor(world: World): void {
  checkScene(world);
  const f = world.floor;
  // Someone who has just died is cut off mid-word, and what they had lined up is let go.
  const n = f.now.talk;
  if (n && n.until > world.t) {
    const [kind, civ, si] = n.who.split(':');
    const dead =
      kind === 'driver'
        ? ((Number(si) ? world.extras[Number(si) - 1] : world.driver)?.hp ?? 1) <= 0
        : kind === 'civilian'
          ? (world.civilians.find((c) => c.id === civ)?.hp ?? 1) <= 0
          : false;
    if (dead) cut(world, 'talk');
  }
  const before = f.waiting.length;
  f.waiting = f.waiting.filter((w) => {
    // Help on its way, or a dog still sniffing, is no news once the call is over.
    if (world.mission.ended && w.lane === 'radio' && ON_THE_WAY.test(w.e.text)) return false;
    // Nor an ambulance on its way that has been standing here since (Eric's report 587).
    if (w.lane === 'radio' && medicsHere(world) && /^Copy.* en route\b/.test(w.e.text)) return false;
    // Nor is what the call is about, to an officer who is in the middle of it.
    if (w.lane === 'radio' && w.briefing && (world.mission.ended || sceneBegun(world))) {
      world.events.push({ t: world.t, type: 'radio', text: w.e.text, heard: true });
      return false;
    }
    if (!speakerDead(world, w.e)) return true;
    if (w.e.type === 'speak' && w.e.checkin) f.exchange = { step: 'done', reply: '', until: world.t };
    return false;
  });
  f.dropped += before - f.waiting.length;
  for (const lane of ['talk', 'radio'] as const) {
    if (f.now[lane] && f.now[lane].until <= world.t) f.now[lane] = null;
    // The radio keeps its news until nobody is in the middle of a scene.
    if (lane === 'radio' && sceneSilences(world, { type: 'radio' }, 'wait')) continue;
    for (;;) {
      let i = f.waiting.findIndex((w) => w.lane === lane);
      // Colour that is still waiting for a quiet moment never holds up news behind it.
      if (i >= 0 && f.waiting[i]!.aside && world.t <= f.waiting[i]!.keepUntil && sceneBusy(world))
        i = f.waiting.findIndex((w) => w.lane === lane && !w.aside);
      if (i < 0) break;
      // Whoever is next takes their own time to answer: longer than a breath, or shorter.
      const next = f.waiting[i]!;
      const readyAt = next.beat === undefined ? f.freeAt[lane] : f.endedAt[lane] + next.beat;
      if (world.t < readyAt && (next.beat === undefined || world.t <= next.keepUntil)) {
        const soon = readyAt - world.t;
        if (lane === 'talk' && next.e.type === 'speak' && !next.led && !isRemark(next) && soon <= FACE_FIRST)
          if (faceFirst(world, next.e, soon + roughSeconds(world, next.e))) next.led = true;
        break;
      }
      if (lane === 'radio' && !next.aside && radioHeld(world, next.asked)) break;
      if (underRadioTail(world, next.e) && world.t <= next.keepUntil) break;
      // A passing remark never starts under dispatch: it waits, and is let go if the radio runs long.
      if (isRemark(next) && world.t <= next.keepUntil && radioSpeaking(world)) {
        const j = f.waiting.findIndex((w) => w.lane === lane && !isRemark(w));
        if (j < 0) break;
        const [w] = f.waiting.splice(j, 1);
        start(world, w!.e, lane, w!.asked);
        continue;
      }
      const [w] = f.waiting.splice(i, 1);
      if (world.t > w!.keepUntil) f.dropped++;
      else start(world, w!.e, lane, w!.asked);
    }
  }
}

/**
 * The officer (the one whose turn it is) wants to say something that is not a shouted order.
 * True when he may: he is not mid-line and has nothing waiting. If a line of his is already
 * waiting for the person to finish, asking again is impatience: that line cuts in now, and the
 * answer is false because nothing new is said.
 */
export function officerMayTalk(world: World): boolean {
  const f = world.floor;
  const me = `officer:${world.oiTag}`;
  const i = f.waiting.findIndex((w) => w.lane === 'talk' && w.e.type !== 'speak' && whoOf(w.e) === me);
  if (i >= 0) {
    const [w] = f.waiting.splice(i, 1);
    // He is moving on: whatever was due to be said before his line belongs to what he cut short.
    let ahead = 0;
    f.waiting = f.waiting.filter((x, k) => !(k < i && x.lane === 'talk' && ++ahead > 0));
    f.dropped += ahead;
    cut(world, 'talk');
    start(world, w!.e, 'talk', w!.asked);
    return false;
  }
  const n = f.now.talk;
  return !(n && n.until > world.t && n.who === me);
}

/** How long a press made mid-line is remembered. Longer than that and the moment has passed. */
export const HELD_KEEP = 5;

/** Whether officer `i` is in the middle of a line of his own. */
export function officerMidLine(world: World, i: number): boolean {
  const n = world.floor.now.talk;
  return !!n && n.until > world.t && n.who === `officer:${i}`;
}

/**
 * Sorts out officer `i`'s talk keys for this tick. An order, a pat-down or a radio call (`actsNow`)
 * always goes through. Conversation pressed while he is still mid-line is remembered and comes
 * back from here on the tick he finishes, so a quick second press is never lost and he never
 * talks over himself.
 */
export function talkKeys(
  world: World,
  i: number,
  pressed: { command?: string; ask?: string; spokenAsk?: boolean; firm?: boolean },
  actsNow: (command: string) => boolean,
): { command?: string; ask?: string; spokenAsk?: boolean; firm?: boolean } {
  const f = world.floor;
  if ((pressed.command !== undefined && actsNow(pressed.command)) || pressed.ask?.startsWith('scene:')) {
    delete f.held[i];
    return pressed;
  }
  const pending = f.exchange && (f.exchange.until === undefined || f.exchange.until > world.t);
  // A deliberate new question can move on from a long answer. It still cannot duplicate that answer.
  const movingOn = pressed.ask && !pressed.ask.startsWith('check:') && f.now.talk?.who.startsWith('driver:');
  const mid = officerMidLine(world, i) || (!!pending && !movingOn);
  if (pressed.command !== undefined || pressed.ask !== undefined) {
    if (!mid) {
      delete f.held[i];
      return pressed;
    }
    if (!pressed.ask?.startsWith('check:') || !pending) f.held[i] = { ...pressed, at: world.t };
    return {};
  }
  const h = f.held[i];
  // A very short line can end inside the pause between two talk keys: wait that out too, or the press is lost.
  if (!h || mid || world.t < world.mission.cmdReadyAt) return {};
  delete f.held[i];
  if (world.t - h.at > HELD_KEEP) return {};
  return {
    ...(h.command !== undefined ? { command: h.command } : {}),
    ...(h.ask !== undefined ? { ask: h.ask } : {}),
    ...(h.spokenAsk ? { spokenAsk: true } : {}),
    ...(h.firm ? { firm: true } : {}),
  };
}

/**
 * Whether the officer and the suspect are mid-exchange: a question or a calm word is being said or
 * is waiting its turn, or the reply to it is.
 */
export function officerConversing(world: World): boolean {
  const f = world.floor;
  return (
    world.t < f.convUntil ||
    f.waiting.some((w) => w.e.type === 'ask' || (w.e.type === 'cmd' && w.e.group === 'talk'))
  );
}

/** When everything said or waiting at the scene so far will have been heard. */
export function talkDoneAt(world: World): number {
  const f = world.floor;
  let t = Math.max(world.t, f.freeAt.talk);
  for (const w of f.waiting)
    if (w.lane === 'talk')
      t +=
        lineSeconds(
          w.e.text,
          voiceOf(w.e),
          speakerSlot(world.incident.id, w.e, world.driver?.personality?.id),
        ) + (w.beat ?? FLOOR_GAP);
  return t;
}
