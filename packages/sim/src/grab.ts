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
 *
 * Eric (Dec 18): "the fight for the gun needs to be better". The tug used to be a steady drain you
 * out-tapped in about a second. Now he yanks in surges you can feel (and answer: a tap right after a
 * yank counts double), a shove buys a big chunk once in a while, the pistol can go off into the
 * pavement between you, and if anyone knocks him down mid-tug you keep it.
 */
export const GRAB = {
  near: 1.1,
  /** Seconds that close before he may try, and the chance he does when it is allowed. */
  dwell: 0.7,
  chance: 0.6,
  tell: 0.6,
  /** The tug: where the bar starts, how fast he wins it back between yanks, what a tap gives you. */
  start: 0.5,
  drain: 0.04,
  tap: 0.045,
  /** His yanks: seconds between them (a random pick in this range) and how much each takes. */
  yankEvery: [0.6, 1.1] as const,
  yank: 0.12,
  /** A tap this soon after a yank braces against it: it counts `counter` instead of `tap`. */
  counterWindow: 0.25,
  counter: 0.1,
  /** A shove (U) mid-tug: how much it wins back, and how long before another one helps. */
  shove: 0.2,
  shoveCooldown: 1.2,
  /** The pistol may go off on a yank (into the ground between you): the chance, and at most how often. */
  bangChance: 0.3,
  bangsMax: 2,
};

/** Seconds into the tug before his first yank. */
const FIRST_YANK = 0.35;

const YANK_LINES = ['Let GO!', "It's MINE!", 'Gimme gimme gimme!', 'I pay your salary!', 'Leggo my Glock!'];
const BANG_LINES = ['WHO SHOT?!', 'My EARS!', "That one's on you!", 'Did I just shoot the road?!'];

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
  /** When his next yank lands and when the last one did (absent in older snapshots). */
  nextYank?: number;
  lastYank?: number;
  /** The shove key was held last tick, and when a shove last counted. */
  shoveHeld?: boolean;
  shoveAt?: number;
  /** How many times the pistol has gone off in this tug. */
  bangs?: number;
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
    g.shoveHeld = !!input.shove;
    return { ...input, interact: false };
  }
  if (!o.alive) {
    end(world, 'cancel');
    return input;
  }
  // He went down mid-tug (a partner's taser, a dog, a punch from behind): the gun stays yours.
  if ((d.state !== 'standing' && d.state !== 'holding') || d.ragdoll) {
    end(world, 'freed');
    return input;
  }
  // The tug of war.
  const press = !!input.interact && !g.held;
  g.held = !!input.interact;
  const shovePress = !!input.shove && !g.shoveHeld;
  g.shoveHeld = !!input.shove;
  // The first yank comes quickly, so the rhythm is felt at once.
  g.nextYank ??= g.at + FIRST_YANK;
  if (world.t >= g.nextYank - 1e-6) yank(world, g);
  const braced = g.lastYank !== undefined && world.t - g.lastYank <= GRAB.counterWindow;
  g.bar += (press ? (braced ? GRAB.counter : GRAB.tap) : 0) - GRAB.drain * DT;
  if (shovePress && world.t - (g.shoveAt ?? -1e9) >= GRAB.shoveCooldown) {
    g.shoveAt = world.t;
    g.bar += GRAB.shove;
    driverSay(world, world.rng.pick(['Oof!', 'Hey! No shoving!', 'Rude!']), true);
  }
  if (g.bar >= 1) {
    end(world, 'win');
    const f = driverFists(d);
    f.stagger = 0.9;
    d.flinch = Math.max(d.flinch, 0.9);
    pushBack(world, d.pos, o, 1);
    bump(world, 'anger', 10);
    driverSay(world, world.rng.pick(['Argh!', 'Fine! Keep it!', 'I had it! I HAD it!']), true);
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
  return {
    ...input,
    move: { x: 0, z: 0 },
    fire: false,
    aim: false,
    interact: false,
    sprint: false,
    shove: false,
  };
}

/** One of his yanks: the bar drops, the view jerks, and the pistol may go off into the ground. */
function yank(world: World, g: GrabState): void {
  const o = world.officer;
  const d = world.driver;
  const tag = g.oi ? { oi: g.oi } : {};
  g.lastYank = world.t;
  g.nextYank = world.t + world.rng.range(GRAB.yankEvery[0], GRAB.yankEvery[1]);
  g.bar -= GRAB.yank;
  world.events.push({ t: world.t, type: 'grab', phase: 'yank', ...tag });
  if (g.tool === 1 && o.ammo > 0 && (g.bangs ?? 0) < GRAB.bangsMax && world.rng.next() < GRAB.bangChance) {
    // Down and to one side, into the pavement between your feet and his: loud, harmless, a round gone.
    g.bangs = (g.bangs ?? 0) + 1;
    o.ammo -= 1;
    const a = Math.atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + world.rng.range(-0.9, 0.9);
    const dir = { x: Math.sin(a) * 0.45, y: -0.89, z: Math.cos(a) * 0.45 };
    world.events.push({ t: world.t, type: 'grab', phase: 'bang', dir, ...tag });
    driverSay(world, world.rng.pick(BANG_LINES), true);
  } else if (world.rng.next() < 0.4) driverSay(world, world.rng.pick(YANK_LINES), true);
}

function end(world: World, phase: 'cancel' | 'win' | 'lose' | 'freed'): void {
  const g = world.grab!;
  world.events.push({ t: world.t, type: 'grab', phase, ...(g.oi ? { oi: g.oi } : {}) });
  world.grab = undefined;
  world.grabDone = true;
}
