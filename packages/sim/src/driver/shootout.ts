import { BIG_GUNS, dist2d, levelGeometry, type BigGun, type Level, type Vec3 } from '@ci/shared';
import { solidTops } from '../jump';
import { eyeOf } from '../player';
import { above, lineOfSight } from '../raycast';
import { CHEST_Y, POSES } from '../skeleton';
type Pose = number[];
import { DT, type Driver, type World } from '../types';
import { windupReady, windupSeconds } from '../tells';
import { chase as go, driverSay, dropGun, setState } from './actions';
import { SHOOTER_FLANKED, SHOOTER_HIT } from './yelps';
import { endDoing } from '../stage';
import { allSuspects } from '../suspects';
import { onDuty } from '../crew';

/**
 * Plan 13 step 7: shootouts. On a call marked `shootout`, an armed suspect with a gun fights from
 * cover instead of standing in the open: hide, peek (a visible lean, then a 0.5 to 1.0 s wind-up
 * before every round: the tell), fire a few rounds, duck. Magazines run out; nerve breaks; one shooter at a time
 * pushes up. That is what makes each one end differently.
 */
export const SHOOT = {
  hide: [1.5, 3] as const,
  /** The shortest peek before a round: the wind-up in `tells.ts` (0.5 to 1.0 s, by temper) sets the real one. */
  peekTell: 0.5,
  burst: [2, 4] as const,
  gap: [0.25, 0.45] as const,
  mags: [2, 3] as const,
  magSize: 6,
  reload: 2.2,
  nerve: [55, 100] as const,
  /** Nerve lost when a friend goes down, when hit, when there are officers on two sides of him. */
  friendDown: 35,
  hit: 25,
  flanked: 25,
  /** How far apart two officers have to be, seen from him (radians), and how near. */
  flankAngle: 0.9,
  flankNear: 16,
  coverRange: 16,
  advanceAfter: 3,
  /** Longest he leans out with nobody in sight (s). */
  stale: 4,
  /** Two of them don't share a corner (m). */
  apart: 1.1,
  run: 3.4,
};

/** Off the knee first, then he goes: legs that kneel take no steps, and he slid across the floor. */
const UP = 0.76;
function chase(world: World, to: Vec3, speed: number): number {
  const d = world.driver;
  if ((d.blend[0] ?? 1) < UP) return Math.atan2(to.x - d.pos.x, to.z - d.pos.z);
  return go(world, to, speed);
}

export type ShooterPhase = 'toCover' | 'inCover' | 'peek' | 'reloading' | 'advance';
export type Shooter = {
  phase: ShooterPhase;
  until: number;
  cover: Vec3 | null;
  /** Where he steps out to fire from (beside the cover, toward the open side). */
  peekAt: Vec3 | null;
  rounds: number;
  mags: number;
  left: number;
  nerve: number;
  hp: number;
  /** When the peek (the tell) started. */
  peekT: number;
  friendsDown: number;
  /** How often he leaned out and saw nobody: after the second time he comes looking. */
  lost?: number;
  /** He has seen that they are on two sides of him. */
  flanked?: true;
};

const covers = new WeakMap<Level, Vec3[]>();
/** Cover spots for a level: just outside the corners of anything chest-high or taller. */
export function coverPoints(level: Level): Vec3[] {
  const hit = covers.get(level);
  if (hit) return hit;
  const g = levelGeometry(level);
  const tops = solidTops(level);
  const out: Vec3[] = [];
  g.solids.forEach((s, i) => {
    if (tops[i]! < 1.0) return;
    if (s.maxX - s.minX > 40 || s.maxZ - s.minZ > 40) return;
    const m = 0.55;
    // Only what is beside it can be on one of its corners: a big map has thousands of others.
    const near = g.solids.filter(
      (o) => s.maxX + 0.9 > o.minX && s.minX - 0.9 < o.maxX && s.maxZ + 0.9 > o.minZ && s.minZ - 0.9 < o.maxZ,
    );
    for (const [x, z] of [
      [s.minX - m, s.minZ - m],
      [s.maxX + m, s.minZ - m],
      [s.minX - m, s.maxZ + m],
      [s.maxX + m, s.maxZ + m],
      [(s.minX + s.maxX) / 2, s.minZ - m],
      [(s.minX + s.maxX) / 2, s.maxZ + m],
      [s.minX - m, (s.minZ + s.maxZ) / 2],
      [s.maxX + m, (s.minZ + s.maxZ) / 2],
    ] as const) {
      const inside = near.some(
        (o) => x > o.minX - 0.3 && x < o.maxX + 0.3 && z > o.minZ - 0.3 && z < o.maxZ + 0.3,
      );
      if (!inside) out.push({ x, y: 0, z });
    }
  });
  covers.set(level, out);
  return out;
}

