import { CREW, crewSize, onDuty } from './crew';
import { canDuel, DUEL, type Duel, lostDuel, mayPick, openDuel, settleDuel } from './duel';
import { type Heave, HEAVE, heaveNow, needsAll, type Spot, takeHold, wide } from './heave';
import { fpvFlying, fpvLines } from './fpv';
import { bigTake, holdStill } from './dialogue/takes';
import {
  dist2d,
  heightAt,
  isPhoneVoice,
  readActing,
  type BeatName,
  type HandName,
  type CommandId,
  type FaceName,
  type LineBeat,
  type SceneCause,
  type SceneChoice,
  type SceneIf,
  type SceneNode,
  type SceneScript,
  type SceneStep,
  type Vec3,
} from '@ci/shared';
import { asSuspect, mainSuspect } from './suspects';
import { startRagdoll } from './ragdoll/control';
import { P } from './ragdoll/body';
import { applyImpulse } from './ragdoll/forces';
import { breakOut } from './driver/shootout';
import { nearestPlayer } from './player';
import { COMMANDS, radioCall } from './commands';
import { roughSeconds, say, sceneLine, type Line, type SpokenEvent } from './dialogue/floor';
import { dropGun, dropPhone, pullOut, setState, startExit, turnForCuffs } from './driver/actions';
import { bump } from './driver/mood';
import { askedWhat, huh } from './dialogue/hearing';
import {
  HEARD_ANSWERS,
  HEARD_OPEN_S,
  heardAsk,
  heardReplies,
  heardReply,
  heardSpot,
} from './dialogue/heardOf';
import { CAN_TALK, SILENCE_RANGE } from './dialogue/silence';
import { COMMON } from './dialogue/story';
import { GENTLE, isPaced, paceGap, type PaceLine } from './dialogue/pace';
import { CAM_OFF_SECONDS, checkCondition, endMission, fillLine, hasCamOff, raiseFlag } from './mission';
import { hashSeed } from './modifiers';
import { POSE_KEYS, POSES, type PoseKey } from './skeleton';
import { comeTo, giveAid } from './driver/slump';
import { autoBeats, beatInfo, joinBeats, strokeAt, wordTime } from './beats';
import { officerDoes } from './officerActing';
import { officerWho } from './others';
import { actBeat, endDoing, faceFresh, faceUntil, personOf, placeOf, runAct } from './stage';
import { canAct, canGesture, safeBeat } from './dialogue/gestures';
import { faceTrouble, whileWaiting } from './dialogue/attention';
import { FACE_FIRST, faceFirst, LINGER } from './dialogue/reactions';
import { standUp } from './driver/struggle';
import { freshLine } from './driver/lines';
import { sendPassing } from './passing';
import { driveOff, stopCar, stopCarMoving } from './stopCar';
import { noteForce } from './combat';
import { splat } from './muck';
import { PULL_S } from './driver/ai';
import { pointAt } from './points';
import { DT, type Officer, type World } from './types';

/**
 * Plays a call's scenes (`incident.scenes`, see scene.ts in shared and docs/scenes.md): lines in
 * order, with the player's choices branching them. While one plays, nobody at the call says anything
 * it didn't write (see `say`), and the suspect puts off whatever he was about to do (`sceneHeld`). The
 * moment the player goes off script, by drawing a weapon or giving an order nobody wrote, that scene
 * stops for good and the ordinary rules carry on from wherever everyone is standing.
 *
 * Its state is plain data on the world, stepped once a tick. Its dice are the call's seed and the
 * place in the script, so it never moves anyone else's.
 */

export type SceneState = {
  /** The scene playing (its place in the list), or -1. */
  on: number;
  /** Scenes that have been played, and how each came out. */
  done: { i: number; how: 'over' | 'broken' }[];
  node: string;
  step: number;
  /** What people are about to do on the words of the line being said. */
  acts?: {
    at: number;
    who: string;
    do?: BeatName;
    hands?: HandName;
    face?: FaceName | null;
    hand?: 'left' | 'right';
    /** From a line's `acting`: the face goes with the line, until this time. */
    until?: number;
    hold?: number;
    /** Somebody hearing it, not saying it. */
    heard?: true;
  }[];
  /** The last big reaction (dialogue/takes.ts). */
  took?: { t: number; who: string };
  /** The next step can't happen before this; between scenes, the next one can't start before it. */
  at: number;
  /** Since when the player has had a choice in front of them (-1: no choice open). */
  forkAt: number;
  /** Rock, paper, scissors between the officers, and who lost the last one (`duel.ts`). */
  duel?: Duel;
  loser?: number;
  /** Officers who have hold of somebody it takes all of them to move (`heave.ts`). */
  heave?: Heave;
  /** When they last had him together. */
  heaved?: number;
  /** Choices that can be made only once (`once`), and have been. */
  used?: string[];
  /** The officer the scene is talking to (whoever last made a choice, or walked up). */
  by: number;
  /** Since when a scene has been ready to start and waiting for a gap in the talk (-1: none is). */
  due: number;
  /** A weapon was already out when this scene started, so that one is no surprise. */
  drawn: boolean;
  /** Somebody has been hurt or grabbed at this call: it is too late for an ordinary opening. */
  rough: boolean;
  /** The player has given an order or gone off script: an opening scene no longer holds the talk keys. */
  free: boolean;
  /** The bodycam is off. */
  dark?: boolean;
  /** The dark is a jump ahead: the time and place it picks up at. */
  later?: string;
  /** What the bodycam's clock would have said when the call started, once `place` has moved the time. */
  clock?: string;
  pose?: string;
  /** Walked off: since when, when the next line to their back is due, and how many were said. */
  away: { since: number; next: number; said: number };
  /** Crowded (`close`): since when the officer has been too near, until when he is silent, lines said. */
  close?: { since: number; hush: number; said: number };
  /** How much of the event list has been read. */
  seen: number;
  /** An order with its own part was given: that part is next, once the order has been said. */
  jump?: string;
  /** Told to do something in a scene where he won't (`stubborn`): his answer is due. */
  refuse?: boolean;
  /** The choice wasn't heard: what they say to that is due, and the choice stays open. */
  huh?: { who: string; text?: string };
  /** The player has made a choice, and there is something he has heard (dialogue/heardOf.ts). */
  picks?: true;
  /** He asked about an earlier call: how long that stands, or what he says to the answer. Empty: all said. */
  heard?: { until?: number; reply?: string };
  /** The choices he has said something into the silence of, as they were left standing. */
  waited?: string[];
  /** How many times the officer has said something else over the choice that is open. */
  butIn?: number;
  /** How many times an order with its own part has been given: after that it falls on deaf ears. */
  told?: number;
  /** Since when an officer with a gun in his hand has stood where the opening scene would start. */
  gunSince?: number;
  /** What is said about the scene being cut short, once whoever says it can speak. */
  after?: { who: string; text: string; until: number };
  /** The tick of an order that broke the scene: the scene's own answer replaces the stock one. */
  mute?: number;
  /** The next line starts before the last one has ended, and both are heard (dialogue/pace.ts). */
  lap?: true;
  /** The line whose speaker's face has already answered: part and step (`faceFirst`). */
  led?: string;
  /** With two officers: the other talk going on, left at a choice of its own (see `startBeside`). */
  other?: OtherTalk;
  /** Somebody outside the talk is saying something in a gap (`remark`) until then. */
  remark?: number;
  /** What the officer picked meanwhile: said when they have finished. */
  held?: { i: number; by: number; node: string };
  /** The talk that has just been taken up is owed an answer before the other one can cut in. */
  turn?: true;
};
type OtherTalk = Pick<SceneState, 'on' | 'node' | 'step' | 'by' | 'drawn' | 'told' | 'pose'> & {
  /** It stopped between two lines, not at a choice: it goes on by itself at the next one. */
  mid?: true;
  /** What its officer has already picked, to be said as soon as whoever is talking has finished. */
  pick?: { i: number; by: number };
};

/** The usual silence between two lines. */
const GAP = 0.35;
/** Somebody answers at their own speed (dialogue/pace.ts) where the script gives the line no `gap` or `over`. */
function paced(
  world: World,
  last: PaceLine,
  secs: number,
  next: Extract<SceneStep, { say: unknown }> | undefined,
): void {
  const s = world.scene!;
  delete s.lap;
  if (!next || secs <= 0 || next.gap !== undefined || next.over !== undefined) return;
  if (!isPaced(world.incident) || typeof next.say !== 'string') return;
  const pace = paceGap(last, { who: next.who, text: next.say, acting: next.acting }, secs);
  const gap = GENTLE.includes(world.incident.id) ? Math.max(0.2, pace) : pace;
  s.at = Math.max(world.t + 0.2, world.t + secs + gap);
  if (gap < 0) s.lap = true;
}
/** Within arm's reach of somebody in a car or on the ground. */
const HANDS_M = 2.3;
const DOOR_M = 1.6;
/** How close starts a scene, and how far off stops it, when the script doesn't say. */
const WITHIN = 4;
const AWAY = 12;
/** He has to have walked off for this long before anyone remarks on it. */
const AWAY_FIRST = 2.5;
const AWAY_EVERY = 11;
/** Crowded: how long he says nothing, how soon he goes on once given room, and when a runner has had enough. */
const HUSH = 6;
const ROOM = 1.5;
const CROWDED_RUN = 8;
/** The longest a scene waits for people to stop chatting before it starts over them. */
const START_WAIT = 4;
/** The pause between one scene and the next. */
const BETWEEN = 1.2;
/** How long a scene can keep a call that is over from closing. */
const OVERRUN = 20;

const CAUSES: Partial<Record<World['events'][number]['type'], SceneCause>> = {
  shot: 'shot',
  taser: 'tased',
  tased: 'tased',
  spray: 'hit',
  beanbag: 'hit',
  punch: 'hit',
  shove: 'hit',
  takedown: 'hit',
  stab: 'hit',
  officerHit: 'hit',
  officerDown: 'hit',
  grab: 'hit',
  cuffed: 'cuffed',
  flee: 'ran',
  reach: 'weapon',
  reveal: 'weapon',
};
const ROUGH: readonly SceneCause[] = ['shot', 'tased', 'hit', 'cuffed', 'ran', 'weapon'];

export const newScene = (): SceneState => ({
  on: -1,
  done: [],
  node: '',
  step: 0,
  at: 0,
  forkAt: -1,
  by: 0,
  due: -1,
  drawn: false,
  rough: false,
  free: false,
  away: { since: -1, next: 0, said: 0 },
  seen: 0,
});

