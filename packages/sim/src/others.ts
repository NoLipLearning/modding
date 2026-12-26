import { offStreet } from './streetStop';
import type { FaceName, Vec3 } from '@ci/shared';
import type { FreeArms } from './beats';
import type { StageBody } from './stage';
import type { World } from './types';

/**
 * Everybody who is not a suspect or a bystander: the ambulance crew, the fire department, the dog's
 * handler, people walking by, and the officers themselves as anybody else sees them. Each has its own state (`Medic`, `FireMan`, ...), so their faces and
 * gestures are kept here, by name, in the same `StageBody` a suspect has. Everything that pulls a face
 * or does a beat (`stage.ts`) finds them through this file. A new kind of person needs a line in
 * `othersIn` and what they feel in `othersActing.ts`, and has the lot.
 */
export type OtherBody = StageBody & {
  /** What they are in the middle of, since when, and how many faces into it they are. */
  key?: string;
  since?: number;
  turn?: number;
  /** The hands that are free to talk with just now. */
  hands?: FreeArms;
  /** An officer's health when last looked at: less now, and it hurts. */
  hp?: number;
  /** A face waiting for the one before it to be seen. */
  next?: { name: FaceName; until: number };
};
export type Other = { who: string; pos: Vec3; up: boolean };

export const medicWho = (i: number): string => `medic:${i}`;
export const fireWho = (i: number): string => `fire:${i}`;
export const walkerWho = (i: number): string => `walker:${i}`;
export const officerWho = (i: number): string => `officer:${i}`;
/** The dog's handler: one name for hits, falls, faces and gestures alike. */
export const HANDLER = 'k9:handler';

/** All of them who are out where they can be seen. */
export function othersIn(world: World): Other[] {
  const k = world.k9;
  const crew = world.fireCrew;
  return [
    ...(world.ems?.medics ?? []).flatMap((m, i) =>
      m.gone ? [] : [{ who: medicWho(i), pos: m.pos, up: !m.down }],
    ),
    ...(crew && crew.phase !== 'gone' ? crew.men : []).flatMap((m, i) =>
      m.gone ? [] : [{ who: fireWho(i), pos: m.pos, up: m.act !== 'down' && m.act !== 'tased' }],
    ),
    ...(k && k.phase !== 'waiting' && k.phase !== 'gone'
      ? [{ who: HANDLER, pos: k.handler.pos, up: !k.handler.down }]
      : []),
    ...world.walkers.map((w, i) => ({ who: walkerWho(i), pos: w.pos, up: !w.down && !offStreet(w) })),
    ...world.officers.map((o, i) => ({ who: officerWho(i), pos: o.pos, up: o.alive && !o.down })),
  ];
}

const KNOWN = /^(medic:|fire:|walker:|officer:|k9:handler$)/;
export const otherOf = (world: World, who: string): Other | undefined =>
  KNOWN.test(who) ? othersIn(world).find((o) => o.who === who) : undefined;

/** Their face and gestures, or undefined for somebody who is not here, is down, or is in a Real Call (the video acts there). */
export function otherBody(world: World, who: string): OtherBody | undefined {
  if (world.incident.real || !otherOf(world, who)?.up) return undefined;
  const all = (world.acting ??= {});
  return (all[who] ??= { body: 'stand', arms: 'free', busy: false });
}

/** The medic who does the talking: the first one still up. */
export const talkingMedic = (world: World): string =>
  medicWho(Math.max(0, world.ems?.medics.findIndex((m) => !m.gone && !m.down) ?? 0));
