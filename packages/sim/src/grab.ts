import { dist2d } from '@ci/shared';
import { driverSay, setState } from './driver/actions';
import { bump } from './driver/mood';
import { tellNow, windupSeconds } from './tells';
import { driverFists, pushBack } from './fists';
import { DT, type PlayerInput, type World } from './types';

/**
 * Plan 13 step 9: the gun grab. Stand too close to a fighty, unrestrained suspect with a pistol or
 * taser out and he may lunge for it. The lunge is the tell (both hands up, a step in, 0.6 s): a shove
 * cancels it. Then a tug of war: tap the use key to win it. Rare: at most once a call.
 */
export const GRAB = {
  near: 1.1,
  /** Seconds that close before he may try, and the chance he does when it is allowed. */
  dwell: 0.7,
  chance: 0.6,
  tell: 0.6,
  /** The tug: where the bar starts, how fast he wins it back, what a tap gives you. */
  start: 0.5,
  drain: 0.17,
  tap: 0.075,
};

export type GrabState = {
  phase: 'tell' | 'struggle';
  at: number;
  /** How long the tell lasts (from his temper; plan 16 N3). Missing in older snapshots: `GRAB.tell`. */
  len?: number;
  bar: number;
  tool: 1 | 2;
  oi: number;
  /** The use key was held last tick (taps count on the press). */
  held: boolean;
};

const FIGHTY = ['standing', 'holding'];

/**
 * Before the officer acts: may start a grab, runs the tell and the tug. Returns the input the
 * officer still gets (during a tug: no moving, no shooting, no use key for anything else).
 */
export function updateGrab(world: World, oi: number, input: PlayerInput): PlayerInput {
  const o = world.officer;
  const d = world.driver;
  const g = world.grab;
  if (g && g.oi === oi) return tick(world, g, input);
  if (g || world.grabDone || world.horde || !o.alive || o.away || o.down) return input;
  const tool = o.weapon === 1 || o.weapon === 2 ? o.weapon : 0;
  const fighty =
    FIGHTY.includes(d.state) &&
    !d.gunOut &&
    !d.knifeOut &&
    !d.ragdoll &&
    (d.intent === 'fight' || d.mood.anger >= 60) &&
    d.flinch <= 0 &&
    (d.fist?.stagger ?? 0) <= 0;
  const close = (world.grabClose ??= []);
  close[oi] = tool && fighty && dist2d(o.pos, d.pos) <= GRAB.near ? (close[oi] ?? 0) + DT : 0;
  if ((close[oi] ?? 0) < GRAB.dwell) return input;
  close[oi] = 0;
  if (world.rng.next() >= GRAB.chance) {
    // Not this time; he won't keep trying every tick.
    close[oi] = -2;
    return input;
  }
  world.grab = {
    phase: 'tell',
    at: world.t,
    bar: GRAB.start,
    tool: tool as 1 | 2,
    oi,
    held: !!input.interact,
    len: windupSeconds(d),
  };
  world.events.push({ t: world.t, type: 'grab', phase: 'tell', ...(oi ? { oi } : {}) });
  tellNow(world, 'grab', world.grab.len!);
  driverSay(world, world.rng.pick(['Gimme that!', "That's mine now!", 'Give it here!']), true);
  return input;
}

function tick(world: World, g: GrabState, input: PlayerInput): PlayerInput {
  const o = world.officer;
  const d = world.driver;
  const tag = g.oi ? { oi: g.oi } : {};
  if (g.phase === 'tell') {
    // A shove in the tell (or him going down) stops it.
    if (input.shove || (d.state !== 'standing' && d.state !== 'holding') || d.ragdoll || !o.alive) {
      end(world, 'cancel');
      return input;
    }
    if (world.t - g.at >= (g.len ?? GRAB.tell) - 1e-6) {
      g.phase = 'struggle';
      g.at = world.t;
      world.events.push({ t: world.t, type: 'grab', phase: 'struggle', ...tag });
    }
    g.held = !!input.interact;
    return { ...input, interact: false };
  }
  // The tug of war.
  const press = !!input.interact && !g.held;
  g.held = !!input.interact;
  g.bar += (press ? GRAB.tap : 0) - GRAB.drain * DT;
  if (g.bar >= 1) {
    end(world, 'win');
    const f = driverFists(d);
    f.stagger = 0.9;
    d.flinch = Math.max(d.flinch, 0.9);
    pushBack(world, d.pos, o, 1);
    bump(world, 'anger', 10);
    driverSay(world, 'Argh!', true);
  } else if (g.bar <= 0) {
    end(world, 'lose');
    if (g.tool === 1) {
      // He has the pistol: armed, and the normal tell runs before he can fire it.
      o.weapon = 0;
      o.disarmed = true;
      d.gunOut = true;
      d.intent = 'fight';
      setState(world, 'armed');
      d.fireCd = d.firstShot + 0.6;
      world.events.push({ t: world.t, type: 'reveal', item: 'gun' });
      driverSay(world, "Who's got the gun now?!", true);
    } else {
      // The taser: he flings it away.
      o.weapon = 0;
      o.taser = 0;
      o.taserSpares = 0;
      driverSay(world, 'Not today, pal!', true);
    }
  }
  return { ...input, move: { x: 0, z: 0 }, fire: false, aim: false, interact: false, sprint: false };
}

function end(world: World, phase: 'cancel' | 'win' | 'lose'): void {
  const g = world.grab!;
  world.events.push({ t: world.t, type: 'grab', phase, ...(g.oi ? { oi: g.oi } : {}) });
  world.grab = undefined;
  world.grabDone = true;
}
