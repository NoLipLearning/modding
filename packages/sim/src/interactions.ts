import { GRAB } from './grab';
import { takedownBonus } from './fists';
import { findHere, onDuty, takeFind } from './crew';
import { muckyMate, wipeMate } from './muck';
import { duelHint, handsOnHim, heaveHint, holdHint } from './scene';
import { clinging, onMate, pullOff } from './critters';
import { pullHint, takePull } from './driver/pull';
import { giveAid } from './driver/slump';
import { aboutPerson, dist2d } from '@ci/shared';
import { cuffWords, driverSay, dropGun, setState } from './driver/actions';
import { noteForce } from './combat';
import { endMission, officerSay } from './mission';
import {
  aboutSuspectText,
  asSuspect,
  extraSuspects,
  mainSuspect,
  nearestSuspect,
  unresolved,
} from './suspects';
import { kickableDoor, kickDoor, nearestDoor, peekDoor, shutDoorCrossing, toggleDoor } from './doors';
import { startleFromKick } from './rooms';
import { isSticky, SLIPPING_S, wedgeDoor, wedgeLeft } from './stickyDoors';
import { tied } from './stage';
import { startRagdoll } from './ragdoll/control';
import { wallBetween } from './raycast';
import { fireTwist, hasTwist } from './driver/twists';
import { bump } from './driver/mood';
import { carHint, reachableSeat, useCar } from './vehicle';
import { handsFull, refuseTwoHands, slingFirst, trunkGun } from './longGuns';
import { hurtUnsaid, leaveIt, mayLeave } from './closing';
import { DT, type DriverState, type PlayerInput, type World } from './types';
import { secretToUse, useSecret } from './secrets';
import { spikeHint, useSpikes } from './spikes';
import { alight, extinguisherHint, takeExtinguisher } from './extinguisher';
import { hoseHint, takeHose } from './hoseHold';
import { reviveHint, updateOfficerDown } from './officerDown';
import { sceneHasCall, sceneUse, talkedOut, useScene } from './scene';
import { canPet, DOG_NAME, petDog } from './k9';
import { canSendDog, sendDog } from './k9Chase';
import { playingDead } from './driver/wildcards';
import { stopHint, useStop } from './streetStop';

const TAKEDOWN_CHANCE: Partial<Record<DriverState, number>> = {
  hands_up: 0.85,
  /** Off balance, halfway up after a tase. */
  rising: 0.9,
  flee: 0.7,
  standing: 0.45,
  holding: 0.5,
  armed: 0.3,
};

const distDriver = (w: World) => dist2d(w.officer.pos, w.driver.pos);

/**
 * Nothing between the acting officer and the suspect that hands can't go through: no shut door, and no wall.
 * (The last 20 cm don't count: a man slumped against a wall has his middle a little way into it.)
 */
function handsReach(w: World): boolean {
  const [o, d] = [w.officer.pos, w.driver.pos];
  if (shutDoorCrossing(w, o, d) !== null) return false;
  const k = Math.max(0, 1 - 0.2 / Math.max(0.2, dist2d(o, d)));
  const y = OVER_CARS;
  const near = { x: o.x + (d.x - o.x) * k, y: o.y + y, z: o.z + (d.z - o.z) * k };
  return !wallBetween(w, { x: o.x, y: o.y + y, z: o.z }, near);
}
/** Higher than a car's roof and any furniture, lower than any wall (m). */
const OVER_CARS = 1.7;

export const canCuff = (w: World): boolean => {
  const s = w.driver.state;
  return (
    w.officer.alive &&
    distDriver(w) < 1.9 &&
    // Put him out first.
    !alight(w.driver) &&
    (s === 'prone' ||
      s === 'kneeling' ||
      // Locked to something, he can't kneel: hands up is as far as he can go.
      (s === 'hands_up' && (tied(w.driver) || w.driver.handsBehind)) ||
      s === 'struggling' ||
      (s === 'tased' && w.driver.t > 1) ||
      (s === 'down' && playingDead(w))) &&
    handsReach(w)
  );
};
export const canTakedown = (w: World): boolean =>
  w.officer.alive && distDriver(w) < 1.7 && TAKEDOWN_CHANCE[w.driver.state] !== undefined && handsReach(w);
export const canSecure = (w: World): boolean =>
  w.officer.alive && w.groundGun.visible && dist2d(w.officer.pos, w.groundGun.pos) < 1.6;
