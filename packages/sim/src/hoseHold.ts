import type { Vec3 } from '@ci/shared';
import { bowlOver, onFoot, reel, startle } from './carHit';
import { noteForce } from './combat';
import { alive as critterAlive, hurtCritter } from './critters';
import { towards } from './emsCrew';
import {
  ENGINE,
  HOSE_COOL,
  LOOSE,
  STREAMS,
  TALL,
  settle,
  up,
  untilWall,
  yell,
  type FireCrew,
  type FireMan,
} from './fireCrew';
import { dice, foamAt } from './fireWays';
import { burning, douse } from './fires';
import { hurtDog } from './k9Hurt';
import { eyeOf } from './player';
import { P, type Ragdoll } from './ragdoll/body';
import { pushBody } from './ragdoll/forces';
import { DT, type Officer, type PlayerInput, type World } from './types';
import { carPoint } from './vehicle';
import { jetAt, jetFrom, jetNear, type Jet } from './water';

/**
 * You hold the fire hose (Eric, Dec 25: "the player takes the hose, and the hose takes the player").
 * With the fire department at work, any officer can take a nozzle off the firefighter who has it, or the
 * spare one from the side of the engine. It throws water wherever they look: it puts fires out, and it puts
 * people on their backs, whoever they are, and rolls them down the road. It also pushes. The longer it is
 * open the harder it pulls, and in the end it has them: over backwards, or right across the road first.
 * Then it whips about by itself until somebody from the crew catches it.
 *
 * All of it is worked out in the tick from what the players press, like the rest of the fire department.
 */
export const HOSE = {
  /** How near a nozzle has to be to take it (m). */
  reach: 1.9,
  /** Seconds of water before it has you: on your feet, and down on one knee. */
  stand: 5,
  brace: 11,
  /** Seconds shut before it is as good as new. */
  rest: 1.8,
  /** How hard it pushes back, at first and at the end (m/s). */
  push: [0.5, 2.3],
  speed: 15.5,
  /** The hose is only so long, from the engine (m). */
  long: 17,
  /** Nearer than this (in seconds of flight) it takes people off their feet; further off they only stumble. */
  floors: 0.75,
  /** Nobody is floored again for this long (s). */
  spare: 4,
  /** How long it goes on by itself, and how long before anybody dares take hold of it. */
  whips: 6,
  dare: 2,
  /** They let you play this long after the fire is out. */
  encore: 25,
} as const;
/** The nozzle of the one who holds it: ahead of the lens, to the right of it and under it (m). */
export const NOZZLE = { ahead: 0.53, right: 0.07, down: 0.155 } as const;
/** How the nozzle fights whoever holds it: the turn and the tilt it adds to where they look (rad). */
export const nozzleFight = (load: number, t: number): { yaw: number; pitch: number } => ({
  yaw: (Math.sin(t * 5.3) * 0.26 + Math.sin(t * 11.7) * 0.12) * load * load,
  pitch: Math.sin(t * 7.1) * 0.13 * load * load,
});

/** An officer with a nozzle in their hands. */
export type HoseHold = {
  /** Whose hose it is. */
  man: number;
  /** How much it has built up, 0 to 1. */
  load: number;
  /** Water on. */
  on?: true;
  /** The use key is still down from taking it. */
  held: boolean;
  /** Health when they last looked: a hit makes them drop it. */
  hp: number;
  /** It has them: dragged this way until then. */
  drag?: { until: number; yaw: number; dir: 1 | -1 };
};
/** A hose with nobody on it. */
export type LooseHose = { man: number; x: number; z: number; yaw: number; from: number; wet: boolean };

const PEOPLE = Math.PI;
/** Room for one between two people on the same hose (m). */
const ELBOW = 0.85;
const working = (c: FireCrew | undefined): boolean => c?.phase === 'work' || c?.phase === 'soak';
export const holderOf = (world: World, man: number): Officer | undefined =>
  world.officers.find((o) => o.hose?.man === man);
