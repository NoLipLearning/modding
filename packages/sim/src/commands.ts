import { tied } from './stage';
import { stopCar } from './stopCar';
import { handsFull, refuseTwoHands } from './longGuns';
import { findsLine, rollFinds } from './search';
import { dist2d, fillText, type CommandGroup, type CommandId, type OrderId } from '@ci/shared';
import {
  aimedAtDriver,
  driverSay,
  dropGun,
  turnForCuffs,
  dropPhone,
  setState,
  startExit,
  WALKBACK_STOP,
  cuffWords,
} from './driver/actions';
import { freshLine } from './driver/lines';
import { giveUp } from './driver/struggle';
import { painOf } from './driver/yelps';
import { aggression, bump, moodFactor, SUBMITTING } from './driver/mood';
import { fireTwist, hasTwist } from './driver/twists';
import { officerSay, radio } from './mission';
import { commandTarget } from './civilians/target';
import { civilianOrder } from './civilians/ai';
import { aboutSuspectText, mainSuspect } from './suspects';
import { MAX_BACKUP_OFFICERS, requestBackup } from './backup';
import { callDog } from './k9Find';
import { callFleet } from './fleet';
import { requestEms } from './ems';
import { sendEverybody } from './shotsFired';
import { gainEvidence } from './dialogue/talk';
import { explainSay, handsOnWheel, personalSay } from './driver/personality';
import { isStop, runLicense, sobriety, ticket, warn } from './stop';
import { firmly } from './dialogue/onekey';
import type { World } from './types';
import { say, officerMayTalk } from './dialogue/floor';

export type CommandInfo = { group: CommandGroup; label: string; text: string };

/** Every order, question and radio call: wheel label, what the officer says, and its group. */
export const COMMANDS: Record<CommandId, CommandInfo> = {
  out: {
    group: 'order',
    label: 'Step out',
    text: 'Step out of the vehicle! Keep your hands where I can see them!',
  },
  engine: { group: 'order', label: 'Engine off', text: 'Turn off the engine! Do it now!' },
  wheel: { group: 'order', label: 'Hands on wheel', text: 'Put both hands on the steering wheel!' },
  hands: { group: 'order', label: 'Show hands', text: 'Police! Show me your hands!' },
  stop: { group: 'order', label: "Don't move", text: "Stop! Don't move!" },
  turn: { group: 'order', label: 'Turn around', text: 'Turn around! Face away from me!' },
  walkback: { group: 'order', label: 'Walk back', text: 'Walk backwards toward my voice! Slowly!' },
  knees: { group: 'order', label: 'On your knees', text: 'Get on your knees! Now!' },
  ground: { group: 'order', label: 'On the ground', text: 'Get on the ground! Get down!' },
  drop: { group: 'order', label: 'Drop it', text: 'Drop the gun! Drop it!' },
  behind: { group: 'order', label: 'Hands behind back', text: 'Put your hands behind your back!' },
  comeHere: { group: 'order', label: 'Come here', text: 'You! Come here, come to me!' },
  leave: { group: 'order', label: 'Leave the area', text: 'Get out of here! Go, leave the area!' },
  getBack: { group: 'order', label: 'Get back', text: 'Get back! Back up, now!' },
  license: { group: 'talk', label: 'License', text: 'License and registration, please.' },
  weapons: { group: 'talk', label: 'Any weapons?', text: 'Do you have any weapons on you?' },
  whose: { group: 'talk', label: 'Whose car?', text: 'Whose car is this?' },
  calm: { group: 'talk', label: 'Calm down', text: "Hey. Calm down, talk to me. Nobody's getting hurt." },
  explain: {
    group: 'talk',
    label: 'Explain',
    text: 'Police. I just need to talk to you and make sure everyone is okay.',
  },
  arrest: { group: 'talk', label: 'Under arrest', text: "You're under arrest." },
  warn: {
    group: 'talk',
    label: 'Warning',
    text: "I'm letting you off with a warning. Drive safe.",
  },
  ticket: { group: 'talk', label: 'Write ticket', text: "I'm writing you a ticket for {reason}." },
  sobriety: {
    group: 'talk',
    label: 'Sobriety test',
    text: 'I need you to do a few tests for me.',
  },
  search: { group: 'restrain', label: 'Pat down', text: "I'm going to pat you down. Don't move." },
  cuff: { group: 'restrain', label: 'Handcuff', text: "I'm putting you in handcuffs." },
  backup: { group: 'radio', label: 'Backup', text: 'Unit 12, requesting backup at my location.' },
  plate: { group: 'radio', label: 'Run plate', text: 'Unit 12, run that plate again for me.' },
  runLicense: {
    group: 'radio',
    label: 'Run license',
    text: 'Unit 12, run a license for me. Name on it is {name}.',
  },
  laptop: { group: 'radio', label: 'Run license', text: 'Running his license on the laptop.' },
  ems: { group: 'radio', label: 'Request EMS', text: 'Unit 12, requesting E.M.S. to my location.' },
  k9: { group: 'radio', label: 'Call the K9', text: 'Unit 12, can you send the K9 to my location?' },
  ammo: {
    group: 'radio',
    label: 'More ammo',
    text: "Unit 12, I'm low on ammo. Can somebody bring me some?",
  },
  repair: {
    group: 'radio',
    label: 'Fix my car',
    text: "Unit 12, my car's pretty beat up. Can fleet take a look?",
  },
  shotsFired: { group: 'radio', label: 'Shots fired', text: 'Unit 12, shots fired! Shots fired!' },
};