export const canAid = (w: World): boolean =>
  w.officer.alive &&
  !w.driver.aided &&
  distDriver(w) < 2.2 &&
  (w.driver.wounded || w.driver.slump === 'overdose') &&
  (w.driver.state === 'down' ||
    w.driver.state === 'prone' ||
    w.driver.state === 'cuffed' ||
    (w.driver.state === 'in_car' && w.driver.slump === 'overdose')) &&
  shutDoorCrossing(w, w.officer.pos, w.driver.pos) === null;
/**
 * Code 4 is allowed once the main suspect is cuffed, down, gone or helped, and no extra suspect is
 * still a danger (armed, running, or hiding). An extra who just stands there doesn't hold the call open.
 */
export const canClear = (w: World): boolean =>
  !w.opts.patrol &&
  !w.mission.ended &&
  w.officer.alive &&
  !sceneHasCall(w) &&
  !hurtUnsaid(w) &&
  (!unresolved(mainSuspect(w)) || mayLeave(w)) &&
  !extraSuspects(w).some(
    (x) =>
      unresolved(x) &&
      (x.gunOut || x.knifeOut || x.state === 'armed' || x.state === 'flee' || x.hide?.phase === 'down'),
  );

function takedown(world: World): void {
  const d = world.driver;
  const chance = takedownBonus(d, TAKEDOWN_CHANCE[d.state] ?? 0);
  const wasRising = d.state === 'rising';
  noteForce(world, 'takedown');
  if (world.rng.next() < chance) {
    dropGun(world);
    d.phoneOut = false;
    startRagdoll(world, 'takedown');
    // Taken back down mid-way up, he keeps fighting from the ground.
    if (wasRising) {
      setState(world, 'struggling');
      d.rise = 0;
    } else setState(world, 'prone');
    world.events.push({ t: world.t, type: 'takedown', ok: true });
    driverSay(world, 'Get off me!', true);
  } else {
    world.events.push({ t: world.t, type: 'takedown', ok: false });
    const o = world.officer;
    const ax = o.pos.x - d.pos.x;
    const az = o.pos.z - d.pos.z;
    const l = Math.hypot(ax, az) || 1;
    o.vel.x += (ax / l) * 4;
    o.vel.z += (az / l) * 4;
    d.compliance = Math.max(0, d.compliance - 10);
    driverSay(world, "Don't touch me!", true);
  }
}

/** Twist: he yanks free mid-cuffing, then runs (if he wanted to) or squares up. */
function pullAway(world: World): void {
  const d = world.driver;
  const o = world.officer;
  o.cuffProg = 0;
  o.autoCuff = false;
  fireTwist(world, 'pullAway');
  bump(world, 'anger', 20);
  d.handsBehind = false;
  d.stayKneel = false;
  if (d.intent === 'flee' && !d.fledOnce && !d.ragdolled) {
    d.fledOnce = true;
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
  } else {
    d.compliance = Math.max(0, d.compliance - 35);
    if (!d.ragdolled) setState(world, 'standing');
  }
  driverSay(world, 'Get off me, man!', true);
}

/** What the use key (F) does right now, for the hint bar; null if nothing. */
export function useHint(w: World): string | null {
  return asSuspect(w, nearestSuspect(w), () => useHintNow(w));
}

/** Only the main suspect grabs for a gun, whoever is standing closest. */
const grabText = (w: World, text: string): string => aboutPerson(text, w.incident.roles.driver.look?.sex);

