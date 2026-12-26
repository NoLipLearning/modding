import {
  dist2d,
  SEAT_TELL_CUE,
  RADIO_IDS,
  STOP_RADIO_IDS,
  STOP_TALK_IDS,
  TALK_IDS,
  type CommandId,
  type OrderId,
  type RadioId,
  type RestrainId,
  type TalkId,
} from '@ci/shared';
import { pointAt } from './points';
import { sceneChoice, sceneChoices, sceneHolds, sceneOffers, scenePlaying } from './scene';
import { canSearch, COMMANDS } from './commands';
import { canCallDog } from './k9Find';
import { FLEET_IDS, fleetCalls } from './fleet';
import { canCuff } from './interactions';
import {
  canEndStop,
  licenseRan,
  recordOf,
  WANTED,
  canRunByLaptop,
  canRunByRadio,
  canSobriety,
  hasLicense,
  isStop,
} from './stop';
import type { Civilian, Driver, DriverState, World } from './types';
import { commandTarget } from './civilians/target';
import { asSuspect, targetSuspect } from './suspects';
import { COMMON, questionById, questionsFor, storyText } from './dialogue/story';
import { callOuts, canAskWitness, canChat, TALKABLE, TELL_CUE, type ChatKind } from './dialogue/talk';
import { seatTellKind } from './driver/personality';
import { lying, pickPatient } from './emsPatient';
import { backAnswers } from './dialogue/unasked';
import { checkinLines, prompt } from './dialogue/checkin';
import { stopNext } from './dialogue/onekey';

/** What a civilian you're facing looks like they're doing. */
function civCues(c: Civilian): string[] {
  const out = [c.name.toUpperCase()];
  if (c.phoneOut) out.push('filming');
  if (c.state === 'argue') out.push('arguing');
  if (c.state === 'handsUp') out.push('hands up');
  if (c.state === 'cower' || c.state === 'kneel') out.push('down low');
  if (c.state === 'walk') out.push(c.goal === 'flee' ? 'running' : 'moving');
  if (c.scared && c.state !== 'walk') out.push('scared');
  return out;
}

/** Top-level orders that make sense for each driver state, most useful first. */
const ORDERS: Record<DriverState, OrderId[]> = {
  in_car: ['out', 'hands', 'engine', 'wheel'],
  exiting: ['hands', 'stop'],
  standing: ['hands', 'ground', 'knees', 'stop', 'turn'],
  reaching: ['hands', 'stop'],
  holding: ['hands', 'ground', 'knees', 'stop'],
  armed: ['drop', 'hands', 'ground'],
  hands_up: ['knees', 'ground', 'turn', 'walkback', 'behind'],
  kneeling: ['ground', 'behind', 'hands'],
  prone: ['behind', 'hands'],
  flee: ['stop', 'ground'],
  tased: ['behind'],
  struggling: ['ground', 'behind'],
  rising: ['ground', 'stop'],
  down: [],
  cuffed: [],
};
/** What every call offers; the traffic-stop endings and license checks are for calls that list them. */
export const TALK: readonly TalkId[] = TALK_IDS.filter(
  (id) => !(STOP_TALK_IDS as readonly string[]).includes(id),
);
export const RESTRAIN: RestrainId[] = ['search', 'cuff'];
export const RADIO: readonly RadioId[] = RADIO_IDS.filter(
  (id) =>
    id !== 'k9' &&
    !(FLEET_IDS as readonly string[]).includes(id) &&
    !(STOP_RADIO_IDS as readonly string[]).includes(id),
);

/** Old fixed questions that a call with a story asks its own way (see `storyLines`). */
const STORY_REPLACES: readonly TalkId[] = ['license', 'whose'];

/** Questions offered on the wheel for this call (the incident can narrow them). */
export const talkFor = (w: World): readonly TalkId[] => {
  const list = w.incident.talk ?? TALK;
  return w.incident.story ? list.filter((id) => !STORY_REPLACES.includes(id)) : list;
};

/**
 * A line on the quick list or the Talk page: a fixed command, or a story line (`ask:<question>`,
 * `ask:callout:<fact>`, `ask:accuse`) that goes out as `PlayerInput.ask`.
 */
