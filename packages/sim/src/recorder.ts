import type { Intent, SimEvent } from '@ci/shared';
import type { Frame, World } from './types';

export type Recording = {
  seed: number;
  incidentId: string;
  /** Level and site the call ran in (missing in older recordings, which are all route9). */
  levelId?: string;
  siteId?: string;
  frames: Frame[];
  events: SimEvent[];
  duration: number;
  /** The driver's intent as rolled at the start (it can change mid-call, e.g. after surrendering). */
  intent: Intent;
  aided: boolean;
  /** Twists rolled for this run (empty for older recordings). */
  twists?: string[];
  /** The scenario's objectives (missing in older recordings). Their outcomes are in `events`. */
  objectives?: { id: string; text: string; optional?: boolean }[];
  /** The call's civilians, same order as each frame's `civilians` (missing in older recordings). */
  civilians?: { id: string; name: string }[];
};

export function recordFrame(world: World): void {
  const o = world.officer;
  const d = world.driver;
  world.frames.push({
    t: world.t,
    officer: {
      pos: { ...o.pos },
      vel: { ...o.vel },
      yaw: o.yaw,
      pitch: o.pitch,
      crouch: o.crouch,
      weapon: o.alive ? o.weapon : 0,
      aimBlend: o.aimBlend,
      recoil: o.recoil,
      fl: o.fl,
      alive: o.alive,
      hp: o.hp,
      lean: o.lean,
    },
    driver: {
      pos: { ...d.pos },
      yaw: d.yaw,
      pose: d.pose.slice(),
      gunOut: d.gunOut,
      phoneOut: d.phoneOut,
      doorAngle: d.doorAngle,
      ragdoll: d.ragdoll ? Array.from(d.ragdoll.pos) : null,
    },
    groundGun: { visible: world.groundGun.visible, pos: { ...world.groundGun.pos }, ry: world.groundGun.ry },
    doors: world.doors.map((d) => d.angle),
    civilians: world.civilians.map((c) => ({
      pos: { ...c.pos },
      yaw: c.yaw,
      pose: c.pose.slice(),
      phone: c.phoneOut,
      gone: c.state === 'gone',
    })),
  });
}

export function toRecording(world: World): Recording {
  const last = world.frames[world.frames.length - 1];
  return {
    seed: world.seed,
    incidentId: world.incident.id,
    levelId: world.level.id,
    ...(world.site ? { siteId: world.site.id } : {}),
    frames: world.frames,
    events: world.events,
    duration: last ? last.t : 0,
    intent: world.intent0,
    aided: world.driver.aided,
    twists: [...world.twists],
    objectives: (world.incident.objectives ?? []).map(({ id, text, optional }) => ({ id, text, optional })),
    civilians: world.civilians.map(({ id, name }) => ({ id, name })),
  };
}