function useHintNow(w: World): string | null {
  // Plan 13: a grab for your gun beats every other prompt.
  const g = w.grab;
  if (g && g.oi === w.officers.indexOf(w.officer)) {
    if (g.phase === 'tell') return grabText(w, 'He is going for your gun! Shove him (U)');
    const n = Math.round(Math.max(0, Math.min(1, g.bar)) * 10);
    const bar = `${'■'.repeat(n)}${'□'.repeat(10 - n)}`;
    // Dec 18: a tap right after his yank counts double, and a shove helps now and then.
    if (g.lastYank !== undefined && w.t - g.lastYank <= GRAB.counterWindow)
      return grabText(w, `He YANKS! Tap F now! ${bar}`);
    const shove = w.t - (g.shoveAt ?? -1e9) >= GRAB.shoveCooldown ? ' · U shove' : '';
    return `Tap F! Hold on to it ${bar}${shove}`;
  }
  if (w.officer.seated) return carHint(w);
  if (w.officer.hose) return hoseHint(w);
  if (w.officer.ext) return extinguisherHint(w);
  const up = reviveHint(w);
  if (up) return up;
  if (w.critters && onMate(w)) return 'F  Pull the raccoon off your partner!';
  if (w.critters && clinging(w, w.officers.indexOf(w.officer)))
    return "There's a raccoon on you! Get your partner!";
  if (muckyMate(w)) return "F  Wipe your partner's camera";
  if (w.officer.muck && onDuty(w).length > 1) return "You can't see! Get a partner to wipe it off";
  // A long gun in hand takes both hands: say so instead of offering what can't be done.
  if (handsFull(w.officer) && twoHandedJob(w)) return slingFirst(w.officer);
  if (canCuff(w) && w.driver.state === 'struggling')
    return w.officer.cuffProg > 0
      ? aboutSuspectText(w, 'Pinning him… keep holding F')
      : aboutSuspectText(w, "He's fighting to get up! Hold F to pin and cuff");
  if (canCuff(w)) return w.officer.cuffProg > 0 ? 'Handcuffing…' : 'Hold F to handcuff';
  if (canSecure(w)) return 'F  Secure weapon';
  const duel = duelHint(w) ?? holdHint(w);
  if (duel) return duel;
  const hands = sceneUse(w);
  if (hands) return heaveHint(w, hands.choice) ?? `F  ${hands.choice.label}`;
  if (handsOnHim(w)) return null;
  const pull = pullHint(w);
  if (pull) return pull;
  const found = findHere(w);
  if (found) return `F  ${found.label}`;
  if (canTakedown(w)) return 'F  Take down';
  const hose = hoseHint(w);
  if (hose) return hose;
  const ext = extinguisherHint(w);
  if (ext) return ext;
  if (canSendDog(w)) return `F  Send ${DOG_NAME}`;
  if (canPet(w)) return `F  Pet ${DOG_NAME}`;
  const spikes = spikeHint(w);
  if (spikes) return spikes;
  const person = stopHint(w);
  if (person) return person;
  const car = carHint(w);
  if (car) return car;
  const i = w.officer.alive ? nearestDoor(w) : -1;
  if (i >= 0) {
    const def = w.level.doors![i]!;
    const st = w.doors[i]!;
    if (def.kind === 'gate') return `F  ${st.open ? 'Close' : 'Open'} gate`;
    if (isSticky(w, i)) {
      const left = wedgeLeft(w, i);
      if (st.open && left > 0) return `F  Kick the wedge back in${left < SLIPPING_S ? ' (slipping)' : ''}`;
      if (st.open) return 'Holding the door   F  Kick a wedge under it';
      return "F  Open door (it won't stay open)   G  Peek   V  Kick";
    }
    if (st.open) return 'F  Close door';
    if (st.locked) return 'Locked   V  Kick';
    return `F  Open door   G  ${st.peek ? 'Close' : 'Peek'}   V  Kick`;
  }
  return null;
}