export type LineId = CommandId | `ask:${string}`;
export const isAsk = (id: LineId): id is `ask:${string}` => id.startsWith('ask:');

/** Mic mode's talk that is not an order or a question. */
const CHAT_LABEL: Record<string, string> = {
  insult: 'Insult them',
  thanks: 'Thank them',
  sorry: 'Apologise',
  small: 'Small talk',
};

/**
 * Whether a mic-mode line can be said right now: an order that is enabled, a question still open
 * (or asked again), or a bit of chat with someone close enough to hear it.
 */
export function micLineEnabled(w: World, id: LineId): boolean {
  return asSuspect(w, targetSuspect(w), () => micLineEnabledNow(w, id));
}
function micLineEnabledNow(w: World, id: LineId): boolean {
  if (!isAsk(id)) return commandEnabled(w, id);
  const a = id.slice(4);
  if (a.startsWith('scene:')) return !!sceneChoice(w, a);
  if (sceneHolds(w)) return false;
  if (a === 'check:story') return checkinLines(w).includes('ask:check:open');
  if (a.startsWith('back:')) return canChat(w) && backAnswers(w).some((_, i) => a === 'back:' + i);
  if (a.startsWith('check:')) return checkinLines(w).includes(id);
  if (a.startsWith('chat:')) return canChat(w);
  if (a === 'accuse') return !!w.driver.story && canChat(w);
  if (!w.driver.story || !canChat(w)) return false;
  return !!questionById(w, a) && lineFits(w, a);
}

/** The short label for any quick-list line. */
function lineLabelNow(w: World, id: LineId): string {
  if (!isAsk(id)) return COMMANDS[id].label;
  const a = id.slice(4);
  if (a.startsWith('scene:')) return sceneChoice(w, a)?.label ?? '';
  if (a.startsWith('check:')) return prompt(w, a.slice(6), false);
  if (a === 'accuse') return COMMON.accuse.label;
  if (a === 'witness') return COMMON.witness.label;
  if (a.startsWith('chat:')) return CHAT_LABEL[a.slice(5)] ?? 'Say something';
  if (a.startsWith('back:')) return backAnswers(w)[Number(a.slice(5))]?.label ?? '';
  if (a.startsWith('callout:')) {
    const f = w.driver.story?.facts.find((x) => x.id === a.slice(8));
    return `Call out: ${f?.label ?? 'lie'}`;
  }
  return questionById(w, a)?.label ?? a;
}

/** A line that has been said and answered already (the wheel dims it). */
export function lineSaid(w: World, id: LineId): boolean {
  if (isAsk(id)) return w.driver.askedQ.includes(id.slice(4));
  return COMMANDS[id].group === 'talk' && w.proc.asked.includes(id);
}

/** What the officer would say for a line (the wheel's hint). */
function lineTextNow(w: World, id: LineId): string {
  if (!isAsk(id)) return COMMANDS[id].text;
  const a = id.slice(4);
  const story = w.driver.story;
  if (a.startsWith('scene:')) return sceneChoice(w, a)?.say ?? '';
  if (a.startsWith('check:')) return prompt(w, a.slice(6), true);
  if (a === 'accuse') return COMMON.accuse.text;
  if (a === 'witness') return COMMON.witness.text;
  if (a.startsWith('chat:')) return COMMON.chat.officer[a.slice(5) as ChatKind]?.[0] ?? '';
  if (a.startsWith('back:')) return backAnswers(w)[Number(a.slice(5))]?.say ?? '';
  if (a.startsWith('callout:')) {
    const f = story?.facts.find((x) => x.id === a.slice(8));
    const def = w.incident.story?.facts.find((x) => x.id === f?.id);
    return story && f ? storyText(story, def?.callout ?? "That's not what this says.", f) : '';
  }
  const q = questionById(w, a);
  return story && q ? storyText(story, q.text) : '';
}

/** Where a person has to be for a line to make sense: you do not ask a man in cuffs for his license. */
const ON_FEET: readonly DriverState[] = ['in_car', 'standing', 'hands_up', 'holding'];
const FITS: Record<string, (w: World) => boolean> = {
  // "Do you know why I stopped you?" opens a stop. Once he is on the ground it is a strange thing to ask.
  why: (w) => w.driver.state === 'in_car' || w.driver.state === 'standing',
  // He has to be able to hand it over.
  license: (w) => ON_FEET.includes(w.driver.state),
  // Explaining the stop or offering the easy way out is for someone still free to take it.
  explain: (w) => ON_FEET.includes(w.driver.state),
  // After the pat-down the officer knows.
  weapons: (w) => w.proc.searchedAt < 0,
  stash: (w) => w.proc.searchedAt < 0,
};

