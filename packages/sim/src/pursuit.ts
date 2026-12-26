import type { Vec3 } from '@ci/shared';
import { CAR_HALF, newCar } from './vehicle';
import { DT, type Pursuit, type Vehicle, type World } from './types';
import { CHASE_CAST, PURSUIT_LINES, pick, runnerFor, type Cue } from './pursuitLines';
import { crashPose, crashTargets, planCrash } from './pursuitCrash';
import { poseAt, railOf, spikePoints, type Rail } from './pursuitRail';
import { GAP_S, STOP_GAP, planOf, sideAt, spotAt, styleFor, type Plan, type Style } from './pursuitStyles';

export * from './pursuitLines';
export { RUN_SPEED, spikePoints, type SpikePoint } from './pursuitRail';
export { pursuitYield } from './pursuitTraffic';
export { GAP_S, lawnFor, planOf, type Style } from './pursuitStyles';
export { crashTargets, IMPACT_SPEED, CRASH_CLEAR, type CrashTarget } from './pursuitCrash';

/**
 * The pursuit (trunk and spikes plan, step K3). Other units are chasing a runner through town and
 * ask the player to get a spike strip across the road ahead of it.
 *
 * The runner and the patrol cars behind it are cars on rails, not free physics: they follow the
 * spike point's path down the middle of the road on a speed curve worked out once, so the runner
 * reaches the strip exactly when the countdown says, the cars behind hold their gaps and never
 * touch, and both co-op players see the same thing. The radio lines come from here too, in order.
 *
 * No dice from the world are used: everything is picked from the pursuit's own seed.
 */

/** How hard a car on its rims slows down (m/s²). */
const RIM_BRAKE = 8;
/** Seconds from the request to the runner reaching the spike point. */
export const PURSUIT_S = 60;
/** Past the spike point by this much with its tyres whole, the runner has got through (m). */
const MISSED_AFTER = 12;
/** Having got past, how much further it gets before it crashes on its own (m). */
const MISSED_RUN = 45;
/** The slowest a car on its rims rolls while there is still road (m/s). */
const RIM_COAST = 11;