export const COMMAND_TEXT: Record<CommandId, string> = Object.fromEntries(
  Object.entries(COMMANDS).map(([k, v]) => [k, v.text]),
) as Record<CommandId, string>;

const INTENT_FACTOR = { fight: 0.5, flee: 0.8, comply: 1.25 } as const;
const DROP_FACTOR = { fight: 0.6, flee: 1, comply: 1.3 } as const;

/** How long a follow-up line stays on the quick list after the answer that opened it. */
export const FOLLOW_S = 10;

/** True when saying this order now would be the second time in a row: it comes out louder and firmer. */
export function louderNext(w: World, id: CommandId): boolean {
  const p = w.proc;
  return (
    COMMANDS[id].group === 'order' &&
    commandTarget(w).kind !== 'civilian' &&
    p.lastOrder === id &&
    w.t - p.lastOrderAt < 4 &&
    p.orderStreak === 1
  );
}

/** The same order again within this long is the same moment: he gets angrier instead of starting over. */
const AGAIN_S = 25;
/** The angriest take of an order (take 1 is the calmest, see tools/voice-studio/takes.py). */
const ANGRIEST = 8;
/** Said firmly, he starts this angry. */
const FIRM_TAKE = 4;

/**
 * Which take of an order he says now. Each repeat is one angrier; past the top he moves between the
 * four angriest, so no recording ever plays twice in a row. A new moment starts calm again, and
 * two calm starts in a row differ too.
 */
function nextTake(w: World, id: CommandId, firm: boolean): number {
  const said = (w.proc.said ??= {});
  const last = said[id];
  const again = !!last && w.t - last.at < AGAIN_S;
  let take = again ? last.take + 1 : last?.take === 1 ? 2 : 1;
  if (firm && take < FIRM_TAKE) take = FIRM_TAKE;
  if (take > ANGRIEST) take = ANGRIEST - 3;
  said[id] = { at: w.t, take, n: again ? last.n + 1 : 1 };
  return take;
}

/** Offers these lines on the quick list for a few seconds (what the person just said opened them up). */
function follow(w: World, ...ids: CommandId[]): void {
  w.proc.followUps = ids;
  w.proc.followUntil = w.t + FOLLOW_S;
}