/** Whether a talk line or question fits what is going on right now. */
export const lineFits = (w: World, id: string): boolean => FITS[id]?.(w) ?? true;

/** Story questions not asked yet that can be asked now, in the call's order. */
function openQuestions(w: World): string[] {
  const d = w.driver;
  if (!d.story) return [];
  return questionsFor(w)
    .filter(
      (q) =>
        !d.askedQ.includes(q.id) && (q.needs ?? []).every((n) => d.askedQ.includes(n)) && lineFits(w, q.id),
    )
    .map((q) => q.id);
}

/** Story lines for the Talk page: every question still open, call-outs, and "are you lying?". */
function storyLinesNow(w: World): LineId[] {
  if (sceneHolds(w)) return [];
  const d = w.driver;
  const check = checkinLines(w);
  if (check.includes('ask:check:open')) check.push('ask:check:story');
  if (!d.story || !TALKABLE.includes(d.state)) return check;
  const out: LineId[] = callOuts(w).map((f) => `ask:callout:${f.id}` as const);
  out.push(...check);
  for (const id of openQuestions(w)) out.push(`ask:${id}`);
  if (d.story.facts.some((f) => f.said)) out.push('ask:accuse');
  return out;
}
/**
 * Radio calls offered on the wheel for this call, the K9 while he can still be asked for, and fleet
 * services. Between calls the ambulance and fleet services are all there is to ask for.
 */
export const radioFor = (w: World): readonly RadioId[] => {
  if (w.opts.patrol) return w.mission.ended || w.pursuit ? fleetCalls(w) : ['ems', ...fleetCalls(w)];
  const list = w.incident.radio ?? RADIO;
  return [...list, ...(canCallDog(w) ? (['k9'] as const) : []), ...fleetCalls(w)];
};

/** Orders shown on the top wheel right now (at most 5, leaving room for Talk / Restrain / Radio). */
function availableOrdersNow(w: World): OrderId[] {
  if (commandTarget(w).kind === 'civilian') return [...CIV_ORDERS];
  const d = w.driver;
  // Once his back is turned, "Turn around" makes way for "Walk back".
  const list = d.facingAway
    ? ORDERS[d.state].map((id) => (id === 'turn' ? 'walkback' : id))
    : ORDERS[d.state];
  return [...new Set(list)].slice(0, 5);
}

/** Orders for a bystander you're facing. */
const CIV_ORDERS: readonly OrderId[] = ['leave', 'comeHere', 'getBack', 'hands', 'ground'];

/** Name of the person an order would go to right now (the suspect is just "suspect"). */
function targetNameNow(w: World): string | null {
  const t = commandTarget(w);
  return t.kind === 'civilian' ? t.civ.name : (w.driver.extra?.label ?? null);
}

/** Whether a wheel slice would do anything now (greyed out if not). */
function commandEnabledNow(w: World, id: CommandId): boolean {
  // On the ground you can still key the radio for help, and nothing else.
  if (w.officer.down) return id === 'backup';
  if (!w.officer.alive) return false;
  if (id === 'ammo' || id === 'repair') return fleetCalls(w).includes(id);
  if (w.opts.patrol) return (radioFor(w) as string[]).includes(id);
  // A scene answers its own questions, and the radio waits for a gap in it.
  const { group } = COMMANDS[id];
  if (sceneHolds(w) && group === 'talk') return sceneOffers(w).some((c) => c.choice.cmd === id);
  if (scenePlaying(w) && sceneHolds(w) && group === 'radio' && !sceneChoices(w).length) return false;
  if (id === 'search') return canSearch(w);
  if (id === 'cuff') return canCuff(w);
  if (id === 'warn' || id === 'ticket') return canEndStop(w);
  if (id === 'sobriety') return canSobriety(w);
  if (id === 'k9') return canCallDog(w);
  if (id === 'runLicense') return canRunByRadio(w);
  if (id === 'laptop') return canRunByLaptop(w);
  if (COMMANDS[id].group === 'talk') return lineFits(w, id);
  return true;
}