/** The scene playing now. */
export const sceneNow = (w: World): SceneScript | undefined => {
  const s = w.scene;
  return s && s.on >= 0 ? w.incident.scenes![s.on] : undefined;
};
/** A scene is playing: only its own lines are said. */
export const scenePlaying = (w: World): boolean => (w.scene?.on ?? -1) >= 0;
/** The officer has walked away from the scene playing, which waits for them. */
const paused = (w: World): boolean => scenePlaying(w) && w.scene!.away.since >= 0;
/**
 * A scene has the talk keys: one is playing (and the officer is with it, not off talking to somebody
 * else), or the call opens with one that hasn't started.
 */
export const sceneHolds = (w: World): boolean =>
  (scenePlaying(w) && !paused(w)) ||
  (!!w.scene && !w.scene.free && !w.scene.done.length && !!w.incident.scenes?.some((s) => s.first));
/** How long (seconds) a man who means to fight or run waits for the officer to answer. */
const PATIENCE = 20;
/** How many times the officer can put off an open choice by saying something else. */
const BUT_IN = 2;
/** A Real Call opens on an officer who walks up with a gun in his hand after this long (s), and stops at once. */
const GUN_WAIT = 6;
/**
 * The officer has stood there with a choice open and said nothing, and he is one who was never going to
 * go quietly: he stops waiting. (A scene of a real call plays as it happened.)
 */
const fedUp = (w: World): boolean =>
  !w.incident.real &&
  scenePlaying(w) &&
  w.scene!.forkAt >= 0 &&
  w.t - w.scene!.forkAt > PATIENCE &&
  w.driver.intent !== 'comply';
/**
 * A real call's scene has the call: playing with the officer there, or about to go on. It can't be
 * cleared from under the people talking, and the buttons that have nothing to do with it are away.
 */
export const sceneHasCall = (w: World): boolean => {
  const s = w.scene;
  if (!s || !w.incident.real || paused(w) || w.mission.ended) return false;
  return s.on >= 0 || s.due >= 0 || (s.done.length > 0 && w.t < s.at + 0.6);
};
/** A scene is on with the officer in it, or about to go on. */
export const sceneBusy = (w: World): boolean => (scenePlaying(w) && !paused(w)) || (w.scene?.due ?? -1) >= 0;
/** Between the talks of a call that takes several (`crew.until`): he waits, unless he has been left to himself. */
const caseOpen = (w: World): boolean =>
  !!w.incident.crew?.until &&
  !!w.scene?.done.length &&
  !w.scene.rough &&
  !w.mission.flags.includes(w.incident.crew.until) &&
  w.t - (w.crew?.watched ?? w.t) < CREW.alone;
/** The suspect puts off anything he was about to do by himself (from the moment a scene is due). */
export const sceneHeld = (w: World): boolean =>
  (scenePlaying(w) || sceneHolds(w) || (w.scene?.due ?? -1) >= 0 || caseOpen(w)) && !fedUp(w);
/** The bodycam is switched off mid-call. */
export const sceneDark = (w: World): boolean => !!w.scene?.dark;
/** The officer and the people of the call have started talking: nobody has to be told what it is about. */
export const sceneBegun = (w: World): boolean => !!w.scene && (w.scene.on >= 0 || w.scene.done.length > 0);

/**
 * The talk a call was written around has been had, all the way through, or the call is over: nobody goes
 * back to what they were saying or doing before it.
 */
export const talkedOut = (w: World): boolean =>
  w.mission.ended ||
  w.swarm?.phase === 'open' ||
  (!!w.scene && w.scene.on < 0 && w.scene.done.some((x) => x.how === 'over'));

/** How long a choice has been open before dispatch's news comes through, in seconds. */
export const RADIO_FORK_QUIET = 2.5;
/** Whether a line of the game's own can't be said now (see `say`). */
export function sceneSilences(
  w: World,
  line: { type: string; who?: string; group?: string; civ?: string; si?: number },
  how: string,
): 'drop' | 'wait' | null {
  const s = w.scene;
  if (!s) return null;
  if (w.mission.endReason === 'scene') return 'drop';
  if (how === 'cut') return null;
  if (s.mute === w.tick && line.who === 'driver') return 'drop';
  if (s.on < 0) return null;
  // While it waits for the officer to come back, only whoever it is with keeps to the script.
  if (paused(w)) {
    const by = line.who === 'driver' ? (line.si ? `extra${line.si}` : 'driver') : line.civ;
    return by === (sceneNow(w)!.with ?? 'driver') ? 'drop' : null;
  }
  // With a choice open the radio works, once the officer has let it sit: a call that starts as he is about to
  // speak is talked over by him and by the answer.
  const quiet = s.forkAt >= 0 && (line.type === 'cmd' || w.t - s.forkAt >= RADIO_FORK_QUIET);
  if (line.type === 'cmd' && line.group === 'radio') return quiet ? null : 'drop';
  if (line.type === 'radio') return quiet ? null : 'wait';
  return 'drop';
}

const nodeNow = (w: World): SceneNode => {
  const def = sceneNow(w)!;
  return def.nodes.find((n) => n.id === w.scene!.node)!;
};
const players = (w: World): Officer[] => w.officers.filter((o) => !o.ai && !o.away && o.alive);
/** Whoever the scene was talking to is out of it (down, or dropped out): it goes on with the nearest one left. */
function keepSomeone(w: World): void {
  const s = w.scene!;
  const o = w.officers[s.by];
  if (s.on < 0 || (o?.alive && !o.away)) return;
  const by = nearestPlayer(w, person(w, sceneNow(w)!.with ?? 'driver')?.pos ?? w.driver.pos);
  if (by >= 0) s.by = by;
}
const armedPlayer = (w: World): boolean => players(w).some((o) => o.weapon !== 0);

function word(w: World, text: string): boolean {
  // The menu asks on behalf of whichever suspect the officer faces; the script always means the same one.
  const d = mainSuspect(w);
  const colon = text.indexOf(':');
  const [kind, arg] = colon < 0 ? ['', text] : [text.slice(0, colon), text.slice(colon + 1)];
  if (kind === 'type') return d.personality?.id === arg;
  if (kind === 'var') {
    const [k, v] = arg.split('=');
    return (d.story?.vars[k!] ?? '') === v;
  }
  // "broke:window": the scene of that id was cut short by something it wasn't written for.
  if (kind === 'broke')
    return !!w.scene?.done.some((x) => x.how === 'broken' && w.incident.scenes?.[x.i]?.id === arg);
  if (kind === 'record') return d.story?.vars.record === arg;
  if (kind === 'version') return d.story?.cast === arg;
  if (kind === 'apart') {
    // "apart:kara,driver,8": the two of them are at least that many metres from each other. Either may be a point.
    const [a, b, m] = arg.split(',');
    // "officer" is whichever player stands closest.
    const spots = (who: string) =>
      who === 'officer'
        ? players(w).map((o) => o.pos)
        : [person(w, who)?.pos ?? pointAt(w, who)].filter((p) => !!p);
    return !spots(a!).some((x) => spots(b!).some((y) => dist2d(x, y) < Number(m)));
  }
  switch (text) {
    case 'drunk':
    case 'nervous':
    case 'hostile':
    case 'calm':
      return d.temper.kind === text;
    case 'fight':
    case 'comply':
    case 'flee':
      return d.intent === text;
    case 'lied':
      return !!d.story?.facts.some((f) => f.said && f.lying);
    case 'asleep':
      return !!d.slump;
    case 'seated':
      return d.state === 'in_car';
    case 'standing':
      return d.state === 'standing' || d.state === 'holding';
    case 'handsUp':
      return d.state === 'hands_up';
    case 'kneeling':
    case 'prone':
    case 'cuffed':
    case 'down':
      return d.state === text;
    case 'armed':
      return d.gunOut || d.knifeOut;
    case 'shot':
      return !!d.wounded;
    case 'gunOut':
      return armedPlayer(w);
    case 'driving':
      return w.officers.some(
        (o) => !!o.seated && !!w.cars.find((c) => c.id === 'unit' && dist2d(c.pos, o.pos) < 3),
      );
    case 'coop':
      return crewSize(w) > 1;
    case 'crew3':
      return crewSize(w) > 2;
    case 'crew4':
      return crewSize(w) > 3;
    default:
      return w.mission.flags.includes(text);
  }
}
const listOf = (c: SceneIf | undefined): string[] => (c === undefined ? [] : Array.isArray(c) ? c : [c]);
/** Whether a script's `if` holds right now. */
export const sceneIf = (w: World, c: SceneIf | undefined): boolean =>
  listOf(c).every((x) => (x.startsWith('!') ? !word(w, x.slice(1)) : word(w, x)));

type Open = { id: string; choice: SceneChoice }[];
/** The choices in front of the player right now (none while people are still talking). */
export const sceneChoices = (w: World): Open => {
  const s = w.scene;
  if (!s) return [];
  // The officer with the other talk doesn't have to wait for a gap to pick: it is said at the next one.
  if (withOther(w)) return s.other!.mid || s.other!.pick ? [] : listChoices(w);
  return s.forkAt < 0 || s.huh ? [] : listChoices(w);
};
/** The same for one of the officers on a call. */
export const choicesFor = (w: World, oi: number): Open => sceneChoices({ ...w, officer: w.officers[oi]! });

/** How much of his last line is heard before he can be cut off (seconds). */
const CUT_IN = 0.6;
/** Somebody at the scene is on the last line before a choice: the officer can talk over them and choose now. */
function lastLine(w: World): boolean {
  const s = w.scene;
  if (!s || s.on < 0 || s.forkAt >= 0 || w.incident.real) return false;
  const n = nodeNow(w);
  const talk = w.floor.now.talk;
  return (
    !!n.fork &&
    n.steps.slice(s.step).every((st) => 'wait' in st) &&
    !!talk &&
    talk.voice !== 'officer' &&
    w.t - talk.from >= CUT_IN
  );
}
/**
 * What the player can say in the scene: the choices, and the same ones a little early, while the last
 * line before them is still being said. Picking one then cuts it off. Nothing runs out: say nothing and
 * the choices stay (Eric, Dec 24: no bar that forces an answer).
 */
export const sceneOffers = (w: World): Open =>
  lastLine(w) && !withOther(w)
    ? listChoices(w).filter((c) => c.choice.say && !c.choice.use)
    : sceneChoices(w);