/** The story vars of the call's main suspect, for filling {reason} and the like into what the officer says. */
const mainSuspectVars = (w: World): Record<string, string> => mainSuspect(w).story?.vars ?? {};

const near = (w: World, r: number) => dist2d(w.officer.pos, w.driver.pos) < r;

/** True when the pat-down can be done right now (close, and he's under control). */
export function canSearch(w: World): boolean {
  const d = w.driver;
  return (
    w.officer.alive &&
    w.proc.searchedAt < 0 &&
    near(w, 1.9) &&
    (SUBMITTING.includes(d.state) || (d.state === 'tased' && d.t > 1) || (d.state === 'down' && d.hp > 0))
  );
}

/** Officer shouts a command; compliance moves by distance, aim, intent, mood and repetition. */
export function issueCommand(world: World, id: CommandId, firm = false): void {
  const m = world.mission;
  const o = world.officer;
  const d = world.driver;
  // An officer on the ground can still call for backup.
  if (world.t < m.cmdReadyAt || (!o.alive && !(o.down && id === 'backup'))) return;
  // Only on a stop is there a license to run, and a name to read out.
  if ((id === 'runLicense' || id === 'laptop') && !isStop(world)) return;
  const info = COMMANDS[id];
  // A shouted order cuts in on anyone, and a pat-down or a radio call is done now with its line
  // said when there is room. Conversation waits for the officer's own mouth to be free.
  if (info.group === 'talk' && !officerMayTalk(world)) return;
  const order = info.group === 'order';
  const take = order ? nextTake(world, id, firm) : 1;
  const loud = order && (firm || world.proc.said![id]!.n > 1);
  m.cmdReadyAt = world.t + 1.1;
  const said =
    id === 'drop' && d.knifeOut
      ? 'Drop the knife! Drop it now!'
      : (world.incident.commandText?.[id] ??
        (id === 'backup' ? backupText(world) : aboutSuspectText(world, info.text)));
  // Said again while they still haven't listened, it comes out as a shout.
  const filled = fillText(said, mainSuspectVars(world));
  const text = loud ? filled.toUpperCase() : filled;
  say(
    world,
    { type: 'cmd', id, text, group: info.group, ...(take > 1 ? { take } : {}) },
    { how: order ? 'cut' : 'wait' },
  );
  if (info.group === 'radio') return radioCall(world, id);
  // Hiding, he keeps his mouth shut and stays down.
  if (d.hide?.phase === 'down' && commandTarget(world).kind === 'driver') return;
  // Held a moment longer: said firmly.
  const firmer = firm ? firmly(world, info.group) : 1;
  m.cmdTotal += 1;
  d.lastCmd = world.t;
  if (info.group === 'talk') return talk(world, id);
  if (info.group === 'restrain') return restrain(world, id);
  const target = commandTarget(world);
  if (target.kind === 'civilian') return civilianOrder(world, target.civ, id as OrderId);

  const p = world.proc;
  p.orderStreak = p.lastOrder === id && world.t - p.lastOrderAt < 4 ? p.orderStreak + 1 : 1;
  p.lastOrder = id;
  p.lastOrderAt = world.t;
  if (p.orderStreak >= 3) aggression(world, 'shouted the same order over and over');
  // The second, louder time adds pressure; a third becomes shouting at them.
  const pressure = (p.orderStreak === 2 ? 1.3 : 1) * firmer;
  if (p.orderStreak === 2) bump(world, 'fear', 4);

  const dist = dist2d(o.pos, d.pos);
  const rep = (d.cmdCount[id] = (d.cmdCount[id] ?? 0) + 1);
  const aimed = aimedAtDriver(world);
  const factor =
    ((aimed ? 1.45 : 1) * (dist < 12 ? 1 : 0.55) * INTENT_FACTOR[d.intent] * moodFactor(world) * pressure) /
    (1 + 0.2 * (rep - 1));
  const st = d.state;
  switch (id) {
    case 'out':
      if (st !== 'in_car') {
        d.compliance += 4 * factor;
        break;
      }
      if (world.twists.includes('stall') && !world.proc.explained && d.stallOuts < 2) {
        d.stallOuts += 1;
        fireTwist(world, 'stall');
        bump(world, 'anger', 4);
        driverSay(world, freshLine(world, 'stall'), true);
        return;
      }
      if (stopCar(world)) {
        // One who can drive off isn't getting out because somebody said so.
        driverSay(world, freshLine(world, 'refuse'), true);
        return;
      }
      personalSay(world, 'out');
      return startExit(world);
    case 'engine':
    case 'wheel':
      d.compliance += (st === 'in_car' ? 5 : 2) * factor;
      if (st === 'in_car') {
        if (id === 'wheel') handsOnWheel(world);
        bump(world, 'fear', -2);
        driverSay(world, id === 'engine' ? "It's off, it's off." : 'Okay. Hands are on the wheel.', true);
      }
      break;
    case 'hands':
      d.compliance += 22 * factor;
      if (d.compliance >= 40 && (st === 'standing' || st === 'holding')) {
        dropPhone(world);
        setState(world, 'hands_up');
        driverSay(world, 'Okay! Okay! My hands are up!', true);
      }
      break;
    case 'stop':
      d.compliance += 8 * factor;
      if (st === 'flee' && d.compliance >= 50 && world.rng.next() < 0.3 * moodFactor(world)) {
        setState(world, 'hands_up');
        driverSay(world, "Okay! Okay! I'm stopping!", true);
      } else if (st === 'standing' && d.compliance >= 45) {
        setState(world, 'hands_up');
        driverSay(world, "Alright, I ain't moving!", true);
      }
      break;
    case 'turn':
    case 'walkback':
      d.compliance += 8 * factor;
      if (st !== 'hands_up' && st !== 'standing') break;
      if (d.compliance >= (id === 'turn' ? 35 : 40)) {
        // Walking back is done with his back to you, so it turns him around too.
        d.facingAway = true;
        if (id === 'walkback') d.walkBack = dist2d(d.pos, world.officer.pos) > WALKBACK_STOP;
        driverSay(world, id === 'turn' ? "Alright, I'm turning." : "Okay, I'm coming back.", true);
      } else driverSay(world, id === 'turn' ? 'Why? What for?' : "I'm not walking anywhere, man.", true);
      break;
    case 'knees':
    case 'ground':
      if (st === 'struggling' || st === 'rising') {
        stopResisting(world, aimed, dist, rep);
        break;
      }
      if (tied(d)) {
        driverSay(world, "I can't! I can't bend down, I'm locked to it!", true);
        break;
      }
      d.compliance += (id === 'knees' ? 17 : 15) * factor;
      if (st === 'kneeling' && id === 'ground') {
        d.stayKneel = false;
        break;
      }
      if (
        d.compliance >= (id === 'knees' ? 50 : 55) &&
        (st === 'standing' || st === 'hands_up' || st === 'holding')
      ) {
        dropPhone(world);
        d.stayKneel = id === 'knees';
        setState(world, 'kneeling');
        world.events.push({ t: world.t, type: 'kneel' });
        driverSay(world, id === 'knees' ? "Okay, I'm on my knees!" : "Alright! I'm getting down!", true);
      }
      break;
    case 'behind':
      if (st === 'struggling') stopResisting(world, aimed, dist, rep);
      else if (SUBMITTING.includes(st) && st !== 'cuffed') {
        d.compliance += 8 * factor;
        if (st === 'hands_up') turnForCuffs(d);
        else d.handsBehind = true;
        driverSay(world, "Okay, they're behind my back.", true);
      } else d.compliance += 3 * factor;
      break;
    case 'drop':
      if (st === 'armed') {
        d.compliance += (aimed ? 20 : 8) * DROP_FACTOR[d.intent] * moodFactor(world);
        if (d.compliance >= 75 && world.rng.next() < 0.5) {
          dropGun(world);
          setState(world, 'hands_up');
          d.intent = 'comply';
          driverSay(world, "Okay! Don't shoot! Don't shoot!", true);
        }
      } else d.compliance += 5 * factor;
      break;
  }
  d.compliance = Math.max(0, Math.min(100, d.compliance));
}

