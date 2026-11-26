import type { Vec3 } from './math';

export type Zone = 'head' | 'torso' | 'arm' | 'leg';
export type Hit =
  | { kind: 'driver'; zone: Zone; part: number; local: Vec3; p: Vec3; n: Vec3 }
  | { kind: 'world'; p: Vec3; n: Vec3 }
  | { kind: 'officer' }
  | null;

export type Who = 'dispatch' | 'officer' | 'driver';
/** Orders the officer can shout. */
export type OrderId =
  | 'out'
  | 'engine'
  | 'wheel'
  | 'hands'
  | 'stop'
  | 'turn'
  | 'walkback'
  | 'knees'
  | 'ground'
  | 'drop'
  | 'behind';
/** Questions and talk. */
export type TalkId = 'license' | 'weapons' | 'whose' | 'calm' | 'explain' | 'arrest';
export type RestrainId = 'search' | 'cuff';
export type RadioId = 'backup' | 'plate' | 'ems' | 'shotsFired';
export type CommandId = OrderId | TalkId | RestrainId | RadioId;
export type CommandGroup = 'order' | 'talk' | 'restrain' | 'radio';

/** Ways a call can go sideways (rolled secretly at the start). */
export type TwistId = 'waistband' | 'pullAway' | 'boltPatdown' | 'fakeSurrender' | 'stall' | 'liesCar';

type E<T extends string, D = object> = { t: number; type: T } & D;

export type SimEvent =
  | E<'radio', { text: string }>
  | E<'cmd', { id: CommandId; text: string; group?: CommandGroup }>
  | E<'twist', { id: TwistId | 'panic' | 'anger'; text: string }>
  | E<'search', { found: 'gun' | null }>
  | E<'aggression', { reason: string }>
  | E<'speak', { who: Who; text: string }>
  | E<'exit'>
  | E<'reach'>
  | E<'reveal', { item: 'gun' | 'phone' }>
  | E<'beatSkipped'>
  | E<
      'shot',
      {
        by: 'officer' | 'driver';
        weapon: 'pistol';
        from: Vec3;
        dir: Vec3;
        justified: boolean;
        reason: string;
        state: string;
        hit: Hit;
      }
    >
  | E<'taser', { hit: boolean; a: Vec3; b: Vec3 }>
  | E<'tased'>
  | E<'dropItem'>
  | E<'drop', { pos: Vec3; ry: number }>
  | E<'kneel'>
  | E<'fall', { pos: Vec3; ragdoll: boolean }>
  | E<'down', { pos: Vec3; dead: boolean; ragdoll: boolean }>
  | E<'settled', { pos: Vec3 }>
  | E<'bledOut'>
  | E<'flee'>
  | E<'escaped'>
  | E<'takedown', { ok: boolean }>
  | E<'cuffed'>
  | E<'secured'>
  | E<'door', { id: string; open: boolean }>
  | E<'aid'>
  | E<'officerHit', { hp: number }>
  | E<'officerDown'>
  | E<'dryFire'>
  | E<'reload', { weapon: 'pistol' | 'taser' }>;

export type SimEventType = SimEvent['type'];