const looseOf = (c: FireCrew, man: number): LooseHose | undefined => c.loose?.find((l) => l.man === man);
/** Somebody has this one, or nobody at all does: it is not in its own man's hands. */
export const offHand = (world: World, c: FireCrew, man: number): boolean =>
  !!holderOf(world, man) || !!looseOf(c, man);
const oiOf = (world: World, o: Officer) => {
  const oi = world.officers.indexOf(o);
  return oi > 0 ? { oi } : {};
};

/** The nozzle this officer could take now: one out of a firefighter's hands, or the spare one on the engine. */
export function hoseToTake(world: World, o: Officer = world.officer): number | null {
  const c = world.fireCrew;
  if (!c || !working(c) || !o.alive || o.seated || o.hose || o.ext || o.strip || o.carry || o.ai) return null;
  let best: number | null = null;
  let bestD: number = HOSE.reach;
  for (const i of STREAMS) {
    const m = c.men[i];
    if (!m || m.gone || offHand(world, c, i) || (m.act !== 'hose' && m.act !== 'whip')) continue;
    // (The man on the roof with the big gun keeps it.)
    if (m.up) continue;
    const d = Math.hypot(m.pos.x - o.pos.x, m.pos.z - o.pos.z);
    if (d < bestD) [bestD, best] = [d, i];
  }
  if (best !== null) return best;
  const car = world.cars.find((x) => x.id === ENGINE);
  if (!car || world.t - c.since < 2) return null;
  const spare = [LOOSE, 1, 3].find((i) => {
    const m = c.men[i];
    return m && !offHand(world, c, i) && m.act !== 'hose' && m.act !== 'whip' && !(m.gone && m.outAt > 0);
  });
  if (spare === undefined) return null;
  const half = car.half ?? { x: 1.15, z: 3.6 };
  const by = [1, -1].map((s) => carPoint(car, { x: s * (half.x + 0.5), z: 0.3 }));
  return by.some((p) => Math.hypot(p.x - o.pos.x, p.z - o.pos.z) < 1.5) ? spare : null;
}

/** The use key beside a nozzle. */
export function takeHose(world: World): boolean {
  const o = world.officer;
  const man = hoseToTake(world, o);
  if (man === null) return false;
  const c = world.fireCrew!;
  o.hose = { man, load: 0, held: true, hp: o.hp };
  o.weapon = 0;
  c.men[man]!.path = [];
  delete c.men[man]!.spin;
  world.events.push({ t: world.t, type: 'hose', phase: 'take', man, ...oiOf(world, o) });
  c.nextYell = world.t + 2;
  tell(world, c, 'lend', man);
  return true;
}

/** Whoever of them has something to say about it: the man himself, the one behind him, or the captain. */
function tell(
  world: World,
  c: FireCrew,
  when: 'lend' | 'lean' | 'flung' | 'back' | 'mine',
  man: number,
): void {
  const who = [man, man + 1, 0].filter((i) => c.men[i] && up(c.men[i]!) && !c.men[i]!.up);
  if (!who.length) return;
  const first = dice(world, (rng) => rng.next()) < 0.6 ? 0 : 1;
  const order = [...who.slice(first), ...who.slice(0, first)];
  for (const i of order) if (yell(world, c, i, when)) return;
}

/** Out of their hands. `how`: handed back, dropped with the water on, or it tore itself loose. */
export function letGo(world: World, o: Officer, how: 'back' | 'dropped' | 'flung'): void {
  const h = o.hose;
  if (!h) return;
  delete o.hose;
  const c = world.fireCrew;
  if (!c) return;
  const m = c.men[h.man];
  world.events.push({ t: world.t, type: 'hose', phase: how, man: h.man, ...oiOf(world, o) });
  if (!working(c)) return;
  const near = m && up(m) && Math.hypot(m.pos.x - o.pos.x, m.pos.z - o.pos.z) < 2.6;
  if (how === 'back' && near && c.fight === 'hoses') {
    tell(world, c, 'back', h.man);
    if (m.spot) m.path = [{ ...m.spot }];
    return;
  }
  (c.loose ??= []).push({
    man: h.man,
    x: o.pos.x - Math.sin(o.yaw) * 0.5,
    z: o.pos.z - Math.cos(o.yaw) * 0.5,
    yaw: o.yaw + PEOPLE,
    from: world.t,
    wet: how !== 'back',
  });
  if (how === 'flung') tell(world, c, 'flung', h.man);
}