/**
 * "Stop resisting! Stay down!" to a man fighting to get up: it makes him hesitate (he loses some
 * ground), and enough of it gets him to quit. Unlike other orders it works on fighters too: he has
 * just been tased and knows what comes next.
 */
function stopResisting(world: World, aimed: boolean, dist: number, rep: number): void {
  const d = world.driver;
  d.compliance += (14 * (aimed ? 1.45 : 1) * (dist < 12 ? 1 : 0.55)) / (1 + 0.2 * (rep - 1));
  d.rise = Math.max(0, d.rise - 0.2);
  if (d.compliance >= 40 && world.rng.next() < 0.6) giveUp(world);
}

const hiding = (w: World) => w.driver.waistGun || (w.driver.intent === 'fight' && !w.driver.gunOut);

function talk(world: World, id: CommandId): void {
  const d = world.driver;
  const mood = d.mood;
  const p = world.proc;
  if (d.state === 'down' || d.state === 'tased' || d.state === 'struggling' || d.state === 'rising') return;
  if (!p.asked.includes(id)) p.asked.push(id);
  const recentlyYelled = world.t - p.lastAggroAt < 4;
  switch (id) {
    case 'license':
      if (mood.anger > 60) {
        driverSay(world, freshLine(world, 'refuse'), true);
        follow(world, 'calm');
      } else if (d.intent === 'comply') {
        d.compliance += 6;
        driverSay(world, "Yeah, okay. It's in my wallet.", true);
        follow(world, 'weapons');
      } else {
        driverSay(world, 'I left it at home, man.', true);
        follow(world, 'whose');
      }
      break;
    case 'weapons':
      p.askedWeapons = true;
      if (hiding(world)) {
        bump(world, 'panic', 8);
        driverSay(world, mood.deception > 50 ? 'No. Nothing.' : '...Why you asking me that?', true);
        follow(world, 'hands', 'search');
      } else driverSay(world, 'No, man. Nothing. I swear.', true);
      break;
    case 'whose':
      if (world.twists.includes('liesCar')) {
        d.liedAboutCar = true;
        driverSay(world, "It's my cousin's. I'm just borrowing it.", true);
        follow(world, 'plate');
      } else driverSay(world, "It's mine. Why?", true);
      break;
    case 'calm':
      if (recentlyYelled) {
        driverSay(world, freshLine(world, 'yelled'), true);
        break;
      }
      p.deescalated += 1;
      bump(world, 'anger', -12);
      bump(world, 'panic', -12);
      bump(world, 'fear', -5);
      d.compliance += 6;
      driverSay(
        world,
        freshLine(world, d.intent === 'comply' || mood.anger < 30 ? 'calmOk' : 'calmMeh'),
        true,
      );
      break;
    case 'explain':
      p.explained = true;
      if (d.intent === 'comply') {
        bump(world, 'anger', -8);
        bump(world, 'fear', 6);
        if (!explainSay(world)) driverSay(world, freshLine(world, 'explainOk'), true);
        if (isStop(world)) follow(world, 'ticket', 'warn');
        else follow(world, 'arrest');
      } else {
        bump(world, 'panic', 10);
        bump(world, 'anger', -4);
        if (!explainSay(world)) driverSay(world, freshLine(world, 'explainNo'), true);
        follow(world, 'calm');
      }
      break;
    case 'warn':
      return warn(world);
    case 'ticket':
      return ticket(world);
    case 'sobriety':
      return sobriety(world);
    case 'arrest': {
      if (d.state === 'cuffed') {
        cuffWords(world);
        break;
      }
      const loose = d.state === 'standing' || d.state === 'hands_up' || d.state === 'holding';
      bump(world, 'panic', d.intent === 'comply' ? 6 : 18);
      if (d.intent === 'flee' && !d.fledOnce && loose && d.mood.panic > 60) {
        d.fledOnce = true;
        dropPhone(world);
        setState(world, 'flee');
        world.events.push({ t: world.t, type: 'flee' });
        driverSay(world, painOf(world, 'running', ["Nah! I ain't going back!"])[0]!, true);
      } else {
        d.compliance += 8;
        personalSay(world, 'arrest');
        follow(world, 'behind', 'cuff');
      }
      break;
    }
  }
  d.compliance = Math.max(0, Math.min(100, d.compliance));
}