/** True when a spot is hidden from the officer. */
function hidden(world: World, p: Vec3): boolean {
  return !lineOfSight(world, above(world, p, CHEST_Y), eyeOf(world.officer));
}

/** The nearest hidden spot, optionally closer to the officer than `closerThan`. */
function pickCover(world: World, from: Vec3, closerThan = Infinity): Vec3 | null {
  const o = world.officer.pos;
  // One man to a corner: two behind the same car would stand in each other.
  const taken = allSuspects(world).flatMap((x) =>
    x !== world.driver && x.shooter?.cover && x.state === 'armed' ? [x.shooter.cover, x.pos] : [],
  );
  let best: Vec3 | null = null;
  let bestD = Infinity;
  for (const c of coverPoints(world.level)) {
    const d = dist2d(c, from);
    if (d > SHOOT.coverRange) continue;
    const toOfficer = dist2d(c, o);
    if (toOfficer < 4 || toOfficer >= closerThan) continue;
    if (d >= bestD || taken.some((p) => dist2d(p, c) < SHOOT.apart) || !hidden(world, c)) continue;
    best = c;
    bestD = d;
  }
  return best;
}

/** A spot beside the cover he can see the officer from (the peek). */
function pickPeek(world: World, c: Vec3): Vec3 | null {
  const o = world.officer.pos;
  const ax = o.x - c.x;
  const az = o.z - c.z;
  const l = Math.hypot(ax, az) || 1;
  // Sideways first (lean round the corner), then a half step toward him.
  for (const s of [0.8, -0.8, 1.2, -1.2]) {
    const p = { x: c.x + (-az / l) * s, y: 0, z: c.z + (ax / l) * s };
    if (!hidden(world, p)) return p;
  }
  const p = { x: c.x + (ax / l) * 0.7, y: 0, z: c.z + (az / l) * 0.7 };
  return hidden(world, p) ? null : p;
}

const rr = (w: World, [a, b]: readonly [number, number]) => w.rng.range(a, b);

/**
 * A shooter's style (the cartel call gives each suspect his own): the default hides and peeks; a
 * `rusher` charges across the open and fires from his feet, reloading where he stands; a `holdout`
 * digs in behind one piece of cover with extra magazines and never moves up.
 */
export function styleOf(world: World, d: Driver): 'rusher' | 'holdout' | undefined {
  return d.extra ? d.extra.style : world.incident.roles.driver.style;
}

/** How close a rusher gets before he stops to fire. */
const RUSH_STOP = 7;
const RUSH_LINES = ["I don't do cover! Cover is for interns!", 'Here I come, officer!', 'Stand still!'];
const HOLD_LINES = ["I'm not moving! This is my spot!", 'Come and get me!', 'I got all night!'];

export function shooterOf(world: World, d: Driver): Shooter {
  if (!d.shooter) {
    d.shooter = {
      phase: 'toCover',
      until: 0,
      cover: null,
      peekAt: null,
      rounds: SHOOT.magSize,
      mags: Math.round(rr(world, SHOOT.mags)),
      left: 0,
      nerve: rr(world, SHOOT.nerve),
      hp: d.hp,
      peekT: 0,
      friendsDown: 0,
    };
    const style = styleOf(world, d);
    if (style === 'holdout') {
      d.shooter.mags += 2;
      d.shooter.nerve += 30;
    } else if (style === 'rusher') {
      d.shooter.mags += 1;
      d.shooter.nerve += 40;
      d.shooter.phase = 'advance';
    }
    driverSay(
      world,
      world.rng.pick(
        style === 'rusher'
          ? RUSH_LINES
          : style === 'holdout'
            ? HOLD_LINES
            : ['Cover! Get to cover!', "He's a cop! Light him up!", 'Nobody move!'],
      ),
      true,
    );
  }
  return d.shooter;
}

/** How many of the call's suspects are down (for nerve). */
function downCount(world: World): number {
  const all = [world.driver, ...world.extras];
  return all.filter((x) => x.state === 'down' || x.state === 'cuffed').length;
}