/** The answers to "Are you the one that tased that guy?", in place of the choices until it is said. */
const HEARD_CHOICES: Open = HEARD_ANSWERS.map(({ label, say }, i) => ({
  id: `scene:heard:${i}`,
  choice: { label, say, next: '' },
}));
/** He is about to bring up what the officers did at an earlier call: between two choices, once, face to face. */
function hasHeard(w: World): boolean {
  const s = w.scene!;
  const d = w.driver;
  // Not while two officers each have their own talk: the turns are hard enough to follow.
  if (!w.opts.heardOf || s.heard || s.other || s.on < 0 || (sceneNow(w)!.with ?? 'driver') !== 'driver')
    return false;
  const fork = nodeNow(w).fork;
  if (!fork || !s.picks || !heardSpot(w, nodeNow(w).id)) return false;
  if (!CAN_TALK.includes(d.state) || d.slump || d.gunOut || d.hide?.phase === 'down') return false;
  return distanceTo(w, d.pos) <= SILENCE_RANGE && !!heardAsk(w);
}
/** Returns true while the talk is about the earlier call. */
function askHeard(world: World): boolean {
  const s = world.scene!;
  if (hasHeard(world)) {
    const secs = speak(world, 'driver', heardAsk(world)!);
    s.heard = { until: world.t + secs + HEARD_OPEN_S };
    s.at = world.t + secs;
    return true;
  }
  if (s.heard?.until === undefined) return false;
  if (world.t < s.heard.until) return true;
  // No answer: he lets it go.
  s.heard = {};
  s.forkAt = world.t;
  return false;
}
function answerHeard(world: World, a: number): void {
  const s = world.scene!;
  const { say, fear, anger } = HEARD_ANSWERS[a]!;
  s.at = world.t + speak(world, 'officer', say) + GAP;
  s.heard = { reply: heardReply(world, a) };
  if (fear) bump(world, 'fear', fear);
  if (anger) bump(world, 'anger', anger);
}

function listChoices(w: World): Open {
  const s = w.scene;
  if (!s || s.on < 0 || s.away.since >= 0) return [];
  const beside = withOther(w);
  if (!beside && s.heard?.until !== undefined)
    return HEARD_CHOICES.filter((_, i) => heardReplies(w, i).length > 0);
  if (!beside && (s.heard?.reply || hasHeard(w))) return [];
  const at = beside ? s.other! : s;
  const n = w.incident.scenes![at.on]!.nodes.find((x) => x.id === at.node)!;
  const me = w.officers.indexOf(w.officer);
  if (n.fork?.duel && canDuel(w) && !mayPick(w, me)) return [];
  const loser = lostDuel(w);
  const fits = (n.fork?.choices ?? []).flatMap((choice, i) =>
    sceneIf(w, choice.if) &&
    !(choice.loser && loser !== undefined && loser !== me) &&
    !(s.held && choice.together) &&
    !(s.heave?.next === choice.next && s.heave.on.includes(me)) &&
    !s.used?.includes(`${at.on}:${at.node}:${i}`)
      ? [{ id: `scene:${beside ? BESIDE : ''}${at.node}:${i}`, choice }]
      : [],
  );
  // There are four keys for it.
  return fits.slice(0, 4);
}

/** Marks a choice of the other talk, where both could have a part of the same name. */
const BESIDE = '~';
const talksTo = (w: World, on: number): string => w.incident.scenes![on]!.with ?? 'driver';
/**
 * Two officers can split up: one takes the husband, one the wife (Eric, Dec 25). Each stands by somebody of
 * their own and has that talk's choices. Only one line is said at a time, so the two talks take turns.
 */
function withOther(w: World): boolean {
  const s = w.scene;
  if (!s?.other || s.on < 0) return false;
  const near = (on: number) => {
    const p = person(w, talksTo(w, on));
    return p ? dist2d(p.pos, w.officer.pos) : Infinity;
  };
  return near(s.other.on) < near(s.on);
}

/** The talk being had now, as it is put aside. */
const aside = (w: World, s: SceneState): OtherTalk => ({
  on: s.on,
  node: s.node,
  step: s.step,
  by: s.by,
  drawn: s.drawn,
  ...(s.told ? { told: s.told } : {}),
  ...(s.pose ? { pose: s.pose } : {}),
  ...(s.forkAt < 0 && !(nodeNow(w).fork && s.step >= nodeNow(w).steps.length) ? { mid: true as const } : {}),
});
/** The other talk goes on from the choice it was left at. */
function takeUp(world: World, keep: boolean): void {
  const s = world.scene!;
  const to = s.other!;
  if (keep) s.other = aside(world, s);
  else delete s.other;
  delete s.told;
  delete s.pose;
  delete s.close;
  delete s.butIn;
  s.on = to.on;
  s.node = to.node;
  s.step = to.step;
  s.by = to.by;
  s.drawn = to.drawn;
  if (to.told) s.told = to.told;
  if (to.pose) s.pose = to.pose;
  s.away = { since: -1, next: 0, said: 0 };
  s.forkAt = to.mid ? -1 : world.t;
  s.turn = true;
  s.at = world.t + GAP;
}

/** Somebody is close enough to whoever talk `on` is with. */
function attended(world: World, on: number): boolean {
  const def = world.incident.scenes![on]!;
  const p = person(world, talksTo(world, on));
  return !!p && distanceTo(world, p.pos) <= (def.away?.dist ?? Math.max(AWAY, (def.within ?? WITHIN) + 3));
}

/**
 * One officer is talking to somebody, and the other one has walked up to somebody else who has something
 * to say: that talk starts too, in the next gap, and this one waits where it is.
 */
function startBeside(world: World): boolean {
  const s = world.scene!;
  if (
    s.on < 0 ||
    s.other ||
    world.t < s.at ||
    !betweenParts(world) ||
    s.huh ||
    s.refuse ||
    // He is waiting for an answer about the earlier call, or about to have his word on it.
    s.heard?.until !== undefined ||
    s.heard?.reply ||
    s.jump !== undefined ||
    s.away.since >= 0
  )
    return false;
  if (world.incident.real || world.mission.ended || sceneNow(world)!.anyway || s.dark) return false;
  // A neighbour who only says their piece is heard out first.
  if (!sceneNow(world)!.nodes.some((n) => n.fork)) return false;
  const all = players(world);
  if (all.length < 2 || (world.floor.now.talk?.until ?? 0) > world.t) return false;
  const here = person(world, talksTo(world, s.on));
  if (!here) return false;
  for (const o of all) {
    const by = world.officers.indexOf(o);
    if (by === s.by) continue;
    const i = world.incident.scenes!.findIndex((d, k) => {
      const p = person(world, d.with ?? 'driver');
      if (k === s.on || d.anyway || talksTo(world, k) === talksTo(world, s.on)) return false;
      if (s.done.some((x) => x.i === k) || !p) return false;
      const far = dist2d(p.pos, o.pos);
      if (far > (d.within ?? WITHIN) || far > dist2d(here.pos, o.pos)) return false;
      return ready(world, d.beside ? { ...d, if: d.beside } : d);
    });
    if (i < 0) continue;
    // Whoever is having this talk has to be standing with it.
    const mine = world.officers[s.by];
    if (!mine || dist2d(mine.pos, here.pos) > dist2d(mine.pos, person(world, talksTo(world, i))!.pos))
      continue;
    s.other = { on: i, node: '', step: 0, by, drawn: armedPlayer(world) };
    takeUp(world, true);
    go(world, sceneNow(world)!.start);
    return true;
  }
  return false;
}
/** One of the choices open now, by its id. */
export const sceneChoice = (w: World, id: string): SceneChoice | undefined =>
  sceneOffers(w).find((c) => c.id === id)?.choice;

/** One of `n`, by the call's seed and the place in the script. */
const pickAt = (w: World, n: number): number =>
  n < 2
    ? 0
    : (hashSeed(`${w.seed}/${w.scene!.on}/${w.scene!.node}/${w.scene!.step}`) + (w.scene!.duel?.round ?? 0)) %
      n;

function go(world: World, node: string): void {
  const s = world.scene!;
  s.node = node;
  s.step = 0;
  s.forkAt = -1;
  delete s.butIn;
  delete s.huh;
  // The talk has moved on: nobody waits for that answer any more.
  if (s.heard) s.heard = {};
}

/** Whoever the scene is with: where they are, and whether they can still take part. */
function person(world: World, who: string): { pos: Vec3; hp: number; busy: boolean } | undefined {
  const n = who.startsWith('extra') ? Number(who.slice(5)) : 0;
  const d =
    who === 'driver' ? mainSuspect(world) : n > 0 && n === world.si ? world.driver : world.extras[n - 1];
  if (d)
    return {
      pos: d.pos,
      hp: d.escaped ? 0 : d.hp,
      busy: ['flee', 'tased', 'struggling', 'rising', 'exiting', 'reaching'].includes(d.state) || !!d.slump,
    };
  const c = world.civilians.find((x) => x.id === who);
  return c && { pos: c.pos, hp: c.state === 'gone' ? 0 : c.hp, busy: false };
}

/** Says a line now and returns how long it takes (nothing, if whoever says it isn't here). */
function speak(
  world: World,
  who: string,
  raw: string | string[],
  over = false,
  beats?: readonly LineBeat[],
  how: Said = {},
): number {
  // Out cold at the wheel: he says nothing, whatever the script had for him.
  if (who === 'driver' && world.driver.slump) return 0;
  const text = fillLine(world, Array.isArray(raw) ? raw[pickAt(world, raw.length)]! : raw);
  const secs = utter(world, who, text, over, how);
  if (secs > 0) planBeats(world, who, text, secs, over, beats, how.acting);
  return secs;
}

type Said = { take?: number; loud?: number; acting?: string };
/** Which recording plays, and how loud when the line itself says so (else the words decide: `effort`). */
const saidHow = (how: Said): Said => ({
  ...(how.take ? { take: how.take } : {}),
  ...(how.loud === undefined ? {} : { loud: how.loud }),
});

/** The event for a line of the script, by who says it. */
function lineFor(who: string, text: string, by = 0): Line {
  if (who === 'dispatch') return { type: 'radio', text };
  if (who === 'unit14') return { type: 'radio', text, from: 'UNIT 14' };
  if (who === 'officer') return { type: 'speak', who, text, ...(by > 0 ? { oi: by } : {}) };
  if (who === 'driver') return { type: 'speak', who, text };
  if (/^extra\d$/.test(who)) return { type: 'speak', who: 'driver', si: Number(who.slice(5)), text };
  return { type: 'speak', who: 'civilian', civ: who, text };
}

function utter(world: World, who: string, text: string, over: boolean, how: Said): number {
  const here = ['dispatch', 'unit14', 'officer', 'driver'].includes(who) || isPhoneVoice(who);
  if (!here && !person(world, who)) return 0;
  const line = { ...lineFor(who, text, world.scene!.by), ...saidHow(how) };
  if (line.type === 'speak' && who === 'officer' && (sceneNow(world)?.with ?? 'driver') === 'driver')
    line.to = 'driver';
  return sceneLine(world, line, over);
}

/** How many lines `sceneAhead` looks ahead at most. */
export const AHEAD_MAX = 14;
/**
 * The lines the script is about to say, nearest first: the rest of this part, then the start of every
 * part that can follow it. Before the scene starts, its opening. Reads only, so the client can have the
 * recordings ready (audio/predict.ts); nothing in the game depends on it.
 */
