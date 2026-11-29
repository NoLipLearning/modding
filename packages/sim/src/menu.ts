import {
  RADIO_IDS,
  TALK_IDS,
  type CommandId,
  type OrderId,
  type RadioId,
  type RestrainId,
  type TalkId,
} from '@ci/shared';
import { canSearch, COMMANDS } from './commands';
import { canCuff } from './interactions';
import type { Civilian, DriverState, World } from './types';
import { commandTarget } from './civilians/target';
import { asSuspect, targetSuspect } from './suspects';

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
  down: [],
  cuffed: [],
};
export const TALK: readonly TalkId[] = TALK_IDS;
export const RESTRAIN: RestrainId[] = ['search', 'cuff'];
export const RADIO: readonly RadioId[] = RADIO_IDS;

/** Questions offered on the wheel for this call (the incident can narrow them). */
export const talkFor = (w: World): readonly TalkId[] => w.incident.talk ?? TALK;
/** Radio calls offered on the wheel for this call. */
export const radioFor = (w: World): readonly RadioId[] => w.incident.radio ?? RADIO;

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
  if (!w.officer.alive) return false;
  if (id === 'search') return canSearch(w);
  if (id === 'cuff') return canCuff(w);
  return true;
}

/** The best single order for the moment: what a tap of Q gives. */
function smartDefaultNow(w: World): CommandId | null {
  const t = commandTarget(w);
  if (t.kind === 'civilian') return t.civ.state === 'walk' ? null : 'leave';
  const d = w.driver;
  const searched = w.proc.searchedAt >= 0;
  if (!w.officer.alive) return null;
  switch (d.state) {
    case 'in_car':
      return 'out';
    case 'armed':
      return 'drop';
    case 'exiting':
    case 'standing':
    case 'reaching':
    case 'holding':
      return 'hands';
    case 'hands_up':
      return 'ground';
    case 'kneeling':
    case 'prone':
    case 'tased':
      if (canCuff(w)) return 'cuff';
      return d.state === 'kneeling' ? 'ground' : 'behind';
    case 'flee':
      return 'stop';
    case 'cuffed':
      return searched ? null : 'search';
    case 'down':
      return d.wounded && !w.proc.emsCalled && !d.aided ? 'ems' : null;
  }
}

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
  else if (d.state === 'hands_up') out.push('hands up');
  else if (d.handsBehind && (d.state === 'kneeling' || d.state === 'prone')) out.push('hands behind back');
  else if (d.state === 'standing' || d.state === 'exiting' || d.state === 'in_car')
    out.push('hands not visible');
  if (d.state === 'kneeling') out.push('kneeling');
  if (d.state === 'prone' || d.state === 'tased') out.push('on the ground');
  if (d.state === 'flee') out.push('running');
  if (d.state === 'cuffed') out.push('cuffed');
  if (d.state === 'down') out.push(d.hp > 0 ? 'injured' : 'not moving');
  if (d.state !== 'down' && d.state !== 'cuffed' && d.state !== 'tased') {
    if (m.panic > 60) out.push('panicking');
    else if (m.anger > 55) out.push('agitated');
    else if (m.anger < 25 && m.panic < 25) out.push('calm');
  }
  return out;
}

/** Lines that just became worth saying because of what the person answered (gone after a few seconds). */
function followUpsNow(w: World): CommandId[] {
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

/** States where the driver is calm enough to be asked something. */
const TALKABLE: DriverState[] = ['in_car', 'standing', 'hands_up', 'kneeling', 'prone', 'cuffed'];

/** The question worth asking next: calm them first if they look worked up, else the first one not yet asked. */
function nextQuestion(w: World): TalkId | null {
  const d = w.driver;
  if (!TALKABLE.includes(d.state)) return null;
  const talk = talkFor(w);
  const worked = d.mood.anger > 55 || d.mood.panic > 60;
  if (worked && talk.includes('calm')) return 'calm';
  return talk.find((id) => id !== 'calm' && id !== 'arrest' && !w.proc.asked.includes(id)) ?? null;
}

/**
 * The short list under the crosshair (at most 4): the best line first (what a tap of Q says),
 * then anything the last answer opened up, then what else fits the moment. Scrolling picks one.
 */
function quickLinesNow(w: World): CommandId[] {
  const out: CommandId[] = [];
  const add = (id: CommandId | null) => {
    if (id && out.length < 4 && !out.includes(id) && commandEnabled(w, id)) out.push(id);
  };
  if (!w.officer.alive) return out;
  add(smartDefault(w));
  if (commandTarget(w).kind === 'civilian') {
    CIV_ORDERS.forEach(add);
    return out;
  }
  followUps(w).forEach(add);
  if (canCuff(w)) add('cuff');
  if (canSearch(w)) add('search');
  add(nextQuestion(w));
  availableOrders(w).forEach(add);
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

/** followUps, for the suspect the officer is facing on a call with more than one. */
export function followUps(w: World): CommandId[] {
  return asSuspect(w, targetSuspect(w), () => followUpsNow(w));
}

/** quickLines, for the suspect the officer is facing on a call with more than one. */
export function quickLines(w: World): CommandId[] {
  return asSuspect(w, targetSuspect(w), () => quickLinesNow(w));
}