function restrain(world: World, id: CommandId): void {
  const d = world.driver;
  // Cuffs and a pat-down need both hands: not with a long gun in them (plan 08, L2).
  if (handsFull(world.officer)) return refuseTwoHands(world);
  if (id === 'cuff') {
    world.officer.autoCuff = true;
    return;
  }
  if (!canSearch(world)) return;
  if (hasTwist(world, 'boltPatdown') && d.state !== 'cuffed' && d.state !== 'down' && !d.fledOnce) {
    fireTwist(world, 'boltPatdown');
    d.fledOnce = true;
    d.intent = 'flee';
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
    driverSay(world, painOf(world, 'running', ['Nope!'])[0]!, true);
    return;
  }
  world.proc.searchedAt = world.t;
  const found = d.waistGun ? 'gun' : null;
  const finds = rollFinds(world, !!found);
  d.waistGun = false;
  d.drawAt = 0;
  world.events.push({ t: world.t, type: 'search', found, finds });
  gainEvidence(world, 'search');
  officerSay(world, aboutSuspectText(world, findsLine(finds)), !!found);
}

/** The backup call, naming the place this call is at. */
function backupText(world: World): string {
  const place = world.incident.place;
  return place ? `Unit 12, requesting backup, ${place}.` : COMMANDS.backup.text;
}