export function sceneAhead(w: World): SpokenEvent[] {
  const s = w.scene;
  const scenes = w.incident.scenes;
  if (!s || !scenes?.length) return [];
  // In the air anything can be next, so all of the flight's short lines are made ready.
  if (fpvFlying(w))
    return fpvLines(w.incident.fpv!).map(([who, text]) => ({ ...lineFor(who, text), t: w.t }) as SpokenEvent);
  const out: SpokenEvent[] = [];
  const add = (who: string, say: string | string[], take?: number) => {
    for (const raw of Array.isArray(say) ? say : [say])
      out.push({ ...lineFor(who, fillLine(w, raw)), ...(take ? { take } : {}), t: w.t } as SpokenEvent);
  };
  const part = (script: SceneScript, id: string, from: number, most: number) => {
    const n = script.nodes.find((x) => x.id === id);
    let said = 0;
    for (const st of n?.steps.slice(from) ?? [])
      if ('say' in st && said < most && sceneIf(w, st.if)) {
        add(st.who, st.say, st.take);
        said++;
      }
    return n;
  };
  const script = sceneNow(w);
  if (!script) {
    scenes.forEach((x, i) => {
      if (!s.done.some((d) => d.i === i)) part(x, x.start, 0, 5);
    });
    return out.slice(0, AHEAD_MAX);
  }
  const n = part(script, s.node, s.step, AHEAD_MAX);
  if (w.opts.heardOf && s.heard?.until !== undefined)
    HEARD_ANSWERS.forEach((a, i) => {
      if (!heardReplies(w, i).length) return;
      add('officer', a.say);
      add('driver', heardReply(w, i));
    });
  else if (!s.heard && !s.other && heardSpot(w, s.node)) add('driver', heardAsk(w) ?? []);
  const choices = n?.fork?.choices ?? [];
  for (const c of choices) if (c.say) add('officer', c.say);
  // A part with nothing said in it only holds the choices (a side question comes back to them), and they
  // can be picked the moment it opens.
  const hub = n?.next ? script.nodes.find((x) => x.id === n.next) : undefined;
  const soon = hub && !hub.steps.length ? (hub.fork?.choices.filter((c) => sceneIf(w, c.if)) ?? []) : [];
  for (const c of soon) if (c.say) add('officer', c.say);
  const after = [
    ...choices.map((c) => c.next),
    ...soon.map((c) => c.next),
    ...(n?.next ? [n.next] : []),
    ...(n?.branch ?? []).map((b) => b.next),
    ...(n?.random ?? []),
  ];
  for (const id of new Set(after)) part(script, id, 0, after.length > 1 ? 2 : 5);
  return out.slice(0, AHEAD_MAX);
}

/** Lines up what people do on the words of a line that has just begun (beats.ts). */
function planBeats(
  world: World,
  who: string,
  text: string,
  secs: number,
  over: boolean,
  written?: readonly LineBeat[],
  acting?: string,
): void {
  const s = world.scene!;
  // A line cut off takes the rest of its gestures with it.
  if (!over) delete s.acts;
  if (acting && !written) {
    planActing(world, who, text, secs, readActing(acting) ?? []);
    return;
  }
  const def = sceneNow(world);
  const listener = who === 'officer' ? (def?.with ?? 'driver') : undefined;
  const beats = written ?? (def?.acted ? autoBeats(text, who, secs, listener) : []);
  // Acted by the scene, not by the ordinary rules (gestures.ts).
  if (written || def?.acted) delete world.floor.acts;
  if (!beats.length) return;
  s.acts = joinBeats([
    ...(s.acts ?? []),
    ...beats.map((b) => ({
      at: world.t + Math.max(0, wordTime(text, b.on, secs) + (b.late ?? 0) - strokeAt(b)),
      who: b.hands ? 'officer' : (b.who ?? who),
      ...(b.do ? { do: b.do } : {}),
      ...(b.hands ? { hands: b.hands } : {}),
      ...(b.face !== undefined ? { face: b.face } : {}),
      ...(b.hand ? { hand: b.hand } : {}),
    })),
  ]);
}

/**
 * A line's `acting`: faces that go with the line, for the one talking and whoever hears it. People it
 * gives no gesture keep the ones their words give them (gestures.ts), and hands stay safe to read.
 */
function planActing(world: World, who: string, text: string, secs: number, told: LineBeat[]): void {
  const s = world.scene!;
  const def = sceneNow(world);
  const moved = new Set(told.flatMap((b) => (b.do || b.hands ? [b.who ?? who] : [])));
  let beats = told;
  if (def?.acted) {
    // Hands full or not: an acted scene moves people itself, not by the ordinary rules (gestures.ts).
    delete world.floor.acts;
    const words = autoBeats(text, who, secs, who === 'officer' ? (def.with ?? 'driver') : undefined);
    beats = [...told, ...words.filter((b) => !moved.has(b.who ?? who))];
  }
  if (world.floor.acts) world.floor.acts = world.floor.acts.filter((a) => !moved.has(a.who));
  const until = world.t + secs + LINGER;
  // The face the line starts in is there with its first word, before one is guessed from the words.
  const first = beats.find((b) => b.face && !b.on && (b.who ?? who) === who);
  const now = first && who !== 'officer' && !faceFresh(world, who);
  if (now) faceUntil(world, who, first.face!, until);
  s.acts = joinBeats([
    ...(s.acts ?? []),
    ...(now ? beats.filter((b) => b !== first) : beats).map((b) => {
      if (b.hands)
        return {
          at: world.t + Math.max(0, wordTime(text, b.on, secs) - strokeAt(b)),
          who: 'officer',
          hands: b.hands,
        };
      const by = b.who ?? who;
      const move = b.do && safeBeat(by, b.do);
      // A listener takes a moment to take it in; a face comes just ahead of its word.
      const lag = move ? -beatInfo(move).hit : b.on ? -0.12 : by === who ? 0 : Math.min(0.5, secs * 0.35);
      return {
        at: world.t + Math.max(0, wordTime(text, b.on, secs) + lag),
        who: by,
        until,
        ...(by !== who ? { heard: true as const } : {}),
        ...(move ? { do: move } : {}),
        ...(b.face ? { face: b.face } : {}),
      };
    }),
  ]);
}

function doBeats(world: World): void {
  const s = world.scene!;
  if (!s.acts?.length) return;
  // Decided first: one of these may be the face the next one has to wait for.
  const late = new Set(s.acts.filter((a) => a.until && a.face && faceFresh(world, a.who)));
  const waits = (a: (typeof s.acts & object)[number]) => late.has(a);
  for (const a of s.acts) {
    if (world.t < a.at || waits(a)) continue;
    if (a.until !== undefined && a.who !== 'officer') {
      if (a.face) faceUntil(world, a.who, a.face, a.until);
      if (a.face && a.heard) bigTake(world, a.who, a.face);
      if (a.do && !(a.heard && holdStill(world)) && canAct(world, a.who))
        actBeat(world, a.who, { do: a.do, ...(a.hold ? { hold: a.hold } : {}) });
    } else if (a.who !== 'officer') actBeat(world, a.who, a);
    else {
      if (a.face) faceUntil(world, officerWho(s.by ?? 0), a.face, a.until ?? world.t + LINGER);
      if (a.do || a.hands) officerDoes(world, a, s.by);
    }
  }
  s.acts = s.acts.filter((a) => world.t < a.at || waits(a));
}

/** The call's own words have him say "What?" from here on: that joke is told once, in the better words. */
function writtenIn(def: SceneScript, from: string, who: string): boolean {
  const seen = new Set<string>();
  const left = [from];
  for (let id = left.pop(); id !== undefined; id = left.pop()) {
    const n = seen.has(id) ? undefined : def.nodes.find((x) => x.id === id);
    seen.add(id);
    if (!n) continue;
    if (n.steps.some((st) => 'say' in st && st.who === who && [st.say].flat().some(askedWhat))) return true;
    left.push(
      ...(n.next ? [n.next] : []),
      ...(n.fork?.choices ?? []).map((x) => x.next),
      ...(n.branch ?? []).map((b) => b.next),
      ...(n.random ?? []),
    );
  }
  return false;
}

/** From too far off, or over loud music: he says it, they ask what he said, and the choice is still open. */
function notHeard(world: World, c: SceneChoice): boolean {
  const s = world.scene!;
  if (s.forkAt < 0 || !c.say || c.use || c.cmd) return false;
  const who = sceneNow(world)?.with ?? 'driver';
  const p = person(world, who);
  if (!p || p.hp <= 0 || writtenIn(sceneNow(world)!, c.next, who)) return false;
  // Or he has said it already.
  const by = who === 'driver' ? who : 'civilian';
  if (world.events.some((e) => e.type === 'speak' && e.who === by && askedWhat(e.text))) return false;
  const text = huh(world, who, p.pos);
  if (!text) return false;
  s.at = world.t + speak(world, 'officer', c.say, false, c.beats, c.acting ? { acting: c.acting } : {}) + GAP;
  s.huh = { who, text };
  s.forkAt = s.at;
  return true;
}

/** Nobody is cut off in the middle of a part: a joke and its answer stay together. */
function betweenParts(world: World): boolean {
  const s = world.scene!;
  return s.forkAt >= 0 || (!s.turn && s.step >= nodeNow(world).steps.length);
}

/**
 * Somebody who isn't part of the talk says something in a gap of it (crew.ts), and the talk waits for them.
 * Returns false while there is no gap.
 */
export function remark(world: World, who: string, text: string): boolean {
  const s = world.scene;
  if ((world.floor.now.talk?.until ?? 0) > world.t) return false;
  if (s && s.on >= 0) {
    if (world.t < s.at || !betweenParts(world) || s.huh || s.refuse || s.heard?.until !== undefined)
      return false;
  }
  if (!person(world, who)) return true;
  const secs = sceneLine(world, lineFor(who, text));
  if (s) s.at = s.remark = Math.max(s.at, world.t + secs + GAP);
  return true;
}

/** The other officer's pick is said now that nobody is talking, and that talk has the floor. */
function takePick(world: World): boolean {
  const pick = world.scene!.other?.pick;
  if (!pick || (world.floor.now.talk?.until ?? 0) > world.t) return false;
  takeUp(world, true);
  choose(world, nodeNow(world).fork!.choices[pick.i]!, pick.by);
  return true;
}