/** True when the officer is at the window of a driver who stays seated. */
function atSeatedWindow(w: World): boolean {
  const door = pointAt(w, 'driverDoor');
  return !!w.incident.roles.driver.staysInCar && !!door && dist2d(w.officer.pos, door) < 2.6;
}

/**
 * Whether the person in front of the officer shows a reason to want their hands seen: something in
 * a hand, a tell, getting out uninvited, looking worked up or hostile, or a record that says wanted.
 * Only what the officer can see or knows, never the hidden intent.
 */
export function threatShown(w: World): boolean {
  const d = w.driver;
  if (d.gunOut || d.knifeOut || d.phoneOut || d.tell) return true;
  if (d.state === 'exiting' && w.proc.lastOrder !== 'out') return true;
  if (d.temper.kind === 'hostile' || d.mood.anger > 55 || d.mood.panic > 60) return true;
  // Off a traffic stop (a robbery, a shoplifter) the person is a suspect from the start.
  if (!isStop(w)) return true;
  return licenseRan(w) && WANTED.includes(recordOf(w));
}

/** The best single order for the moment: what a tap of Q gives. */
function smartDefaultNow(w: World): CommandId | null {
  const t = commandTarget(w);
  if (t.kind === 'civilian') return t.civ.state === 'walk' ? null : 'leave';
  const d = w.driver;
  const searched = w.proc.searchedAt >= 0;
  if (w.officer.down) return 'backup';
  if (!w.officer.alive) return null;
  switch (d.state) {
    case 'in_car':
      // At the window of a driver who stays seated, the first thing is to talk to them.
      if (atSeatedWindow(w)) return null;
      return 'out';
    case 'armed':
      return 'drop';
    case 'reaching':
    case 'holding':
      return 'hands';
    case 'exiting':
    case 'standing':
      // "Show me your hands" is for when something looks wrong. A calm driver who stepped out
      // because you asked gets talked to; the talk line (why, license...) comes first instead.
      return threatShown(w) ? 'hands' : null;
    case 'hands_up':
      // Hands behind him already: there is nothing left to order, only the cuffs.
      return d.handsBehind ? (canCuff(w) ? 'cuff' : null) : 'ground';
    case 'kneeling':
    case 'prone':
    case 'tased':
      if (canCuff(w)) return 'cuff';
      return d.state === 'kneeling' ? 'ground' : 'behind';
    case 'struggling':
      return canCuff(w) ? 'cuff' : 'ground';
    case 'rising':
      return 'ground';
    case 'flee':
      return 'stop';
    case 'cuffed':
      return searched ? null : 'search';
    case 'down':
      return d.wounded && !w.proc.emsCalled && !d.aided ? 'ems' : null;
  }
}

/** Seated tells that are about what his hands are doing (they replace "hands on the wheel"). */
const HAND_TELLS = ['grip', 'drift', 'film', 'eat'];

/** What his hands are doing at the window. Everyone starts with "hands on the wheel"; the tell says if not. */
const seatHandsCue = (d: Driver): string => {
  const k = seatTellKind(d);
  return k && HAND_TELLS.includes(k) ? SEAT_TELL_CUE[k] : 'hands on the wheel';
};