/** Two officers who can both see him, from different sides: that is what splitting up is for. */
function flanked(world: World, d: Driver): boolean {
  if (world.officers.length < 2) return false;
  const at = onDuty(world).flatMap((o) =>
    dist2d(o.pos, d.pos) < SHOOT.flankNear && lineOfSight(world, above(world, d.pos, CHEST_Y), eyeOf(o))
      ? [Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z)]
      : [],
  );
  return at.some((a) =>
    at.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) > SHOOT.flankAngle),
  );
}

export type ShooterOut = { pose: Pose; yaw: number; moved?: boolean };

/**
 * One tick of a shooter in the 'armed' state with a gun. `fire` shoots one round at the officer.
 * Returns null when he gives up the fight this tick (the caller lets the normal state run).
 */
export function shooterTick(world: World, faceYaw: number, fire: (w: World) => void): ShooterOut | null {
  const d = world.driver;
  const s = shooterOf(world, d);
  const o = world.officer;
  // Nerve.
  if (d.hp < s.hp) {
    s.nerve -= SHOOT.hit;
    s.hp = d.hp;
    driverSay(world, world.rng.pick(SHOOTER_HIT), true);
  }
  const down = downCount(world);
  if (down > s.friendsDown) {
    s.nerve -= SHOOT.friendDown * (down - s.friendsDown);
    s.friendsDown = down;
    driverSay(world, "Man down! This ain't worth it!", true);
  }
  if (!s.flanked && flanked(world, d)) {
    s.flanked = true;
    s.nerve -= SHOOT.flanked;
    driverSay(world, world.rng.pick(SHOOTER_FLANKED), true);
  }
  if (s.nerve <= 0) {
    driverSay(world, world.rng.pick(["I'm done! I'm done!", "Don't shoot! I give up!"]), true);
    dropGun(world);
    d.shooter = undefined;
    d.compliance = Math.max(d.compliance, 80);
    d.intent = 'comply';
    setState(world, 'hands_up');
    world.events.push({ t: world.t, type: 'shooter', phase: 'surrender' });
    return null;
  }
  const t = world.t;
  const style = styleOf(world, d);
  if (style === 'rusher' && (s.phase === 'toCover' || s.phase === 'advance' || s.phase === 'inCover'))
    return rushTick(world, s, faceYaw);
  switch (s.phase) {
    case 'toCover':
    case 'advance': {
      if ((s.lost ?? 0) > 1) {
        // Nobody comes to him, so he goes to them: right up to where they are.
        if (o.alive && !lineOfSight(world, above(world, d.pos, CHEST_Y), eyeOf(o)))
          return { pose: POSES.run, yaw: chase(world, o.pos, SHOOT.run), moved: true };
        delete s.lost;
        // He fights from here, unless one of the others is already standing on the spot.
        const crowded = allSuspects(world).some(
          (x) => x !== d && x.gunOut && dist2d(x.pos, d.pos) < SHOOT.apart,
        );
        s.cover = crowded ? null : { ...d.pos };
      }
      s.cover ??= pickCover(world, d.pos, s.phase === 'advance' ? dist2d(d.pos, o.pos) - 2 : Infinity);
      if (!s.cover) {
        // Nowhere to hide: stand and fight in the open (the old behaviour, with the same tell).
        s.cover = { ...d.pos };
      }
      if (dist2d(d.pos, s.cover) > 0.35) {
        return { pose: POSES.run, yaw: chase(world, s.cover, SHOOT.run), moved: true };
      }
      s.phase = 'inCover';
      s.until = t + rr(world, SHOOT.hide);
      world.events.push({ t, type: 'shooter', phase: 'inCover' });
      return { pose: POSES.kneel, yaw: faceYaw };
    }
    case 'inCover': {
      if (s.rounds <= 0) {
        if (s.mags <= 0) return outOfAmmo(world, s, faceYaw);
        s.phase = 'reloading';
        s.until = t + SHOOT.reload;
        driverSay(world, world.rng.pick(['Reloading!', 'Cover me!']), true);
        world.events.push({ t, type: 'shooter', phase: 'reloading' });
        return { pose: POSES.kneel, yaw: faceYaw };
      }
      // The push: one shooter at a time moves up while the officer is busy or out of sight.
      const busy = o.reloadUntil > t || !lineOfSight(world, above(world, d.pos, CHEST_Y), eyeOf(o));
      if (
        t >= s.until &&
        mayAdvance(world, d) &&
        busy &&
        (dist2d(d.pos, o.pos) > 7 || (s.lost ?? 0) > 1) &&
        world.rng.next() < 0.35
      ) {
        s.phase = 'advance';
        s.cover = null;
        driverSay(world, world.rng.pick(['Moving up!', 'Flank him!']), true);
        return { pose: POSES.run, yaw: faceYaw };
      }
      if (t < s.until) return { pose: POSES.kneel, yaw: faceYaw };
      s.peekAt = pickPeek(world, s.cover!) ?? { ...s.cover! };
      s.phase = 'peek';
      s.peekT = t;
      s.left = Math.round(rr(world, SHOOT.burst));
      world.events.push({ t, type: 'shooter', phase: 'peek' });
      return { pose: POSES.aim, yaw: faceYaw };
    }
    case 'peek': {
      // He can't get to that spot, or there is nobody to see from it: he doesn't stand there for good.
      if (
        t - s.peekT > SHOOT.stale &&
        !d.burst &&
        (dist2d(d.pos, s.peekAt!) > 0.2 || !lineOfSight(world, above(world, d.pos, CHEST_Y), eyeOf(o)))
      ) {
        s.phase = 'inCover';
        s.cover = { ...d.pos };
        s.until = t;
        s.lost = (s.lost ?? 0) + 1;
        return { pose: POSES.kneel, yaw: faceYaw };
      }
      if (dist2d(d.pos, s.peekAt!) > 0.2) {
        chase(world, s.peekAt!, 2.2);
        return { pose: POSES.aim, yaw: faceYaw, moved: true };
      }
      d.fireCd -= DT;
      // The tell (plan 16 N3): aimed and visible for 0.5 to 1.0 s before every round, bursts included.
      if (
        o.alive &&
        d.flinch <= 0 &&
        s.rounds > 0 &&
        windupReady(world, d, 'fire', windupSeconds(d), d.fireCd)
      ) {
        const n = world.events.length;
        fire(world);
        // Tag his rounds with which suspect fired them (a shootout has several).
        for (let i = n; i < world.events.length; i++) {
          const e = world.events[i]!;
          if (e.type === 'shot' && world.si) e.si = world.si;
        }
        s.rounds--;
        // One blast or one long burst says what a pistol needs a few rounds for.
        s.left -= d.big ? 2 : 1;
        d.fireCd = rr(world, SHOOT.gap) + (d.big ? 0.4 : 0);
      }
      if (!d.burst && (s.left <= 0 || s.rounds <= 0 || d.flinch > 0.25)) {
        // A rusher doesn't duck: he keeps coming.
        s.phase = style === 'rusher' ? 'advance' : 'toCover';
        world.events.push({ t, type: 'shooter', phase: 'duck' });
      }
      return { pose: POSES.aim, yaw: faceYaw };
    }
    case 'reloading':
      if (t >= s.until) {
        s.mags--;
        s.rounds = SHOOT.magSize;
        s.phase = 'inCover';
        s.until = t + 0.4;
      }
      return { pose: POSES.kneel, yaw: faceYaw };
  }
}