/** `ready`: it was picked a moment ago, and only waited for him to finish talking. */
function choose(world: World, c: SceneChoice, by = world.oiTag, ready = false): void {
  const s = world.scene!;
  const heard = HEARD_CHOICES.findIndex((x) => x.choice === c);
  if (heard >= 0) {
    s.by = by;
    return answerHeard(world, heard);
  }
  if (withOther(world) && by === world.oiTag) {
    const def = world.incident.scenes![s.other!.on]!;
    const i = def.nodes.find((n) => n.id === s.other!.node)!.fork!.choices.indexOf(c);
    if (i >= 0) {
      s.other!.pick = { i, by };
      return;
    }
  }
  const f = nodeNow(world).fork;
  if (f?.duel && canDuel(world)) {
    openDuel(world).picks[Math.max(0, by)] = f.choices.indexOf(c);
    return;
  }
  if (!ready && needsAll(world, c)) {
    if (s.held) return;
    if (!takeHold(world, c, Math.max(0, by), heaveSpot(world, c))) return;
    s.heaved = world.t;
  }
  delete s.heave;
  if ((s.remark ?? 0) > world.t && s.forkAt >= 0) {
    s.held ??= { i: nodeNow(world).fork!.choices.indexOf(c), by, node: s.node };
    return;
  }
  s.by = by;
  if (s.other) s.turn = true;
  if (notHeard(world, c)) return;
  if (world.opts.heardOf) s.picks = true;
  if (c.once) (s.used ??= []).push(`${s.on}:${s.node}:${nodeNow(world).fork!.choices.indexOf(c)}`);
  const id = c.cmd as CommandId | undefined;
  let said = 0;
  if (id && COMMANDS[id]?.group === 'radio') {
    // A call on the radio is really made, in the scene's words.
    const text = fillLine(world, c.say ?? COMMANDS[id].text);
    said =
      sceneLine(world, { type: 'cmd', id, text, group: 'radio', ...(s.by > 0 ? { oi: s.by } : {}) }) + GAP;
    radioCall(world, id);
  } else if (c.say)
    said = speak(world, 'officer', c.say, false, c.beats, c.acting ? { acting: c.acting } : {}) + GAP;
  go(world, c.next);
  s.at = world.t + said;
  if (c.say && COMMANDS[id!]?.group !== 'radio')
    paced(world, { who: 'officer', text: c.say }, said - GAP, lineNext(world, nodeNow(world), 0));
}

/** What the use key would do in the scene: a choice made with the hands, close enough to do it. */
export const sceneUse = (w: World): { id: string; choice: SceneChoice } | undefined => {
  const p = person(w, sceneNow(w)?.with ?? 'driver');
  // Someone in a car is reached at their own door, not through the other side.
  const door =
    (sceneNow(w)?.with ?? 'driver') === 'driver' && w.driver.state === 'in_car'
      ? pointAt(w, 'driverDoor')
      : undefined;
  const near = !!p && dist2d(door ?? p.pos, w.officer.pos) < (door ? DOOR_M : HANDS_M);
  return sceneChoices(w).find((c) => c.choice.use && (c.choice.at ? atHand(w, c.choice) : near));
};
/** Where the hands go on somebody: what the choice names, or the person the scene is with. */
const heaveSpot = (w: World, c: SceneChoice): Spot => ({
  ...((c.at === undefined ? undefined : placeOf(w, c.at)) ??
    person(w, sceneNow(w)?.with ?? 'driver')?.pos ??
    w.officer.pos),
  ...wide(w, c),
});
/** Who says something about all those hands: the one they are on, or the person the scene is with. */
const heldWho = (w: World, c: SceneChoice): string =>
  c.at !== undefined && personOf(w, c.at) ? c.at : (sceneNow(w)?.with ?? 'driver');
/** Got hold of somebody, or just had: another press of the key must not throw him on the floor. */
export const handsOnHim = (w: World): boolean =>
  !!w.scene?.held ||
  !!w.scene?.heave?.on.includes(w.officers.indexOf(w.officer)) ||
  w.t - (w.scene?.heaved ?? -99) < HEAVE.rest;
/** Whether the officer stands where a choice with a place of its own is made. */
const atHand = (w: World, c: SceneChoice): boolean => {
  const at = c.at === undefined ? undefined : placeOf(w, c.at);
  return !at || dist2d(at, w.officer.pos) < Math.max(HANDS_M, (wide(w, c).r ?? 0) + HEAVE.edge);
};
/** What an officer reads in the middle of rock, paper, scissors, and while one of them has to do it. */
export function duelHint(w: World): string | undefined {
  const s = w.scene;
  if (!s || s.on < 0 || s.forkAt < 0 || crewSize(w) < 2) return undefined;
  const f = nodeNow(w).fork;
  const me = w.officers.indexOf(w.officer);
  if (f?.duel && s.duel)
    return s.duel.still.includes(me)
      ? mayPick(w, me)
        ? 'Pick your hand. Nobody sees it yet'
        : 'Waiting for the others…'
      : 'You are out of it. Watch them';
  const loser = lostDuel(w);
  if (loser === undefined || loser === me || !f?.choices.some((c) => c.loser)) return undefined;
  return 'You won. Watch him do it';
}
/** What an officer reads who has hold of somebody and waits for the rest of them. */
export function holdHint(w: World): string | undefined {
  const h = w.scene?.heave;
  if (!h?.on.includes(w.officers.indexOf(w.officer))) return undefined;
  return `Got hold. ${h.on.length} of ${onDuty(w).length}. Get the others!`;
}
/** What the use key says about a choice it takes everybody for. */
export function heaveHint(w: World, c: SceneChoice): string | undefined {
  if (!needsAll(w, c)) return undefined;
  const h = w.scene!.heave?.next === c.next ? w.scene!.heave : undefined;
  const of = onDuty(w).length;
  return `F  ${c.label} (${h?.on.length ?? 0} of ${of})`;
}
export function useScene(w: World): boolean {
  const c = sceneUse(w);
  if (c) choose(w, c.choice);
  return !!c;
}

function lightsOn(world: World): void {
  if (!world.scene!.dark) return;
  delete world.scene!.dark;
  delete world.scene!.later;
  world.events.push({ t: world.t, type: 'scene', cue: 'camOn' });
}

/** Finishes the scene playing. The picture comes back, unless the call ends with it. */
function finish(world: World, how: 'over' | 'broken', ends = false): void {
  const s = world.scene!;
  if (!ends) lightsOn(world);
  s.done.push({ i: s.on, how });
  s.on = -1;
  s.forkAt = -1;
  s.due = -1;
  s.at = world.t + BETWEEN;
  delete s.told;
  s.away = { since: -1, next: 0, said: 0 };
  delete s.pose;
  delete s.jump;
  delete s.refuse;
  if (s.other && ends) delete s.other;
}

/** Goes off script: the lights come back on, and the ordinary rules have the call from here. */
function breakOff(world: World, cause: SceneCause): void {
  const s = world.scene!;
  const def = sceneNow(world)!;
  const lines = def.broken?.[cause] ?? def.broken?.any;
  if (lines) {
    s.after = { who: def.with ?? 'driver', text: lines[pickAt(world, lines.length)]!, until: world.t + 8 };
    if (cause === 'order') s.mute = world.tick;
  }
  delete s.acts;
  if (!world.incident.real) faceTrouble(world, cause);
  finish(world, 'broken');
  // Trouble is trouble for the people the other officer is talking to as well. An order is not.
  if (s.other && cause !== 'order') {
    s.done.push({ i: s.other.on, how: 'broken' });
    delete s.other;
  }
}

/** The line about it going wrong, when he has the breath for it. */
function sayAfter(world: World): void {
  const s = world.scene!;
  const a = s.after;
  if (!a || s.mute === world.tick) return;
  const p = person(world, a.who);
  const out = a.who === 'driver' && !!world.driver.slump;
  if (!p || out || p.hp <= 0 || world.t > a.until || world.mission.ended) delete s.after;
  else if (!p.busy || !world.events.slice(-12).some((e) => e.type === 'tased')) {
    delete s.after;
    const n = /^extra(\d)$/.exec(a.who);
    const text = fillLine(world, a.text);
    if (n || a.who === 'driver')
      say(world, { type: 'speak', who: 'driver', text, ...(n ? { si: Number(n[1]) } : {}) });
    else say(world, { type: 'speak', who: 'civilian', civ: a.who, text });
  }
}

/** Nothing but talk is left before the choice at the end of this part. */
const onlyTalkLeft = (n: SceneNode, step: number): boolean =>
  n.steps.slice(step).every((st) => 'say' in st || 'wait' in st || 'pose' in st || 'act' in st);

/**
 * The player's talk keys while a scene has them. A choice, or a key that means the same as one, is
 * taken; an order with its own part is given and that part follows; any other order stops the scene
 * (and is given). Returns what is left for the ordinary rules to do.
 */
export function sceneKeys<T extends { command?: string; ask?: string }>(world: World, keys: T): T {
  const s = world.scene;
  if (!s) return keys;
  const { command, ask, ...rest } = keys;
  const group = command === undefined ? undefined : COMMANDS[command as CommandId]?.group;
  if (ask?.startsWith('scene:')) {
    const c = sceneChoice(world, ask);
    if (c && atHand(world, c)) choose(world, c);
    return rest as T;
  }
  // An order is for whoever this officer is standing with, not for the one the other officer has.
  if (group === 'order' && withOther(world)) takeUp(world, true);
  // Walked away from: only an order still counts as going off script.
  if (!sceneHolds(world) && !(paused(world) && group === 'order')) {
    if (group === 'order') s.free = true;
    return keys;
  }
  if (s.on < 0) {
    if (group !== 'order' && group !== 'radio') return rest as T;
    if (group === 'order') s.free = true;
    return keys;
  }
  if (command === undefined) return rest as T;
  const n = nodeNow(world);
  const same = n.fork?.choices.find((c) => c.cmd === command && sceneIf(world, c.if));
  if (same && s.away.since < 0 && (s.forkAt >= 0 || onlyTalkLeft(n, s.step))) {
    choose(world, same);
    return rest as T;
  }
  // Said something of his own: nobody was left standing there without an answer.
  // (Twice: somebody who only says the same thing over and over does not stop the clock for good.)
  if (group !== 'radio' && s.forkAt >= 0 && (s.butIn = (s.butIn ?? 0) + 1) <= BUT_IN) s.forkAt = world.t;
  if (group === 'radio') return s.forkAt >= 0 ? keys : (rest as T);
  // Cuffing and searching are done with the hands: they stop the scene when they happen.
  if (group === 'restrain') return keys;
  if (group !== 'order' || world.t < world.mission.cmdReadyAt) return rest as T;
  // He is already doing as he was told: the same order again would only talk over it.
  if (s.jump !== undefined) return rest as T;
  const def = sceneNow(world)!;
  const own = def.orders?.[command];
  if (own !== undefined && (s.told = (s.told ?? 0) + 1) > BUT_IN) return keys;
  if (own !== undefined) {
    s.jump = own;
    s.by = world.oiTag;
  } else if (def.stubborn) {
    // He says no twice. Told again and again, he just gets on with it.
    s.told = (s.told ?? 0) + 1;
    if (s.told <= BUT_IN) s.refuse = true;
  } else if (!def.ignores?.includes('order')) breakOff(world, 'order');
  return keys;
}

