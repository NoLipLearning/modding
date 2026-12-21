import type { Sex, Vec3 } from '@ci/shared';
import { pointAt } from './points';
import { ahead, GURNEY_REACH, standable, towards } from './emsCrew';
import type { EmsCall } from './ems';
import type { Civilian, Driver, DriverState, World } from './types';

/** Who the ambulance crew (see `ems.ts`) has come for, where he is, and whether they can go to him. */

const LYING: readonly DriverState[] = ['down', 'prone', 'cuffed', 'tased'];
const SUBDUED: readonly DriverState[] = ['down', 'prone', 'cuffed', 'tased', 'kneeling'];

/** The medics have seen to the main suspect (he stops getting worse; an overdose comes round). */
export const emsCared = (world: World): boolean =>
  world.si === 0 && !!world.ems?.outcome && world.ems.patient === 'driver';

/** Who the crew sees to: a hurt or dead suspect, else a bystander who was shot or beaten, else the suspect. */
export function pickPatient(world: World): string {
  const d = world.driver;
  if (
    d.hp <= 0 ||
    d.wounded ||
    d.hp < 100 ||
    d.slump === 'overdose' ||
    world.incident.roles.driver.startsDown
  )
    return 'driver';
  const shot = world.civilians.find((c) => c.state === 'down');
  if (shot) return shot.id;
  const hit = [...world.events].reverse().find((x) => x.type === 'brawlHit');
  if (hit && hit.type === 'brawlHit') {
    const c = world.civilians.find((x) => x.id === hit.id);
    if (c && c.state !== 'gone') return c.id;
  }
  return 'driver';
}

export const civOf = (world: World, id: string | null): Civilian | undefined =>
  id && id !== 'driver' ? world.civilians.find((c) => c.id === id) : undefined;

/** Man or woman, so the crew says "he" or "she" about the right person. */
export function sexOf(world: World, id: string): Sex | undefined {
  if (id === 'driver') return world.incident.roles.driver.look?.sex;
  const c = world.incident.civilians?.find((x) => x.id === id);
  return c?.sex ?? c?.look?.sex;
}

export function patientPos(world: World, id: string | null): Vec3 {
  return civOf(world, id)?.pos ?? world.driver.pos;
}

/** The patient is lying on the ground (rather than standing, kneeling or in a car). */
export function lying(world: World, id: string | null): boolean {
  const c = civOf(world, id);
  if (c) return c.state === 'down';
  const d = world.driver;
  return !!d.ragdoll || LYING.includes(d.state);
}

/** Which way his head points from his hips, lying down. */
export function headDir(world: World, id: string | null): number {
  const c = civOf(world, id);
  if (c) return c.yaw + Math.PI; // face up: the head is behind the hips
  const d = world.driver;
  if (d.ragdoll) return d.yaw;
  return d.state === 'down' ? d.yaw + Math.PI : d.yaw; // face down (prone, cuffed): head ahead
}

/** Somebody on the call could still hurt the crew: armed, running, fighting, or meaning to. */
function threat(x: Driver): boolean {
  if (x.escaped || x.hp <= 0) return false;
  if (x.gunOut || x.knifeOut || x.brawl) return true;
  if (x.state === 'reaching' || x.state === 'armed' || x.state === 'flee') return true;
  return x.intent === 'fight' && !SUBDUED.includes(x.state) && !(x.state === 'in_car' && x.slump);
}

/** The medics come in only once nobody is a danger and nobody has fired for a few seconds. */
export function sceneSafe(world: World): boolean {
  if (world.events.some((x) => x.type === 'shot' && world.t - x.t < 8)) return false;
  return ![world.driver, ...world.extras].some(threat);
}

/** Where each medic stands to see to the patient, and the way the gurney points beside him. */
export function stations(
  world: World,
  e: EmsCall,
): { treat: Vec3; push: Vec3; treatFace: number; gurneyYaw: number } {
  const p = patientPos(world, e.patient);
  const toBase = towards(p, e.base);
  const d = world.driver;
  if (!civOf(world, e.patient) && d.state === 'in_car') {
    const door = pointAt(world, 'driverDoor') ?? ahead(p, toBase, 1.2);
    const back = towards(door, e.base);
    return {
      treat: door,
      push: ahead(door, back, 3.2),
      treatFace: towards(door, p),
      gurneyYaw: back + Math.PI,
    };
  }
  if (lying(world, e.patient)) {
    const head = headDir(world, e.patient);
    // The gurney goes alongside him, on the side the crew came from, and the first medic kneels
    // across him; against a wall or a car, the medic kneels on the gurney's side instead.
    let near = head + Math.PI / 2;
    if (Math.cos(near - toBase) < 0) near += Math.PI;
    const layouts = [
      { perp: near, gap: 1.05, kneel: -0.7 },
      { perp: near + Math.PI, gap: 1.05, kneel: -0.7 },
      { perp: near, gap: 1.7, kneel: 0.65 },
      { perp: near + Math.PI, gap: 1.7, kneel: 0.65 },
    ];
    for (const l of layouts) {
      const g = ahead(p, l.perp, l.gap);
      const push = ahead(g, head, GURNEY_REACH);
      const treat = ahead(p, l.perp, l.kneel);
      if (standable(world, g) && standable(world, push) && standable(world, treat))
        return { treat, push, treatFace: towards(treat, p), gurneyYaw: head + Math.PI };
    }
  }
  // Standing (or nowhere to lay the gurney beside him): they come at him from the way in.
  const treat = ahead(p, toBase, 0.8);
  const push = ahead(p, toBase, 3.2);
  return { treat, push, treatFace: toBase + Math.PI, gurneyYaw: toBase + Math.PI };
}
