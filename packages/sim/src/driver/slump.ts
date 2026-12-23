import { dist2d } from '@ci/shared';
import { AID_BLEED, aidSecondsLeft } from '../bleed';
import { requestEms } from '../ems';
import { emsCared } from '../emsPatient';
import { officerSay } from '../mission';
import { pointAt } from '../points';
import { sceneHeld } from '../scene';
import { DT, type World } from '../types';
import { driverSay } from './actions';
import { freshLine } from './lines';

/** What a man brought round by Narcan says, on a call with no conversation of its own for it. */
const REVIVED = [
  '*gasps* What... what the hell?! What did you do to me?',
  "*gasps* Whoa. Whoa. Where am I? Why's my head... ugh.",
  '*gasps* Who... I was fine! I was fine, man!',
];

/** He comes to, and is a suspect again. After an overdose that is all at once, sick and scared. */
export function comeTo(world: World): void {
  const d = world.driver;
  const od = d.slump === 'overdose';
  d.slump = null;
  d.exitAt = world.t + (od ? world.rng.range(5, 9) : world.rng.range(3, 6));
  if (!od) return;
  d.reviveAt = 0;
  d.mood.panic = Math.min(100, d.mood.panic + 30);
  world.events.push({ t: world.t, type: 'revived' });
}

/** First aid, with whatever the officer says while giving it. An ambulance is asked for as well. */
export function giveAid(world: World, said?: string): void {
  const d = world.driver;
  const left = Math.round(aidSecondsLeft(d));
  d.aided = true;
  d.bleed *= AID_BLEED;
  world.events.push({ t: world.t, type: 'aid', ...(left > 0 ? { left } : {}) });
  // Narcan works in a few minutes in life; a few seconds here.
  if (d.slump === 'overdose') d.reviveAt = world.t + world.rng.range(4, 7);
  if (said) officerSay(world, said);
  if (!world.ems) requestEms(world);
}

/**
 * A driver slumped at the wheel. An overdose never wakes (he needs first aid and E.M.S.; left alone
 * he gets worse). A drunk or startled driver comes to when the officer reaches the door or speaks,
 * unless the call has a conversation that wakes him (`{ "do": "wake" }`).
 */
export function slumped(world: World): void {
  const d = world.driver;
  if (d.slump === 'overdose') {
    if (d.aided || emsCared(world)) {
      if (d.reviveAt <= 0 || world.t < d.reviveAt) return;
      comeTo(world);
      driverSay(world, world.rng.pick(REVIVED), true);
    } else if (d.hp > 0) {
      d.hp -= DT * 0.25;
      if (d.hp <= 0 && !d.bledOut) {
        d.bledOut = true;
        world.events.push({ t: world.t, type: 'bledOut' });
      }
    }
    return;
  }
  // His own conversation wakes him, once it starts. An order shouted from the road can do it sooner.
  const s = world.scene;
  if (sceneHeld(world) || (s && !s.free && !s.done.length)) return;
  const atDoor = dist2d(world.officer.pos, pointAt(world, 'driverDoor') ?? d.pos) < 2.2;
  if (!atDoor && world.t - d.lastCmd > 3) return;
  const was = d.slump;
  comeTo(world);
  driverSay(world, freshLine(world, was === 'drunk' ? 'agit' : 'stall'), true);
}
