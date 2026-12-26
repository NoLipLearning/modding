import type { Outfit } from '@ci/shared';
import { DT, type PlayerInput, type World } from './types';

/**
 * Act out a scene with a friend (Eric, Dec 25): two players make up a call themselves. The town is empty,
 * nothing is scripted; the first officer is the officer and everybody else is dressed as somebody. It is
 * filmed with their voices, so the clock and the film only run while everyone in it has said yes (the use key).
 */
export const ACT_S = 180;

export type ActSpot = {
  id: string;
  name: string;
  officer: { x: number; z: number };
  other: { x: number; z: number };
};
export const ACT_SPOTS: readonly ActSpot[] = [
  { id: 'house', name: 'At a front door', officer: { x: -29.6, z: 43.4 }, other: { x: -33.3, z: 43.4 } },
  { id: 'donuts', name: 'In the donut shop', officer: { x: 17.4, z: -71.4 }, other: { x: 14, z: -69 } },
  { id: 'motel', name: 'At a motel room', officer: { x: 69.1, z: -45.2 }, other: { x: 71.4, z: -46.2 } },
  { id: 'bank', name: 'In the bank', officer: { x: -16.5, z: -142.2 }, other: { x: -18.5, z: -145.2 } },
  { id: 'station', name: 'At the station', officer: { x: 22.2, z: -90 }, other: { x: 22.2, z: -92.6 } },
  { id: 'street', name: 'On the sidewalk', officer: { x: 8.6, z: -84 }, other: { x: 8.6, z: -87.5 } },
];

export type ActRole = {
  id: string;
  name: string;
  /** "You are the officer. Sam is ___." */
  is: string;
  look: {
    skin: number;
    top: number;
    bottom: number;
    hair: number;
    outfit?: Outfit;
    sex?: 'm' | 'f';
    old?: boolean;
    glasses?: boolean;
    build?: 'slim' | 'heavy' | 'stocky';
  };
};
export const ACT_ROLES: readonly ActRole[] = [
  {
    id: 'drunk',
    name: 'A drunk',
    is: 'a drunk',
    look: { skin: 0xd1a07e, top: 0xb9b4a4, bottom: 0x3a3a44, hair: 0x6a4a2a, outfit: 'tank', build: 'heavy' },
  },
  {
    id: 'neighbor',
    name: 'An angry neighbor',
    is: 'an angry neighbor',
    look: { skin: 0xe0b896, top: 0x7a3f56, bottom: 0x8a8a92, hair: 0xb8b4a8, outfit: 'robe', old: true },
  },
  {
    id: 'clerk',
    name: 'The person at work',
    is: 'the person who works here',
    look: { skin: 0x8a5a3c, top: 0x2f7a5d, bottom: 0x24262c, hair: 0x14110f, outfit: 'apron', sex: 'f' },
  },
  {
    id: 'lawyer',
    name: 'Somebody who knows their rights',
    is: 'somebody who knows their rights',
    look: { skin: 0xe0b896, top: 0x2f4a7a, bottom: 0x6a5c44, hair: 0x8a6a3a, outfit: 'polo', glasses: true },
  },
  {
    id: 'liar',
    name: 'A bad liar',
    is: 'a very bad liar',
    look: {
      skin: 0x6e4630,
      top: 0x5a5f66,
      bottom: 0x22252a,
      hair: 0x0f0c0a,
      outfit: 'hoodie',
      build: 'slim',
    },
  },
];

/** What a host may ask for: ids only, anything unknown is the first of the list. */
export type ActPick = { spot: string; role: string };
export type ActState = {
  /** Officers (by number) who said yes to being filmed. */
  yes: number[];
  /** Of those, who still has the key down. */
  held: number[];
  /** Seconds of the scene left. */
  left: number;
};

/** Whatever a host sent, as a spot and a role that exist. */
export const cleanAct = (p: Partial<ActPick>): ActPick => ({
  spot: actSpot(p.spot).id,
  role: (ACT_ROLES.find((r) => r.id === p.role) ?? ACT_ROLES[0]!).id,
});
export const actSpot = (id?: string): ActSpot => ACT_SPOTS.find((s) => s.id === id) ?? ACT_SPOTS[0]!;
/** Who the player in seat `oi` is: the first is the officer (null), the next has the role picked, then on down the list. */
export function actRole(world: World, oi: number): ActRole | null {
  const act = world.opts.act;
  if (!act || oi < 1) return null;
  const at = Math.max(
    0,
    ACT_ROLES.findIndex((r) => r.id === act.role),
  );
  return ACT_ROLES[(at + oi - 1) % ACT_ROLES.length]!;
}

const here = (world: World): number[] => world.officers.flatMap((o, i) => (o.away || o.ai ? [] : [i]));
/** Everyone in it said yes: it is being filmed right now. */
export const actRolling = (world: World): boolean => {
  const a = world.act;
  const all = here(world);
  return !!a && !world.mission.ended && all.length > 0 && all.every((i) => a.yes.includes(i));
};
export const actWaiting = (world: World): { yes: number; of: number } => {
  const all = here(world);
  return { yes: all.filter((i) => world.act?.yes.includes(i)).length, of: all.length };
};

/** Puts the officer in seat `oi` where the scene is, facing the other one. */
export function placeActor(world: World, oi: number): void {
  const o = world.officers[oi];
  if (!o || !world.opts.act) return;
  const s = actSpot(world.opts.act.spot);
  const at = oi === 0 ? s.officer : s.other;
  const to = oi === 0 ? s.other : s.officer;
  // A third person stands a step to the side.
  const side = Math.max(0, oi - 1) * 0.8;
  o.pos = { x: at.x + side, y: o.pos.y, z: at.z };
  o.yaw = Math.atan2(o.pos.x - to.x, o.pos.z - to.z);
}

/** What a player's keys may do in a scene: the use key says yes first; only the officer has the belt. */
export function actInput(world: World, oi: number, input: PlayerInput): PlayerInput {
  const a = world.act;
  if (!a) return input;
  if (!a.yes.includes(oi)) {
    if (input.interact) {
      a.yes.push(oi);
      a.held.push(oi);
    }
    return { ...input, interact: false, fire: false, aim: false, weapon: 0 };
  }
  // The press that said yes does not open a door as well: the key works again once it is let go.
  if (a.held.includes(oi)) {
    if (input.interact) input = { ...input, interact: false };
    else a.held = a.held.filter((i) => i !== oi);
  }
  return oi === 0 ? input : { ...input, aim: false, weapon: 0 };
}

export function updateAct(world: World): void {
  const a = world.act;
  if (!a || world.mission.ended || !actRolling(world)) return;
  a.left = Math.max(0, a.left - DT);
  if (a.left > 0) return;
  world.mission.ended = true;
  world.mission.endAt = world.t;
}