function say(world: World, p: Pursuit, cue: Cue, who: number, vars: Record<string, string> = {}): void {
  const table = PURSUIT_LINES[cue];
  const unit = table[p.units[who % p.units.length]!]
    ? p.units[who % p.units.length]!
    : Object.keys(table)[0]!;
  const lines = table[unit]!;
  let text = lines[pick(p.seed, p.said, lines.length)]!;
  for (const [k, v] of Object.entries({ what: p.what, ...vars })) text = text.replace(`{${k}}`, v);
  p.said += 1;
  world.events.push({ t: world.t, type: 'radio', text, from: unit.toUpperCase() });
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Starts a pursuit toward a spike point: the runner will reach it `countdown` seconds from now.
 * Returns false when the level has no such point or a pursuit is already running.
 */
export function startPursuit(
  world: World,
  opts: { point: string; seed: number; countdown?: number; style?: Style },
): boolean {
  const point = spikePoints(world.level).find((p) => p.id === opts.point);
  if (!point || (world.pursuit && world.pursuit.phase !== 'over')) return false;
  const rail = railOf(world.level, point);
  const runner = runnerFor(opts.seed);
  // Unit 14, plus one or two of the others.
  const others = CHASE_CAST.slice(1);
  const first = pick(opts.seed, 2, others.length);
  const units: string[] = ['Unit 14', others[first]!];
  if (pick(opts.seed, 3, 2))
    units.push(others[(first + 1 + pick(opts.seed, 4, others.length - 1)) % others.length]!);
  const style = opts.style ?? styleFor(world.level, point, opts.seed, units.length);
  const tAt = planOf(world.level, point, style, units.length)?.tAt ?? rail.tAt;
  const hitAt = world.t + Math.max(opts.countdown ?? PURSUIT_S, tAt + 6);
  world.pursuit = {
    point: point.id,
    seed: opts.seed,
    startedAt: world.t,
    hitAt,
    enterAt: hitAt - tAt,
    style,
    phase: 'coming',
    what: runner.what,
    color: runner.color,
    units,
    said: 0,
    cues: 0,
    leg: 0,
  };
  world.events.push({ t: world.t, type: 'pursuit', phase: 'coming', point: point.id });
  return true;
}

const RUNNER_ID = 'runner';
const chaserId = (i: number) => `chase${i}`;
/** Cars that belong to the pursuit (the runner first, then the line behind it). */
export function pursuitCars(world: World): Vehicle[] {
  return world.cars.filter((c) => c.rail !== undefined);
}

function place(car: Vehicle, rail: Rail, s: number, speed: number, side = 0, lean = 0): void {
  const p = poseAt(rail, s);
  car.pos.x = p.x + Math.cos(p.yaw) * side;
  car.pos.z = p.z - Math.sin(p.yaw) * side;
  car.yaw = p.yaw + lean;
  car.speed = speed;
  car.rail = s;
}

/** Whether a laid strip crosses the path between `from` and `to` metres along it. */
function stripAhead(world: World, rail: Rail, from: number, to: number): boolean {
  const strips = world.strips ?? [];
  if (!strips.length) return false;
  for (let s = from; s <= to; s += 1) {
    const p = poseAt(rail, s);
    for (const st of strips) {
      const dx = st.b.x - st.a.x;
      const dz = st.b.z - st.a.z;
      const k = Math.max(
        0,
        Math.min(1, ((p.x - st.a.x) * dx + (p.z - st.a.z) * dz) / (dx * dx + dz * dz || 1)),
      );
      // A wheel either side of the centre line: near enough is under a tyre.
      if (Math.hypot(p.x - st.a.x - dx * k, p.z - st.a.z - dz * k) < 0.75) return true;
    }
  }
  return false;
}

const once = (p: Pursuit, bit: number): boolean => {
  if (p.cues & (1 << bit)) return false;
  p.cues |= 1 << bit;
  return true;
};

/** Moves the pursuit on one tick: brings the cars in, drives them, talks on the radio, ends it. */
export function updatePursuit(world: World): void {
  const p = world.pursuit;
  if (!p || p.phase === 'over') return;
  const point = spikePoints(world.level).find((x) => x.id === p.point);
  if (!point) return;
  const rail = railOf(world.level, point);
  // (A chase from before the styles has none.)
  const plan = (planOf(world.level, point, p.style ?? 'plain', p.units.length) ??
    planOf(world.level, point, 'plain', p.units.length))!;
  const tau = world.t - p.enterAt;
  const left = p.hitAt - world.t;
  const cars = pursuitCars(world);
  const runner = cars.find((c) => c.id === RUNNER_ID);

  // The radio before anything is in sight.
  if (p.phase === 'coming') {
    if (world.t - p.startedAt >= 5 && once(p, 0))
      say(world, p, 'coming', 0, { street: rail.legs[0]!.street });
    if (left <= 40 && left > plan.tAt + 8 && once(p, 1)) say(world, p, 'wait', 1);
    if (left <= 26 && left > plan.tAt + 8 && once(p, 2)) say(world, p, 'wait', 2);
  }
  if (p.phase === 'coming' && tau >= 0) {
    p.phase = 'chase';
    const car = newCar(RUNNER_ID, { x: rail.x[0]!, y: 0, z: rail.z[0]! }, 0, false);
    car.color = p.color;
    car.rail = 0;
    world.cars.push(car);
    world.events.push({ t: world.t, type: 'pursuit', phase: 'chase', point: p.point });
    const leg = rail.legs[0]!;
    say(world, p, 'enter', 1, { street: leg.street, way: cap(leg.way) });
  }
  if (p.phase === 'coming') return;

  // The line of patrol cars joins one by one, each a gap behind the last.
  p.units.forEach((_u, i) => {
    if (tau < GAP_S * (i + 1) || world.cars.some((c) => c.id === chaserId(i)) || p.stop) return;
    const car = newCar(chaserId(i), { x: rail.x[0]!, y: 0, z: rail.z[0]! }, 0, true);
    car.lights = true;
    car.siren = true;
    car.rail = 0;
    world.cars.push(car);
  });
  const line = [RUNNER_ID, ...p.units.map((_u, i) => chaserId(i))]
    .map((id) => world.cars.find((c) => c.id === id))
    .filter((c): c is Vehicle => !!c);

  if (!p.stop) {
    // On the timetable: the runner, then each car the same journey a little later.
    line.forEach((car) => {
      const i = car.id === RUNNER_ID ? -1 : Number(car.id.slice(5));
      const at = spotAt(i < 0 ? plan.runner : plan.units[i]!, tau);
      const u = at.s;
      // Coming up to the end of the road they close up behind the runner instead of piling into it.
      const k = Math.max(0, Math.min(1, (u - (rail.total - 60)) / 60));
      const s = u - STOP_GAP * (i + 1) * k * k * (3 - 2 * k);
      const before = car.rail ?? 0;
      place(car, rail, s, (s - before) / DT, at.side, at.lean);
    });
    scene(world, p, plan, line, tau);
    const rs = runner?.rail ?? 0;
    // Each new street, called out as the runner turns onto it.
    while (p.leg + 1 < rail.legs.length && rs >= rail.legs[p.leg + 1]!.s + 4) {
      p.leg += 1;
      const leg = rail.legs[p.leg]!;
      if (p.phase === 'chase' && left > 11 && tau < plan.cues.say1 - 2.5)
        say(world, p, 'turn', p.leg, { street: leg.street, way: cap(leg.way) });
    }
    if (p.phase === 'chase') {
      // (In the middle of his little scene nobody is counting.)
      const busy = tau > plan.cues.say1 - 3;
      if (left <= 10 && !busy && once(p, 3)) say(world, p, 'ten', 0);
      if (left <= 7 && !busy && once(p, 4)) say(world, p, 'seven', 1);
      if (left <= 3 && once(p, 5)) say(world, p, 'three', 0);
    }
    if (runner?.flats) {
      // Tyres gone: everything brakes. The cars behind stop short of the strip, in a line.
      p.phase = 'spiked';
      p.stop = brakeLine(world, line, rs + 1.5);
      world.events.push({ t: world.t, type: 'pursuit', phase: 'spiked', point: p.point });
      say(world, p, 'spiked', pick(p.seed, 9, 2));
    } else if (
      p.phase === 'chase' &&
      rs > rail.sAt + MISSED_AFTER &&
      !stripAhead(world, rail, rs, rail.total)
    ) {
      p.phase = 'missed';
      world.events.push({ t: world.t, type: 'pursuit', phase: 'missed', point: p.point });
      say(world, p, 'missed', 0);
    }
    if (p.phase === 'missed' && runner && rs > rail.sAt + MISSED_RUN) {
      // Past the strip and a couple of blocks on: he loses it on his own, into the next thing going.
      const into = planCrash(world, p, runner);
      if (into) {
        p.crash = into;
        p.stop = brakeLine(world, line, rs + 6);
        return;
      }
    }
    if (rs >= rail.total - 0.01 && line.every((c) => c.speed < 0.05)) finish(world, p, line);
    return;
  }

  // Braking after the strip: each car on its own curve down to a stop, a little askew.
  const dt = world.t - p.stop.at;
  let moving = false;
  line.forEach((car, n) => {
    const st = p.stop!.cars[n];
    if (!st) return;
    if (n === 0 && (p.crashed || p.crash || p.phase === 'spiked')) {
      if (!p.crashed && runAtWall(world, p, car, rail)) moving = true;
      return;
    }
    const tStop = st.v0 / st.a;
    const tt = Math.min(dt, tStop);
    const s = Math.min(rail.total, st.s0 + st.v0 * tt - 0.5 * st.a * tt * tt);
    const v = Math.max(0, st.v0 - st.a * tt);
    if (v > 0.05) moving = true;
    const off = sideAt(n ? plan.units[Number(car.id.slice(5))]! : plan.runner, s);
    place(car, rail, s, v, off.side, off.lean);
    // They do not stop neatly: each ends up a bit sideways, the runner most of all.
    const done = 1 - v / st.v0;
    const skew = (n === 0 ? 0.5 : 0.22) * (n % 2 ? -1 : 1) * done * done;
    car.yaw += skew;
    const side = (n === 0 ? 0.9 : 0.7) * (n % 2 ? 1 : -1) * done * done;
    car.pos.x += Math.cos(car.yaw) * side;
    car.pos.z -= Math.sin(car.yaw) * side;
  });
  if (!moving) finish(world, p, line);
}

/** What goes on in his scene: the radio, the bump, the grass, the indicator. */
function scene(world: World, p: Pursuit, plan: Plan, line: Vehicle[], tau: number): void {
  const { say1, say2, hit, hitSpeed, blink } = plan.cues;
  const [runner, first] = line;
  if (p.phase === 'chase' && plan.style !== 'plain') {
    if (tau >= say1 && once(p, 6)) say(world, p, `${plan.style}1`, 0);
    if (tau >= say2 && once(p, 7)) say(world, p, `${plan.style}2`, 0);
  }
  if (runner && blink) {
    if (tau >= blink[0] && tau < blink[1]) runner.blink = 1;
    else delete runner.blink;
  }
  if (runner && plan.grass) {
    const s = runner.rail ?? 0;
    for (const c of line) delete c.mud;
    if (s > plan.grass[0] && s < plan.grass[1]) runner.mud = true;
    const f = first?.rail ?? 0;
    if (first && f > plan.grass[0] && f < plan.grass[1]) first.mud = true;
  }
  if (hit !== undefined && runner && first && tau >= hit && once(p, 8)) {
    // Into the front of the first car, tail first.
    const z = CAR_HALF.z;
    const at = {
      x: runner.pos.x - Math.sin(runner.yaw) * z,
      y: 0,
      z: runner.pos.z - Math.cos(runner.yaw) * z,
    };
    bend(runner, 0.2, -z, 0.85);
    bend(first, -0.25, z, 1);
    p.ram = { x: at.x, z: at.z, t: world.t, into: first.id };
    world.events.push({
      t: world.t,
      type: 'rammed',
      id: runner.id,
      into: first.id,
      pos: at,
      speed: hitSpeed ?? 9,
    });
  }
}

/** A dent in a car's bodywork: where on it (its left, its front), and how deep (0 to 1). */
export function bend(car: Vehicle, x: number, z: number, deep: number): void {
  car.dents = [...(car.dents ?? []), { x, z, deep }].slice(-6);
}

/** The cars behind brake to a stop short of `upTo` metres along the road, a gap apart, in a line. */
function brakeLine(world: World, line: Vehicle[], upTo: number): NonNullable<Pursuit['stop']> {
  // Each car stops a gap behind the one in front, however fast it was going.
  let ahead = upTo - 3 + STOP_GAP;
  return {
    at: world.t,
    cars: line.map((car, n) => {
      const s0 = car.rail ?? 0;
      const v0 = Math.max(car.speed, 0.1);
      if (n === 0) return { s0, v0, a: RIM_BRAKE };
      const room = Math.max(0.5, ahead - STOP_GAP - s0);
      const a = Math.max(3, (v0 * v0) / (2 * room));
      ahead = s0 + (v0 * v0) / (2 * a);
      return { s0, v0, a };
    }),
  };
}

/**
 * The runner with nothing left to steer with: on its rims along the road until a building is in
 * reach, then off the road and into it. Returns false once it has stopped for good.
 */
function runAtWall(world: World, p: Pursuit, car: Vehicle, rail: Rail): boolean {
  if (!p.crash) {
    p.crash = planCrash(world, p, car) ?? undefined;
    if (!p.crash) {
      // Nothing to hit yet: it grinds on down the road, slowing.
      const v = Math.max(RIM_COAST, car.speed - 5 * DT);
      const s = Math.min(rail.total, (car.rail ?? 0) + v * DT);
      place(car, rail, s, s >= rail.total ? 0 : v);
      return s < rail.total;
    }
  }
  const pose = crashPose(p.crash, world.t - p.crash.t0);
  car.pos.x = pose.x;
  car.pos.z = pose.z;
  car.yaw = pose.yaw;
  car.speed = pose.done ? 0 : pose.speed;
  if (!pose.done) return true;
  p.crashed = true;
  bend(car, 0, CAR_HALF.z, 1);
  const target = crashTargets(world.level).find((t) => t.id === p.crash!.target)!;
  (world.crashes ??= []).push({ target: target.id, at: { ...target.at }, yaw: car.yaw, t: world.t });
  world.events.push({
    t: world.t,
    type: 'crash',
    id: car.id,
    target: target.id,
    name: target.name,
    pos: { x: target.at.x, y: 0, z: target.at.z },
    yaw: car.yaw,
    speed: pose.speed,
  });
  const lines = PURSUIT_LINES.crashed['Unit 14']!;
  const text = (target.line ?? lines[pick(p.seed, 12, lines.length)]!).replace('{name}', target.name);
  world.events.push({ t: world.t, type: 'radio', text, from: 'UNIT 14' });
  return false;
}

function finish(world: World, p: Pursuit, line: Vehicle[]): void {
  const outcome = p.phase === 'spiked' ? 'spiked' : 'missed';
  p.phase = 'over';
  p.outcome = outcome;
  p.overAt = world.t;
  const runner = line[0];
  if (runner) p.endedAt = { x: runner.pos.x, y: 0, z: runner.pos.z };
  for (const car of line) {
    car.speed = 0;
    car.siren = false;
  }
  if (outcome === 'spiked') say(world, p, 'stopped', pick(p.seed, 11, p.units.length));
  world.events.push({ t: world.t, type: 'pursuit', phase: 'over', point: p.point, outcome });
}

/** For the HUD: where to lay the strip and how long is left, while a pursuit is on its way. */
export function pursuitInfo(
  world: World,
): { at: Vec3; name: string; left: number; phase: Pursuit['phase'] } | null {
  const p = world.pursuit;
  const point = p && spikePoints(world.level).find((x) => x.id === p.point);
  if (!p || !point) return null;
  return {
    at: { x: point.at.x, y: 0, z: point.at.z },
    name: point.name,
    left: Math.max(0, p.hitAt - world.t),
    phase: p.phase,
  };
}