/** What a radio call sets going, once it has been said. */
export function radioCall(world: World, id: CommandId): void {
  const p = world.proc;
  switch (id) {
    case 'backup':
      p.backupCalled = true;
      requestBackup(world, MAX_BACKUP_OFFICERS);
      break;
    case 'plate':
      if (world.driver.liedAboutCar) {
        fireTwist(world, 'liesCar');
        bump(world, 'panic', 20);
        radio(
          world,
          world.incident.radioText?.plateLie ?? 'Unit 12, that plate does not belong to this vehicle.',
        );
      } else radio(world, world.incident.radioText?.plate ?? 'Unit 12, plate comes back clean. No warrants.');
      gainEvidence(world, 'plate');
      break;
    case 'runLicense':
      runLicense(world, 'radio');
      break;
    case 'laptop':
      runLicense(world, 'laptop');
      break;
    case 'ems':
      p.emsCalled = true;
      requestEms(world);
      break;
    case 'k9':
      callDog(world);
      break;
    case 'ammo':
    case 'repair':
      callFleet(world, id);
      break;
    case 'shotsFired': {
      const shot = world.events.some((e) => e.type === 'shot');
      if (shot) {
        // Said by hand before he got to it himself: it is only called in once.
        world.mission.shots = { at: world.t, by: world.oiTag, step: 2, answer: world.t };
        sendEverybody(world);
      }
      radio(
        world,
        shot
          ? `All units, shots fired${world.incident.place ? `, ${world.incident.place}` : " at the officer's location"}. Units responding code three.`
          : 'Unit 12, confirm, shots fired? All units stand by.',
      );
      break;
    }
  }
}