/**
 * Before the officer acts: what the keys do with a nozzle in their hands. Fire opens it, use gives it back,
 * and nothing else gets done with both hands full.
 */
export function holdHose(world: World, input: PlayerInput): PlayerInput {
  const o = world.officer;
  const h = o.hose;
  if (!h) return input;
  // Hit by something, or on the ground, or the water is off: it is out of their hands.
  if (!working(world.fireCrew) || !o.alive || o.away || o.seated || o.hp < h.hp - 0.5) {
    letGo(world, o, o.away ? 'back' : 'dropped');
    return input;
  }
  h.hp = o.hp;
  if (input.interact && !h.held && !h.drag) {
    letGo(world, o, 'back');
    o.lastInteract = true;
    return input;
  }
  h.held = input.interact;
  if (input.fire || h.drag) h.on = true;
  else delete h.on;
  o.weapon = 0;
  const { weapon: _w, trunkGun: _g, ...rest } = input;
  return {
    ...rest,
    ...(h.drag ? { move: { x: 0, z: 0 } } : {}),
    sprint: false,
    aim: false,
    fire: false,
    reload: false,
    interact: false,
    aid: false,
    shove: false,
    kick: false,
    peek: false,
    jump: false,
  };
}

/** For the hint bar. */
export function hoseHint(world: World): string | null {
  const h = world.officer.hose;
  if (!h) return hoseToTake(world) === null ? null : 'F  Take the hose';
  if (h.drag) return 'It has you!';
  if (h.load < 0.3) return 'FIRE  Spray   C  Kneel, to hold it longer   F  Give it back';
  const n = Math.round(h.load * 10);
  const bar = `${'■'.repeat(n)}${'□'.repeat(10 - n)}`;
  return h.load > 0.65 ? `It's getting away from you! Let up!  ${bar}` : `It pulls  ${bar}`;
}

/** How an officer's nozzle points, and the water out of it. `load` shakes it about. */
function jetOf(world: World, o: Officer, h: HoseHold): Jet {
  const eye = eyeOf(o);
  const t = world.t;
  const fight = nozzleFight(h.load, t);
  const yaw = h.drag ? h.drag.yaw + PEOPLE : o.yaw + PEOPLE + fight.yaw;
  const pitch = h.drag
    ? 0.35 + Math.sin(t * 9) * 0.3
    : Math.max(-1.2, Math.min(1.2, o.pitch + 0.13 + fight.pitch));
  // People face the other way round from officers: right of the lens is this.
  const [s, k] = [Math.sin(yaw), Math.cos(yaw)];
  const out = NOZZLE.ahead * Math.cos(o.pitch);
  return jetFrom(
    {
      x: eye.x + s * out - k * NOZZLE.right,
      y: Math.max(0.2 + o.pos.y, eye.y - NOZZLE.down + NOZZLE.ahead * Math.sin(o.pitch)),
      z: eye.z + k * out + s * NOZZLE.right,
    },
    yaw,
    pitch,
    HOSE.speed,
  );
}

/** One tick of every hose that is not in a firefighter's hands. The water of the rest is `fireCrew.ts`'s. */
export function updateHoses(world: World, c: FireCrew): void {
  if (!working(c)) {
    delete c.loose;
    for (const o of world.officers) if (o.hose) letGo(world, o, 'back');
    return;
  }
  // The fun is over some time after the fire is.
  if (c.phase === 'soak' && world.t - c.since > HOSE.encore)
    for (const o of world.officers)
      if (o.hose) {
        tell(world, c, 'mine', o.hose.man);
        letGo(world, o, 'back');
      }
  for (const o of world.officers) if (o.hose) held(world, c, o, o.hose);
  for (const l of [...(c.loose ?? [])]) whip(world, c, l);
  if (c.loose && !c.loose.length) delete c.loose;
}

