import { clamp, dist2d, type Intent } from '@ci/shared';
import { aimedAtDriver, driverSay } from './actions';
import { officerSay } from '../mission';
import { gunInTheFace, temperListen, updateTemper } from './temper';
import { DT, type DriverState, type Mood, type World } from '../types';

/** Starting mood for each intent: a fighter is angry, a runner is scared. */
export const MOOD_START: Record<Intent, Mood> = {
  comply: { fear: 40, anger: 15, panic: 12, deception: 10 },
  fight: { fear: 20, anger: 45, panic: 20, deception: 70 },
  flee: { fear: 55, anger: 20, panic: 35, deception: 60 },
};

/** States where he is already doing what he's told, so a gun in his face is over the top. */
export const SUBMITTING: readonly DriverState[] = ['hands_up', 'kneeling', 'prone', 'cuffed'];

export function bump(world: World, k: keyof Mood, by: number): void {
  const m = world.driver.mood;
  m[k] = clamp(m[k] + by, 0, 100);
}

/** Multiplier on how much an order moves compliance: calm suspects listen, angry or panicked ones don't. */
export function moodFactor(world: World): number {
  const m = world.driver.mood;
  return clamp(1.15 - (m.anger + m.panic) / 220, 0.55, 1.2) * temperListen(world.driver);
}

/** Over-aggression: penalised in the review, and it winds the suspect up. */
export function aggression(world: World, reason: string): void {
  const p = world.proc;
  bump(world, 'anger', 9);
  bump(world, 'panic', 7);
  if (world.t - p.lastAggroAt < 3) return;
  p.lastAggroAt = world.t;
  p.aggression += 1;
  world.events.push({ t: world.t, type: 'aggression', reason });
}

/** Mood drifts every tick: guns pointed at a submitting suspect, crowding, and time all count. */
export function updateMood(world: World): void {
  const d = world.driver;
  const o = world.officer;
  const p = world.proc;
  if (!o.alive || d.state === 'down' || d.ragdolled) return;
  if (aimedAtDriver(world) && SUBMITTING.includes(d.state)) {
    p.aimAggroT += DT;
    bump(world, 'panic', 3 * DT);
    bump(world, 'anger', 2 * DT);
    if (p.aimAggroT > 4) {
      p.aimAggroT = 0;
      aggression(world, 'kept a gun pointed at a suspect who was complying');
    }
  } else {
    p.aimAggroT = Math.max(0, p.aimAggroT - DT);
    if (aimedAtDriver(world)) gunInTheFace(world);
  }
  if (d.state !== 'in_car' && dist2d(o.pos, d.pos) < 0.9 && !SUBMITTING.includes(d.state)) {
    bump(world, 'anger', 6 * DT);
  }
  // Left alone, people settle a little.
  if (world.t - d.lastCmd > 6) {
    bump(world, 'panic', -0.8 * DT);
    bump(world, 'anger', -0.5 * DT);
  }
  const flip = updateTemper(world, aimedAtDriver(world));
  if (flip) {
    world.events.push({
      t: world.t,
      type: 'mood',
      from: flip.from,
      to: flip.flip.to,
      why: flip.flip.why,
      text: flip.text,
    });
    // A caption only for the person the officer is dealing with, never a lookout across the street.
    if (!world.driver.extra) officerSay(world, flip.text);
  }
  checkFlip(world);
}

/** High panic or anger can change what he does (the "going sideways" rule). */
function checkFlip(world: World): void {
  const d = world.driver;
  const m = d.mood;
  if (d.state === 'cuffed' || d.state === 'tased' || d.state === 'struggling' || d.state === 'flee') return;
  if (d.intent === 'comply' && m.panic > 85) {
    d.intent = 'flee';
    d.fledOnce = false;
    world.events.push({ t: world.t, type: 'twist', id: 'panic', text: 'The driver panics.' });
    driverSay(world, "I can't do this, man! I can't!", true);
  } else if (d.intent === 'flee' && m.anger > 88 && d.waistGun) {
    d.intent = 'fight';
    world.events.push({ t: world.t, type: 'twist', id: 'anger', text: 'The driver becomes combative.' });
    if (!d.drawAt || d.drawAt > world.t + 1.5) d.drawAt = world.t + 1.5;
  }
}