/** A rusher: closes in across the open, stops a few metres off to fire, reloads where he stands. */
function rushTick(world: World, s: Shooter, faceYaw: number): ShooterOut | null {
  const d = world.driver;
  const o = world.officer;
  const t = world.t;
  if (s.rounds <= 0) {
    if (s.mags <= 0) return outOfAmmo(world, s, faceYaw);
    s.phase = 'reloading';
    s.until = t + SHOOT.reload;
    driverSay(world, world.rng.pick(['Reloading! Nobody look!', 'Hold on, hold on!']), true);
    world.events.push({ t, type: 'shooter', phase: 'reloading' });
    return { pose: POSES.aim, yaw: faceYaw };
  }
  const gap = dist2d(d.pos, o.pos);
  const seen = lineOfSight(world, above(world, d.pos, CHEST_Y), eyeOf(o));
  if (gap > RUSH_STOP || !seen) {
    if (s.phase !== 'advance') {
      s.phase = 'advance';
      if (world.rng.next() < 0.5) driverSay(world, world.rng.pick(RUSH_LINES), true);
    }
    return { pose: POSES.run, yaw: chase(world, o.pos, SHOOT.run * 1.1), moved: true };
  }
  s.peekAt = { ...d.pos };
  s.cover = { ...d.pos };
  s.phase = 'peek';
  s.peekT = t;
  s.left = Math.round(rr(world, SHOOT.burst));
  world.events.push({ t, type: 'shooter', phase: 'peek' });
  return { pose: POSES.aim, yaw: faceYaw };
}