function held(world: World, c: FireCrew, o: Officer, h: HoseHold): void {
  // It only reaches so far.
  const car = world.cars.find((x) => x.id === ENGINE);
  const from = car?.pos ?? c.base;
  const d = Math.hypot(o.pos.x - from.x, o.pos.z - from.z);
  if (d > HOSE.long + 4) return letGo(world, o, 'dropped');
  if (d > HOSE.long) {
    o.pos.x = from.x + ((o.pos.x - from.x) / d) * HOSE.long;
    o.pos.z = from.z + ((o.pos.z - from.z) / d) * HOSE.long;
    settle(world, o.pos);
  }
  // Nobody stands inside anybody: whoever helps hold it gives way as it comes back at them.
  for (const m of c.men) {
    const [x, z] = [m.pos.x - o.pos.x, m.pos.z - o.pos.z];
    const near = Math.hypot(x, z);
    if (m.gone || m.up || !up(m) || near >= ELBOW) continue;
    const k = near < 0.01 ? 1 : ELBOW / near;
    m.pos.x = o.pos.x + (near < 0.01 ? ELBOW : x * k);
    m.pos.z = o.pos.z + z * k;
    settle(world, m.pos);
  }
  if (!h.on) {
    h.load = Math.max(0, h.load - DT / HOSE.rest);
    return;
  }
  const was = h.load;
  h.load = Math.min(1, h.load + DT / (o.crouch ? HOSE.brace : HOSE.stand));
  if (was < 0.55 && h.load >= 0.55) tell(world, c, 'lean', h.man);
  const jet = jetOf(world, o, h);
  spray(world, c, jet, h.man, o);
  const l = Math.hypot(jet.vx, jet.vz) || 1;
  const back = { x: -jet.vx / l, z: -jet.vz / l };
  if (h.drag) {
    h.drag.yaw += h.drag.dir * 2.4 * DT;
    move(world, o, Math.sin(h.drag.yaw) * 4.4, Math.cos(h.drag.yaw) * 4.4);
    if (world.t < h.drag.until) return;
    return flung(world, o, { x: Math.sin(h.drag.yaw), z: Math.cos(h.drag.yaw) });
  }
  const [a, b] = HOSE.push;
  const shove = (a + (b - a) * h.load * h.load) * (o.crouch ? 0.3 : 1);
  move(world, o, back.x * shove, back.z * shove);
  if (h.load < 1) return;
  // It has them now. Over backwards at once, or across the road first.
  const roll = dice(world, (rng) => [rng.next(), rng.next()]);
  if (roll[0]! < 0.45) return flung(world, o, back);
  h.drag = {
    until: world.t + 1.1 + roll[1]! * 0.7,
    yaw: Math.atan2(back.x, back.z),
    dir: roll[1]! < 0.5 ? 1 : -1,
  };
  world.events.push({ t: world.t, type: 'hose', phase: 'drag', man: h.man, ...oiOf(world, o) });
}

function move(world: World, o: Officer, vx: number, vz: number): void {
  o.pos.x += vx * DT;
  o.pos.z += vz * DT;
  settle(world, o.pos);
}

function flung(world: World, o: Officer, dir: { x: number; z: number }): void {
  letGo(world, o, 'flung');
  const id = `officer:${world.officers.indexOf(o)}`;
  const p = onFoot(world).find((q) => q.id === id);
  if (p) bowlOver(world, p, dir, 7, 'hose');
}