/** What the officer can see: shown in the hint bar. Never the hidden numbers. */
function visibleCuesNow(w: World): string[] {
  const t = commandTarget(w);
  if (t.kind === 'civilian') return civCues(t.civ);
  const d = w.driver;
  const m = d.mood;
  const out: string[] = [];
  if (d.state === 'in_car') out.push('in vehicle');
  if (d.gunOut) out.push('GUN');
  else if (d.knifeOut) out.push('KNIFE');
  else if (d.phoneOut) out.push('object in hand');
  else if (d.state === 'reaching') out.push('reaching');
  else if (d.state === 'hands_up') out.push(d.handsBehind ? 'hands behind back' : 'hands up');
  else if (d.handsBehind && (d.state === 'kneeling' || d.state === 'prone')) out.push('hands behind back');
  else if (d.state === 'in_car' && atSeatedWindow(w)) out.push(seatHandsCue(d));
  else if (d.state === 'standing' || d.state === 'exiting' || d.state === 'in_car')
    out.push('hands not visible');
  if (d.state === 'kneeling') out.push('kneeling');
  if (d.state === 'prone' || d.state === 'tased') out.push('on the ground');
  if (d.state === 'struggling') out.push('fighting to get up');
  if (d.state === 'rising') out.push(d.grab ? 'going for the weapon' : 'getting up');
  if (d.state === 'flee') out.push('running');
  if (d.state === 'cuffed') out.push('cuffed');
  if (d.state === 'down') out.push(d.hp > 0 ? 'injured' : 'not moving');
  // A seated tell that is not about his hands (a glance, a look at the time).
  const seat = seatTellKind(d);
  if (d.state === 'in_car' && seat && !HAND_TELLS.includes(seat)) out.push(SEAT_TELL_CUE[seat]);
  // A tell, for as long as it shows: the officer reads it, never the hidden truth.
  if (d.tell) out.push(TELL_CUE[d.tell.kind]);
  if (d.state !== 'down' && d.state !== 'cuffed' && d.state !== 'tased' && d.state !== 'struggling') {
    if (d.temper.kind === 'drunk') out.push('unsteady');
    else if (m.panic > 60) out.push('panicking');
    else if (m.anger > 55) out.push('agitated');
    else if (m.anger < 25 && m.panic < 25) out.push('calm');
  }
  return out;
}

/** Lines that just became worth saying because of what the person answered (gone after a few seconds). */
function followUpsNow(w: World): LineId[] {
  const d = w.driver;
  const story: LineId[] =
    d.story && w.t < d.followQUntil
      ? d.followQ.filter((id) => !d.askedQ.includes(id)).map((id) => `ask:${id}` as const)
      : [];
  return [...story, ...fixedFollowUps(w)];
}

function fixedFollowUps(w: World): CommandId[] {
  if (w.t >= w.proc.followUntil) return [];
  const talk = talkFor(w);
  const radio = radioFor(w);
  return w.proc.followUps.filter((id) => {
    const g = COMMANDS[id].group;
    if (g === 'talk') return talk.includes(id as TalkId);
    if (g === 'radio') return radio.includes(id as RadioId);
    return true;
  });
}

/** The question worth asking next: calm them first if they look worked up, else the first one not yet asked. */
function nextQuestion(w: World): LineId | null {
  const d = w.driver;
  if (!TALKABLE.includes(d.state)) return null;
  // Face down or on his knees and not yet cuffed: finish that first. Small talk can wait.
  if (d.state === 'prone' || d.state === 'kneeling') return null;
  if (d.story) {
    const worked = d.mood.anger > 55 || d.mood.panic > 60;
    if (worked && talkFor(w).includes('calm') && !w.proc.asked.includes('calm')) return 'calm';
    const q = openQuestions(w)[0];
    if (q) return `ask:${q}`;
  }
  const talk = talkFor(w);
  const worked = d.mood.anger > 55 || d.mood.panic > 60;
  if (worked && talk.includes('calm')) return 'calm';
  return (
    talk.find((id) => id !== 'calm' && id !== 'arrest' && !w.proc.asked.includes(id) && lineFits(w, id)) ??
    null
  );
}

/** Somebody is lying there hurt, this call has a medical radio, and it has not been used. */
function needsMedics(w: World): boolean {
  if (w.proc.emsCalled || w.ems || !(w.incident.radio ?? RADIO).includes('ems')) return false;
  const id = pickPatient(w);
  return id !== null && lying(w, id);
}

/**
 * The short list under the crosshair (at most 4): the best line first (what a tap of Q says),
 * then anything the last answer opened up, then what else fits the moment. Scrolling picks one.
 */