export function updateInteractions(world: World, input: PlayerInput): void {
  const o = world.officer;
  const pressed = input.interact && !o.lastInteract;
  o.lastInteract = input.interact;
  if (o.seated) {
    if (pressed) useCar(world);
    return;
  }
  // A partner on the ground comes before anything else the key could do.
  if (updateOfficerDown(world, input)) {
    o.cuffProg = 0;
    return;
  }
  if (pressed && world.critters && pullOff(world)) return;
  if (pressed && wipeMate(world)) return;
  if (input.trunkGun && o.alive) trunkGun(world, input.trunkGun);
  if (world.opts.freeRoam && useStop(world, input.interact, pressed, !!reachableSeat(world))) return;
  // With a long gun in hand, the use key can't cuff, search, help or take anyone down.
  const busy = handsFull(o) && twoHandedJob(world);
  if (busy && (pressed || (input.aid && canAid(world)))) refuseTwoHands(world);
  if (busy) {
    o.cuffProg = 0;
    o.autoCuff = false;
  } else if (pressed && canSecure(world)) {
    world.groundGun.visible = false;
    world.events.push({ t: world.t, type: 'secured' });
    officerSay(world, 'Weapon secured.');
  } else if (pressed && !canCuff(world) && useScene(world)) {
    // A choice of the scene's, made with the hands.
  } else if (pressed && !canCuff(world) && handsOnHim(world)) {
    // Has hold of somebody already, and waits for the rest.
  } else if (pressed && !canCuff(world) && takePull(world)) {
    // Got hold of somebody in the fight.
  } else if (pressed && !canCuff(world) && takeFind(world)) {
    // Picked something up off the floor.
  } else if (pressed && canTakedown(world) && !(world.driver.state === 'hands_up' && canCuff(world))) {
    // (A man standing there with his hands behind his back is cuffed, not thrown on the ground.)
    takedown(world);
  } else if (pressed && !canCuff(world) && takeHose(world)) {
    // Took a nozzle off the fire department.
  } else if (pressed && !canCuff(world) && takeExtinguisher(world)) {
    // Out of the trunk.
  } else if (pressed && !canCuff(world) && canSendDog(world)) {
    sendDog(world);
  } else if (pressed && !canCuff(world) && canPet(world)) {
    petDog(world);
  } else if (pressed && !canCuff(world) && secretToUse(world)) {
    useSecret(world, secretToUse(world)!);
  } else if (pressed && !canCuff(world) && useSpikes(world)) {
    // Took, threw, picked up or put back a spike strip.
  } else if (pressed && reachableSeat(world)) {
    useCar(world);
  } else if (pressed && !canCuff(world) && nearestDoor(world) >= 0) {
    const i = nearestDoor(world);
    if (world.doors[i]!.open && isSticky(world, i)) wedgeDoor(world, i);
    else toggleDoor(world, i);
  }
  if (input.peek && o.alive && nearestDoor(world) >= 0) peekDoor(world, nearestDoor(world));
  if (input.kick) {
    const k = kickableDoor(world);
    if (k >= 0 && kickDoor(world, k)) startleFromKick(world, k);
  }
  if (!canCuff(world)) o.autoCuff = false;
  if ((input.interact || o.autoCuff) && canCuff(world) && !busy) {
    // A suspect fighting on the ground takes longer to get the cuffs on.
    const cuffS = world.driver.state === 'struggling' ? 2.6 : world.driver.handsBehind ? 1.1 : 1.6;
    o.cuffProg += DT / cuffS;
    if (o.cuffProg > 0.55 && hasTwist(world, 'pullAway')) return pullAway(world);
    if (o.cuffProg >= 1) {
      o.cuffProg = 0;
      o.autoCuff = false;
      world.driver.onFeet = world.driver.state === 'hands_up';
      setState(world, 'cuffed');
      world.events.push({ t: world.t, type: 'cuffed' });
      // A man who has just had the whole talk has said his piece about it.
      if (!talkedOut(world)) cuffWords(world);
      officerSay(
        world,
        `Dispatch, ${world.officer.ai ? (world.officer.name ?? 'Unit 14') : 'Unit 12'}, one in custody.`,
      );
    }
  } else {
    o.cuffProg = 0;
  }
  // Render aid has its own key (Eric, Dec 18: aid and handcuff on one button made no sense).
  if (input.aid && canAid(world) && !busy) {
    const od = world.driver.slump === 'overdose';
    const care = world.incident.roles.driver.startsDown || world.incident.roles.driver.slumped;
    giveAid(
      world,
      od
        ? "Dispatch, Unit 12, possible overdose, he's barely breathing. Giving Narcan now. Start E.M.S."
        : care
          ? 'Dispatch, Unit 12, patient needs medical help. Start E.M.S. I am giving first aid.'
          : "Dispatch, Unit 12, suspect is injured. Start E.M.S. I'm applying pressure.",
    );
  }
  if (input.clear && canClear(world)) {
    leaveIt(world);
    endMission(world, 2.4, 'cleared');
  } else if (input.clear && !world.opts.patrol && !world.mission.ended && world.officer.alive)
    world.mission.refused = { t: world.t, why: clearRefusal(world) };
}

/** Something the use key would do right now that needs both hands. */
function twoHandedJob(w: World): boolean {
  return canCuff(w) || canSecure(w) || canTakedown(w) || canAid(w);
}

/** Why Code 4 can't be called yet, in plain words (plan W5: a call can always be ended). */
export function clearRefusal(w: World): string {
  const d = mainSuspect(w);
  if (unresolved(d)) {
    if (d.state === 'flee') return 'Not yet: the suspect is still running';
    if (d.gunOut || d.knifeOut || d.state === 'armed') return 'Not yet: the suspect is still armed';
    return "Not yet: the suspect isn't cuffed, helped or gone";
  }
  return 'Not yet: someone else here is still a danger';
}