/** Nobody has hold of it: it thrashes round on the ground until one of them does. */
function whip(world: World, c: FireCrew, l: LooseHose): void {
  const s = world.t - l.from;
  const m = c.men[l.man];
  const drop = () => (c.loose = c.loose!.filter((x) => x !== l));
  const wanted = c.fight === 'hoses' || c.fight === 'foam';
  if (s > HOSE.whips || (s > 3 && !wanted)) return void drop();
  if (
    m &&
    up(m) &&
    wanted &&
    s > (l.wet ? HOSE.dare : 0.2) &&
    Math.hypot(m.pos.x - l.x, m.pos.z - l.z) < 1.1
  ) {
    drop();
    m.path = m.spot ? [{ ...m.spot }] : [];
    return;
  }
  if (!l.wet) return;
  l.yaw += (Math.sin(s * 3.1 + l.man) * 7 + Math.sin(s * 7.3) * 5) * DT;
  // It goes backwards, like anything with a jet on the front of it.
  const at: Vec3 = { x: l.x - Math.sin(l.yaw) * 1.6 * DT, y: 0, z: l.z - Math.cos(l.yaw) * 1.6 * DT };
  settle(world, at);
  l.x = at.x;
  l.z = at.z;
  const nose = { x: l.x, y: 0.35 + Math.abs(Math.sin(s * 8)) * 0.4, z: l.z };
  spray(world, c, jetFrom(nose, l.yaw, 0.5 + Math.sin(s * 5) * 0.35, 9.5), l.man);
}

const LIMP_TALL = 0.6;
/** Water from a hose of ours: what it wets, whom it floors and whom it rolls along. */
function spray(world: World, c: FireCrew, jet: Jet, man: number, by?: Officer): void {
  let { end, hit } = untilWall(world, c, jet);
  const l = Math.hypot(jet.vx, jet.vz) || 1;
  const dir = { x: jet.vx / l, z: jet.vz / l };
  // The first one in its way takes it.
  let first: ReturnType<typeof onFoot>[number] | undefined;
  for (const p of onFoot(world)) {
    if (p.kind === 'officer' && world.officers[p.i] === by) continue;
    const near = jetNear(jet, p.pos, TALL, end);
    if (near.d > 0.5 || near.t < 0.02) continue;
    end = near.t;
    hit = true;
    first = p;
  }
  const wet = (c.doused ??= {});
  if (first && (wet[first.id] ?? 0) <= world.t) {
    const id = first.id;
    const at = { ...first.pos };
    const e = { t: world.t, type: 'soaked' as const, at, dir: { ...dir, y: 0 } };
    if (first.kind === 'officer') world.events.push({ ...e, ...(first.i ? { oi: first.i } : {}) });
    else if (first.kind === 'fire') world.events.push({ ...e, man: first.i });
    if (first.kind === 'suspect' && by) noteForce(world, 'hose');
    if (end < HOSE.floors) {
      wet[id] = world.t + HOSE.spare;
      bowlOver(world, first, dir, 7 - end * 4, 'hose');
      const m = first.kind === 'fire' ? c.men[first.i] : undefined;
      if (m && by) tellHit(world, c, first.i);
    } else {
      wet[id] = world.t + 0.8;
      reel(world, id, dir, 2.6);
      startle(world, first);
    }
  }
  // Whoever is down already goes along the road with it.
  const land = jetAt(jet, end);
  const limp = (rd: Ragdoll | null | undefined) => {
    if (!rd) return;
    const [x, z] = [rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!];
    const near = jetNear(jet, { x, z }, LIMP_TALL, end);
    const d = Math.min(near.d, Math.hypot(land.x - x, land.z - z) - 0.4);
    if (d < 0.6 && near.t > 0.03) pushBody(rd, { x: dir.x, y: 0.22, z: dir.z }, 0.42);
  };
  for (const [id, b] of Object.entries(world.bodies ?? {}))
    if (!by || id !== `officer:${world.officers.indexOf(by)}`) limp(b.rd);
  for (const d of [world.driver, ...world.extras]) limp(d.ragdoll);
  for (const a of world.critters?.list ?? []) {
    const id = `critter:${a.id}`;
    if (!critterAlive(a) || (wet[id] ?? 0) > world.t) continue;
    if (Math.min(jetNear(jet, a, 0.4, end).d, Math.hypot(land.x - a.x, land.z - a.z)) > 0.6) continue;
    wet[id] = world.t + 1.5;
    hurtCritter(world, a.id, 'punch', { ...dir, y: 0.4 }, undefined, 0);
  }
  const dog = world.k9 && !world.k9.down ? world.k9.dog.pos : null;
  if (dog && (wet.dog ?? 0) <= world.t && jetNear(jet, dog, 0.6, end).d < 0.55) {
    wet.dog = world.t + HOSE.spare;
    hurtDog(world, 'punch', 'body', { ...dir, y: 0.3 }, undefined, 'officer', 0);
  }
  if (c.fight === 'foam') foamAt(world, land.x, land.z);
  // Straight through the flames counts too: people aim at what they see burning, not at the road under it.
  const lit = (world.fires ?? []).find(
    (f) => burning(f) && jetNear(jet, f, 0.5 + f.size, end).d < f.size * 0.7,
  );
  const wets = lit ?? land;
  douse(world, wets.x, wets.z, HOSE_COOL * DT * (by ? 4 : 1));
  c.jets.push({
    ...jet,
    man,
    t: end,
    ...(hit ? { hit } : {}),
    ...(by ? { by: world.officers.indexOf(by) } : {}),
  });
  if (c.said.includes(-1)) return;
  c.said.push(-1);
  world.events.push({ t: world.t, type: 'fireCrew', phase: 'water' });
}
/** One of their own, on his back, because of the police. */
function tellHit(world: World, c: FireCrew, i: number): void {
  if (dice(world, (rng) => rng.next()) < 0.5 && c.men[0] && up(c.men[0])) yell(world, c, 0, 'police');
  else if (!yell(world, c, i, 'police')) yell(world, c, i, null);
}

