import { dist2d, type Vec3 } from '@ci/shared';
import { bowlOver, onFoot } from './carHit';
import { collide } from './player';
import { solidsNearPoint } from './colliderGrid';
import { geometryNow } from './stopCar';
import { inSight } from './backup';
import { thrownOut, type EmsCall } from './ems';
import { swing } from './emsDoors';
import { medicSay } from './emsCare';
import { hurtCritter } from './critters';
import { burning, lightFire } from './fires';
import { hurtDog } from './k9Hurt';
import { say } from './dialogue/floor';
import { createRng } from './rng';
import { carPoint, outOf } from './vehicle';
import type { Vehicle, World } from './types';

/**
 * Now and then an ambulance that drives off with somebody blows up (Eric, Dec 26: "a 5% chance anytime the
 * ambulance drives away with a patient their ambulance just explodes"). Nobody did anything. Whether it does is
 * settled as it pulls away, out of the call's own seed, so co-op players and the incident video see the same
 * one. Everybody near it goes flying and gets up again, the crew included, who then walk; what is left of it
 * burns, and the fire department comes for that by itself. Never in a call that is played straight.
 */
export const BOOM = 0.05;
/** How far the bang throws people (m). */
export const BLAST = 9;
/**
 * Well down the road from where it was parked (Eric, Dec 26: "make sure it explodes a little further down the
 * road"). A road that ends first, or something in its way for this long (s): where it is by then, if that is far
 * enough at all. Somebody in its way where it was parked: it waits for them, fuse and all.
 */
export const AWAY = 28;
const AWAY_OFFICER = 34;
const ANYWAY = 16;
export const LEAST = 14;
/** An officer inside it comes out of it with at least this much health. */
const FLOOR_HP = 12;
/** The wreck is towed once nobody is looking and it is out, after this long (s). */
const TOW_S = 40;

/** The bang gets a moment to itself before dispatch says it (s). */
const BEAT = 0.8;

/** Whether the one that was called at `n` goes up, for this chance of it. */
export const blowsUp = (seed: number, n: number, chance: number): boolean =>
  createRng((seed ^ Math.imul(n + 1, 0x9e3779b1)) >>> 0).next() < chance;

const RADIO = [
  'Units be advised, Medic 7 just blew up. No, nobody touched it.',
  'Twelve, was that Medic 7? Copy. I will let billing know.',
  'All units, Medic 7 is out of service. Very out of service.',
];
const WALKING = [
  'I am fine. I told them it was making a noise.',
  'That is the second one this month.',
  'Yeah, no, we will walk.',
];

/** Off it goes with somebody in the back: lights the fuse, or doesn't. */
export function rollBoom(world: World, e: EmsCall, car: Vehicle): void {
  if (world.incident.serious || !e.patient) return;
  const n = Math.round(e.calledAt * 30);
  if (!blowsUp(world.seed, n, world.opts.boom ?? BOOM)) return;
  const rng = createRng((world.seed ^ Math.imul(n + 7, 0x85ebca6b)) >>> 0);
  car.fuse = {
    at: world.t + rng.range(3, 4.4),
    from: { x: car.pos.x, z: car.pos.z },
    call: e.calledAt,
    patient: e.patient,
    say: Math.floor(rng.next() * RADIO.length),
  };
}

/** One tick of every ambulance that is about to blow up, or has. */
export function updateBooms(world: World): void {
  for (const car of world.cars.slice()) {
    if (car.wreck !== undefined) {
      const age = world.t - car.wreck;
      if (car.news && age >= BEAT) {
        // Whatever dispatch was in the middle of can wait: this is the news.
        say(world, { type: 'radio', text: car.news, urgent: true }, { how: 'cut' });
        delete car.news;
      }
      const lit = world.fires?.some((f) => f.on === car.id && burning(f));
      if (age > TOW_S && !lit && !inSight(world, car.pos, 90)) world.cars.splice(world.cars.indexOf(car), 1);
      continue;
    }
    const f = car.fuse;
    if (!f || world.t < f.at) continue;
    const officer = car.seats[0]! >= 0;
    const gone = Math.hypot(car.pos.x - f.from.x, car.pos.z - f.from.z);
    if (gone > (officer ? AWAY_OFFICER : AWAY)) goUp(world, car);
    else if (!officer && (f.end || world.t > f.at + ANYWAY)) {
      if (gone > LEAST) goUp(world, car);
      else if (f.end) delete car.fuse;
    }
  }
  const e = world.ems;
  if (!e?.blown || e.blown.said || e.phase === 'gone') return;
  if (world.t < e.blown.at + 1.5 || e.medics.some((m) => m.down || m.gone)) return;
  e.blown.said = true;
  medicSay(world, WALKING[e.blown.say]!);
}

function goUp(world: World, car: Vehicle): void {
  const f = car.fuse!;
  delete car.fuse;
  car.wreck = world.t;
  car.id = `wreck:${Math.round(world.t * 30)}`;
  car.speed = 0;
  car.lights = car.siren = false;
  delete car.crewed;
  delete car.loading;
  for (const leaf of [0, 1, 2, 3] as const) swing(car, leaf, 0);
  const at: Vec3 = { x: car.pos.x, y: 1.2, z: car.pos.z };
  world.events.push({ t: world.t, type: 'emsBoom', at: { ...at }, patient: f.patient });
  const clear = (p: Vec3) =>
    collide(p, 0.3, solidsNearPoint(geometryNow(world).solids, p.x, p.z, 0.4), world.level.bounds);
  // An officer who drove it, or came along: out through the door.
  car.seats.forEach((oi, seat) => {
    const o = world.officers[oi];
    if (!o) return;
    outOf(world, car, seat);
    clear(o.pos);
    o.hp = Math.max(Math.min(o.hp, FLOOR_HP), o.hp - 35);
  });
  delete car.input;
  const e = world.ems;
  if (e && e.calledAt === f.call) {
    const spots = [carPoint(car, { x: -0.6, z: -3.5 }), carPoint(car, { x: 1.6, z: 1 })];
    spots.forEach(clear);
    thrownOut(world, e, spots);
    e.blown = { at: world.t, say: f.say };
  }
  for (const p of onFoot(world)) {
    const d = dist2d(p.pos, car.pos);
    if (d > BLAST) continue;
    const dir = d > 0.01 ? { x: (p.pos.x - car.pos.x) / d, z: (p.pos.z - car.pos.z) / d } : { x: 1, z: 0 };
    bowlOver(world, p, dir, 9 - (5 * d) / BLAST, 'blast');
  }
  const k = world.k9;
  if (k && !k.down && k.phase !== 'waiting' && k.phase !== 'gone') {
    const [dx, dz] = [k.dog.pos.x - car.pos.x, k.dog.pos.z - car.pos.z];
    const d = Math.hypot(dx, dz) || 1;
    if (d < BLAST)
      hurtDog(world, 'beanbag', 'body', { x: dx / d, y: 0.5, z: dz / d }, undefined, 'driver', 2);
  }
  for (const c of world.critters?.list ?? []) {
    const d = Math.hypot(c.x - car.pos.x, c.z - car.pos.z) || 1;
    if (d < BLAST && c.st !== 'down')
      hurtCritter(world, c.id, 'punch', { x: (c.x - car.pos.x) / d, y: 0.5, z: (c.z - car.pos.z) / d }, undefined, 0); // prettier-ignore
  }
  const lit = lightFire(world, { x: car.pos.x, y: 2.1, z: car.pos.z, size: 0.9, cause: 'car' });
  if (lit) lit.on = car.id;
  car.news = RADIO[f.say]!;
}