function quickLinesNow(w: World): LineId[] {
  const out: LineId[] = [];
  const add = (id: LineId | null) => {
    if (id && out.length < 4 && !out.includes(id) && (isAsk(id) || commandEnabled(w, id))) out.push(id);
  };
  if (!w.officer.alive || w.opts.patrol) return out;
  // Somebody is on the ground hurt and nobody is coming for them: that goes on top, under a witness's (Eric,
  // Dec 26: "need EMS option quicker").
  const medics = needsMedics(w) && commandEnabled(w, 'ems');
  // A scene script is in charge: its choices, and nothing while people are talking.
  if (sceneHolds(w)) {
    const offers = sceneOffers(w).map((c): LineId => `ask:${c.id}`);
    return medics ? [...offers, 'ems' as const].slice(0, 4) : offers;
  }
  const target = commandTarget(w);
  // A bystander who saw what happened: ask them first.
  if (target.kind === 'civilian' && canAskWitness(w, target.civ)) add('ask:witness');
  if (medics) add('ems');
  add(smartDefault(w));
  if (target.kind === 'civilian') {
    CIV_ORDERS.forEach(add);
    return out;
  }
  // They asked the officer something: the quick answers, while the question is open.
  backAnswers(w).forEach((_, i) => add(`ask:back:${i}`));
  const replying = w.floor.exchange || (w.floor.remark && w.t <= w.floor.remark.end + 18);
  if (replying) checkinLines(w).forEach(add);
  // A lie the evidence just caught out is the most interesting thing to say.
  if (TALKABLE.includes(w.driver.state)) callOuts(w).forEach((f) => add(`ask:callout:${f.id}`));
  // What the stop is waiting on, then what the last answer opened up.
  add(stopNext(w) as LineId | null);
  followUps(w).forEach(add);
  // They just gave something away: press them.
  if (w.driver.tell && w.driver.story?.facts.some((f) => f.said)) add('ask:accuse');
  if (canCuff(w)) add('cuff');
  if (canSearch(w)) add('search');
  // On a traffic stop: the laptop in the patrol car, then the quiet ways to end it.
  if (isStop(w)) add('laptop');
  add(nextQuestion(w));
  if (isStop(w) && hasLicense(w)) {
    if (w.driver.story?.facts.some((f) => f.id === 'drinking' && f.said)) add('sobriety');
    add('warn');
    add('ticket');
  }
  availableOrders(w).forEach(add);
  // Keep the established one-key default. Optional small talk is also on the full wheel.
  if (!replying) {
    for (const id of checkinLines(w)) {
      if (out.length === 4) out[3] = id;
      else add(id);
    }
  }
  return out;
}

/** availableOrders, for the suspect the officer is facing on a call with more than one. */
export function availableOrders(w: World): OrderId[] {
  return asSuspect(w, targetSuspect(w), () => availableOrdersNow(w));
}

/** targetName, for the suspect the officer is facing on a call with more than one. */
export function targetName(w: World): string | null {
  return asSuspect(w, targetSuspect(w), () => targetNameNow(w));
}

/** commandEnabled, for the suspect the officer is facing on a call with more than one. */
export function commandEnabled(w: World, id: CommandId): boolean {
  return asSuspect(w, targetSuspect(w), () => commandEnabledNow(w, id));
}

/** smartDefault, for the suspect the officer is facing on a call with more than one. */
export function smartDefault(w: World): CommandId | null {
  return asSuspect(w, targetSuspect(w), () => smartDefaultNow(w));
}

/** visibleCues, for the suspect the officer is facing on a call with more than one. */
export function visibleCues(w: World): string[] {
  return asSuspect(w, targetSuspect(w), () => visibleCuesNow(w));
}

/** storyLines, for the suspect the officer is facing on a call with more than one. */
export function storyLines(w: World): LineId[] {
  return asSuspect(w, targetSuspect(w), () => storyLinesNow(w));
}

/** followUps, for the suspect the officer is facing on a call with more than one. */
export function followUps(w: World): LineId[] {
  return asSuspect(w, targetSuspect(w), () => followUpsNow(w));
}

/** quickLines, for the suspect the officer is facing on a call with more than one. */
export function quickLines(w: World): LineId[] {
  return asSuspect(w, targetSuspect(w), () => quickLinesNow(w));
}

/** The short label for a quick-list or Talk-page line, about the suspect the officer is facing. */
export function lineLabel(w: World, id: LineId): string {
  return asSuspect(w, targetSuspect(w), () => lineLabelNow(w, id));
}

/** What the officer would say for a line, about the suspect the officer is facing. */
export function lineText(w: World, id: LineId): string {
  return asSuspect(w, targetSuspect(w), () => lineTextNow(w, id));
}