/** Where the man whose hose it is wants to be: at the elbow of whoever has it, or at the end that got away. */
export function lentTo(
  world: World,
  c: FireCrew,
  i: number,
): { to: Vec3; face: number; near: number; act: FireMan['act'] } | null {
  const o = holderOf(world, i);
  const m = c.men[i]!;
  if (o) {
    const yaw = o.yaw + PEOPLE;
    // To the left of them and a bit behind, out of the picture's way and the water's.
    const at = (side: number): Vec3 => ({
      x: o.pos.x + Math.sin(yaw + side * 2.1) * 1.5,
      y: 0,
      z: o.pos.z + Math.cos(yaw + side * 2.1) * 1.5,
    });
    const [a, b] = [at(1), at(-1)];
    const to =
      Math.hypot(a.x - m.pos.x, a.z - m.pos.z) < Math.hypot(b.x - m.pos.x, b.z - m.pos.z) + 0.4 ? a : b;
    return { to, face: towards(m.pos, o.pos), near: 0.35, act: o.hose!.load > 0.5 ? 'wave' : 'stand' };
  }
  const l = looseOf(c, i);
  if (!l) return null;
  const to = { x: l.x, y: 0, z: l.z };
  const early = l.wet && world.t - l.from < HOSE.dare;
  return { to, face: towards(m.pos, to), near: early ? 2.6 : 0.5, act: early ? 'panic' : 'stand' };
}

/** For the picture: every nozzle that is not in its own man's hands. */
export type HeldHose = {
  man: number;
  x: number;
  z: number;
  yaw: number;
  oi?: number;
  load?: number;
  on?: true;
};
const cm = (v: number) => Math.round(v * 100) / 100;
export function hoseFrame(world: World, c: FireCrew): { held?: HeldHose[] } {
  const held: HeldHose[] = world.officers.flatMap((o, oi) =>
    o.hose
      ? [
          {
            man: o.hose.man,
            x: cm(o.pos.x),
            z: cm(o.pos.z),
            yaw: cm(o.yaw + PEOPLE),
            oi,
            load: cm(o.hose.load),
            ...(o.hose.on ? { on: true as const } : {}),
          },
        ]
      : [],
  );
  for (const l of c.loose ?? [])
    held.push({
      man: l.man,
      x: cm(l.x),
      z: cm(l.z),
      yaw: cm(l.yaw),
      ...(l.wet ? { on: true as const } : {}),
    });
  return held.length ? { held } : {};
}