/** Dry: surrender, run or charge, by nerve. */
function outOfAmmo(world: World, s: Shooter, faceYaw: number): ShooterOut | null {
  const d = world.driver;
  d.shooter = undefined;
  if (s.nerve < 40) {
    driverSay(world, "I'm out! Don't shoot!", true);
    dropGun(world);
    d.compliance = Math.max(d.compliance, 80);
    d.intent = 'comply';
    setState(world, 'hands_up');
    world.events.push({ t: world.t, type: 'shooter', phase: 'surrender' });
  } else if (s.nerve < 70) {
    driverSay(world, "I'm out! I'm out of here!", true);
    dropGun(world);
    d.intent = 'flee';
    setState(world, 'flee');
    world.events.push({ t: world.t, type: 'flee' });
    world.events.push({ t: world.t, type: 'shooter', phase: 'flee' });
  } else {
    driverSay(world, 'Screw it! Come here!', true);
    dropGun(world);
    d.intent = 'fight';
    d.mood.anger = Math.max(d.mood.anger, 90);
    setState(world, 'standing');
    world.events.push({ t: world.t, type: 'shooter', phase: 'charge' });
  }
  void faceYaw;
  return null;
}

/** Only one shooter holds the "may advance" token: the first one in cover. */
function mayAdvance(world: World, d: Driver): boolean {
  const all = [world.driver, ...world.extras];
  if (styleOf(world, d) === 'holdout') return false;
  const holder = all.find(
    (x) => x.shooter && x.state === 'armed' && x.shooter.phase !== 'peek' && !x.extra?.style,
  );
  return !holder || holder === d || holder.shooter?.phase === 'advance';
}

/** The gun is in his hand and he means it. The first round still waits for the tell. */
export function drawn(world: World, d: Driver, i: number): void {
  d.toldAt = world.t;
  world.events.push({ t: world.t, type: 'reveal', item: 'gun', ...(i > 0 || world.si ? { si: i } : {}) });
  // The one he has been holding all along is that same gun, not a second one.
  const big = bigOf(d.stage?.hold) ?? d.extra?.gun;
  if (big) d.big = big;
  endDoing(world, d, false);
  if (d.stage) delete d.stage.hold;
  d.gunOut = true;
  d.state = 'armed';
  d.t = 0;
  d.beatDone = true;
  d.fireCd = d.firstShot;
}

/** Holding a gun that everybody can see, without having aimed it at anyone yet (the stage's `hold`). */
export const holdsGun = (d: Driver): boolean => d.stage?.hold === 'pistol' || !!bigOf(d.stage?.hold);
/** The long gun a held thing is, if it is one. */
const bigOf = (hold: string | undefined): BigGun | undefined => BIG_GUNS.find((g) => g === hold);

/** A shootout call opens hot: every suspect who means to fight already has his gun out. */
export function startShootout(world: World): void {
  if (world.incident.shootout !== true || world.opts.rideAlong) return;
  [world.driver, ...world.extras].forEach((d, i) => {
    if (d.intent !== 'fight') return;
    drawn(world, d, i);
    d.exitAt = 0;
  });
}

/** Everyone still on his feet who came to fight goes for it now (a call whose shootout comes `later`). */
export function breakOut(world: World): void {
  if (!world.incident.shootout || world.opts.rideAlong) return;
  // It can be an extra's turn, and then `world.driver` is him.
  allSuspects(world).forEach((d, i) => {
    if (d.intent !== 'fight' || d.state !== 'standing' || d.beatDone || d.hp <= 0 || d.ragdoll) return;
    if (d.extra?.unarmed) return;
    drawn(world, d, i);
  });
}

/** Once a tick on such a call: one gun out, or one round fired by anybody, and it is on. */
export function updateBreakOut(world: World): void {
  if (world.incident.shootout !== 'later') return;
  let on = [world.driver, ...world.extras].some((d) => d.gunOut);
  for (let i = world.events.length - 1; !on && i >= 0 && world.events[i]!.t >= world.t - DT / 2; i--)
    on = world.events[i]!.type === 'shot';
  if (on) breakOut(world);
}