/** Told to turn round: two in three of those who came to fight or run do it now. */
const balks = (w: World): boolean =>
  !w.incident.real && w.driver.intent !== 'comply' && !w.driver.fledOnce && pickAt(w, 3) > 0;

/** One of the other suspects does it (`do` with a `who`). It is his part, so the scene goes on whatever it is. */
function extraActs(world: World, who: string, what: Extract<SceneStep, { do: unknown }>['do']): number {
  const n = Number(who.slice(5));
  if (!world.extras[n - 1]) return 0;
  const secs = asSuspect(world, n, () => act(world, what));
  const s = world.scene!;
  s.seen = world.events.length;
  return secs;
}

/** Off his feet and through the air a little: something went off in his arms. */
function blown(world: World): void {
  const d = world.driver;
  if (d.state === 'in_car') return;
  const back = d.yaw + Math.PI;
  startRagdoll(world, 'fall', {
    particle: P.neck,
    dir: { x: Math.sin(back), y: 0.55, z: Math.cos(back) },
    speed: 4.2,
  });
  setState(world, 'prone');
  d.beatDone = true;
  if (d.intent !== 'comply') d.intent = 'comply';
  world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll: true });
}

/** His feet go out from under him at a run: up in front of him, and he comes down flat on his back. */
export function slip(world: World): void {
  const d = world.driver;
  if (d.state === 'in_car') return;
  const on = { x: Math.sin(d.yaw), y: 0, z: Math.cos(d.yaw) };
  startRagdoll(world, 'fall', { particle: P.pelvis, dir: { x: -on.x, y: 1.6, z: -on.z }, speed: 2.2 });
  if (d.ragdoll) {
    for (const [p, v] of [
      [P.footL, 7],
      [P.footR, 8.2],
      [P.kneeL, 3.4],
      [P.kneeR, 4],
    ] as const)
      applyImpulse(d.ragdoll, p, { ...on, y: 1.5 }, v);
    for (const p of [P.handL, P.handR]) applyImpulse(d.ragdoll, p, { x: 0, y: 1, z: 0 }, 3);
  }
  setState(world, 'prone');
  d.beatDone = true;
  if (d.intent !== 'comply') d.intent = 'comply';
  world.events.push({ t: world.t, type: 'fall', pos: { ...d.pos }, ragdoll: true });
}

/** The main suspect has gone off on his own: the scene is over. One of the others doing it doesn't end it. */
function partDone(world: World): void {
  if (!world.si) finish(world, 'over');
}

/** The main suspect does something (`do`), or whoever's turn it is. Returns how long it takes. */
function act(world: World, what: Extract<SceneStep, { do: unknown }>['do']): number {
  const d = world.driver;
  if (what === 'exit') {
    if (d.state !== 'in_car') return 0;
    startExit(world);
    return 2;
  }
  if (what === 'pull') {
    if (!pullOut(world)) return 0;
    noteForce(world, 'takedown');
    return PULL_S;
  }
  if (what === 'gone') {
    // Gone, while nobody was filming.
    d.escaped = true;
    d.pos = { x: d.pos.x, y: 0, z: world.level.bounds.maxZ - 1 };
    d.prevPos = { ...d.pos };
    setState(world, 'flee');
    return 0;
  }
  if (what === 'load') {
    if (d.state !== 'cuffed' || !pointAt(world, 'unitSeat')) return 0;
    d.loaded = true;
    return 1.2;
  }
  if (d.hp <= 0) return 0;
  if (what === 'aid') {
    if (!d.aided) giveAid(world);
    return 0;
  }
  if (d.state === 'cuffed' || d.state === 'down') return 0;
  if (what === 'wake') {
    if (!d.slump) return 0;
    comeTo(world);
    return 0.6;
  }
  if (what === 'blown') {
    blown(world);
    return 1.2;
  }
  if (what === 'slip') {
    slip(world);
    return 1.2;
  }
  if (what === 'shootout') {
    // The script says he fights, whatever he had come to do.
    if (!d.extra?.unarmed) d.intent = 'fight';
    breakOut(world);
    partDone(world);
    return BETWEEN;
  }
  if (what === 'getUp') {
    // Back on his feet from wherever a taser or a fall left him; he says nothing of his own about it.
    if (!['tased', 'struggling', 'prone'].includes(d.state)) return 0;
    standUp(world);
    return 1.4;
  }
  if (what === 'disarm') {
    // He has put his gun down and stepped away: there is nothing left to reach for, and he meant it.
    d.beatDone = true;
    d.waistGun = false;
    d.drawAt = 0;
    if (d.intent === 'fight') d.intent = 'comply';
    return 0;
  }
  if (what === 'giveUp' && d.state === 'in_car') {
    startExit(world);
    d.givesUp = true;
    d.beatDone = true;
    d.compliance = 100;
    return 2;
  }
  // Both are done standing up: in the car, get him out first.
  if (
    (what === 'handsUp' || what === 'giveUp' || what === 'kneel' || what === 'layDown') &&
    d.state === 'in_car'
  )
    return 0;
  if (what === 'handsUp') {
    dropPhone(world);
    setState(world, 'hands_up');
    d.compliance = Math.max(d.compliance, 60);
    return 0.4;
  }
  if (what === 'giveUp') {
    // "Turn around. Hands behind you." He does, and stands there for the cuffs.
    if (d.ragdoll || !['standing', 'hands_up', 'holding', 'reaching'].includes(d.state)) return 0;
    dropPhone(world);
    dropGun(world);
    endDoing(world, d, false);
    setState(world, 'hands_up');
    turnForCuffs(d);
    d.beatDone = true;
    d.compliance = 100;
    return 0.8;
  }
  if (what === 'kneel' && balks(world)) {
    // He was never going to go quietly, and this is the moment it shows.
    const armed = !!world.incident.reachItem && d.intent === 'fight' && !d.beatDone;
    if (armed || d.intent === 'flee') return act(world, armed ? 'reach' : 'run');
    d.compliance = Math.min(d.compliance, 10);
    partDone(world);
    return BETWEEN;
  }
  if (what === 'kneel') {
    dropPhone(world);
    setState(world, 'kneeling');
    d.stayKneel = true;
    // He has agreed to it: no second thoughts while the cuffs go on.
    d.compliance = 100;
    world.events.push({ t: world.t, type: 'kneel' });
    return 0.8;
  }
  if (what === 'attack') {
    // On the officer with bare hands: the ordinary fight takes it from here.
    if (d.ragdoll) return 0;
    setState(world, 'standing');
    endDoing(world, d, false);
    d.intent = 'fight';
    d.compliance = 0;
    d.mood.anger = 100;
    partDone(world);
    return BETWEEN;
  }
  if (what === 'layDown') {
    if (d.ragdoll) return 0;
    setState(world, 'prone');
    d.compliance = 100;
    d.handsBehind = true;
    return 1;
  }
  if (what === 'run') {
    dropPhone(world);
    d.fledOnce = true;
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
  } else {
    d.beatDone = true;
    setState(world, 'reaching');
    world.events.push({ t: world.t, type: 'reach' });
  }
  partDone(world);
  return BETWEEN;
}

/** The clock at the start of a call that shows `clock` after `t` seconds. */
function clockAtStart(clock: string, t: number): string {
  const [h, m, s] = clock.split(':').map(Number) as [number, number, number];
  const at = (h * 3600 + m * 60 + s - Math.round(t) + 86400) % 86400;
  return [at / 3600, (at / 60) % 60, at % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':');
}

/** Puts people somewhere else while nobody can see it (`place`). */
function placePeople(world: World, where: Record<string, string>, look?: string, clock?: string): void {
  for (const [who, name] of Object.entries(where)) {
    const to = placeOf(world, name);
    if (!to) continue;
    const at = { x: to.x, y: heightAt(world.level, to.x, to.z), z: to.z };
    if (who === 'officer') {
      const l = look ? placeOf(world, look) : undefined;
      const yaw = l ? Math.atan2(at.x - l.x, at.z - l.z) : world.officer.yaw;
      players(world).forEach((o, i) => {
        // Side by side, not inside each other.
        o.pos = { x: at.x + Math.cos(yaw) * i * 0.9, y: at.y, z: at.z - Math.sin(yaw) * i * 0.9 };
        o.yaw = yaw;
        o.pitch = 0;
      });
      if (clock) world.scene!.clock = clockAtStart(clock, world.t);
      world.events.push({ t: world.t, type: 'scene', cue: 'place', yaw, ...(clock ? { clock } : {}) });
      continue;
    }
    const p = personOf(world, who);
    if (!p || p.hp <= 0) continue;
    if (p === world.driver && !['cuffed', 'down'].includes(p.state)) {
      // Tased and still on the ground when the camera went dark: he has been helped up since.
      world.driver.ragdoll = null;
      world.driver.ragdolled = false;
      setState(world, 'standing');
    }
    endDoing(world, p, false);
    p.pos = at;
    if ('prevPos' in p) p.prevPos = { ...at };
    p.path = [];
    p.pose = POSES.idle.slice();
    p.blend = POSES.idle.slice();
  }
}

/** Runs one step. Returns how long until the next one may happen. */
function run(world: World, st: SceneStep): number {
  const s = world.scene!;
  if ('say' in st) {
    const over = st.over !== undefined || !!s.lap;
    delete s.lap;
    if (st.who !== 'officer') delete s.turn;
    return speak(world, st.who, st.say, over, st.beats, st);
  }
  if ('wait' in st) return st.wait;
  if ('do' in st) return st.who ? extraActs(world, st.who, st.do) : act(world, st.do);
  if ('until' in st) return 0;
  if ('splat' in st) {
    const at = placeOf(world, st.at) ?? personOf(world, st.at)?.pos;
    if (at) splat(world, st.splat, at, st.range);
    return 0;
  }
  if ('pose' in st) {
    if (st.pose === 'none') delete s.pose;
    else s.pose = st.pose;
  } else if ('cam' in st) {
    if (st.cam === 'on') lightsOn(world);
    else if (!s.dark) {
      s.dark = true;
      if (st.later) s.later = st.later;
      world.events.push({
        t: world.t,
        type: 'scene',
        cue: 'camOff',
        ...(st.later ? { later: st.later } : {}),
      });
    }
  } else if ('place' in st) placePeople(world, st.place, st.look, st.clock);
  else if ('prop' in st)
    world.events.push({ t: world.t, type: 'scene', cue: 'prop', id: st.prop, at: st.to });
  else if ('sound' in st) world.events.push({ t: world.t, type: 'scene', cue: 'sound', id: st.sound });
  else if ('act' in st) runAct(world, st.act);
  else if ('drive' in st) driveOff(world, st.drive, st.by, s.by);
  else if ('pass' in st) sendPassing(world);
  else if ('window' in st) {
    const car = stopCar(world);
    if (car) car.windowTo = st.window;
  } else if ('siren' in st) {
    const car = world.cars.find((c) => c.id === 'unit');
    if (car && car.siren !== st.siren) {
      car.siren = st.siren;
      if (st.siren) car.lights = true;
      world.events.push({ t: world.t, type: 'carLights', lights: car.lights, siren: car.siren });
    }
  } else {
    if (st.in) (world.mission.due ??= []).push({ flag: st.flag, at: world.t + st.in });
    else raiseFlag(world, st.flag);
  }
  return 0;
}

/** What has happened since the last look that the scene has no answer to. */
function offScript(world: World): SceneCause | undefined {
  const s = world.scene!;
  let cause: SceneCause | undefined;
  const ignores = sceneNow(world)?.ignores ?? [];
  for (; s.seen < world.events.length; s.seen++) {
    const c = CAUSES[world.events[s.seen]!.type];
    if (!c) continue;
    if (ROUGH.includes(c)) s.rough = true;
    // Shots that miss can be played through; one that puts them out of their seat can't.
    const e = world.events[s.seen]!;
    const felled = e.type === 'shot' && e.hit?.kind === 'driver' && world.driver.state !== 'in_car';
    if (felled || !ignores.includes(c)) cause ??= c;
  }
  if (cause) s.free = true;
  const drawn = armedPlayer(world);
  if (!drawn) s.drawn = false;
  else if (!s.drawn && !cause && s.on >= 0 && !ignores.includes('gun')) cause = 'gun';
  return cause;
}

const distanceTo = (world: World, pos: Vec3): number =>
  Math.min(99, ...players(world).map((o) => dist2d(o.pos, pos)));

/**
 * A call with several people to hear (`crew.until`): an officer who walks off in the middle of one talk and
 * up to somebody else who has something to say is not made to go back first (Dec 26: it blocked the
 * bartender's question for the whole crew). What had been told by then stays told; otherwise it can be
 * asked again from the top.
 */
const LEFT = 3;
function leftFor(world: World): boolean {
  const s = world.scene!;
  if (!world.incident.crew?.until || s.away.since < 0 || world.t - s.away.since < LEFT) return false;
  const all = world.incident.scenes!;
  const next = all.some(
    (d, k) => k !== s.on && k !== s.other?.on && !s.done.some((x) => x.i === k) && ready(world, d),
  );
  if (!next) return false;
  const on = s.on;
  const told = all[on]!.nodes.some((n) =>
    n.steps.some((x) => 'flag' in x && world.mission.flags.includes(x.flag)),
  );
  finish(world, 'over');
  if (!told) s.done = s.done.filter((x) => x.i !== on);
  return true;
}

/** Whether the officer has wandered off; if so the scene waits, and he is called after. */
function walkedOff(world: World, def: SceneScript): boolean {
  const s = world.scene!;
  const who = def.with ?? 'driver';
  const p = person(world, who);
  if (s.dark || !p || (who === 'driver' && world.driver.escaped)) return false;
  // It is they who have left, in the car.
  if (who === 'driver' && stopCarMoving(world)) return false;
  // One that started further off than that isn't walked off from until he goes further still.
  const limit = def.away?.dist ?? Math.max(AWAY, (def.within ?? WITHIN) + 3);
  if (distanceTo(world, p.pos) <= limit) {
    if (s.away.since >= 0) {
      s.away.since = -1;
      // A choice that was open is still open, and its silence starts again.
      if (s.forkAt >= 0) s.forkAt = world.t;
      // Whoever the officer was talking to over there finishes first.
      s.at = Math.max(s.at, (world.floor.now.talk?.until ?? 0) + GAP, world.t + GAP);
    }
    return false;
  }
  const lines = def.away?.lines ?? [];
  if (s.away.since < 0) {
    s.away.since = world.t;
    s.away.next = world.t + AWAY_FIRST;
  } else if (world.t >= s.away.next && s.away.said < lines.length) {
    speak(world, who, lines[s.away.said++]!);
    s.away.next = world.t + AWAY_EVERY;
  }
  return true;
}

/** Whether the officer has come too close for him to go on (`close`): he says so, and goes quiet. */
function crowded(world: World, def: SceneScript): boolean {
  if (!def.close) return false;
  const s = world.scene!;
  const c = (s.close ??= { since: -1, hush: 0, said: 0 });
  const who = def.with ?? 'driver';
  if (distanceTo(world, person(world, who)!.pos) >= def.close.dist) {
    c.since = -1;
    c.hush = Math.min(c.hush, world.t + ROOM);
  } else if (c.since < 0 && (world.floor.now.talk?.until ?? 0) <= world.t) {
    c.since = world.t;
    const line = def.close.lines[c.said];
    if (line) {
      c.said++;
      c.hush = world.t + speak(world, who, line) + HUSH;
    }
  } else if (
    c.since >= 0 &&
    who === 'driver' &&
    world.driver.intent === 'flee' &&
    world.t - c.since > CROWDED_RUN
  ) {
    s.at = world.t + act(world, 'run');
    return true;
  }
  if (world.t >= c.hush) return false;
  // Nobody is waiting for an answer meanwhile.
  if (s.forkAt >= 0) s.forkAt = world.t;
  return true;
}

/** Things that say a scene is meant for after the calm part of a call. */
const LATE = ['cuffed', 'down', 'prone', 'kneeling', 'handsUp', 'armed', 'gunOut', 'fight'];

/** Whether a scene's moment has come. */
function ready(world: World, def: SceneScript): boolean {
  const s = world.scene!;
  const p = person(world, def.with ?? 'driver');
  // Somebody slumped at the wheel is who some scenes are about.
  if (!p || (!def.anyway && (p.hp <= 0 || (p.busy && !world.driver.slump)))) return false;
  const asks = listOf(def.if);
  // An ordinary conversation doesn't start over a drawn gun, or once somebody has been hurt.
  const plain = !def.when && !asks.some((x) => LATE.includes(x));
  if (plain && s.rough) return false;
  if (armedPlayer(world) && plain && !def.ignores?.includes('gun')) {
    const near = !!world.incident.real && !!def.first && distanceTo(world, p.pos) <= (def.within ?? WITHIN);
    if (!near) delete s.gunSince;
    else s.gunSince ??= world.t;
    if (s.gunSince === undefined || world.t - s.gunSince < GUN_WAIT) return false;
  }
  return (
    (def.anyway || distanceTo(world, p.pos) <= (def.within ?? WITHIN)) &&
    sceneIf(world, def.if) &&
    (!def.when || checkCondition(world, def.when))
  );
}

/** Starts the first scene in the list whose moment has come, at the next gap in the talk. */
function begin(world: World): void {
  const s = world.scene!;
  if (world.t < s.at || s.after) return;
  // The call is over and the officer's hand is on the camera's button: too late to start anything.
  const m = world.mission;
  if (m.ended && world.t >= m.endAt - (hasCamOff(m.endReason) ? CAM_OFF_SECONDS : 0)) return;
  const i = world.incident.scenes!.findIndex((d, k) => !s.done.some((x) => x.i === k) && ready(world, d));
  if (i < 0) {
    s.due = -1;
    return;
  }
  if (s.due < 0) s.due = world.t;
  const f = world.floor;
  const now = (lane: 'talk' | 'radio') => (f.now[lane]?.until ?? 0) > world.t;
  if (now('radio')) return;
  if (world.t - s.due < START_WAIT && (now('talk') || f.waiting.some((w) => w.lane === 'talk'))) return;
  const def = world.incident.scenes![i]!;
  // Whatever anyone at the call was about to say is let go. News on the radio keeps its place.
  f.dropped += f.waiting.filter((w) => w.lane === 'talk').length;
  f.waiting = f.waiting.filter((w) => w.lane !== 'talk');
  f.held = {};
  if (f.exchange) f.exchange = { step: 'done', reply: '', until: world.t };
  const p = person(world, def.with ?? 'driver')!;
  s.on = i;
  s.by = Math.max(0, nearestPlayer(world, p.pos));
  s.drawn = armedPlayer(world) && s.gunSince === undefined;
  s.seen = world.events.length;
  s.due = -1;
  delete s.close;
  s.at = Math.max(world.t, f.now.talk?.until ?? 0) + GAP;
  go(world, def.start);
}

/** What he was about to do waits until the talking is done. */
function putOff(world: World): void {
  for (const d of [world.driver, ...world.extras]) {
    d.exitAt += DT;
    if (d.beatAt > 0) d.beatAt += DT;
    if (d.drawAt) d.drawAt += DT;
    if (d.surrenderAt) d.surrenderAt += DT;
    if (d.state === 'armed') d.fireCd += DT;
  }
}

/** How long (seconds) a choice stands open before he says something about it, and how often in one call. */
const WAIT_WORD = 10;
const WAIT_WORDS = 2;
/** The player is taking his time over a choice: the man he is talking to notices (Eric, Dec 25). */
function fillWait(world: World, who: string): void {
  const s = world.scene!;
  const d = world.driver;
  const f = world.floor;
  if (who !== 'driver' || world.incident.real || GENTLE.includes(world.incident.id)) return;
  if (world.t - s.forkAt < WAIT_WORD || (f.now.talk?.until ?? 0) > world.t) return;
  const at = `${s.on}:${s.node}`;
  if (s.waited?.includes(at) || (s.waited?.length ?? 0) >= WAIT_WORDS) return;
  // Only the one who spoke last, face to face: not through a door, asleep, or while somebody else has the floor.
  if (f.heard?.who !== 'driver' || !CAN_TALK.includes(d.state) || d.slump || d.hide?.phase === 'down') return;
  if (distanceTo(world, d.pos) > SILENCE_RANGE) return;
  const lines = (d.state === 'cuffed' ? COMMON.cuffed : COMMON.waiting)[d.temper.kind];
  s.waited = [...(s.waited ?? []), at];
  speak(world, who, lines[pickAt(world, lines.length)]!);
}

/** Moves on from a part whose steps are done. Returns false while it waits for the player. */
function leave(world: World, n: SceneNode): boolean {
  const s = world.scene!;
  if (n.fork) {
    if (s.forkAt < 0) s.forkAt = world.t;
    // Somebody at the other talk was about to go on.
    if (s.other?.mid) {
      takeUp(world, true);
      return true;
    }
    if (askHeard(world)) return false;
    if (n.fork.duel && canDuel(world)) {
      openDuel(world);
      const how = settleDuel(world);
      if (!how) return false;
      if (s.loser !== undefined) s.by = s.loser;
      go(world, how === 'tie' ? n.fork.duel.tie : n.fork.choices[0]!.next);
      s.at = world.t + DUEL.show;
      return true;
    }
    // Somebody has hold of him already: nothing else happens until the others are there.
    const lift = s.heave && n.fork.choices.find((c) => c.together && c.next === s.heave!.next);
    if (!lift) delete s.heave;
    else {
      const how = heaveNow(world, heaveSpot(world, lift));
      const owed = s.heave?.owed;
      if (owed && remark(world, heldWho(world, lift), owed)) delete s.heave!.owed;
      if (how === 'wait') return false;
      if (how === 'go') {
        delete s.heave;
        s.heaved = world.t;
        go(world, lift.next);
        return true;
      }
    }
    const quiet = n.fork.silence;
    const to = sceneNow(world)!.with ?? 'driver';
    if (!world.incident.real) whileWaiting(world, to, s.forkAt, canGesture(world, to));
    if (!quiet) fillWait(world, to);
    if (!quiet || world.t - s.forkAt < quiet.after) return false;
    go(world, quiet.next);
  } else if (n.next) go(world, n.next);
  else if (n.branch) go(world, n.branch.find((b) => sceneIf(world, b.if))!.next);
  else if (n.random) go(world, n.random[pickAt(world, n.random.length)]!);
  else {
    finish(world, 'over', n.end !== undefined);
    if (n.end !== undefined) endMission(world, n.end, n.reason ?? 'scene');
    return false;
  }
  return true;
}

/**
 * The line that follows with nothing that takes time before it: a face pulled or a flag raised on the way
 * does not stop somebody cutting in, and nor does the script going straight on to its next part.
 */
function lineNext(
  world: World,
  n: SceneNode,
  from: number,
): Extract<SceneStep, { say: unknown }> | undefined {
  for (let hops = 0; hops < 3; hops++) {
    for (const st of n.steps.slice(from)) {
      if (!sceneIf(world, st.if)) continue;
      if ('say' in st) return st;
      if (!('act' in st || 'flag' in st || 'pose' in st)) return undefined;
    }
    const on = n.fork ? undefined : n.next;
    const then = on && sceneNow(world)?.nodes.find((x) => x.id === on);
    if (!then) return undefined;
    n = then;
    from = 0;
  }
  return undefined;
}

/** Whoever speaks next hears it first: their face goes just ahead of their words. */
function leadFace(world: World): void {
  const s = world.scene!;
  const at = `${s.on}:${s.node}:${s.step}`;
  if (s.led === at) return;
  const st = lineNext(world, nodeNow(world), s.step);
  if (!st || st.beats) return;
  const soon = s.at - world.t + Math.max(0, st.gap === undefined ? 0 : st.gap - GAP);
  if (soon > FACE_FIRST) return;
  const face = (readActing(st.acting ?? '') ?? []).find(
    (b) => b.face && !b.on && (b.who ?? st.who) === st.who,
  );
  // A line picked out of several isn't known yet: only the face the script gives it.
  const raw = typeof st.say === 'string' ? fillLine(world, st.say) : face ? '' : undefined;
  const e = lineFor(st.who, raw ?? '', s.by);
  if (raw === undefined || e.type !== 'speak' || e.who === 'officer' || !person(world, st.who)) s.led = at;
  else if (
    faceFirst(world, e, soon + (raw ? roughSeconds(world, { ...e, t: world.t }) : 2), face?.face ?? undefined)
  )
    s.led = at;
}

export function updateScene(world: World): void {
  const s = world.scene;
  if (!s || world.mission.endReason === 'scene') return;
  keepSomeone(world);
  doBeats(world);
  if (sceneHeld(world)) putOff(world);
  const cause = offScript(world);
  sayAfter(world);
  if (s.on < 0 && s.other) {
    if (world.t >= s.at && !s.after && (world.floor.now.talk?.until ?? 0) <= world.t) takeUp(world, false);
  } else if (s.on < 0) begin(world);
  else if (cause) breakOff(world, cause);
  const def = sceneNow(world);
  if (!def) return;
  // A call that is over waits a little for people to finish what they are saying.
  const m = world.mission;
  if (m.ended && hasCamOff(m.endReason) && s.forkAt < 0 && !paused(world)) {
    const over = world.events.find((e) => e.type === 'end')?.t ?? world.t;
    if (world.t - over < OVERRUN) m.endAt = Math.max(m.endAt, world.t + CAM_OFF_SECONDS + 0.5);
  }
  if (!def.anyway && (person(world, def.with ?? 'driver')?.hp ?? 0) <= 0 && !world.driver.escaped) {
    finish(world, 'broken');
    return;
  }
  // Left standing by one officer, while the other is still with somebody: that talk goes on.
  if (s.other && !attended(world, s.on) && attended(world, s.other.on)) {
    takeUp(world, true);
    return;
  }
  if (s.held) {
    if (world.t < (s.remark ?? 0)) return;
    const { i, by, node } = s.held;
    delete s.held;
    if (s.heaved !== undefined) s.heaved = world.t;
    if (s.node === node && s.forkAt >= 0) choose(world, nodeNow(world).fork!.choices[i]!, by, true);
    return;
  }
  if (startBeside(world)) return;
  if (s.other?.pick && world.t >= s.at && betweenParts(world) && !s.huh && !s.refuse) {
    takePick(world);
    return;
  }
  if (walkedOff(world, def) && leftFor(world)) return;
  if (paused(world) || crowded(world, def)) return;
  const d = world.driver;
  if (
    fedUp(world) &&
    d.intent === 'flee' &&
    d.state === 'standing' &&
    !d.fledOnce &&
    !d.slump &&
    (def.with ?? 'driver') === 'driver'
  ) {
    // The officer just stands there: he takes his chance.
    s.at = world.t + act(world, 'run');
    return;
  }
  if (s.jump !== undefined && (world.floor.now.talk?.until ?? 0) <= world.t) {
    go(world, s.jump);
    delete s.jump;
    s.at = world.t + GAP;
  }
  if (s.jump !== undefined) return;
  if (s.huh) {
    if (world.t < s.at) return;
    const { who, text } = s.huh;
    if (text) {
      s.at = s.forkAt = world.t + speak(world, who, text);
      s.huh = { who };
      return;
    }
    delete s.huh;
  }
  if (s.heard?.reply) {
    if (world.t < s.at) return;
    s.at = s.forkAt = world.t + speak(world, 'driver', s.heard.reply) + GAP;
    s.heard = {};
    return;
  }
  if (s.refuse) {
    if ((world.floor.now.talk?.until ?? 0) > world.t) return;
    delete s.refuse;
    s.at = world.t + speak(world, def.with ?? 'driver', freshLine(world, 'refuse')) + GAP;
    if (s.forkAt >= 0 && (s.butIn ?? 0) <= BUT_IN) s.forkAt = s.at;
  }
  if (world.t < s.at) leadFace(world);
  // Parts can be empty, so it is the number of them that is limited, not the time.
  for (let hops = 0; s.on >= 0 && world.t >= s.at && hops < 60; hops++) {
    const n = nodeNow(world);
    const st = n.steps[s.step];
    if (!st) {
      if (!leave(world, n)) return;
      continue;
    }
    if (!sceneIf(world, st.if)) {
      s.step++;
      continue;
    }
    if ('until' in st && !sceneIf(world, st.until) && world.t - s.at < (st.max ?? Infinity)) return;
    // A line's own gap counts from the end of the last one (which already left the usual one).
    if ('say' in st && st.gap !== undefined && world.t < s.at + st.gap - GAP) return;
    const wait = run(world, st) + ('say' in st ? GAP : 0);
    s.step++;
    const next = 'say' in st ? lineNext(world, n, s.step) : undefined;
    // Cut off: the next line starts on the last word of this one.
    s.at = world.t + wait - (next?.gap !== undefined && next.gap < GAP ? GAP - next.gap : 0);
    // Talked over: the next line starts while this one is still being said.
    if (next?.over !== undefined) s.at = Math.max(world.t + 0.2, world.t + wait - GAP - next.over);
    if ('say' in st && typeof st.say === 'string')
      paced(world, { who: st.who, text: st.say }, wait - GAP, next);
  }
}

const POSE_ADJUST: Record<string, Partial<Record<PoseKey, number>>> = {
  // A tap on his own chest, where a bodycam would be.
  chest: { shRx: -0.75, shRz: 0.35, elR: -2.0, headX: 0.1 },
  phone: { shRx: -0.6, shRz: -0.35, elR: -2.35, headX: 0.08 },
  // Across to the passenger seat.
  reachOver: { shRx: -1.05, shRz: -0.55, elR: -0.3, spineY: -0.3 },
  eat: { shRx: -1.05, elR: -1.75, headX: 0.12 },
};

/** The driver's body with the scene's gesture on top. */
export function scenePose(w: World, target: readonly number[]): readonly number[] {
  const adj = w.scene?.pose && !w.si ? POSE_ADJUST[w.scene.pose] : undefined;
  if (!adj || w.driver.ragdoll) return target;
  return POSE_KEYS.map((k, i) => adj[k] ?? target[i]!);
}

/** Whether the bodycam is off at time `t` of a recording. */
export function darkAt(events: World['events'], t: number): boolean {
  let dark = false;
  for (const e of events) {
    if (e.t > t) break;
    if (e.type === 'scene' && e.cue === 'camOff') dark = true;
    else if (e.type === 'scene' && e.cue === 'camOn') dark = false;
  }
  return dark;
}

/** Where a recording that is dark at `t` picks up again, if the dark is a jump ahead. */
export function laterAt(events: World['events'], t: number): string | undefined {
  let later: string | undefined;
  for (const e of events) {
    if (e.t > t) break;
    if (e.type === 'scene' && e.cue === 'camOff') later = e.later;
  }
  return later;
}

/** When a flag was raised (-1: it hasn't been), from the event list, so a recording can ask too. */
export const flagAt = (events: World['events'], name: string): number =>
  events.find((e) => e.type === 'flag' && e.name === name)?.t ?? -1;

/** The loose things a call's scenes move about, by name. */
export const sceneProps = (incident: World['incident']) =>
  Object.assign({}, ...(incident.scenes ?? []).map((s) => s.props ?? {})) as NonNullable<
    SceneScript['props']
  >;

/** Where a scene's prop is at time `t` of a call (null: this call has no such prop). */
export function propAt(incident: World['incident'], events: World['events'], id: string, t: number) {
  let at = sceneProps(incident)[id]?.at ?? null;
  for (const e of events) {
    if (e.t > t) break;
    if (e.type === 'scene' && e.cue === 'prop' && e.id === id && e.at) at = e.at;
  }
  return at;
}
