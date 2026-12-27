import { heightAt, wrapAngle, type Level, type Sex } from '@ci/shared';
import type { Look } from './looks';
import { lineOfSight } from './raycast';
import { POSES } from './skeleton';
import { DT, type Walker, type World } from './types';

/**
 * People who belong somewhere (Eric, Dec 26: a courthouse with a judge, a small jail): they sit or stand at
 * their own spot on patrol. Where they are is in the building's level file (`residents`); who they are is here.
 *
 * Each is one of `world.walkers`, added after the passers-by, so everything that finds a passer-by finds them
 * too: rounds, falls, medics, faces, co-op. They have no walk and no errands (`updateWalkers` hands them to
 * `postStep`), so they never wander off. Call worlds have no walkers, so they are never in a call's way.
 *
 * No dice are rolled here: the same for everybody in co-op.
 */
export type ResidentCue = 'pass' | 'stare' | 'gun' | 'shot';
type Resident = {
  look: Look;
  /** The walk-on character whose voice they have (walk-ons.json), one nobody on the street uses. */
  voice?: string;
  /** How far off they will speak to you (m). */
  hear?: number;
  lines?: Partial<Record<ResidentCue, readonly string[]>>;
};

const man = (l: Omit<Look, 'sex'>): Look => ({ ...l, sex: 'm' as Sex });
const woman = (l: Omit<Look, 'sex'>): Look => ({ ...l, sex: 'f' as Sex });
const JUMPSUIT = { outfit: 'sweatshirt', top: 0xf07a22, bottom: 0xe06c1a } as const;

// prettier-ignore
export const RESIDENTS: Record<string, Resident> = {
  // ---- the courthouse
  judge: {
    look: woman({ skin: 0xe0b08a, top: 0x17171d, bottom: 0x17171d, hair: 0xe4e2dc, hairdo: 'bob', outfit: 'judge', glasses: true, old: true }),
    voice: 'unionRep',
    hear: 8,
    lines: {
      pass: ["I've got a lunch. Everybody's guilty until one.", 'Next. Who brought the fish?'],
      stare: ['Next. Who brought the fish?', "I've got a lunch. Everybody's guilty until one."],
      gun: ["Not in here. There's a bowl."],
      shot: ['Recess! Recess!'],
    },
  },
  someGuy: {
    look: man({ skin: 0xc59374, top: 0x8a6a4a, bottom: 0x4a3d2c, hair: 0x3b2618, hairdo: 'crop', outfit: 'suit', build: 'heavy' }),
    voice: 'sovereign',
    lines: { pass: ['It was one fish. It was a gift.'], shot: ["I'll plead! I'll plead!"], gun: ["I'll plead! I'll plead!"] },
  },
  // The jury is whoever was outside.
  jurorNina: {
    look: woman({ skin: 0x6e4630, top: 0xd9e021, bottom: 0x2b3552, hair: 0x14110f, hairdo: 'bun', outfit: 'hivis' }),
    voice: 'podcaster',
    lines: { pass: ['I came in to use the bathroom. That was Tuesday.'], stare: ['I came in to use the bathroom. That was Tuesday.'] },
  },
  jurorRobe: {
    look: man({ skin: 0xf0c8a8, top: 0x7aa0d8, bottom: 0x5a5a60, hair: 0x9a9a96, hairdo: 'bald', outfit: 'robe', old: true }),
  },
  jurorHat: {
    look: man({ skin: 0x8a5a3c, top: 0x2f7ad0, bottom: 0x24262c, hair: 0x0f0c0a, hairdo: 'buzz', outfit: 'jogger', hat: 'cap', build: 'slim' }),
  },
  waiting: {
    look: woman({ skin: 0xd1a07e, top: 0xb84a7a, bottom: 0x3c4a5a, hair: 0x8a6a3a, hairdo: 'curly', outfit: 'cardigan', build: 'heavy' }),
    voice: 'appMom',
    lines: { pass: ["I'm ninety-four. What are they on, forty-one?"], stare: ["I'm ninety-four. What are they on, forty-one?"] },
  },
  // ---- the jail
  jailClerk: {
    look: man({ skin: 0xe0b896, top: 0x6a8a7a, bottom: 0x4a4e56, hair: 0x5a3a22, hairdo: 'short', outfit: 'cardigan', glasses: true, build: 'slim' }),
    voice: 'manager',
    hear: 6,
    lines: { pass: ['Dropping off or picking up?'], gun: ["Whoa, whoa. I'm a temp."], shot: ["Whoa, whoa. I'm a temp."] },
  },
  inmateBars: {
    look: man({ skin: 0x8a5a3c, hair: 0x14110f, hairdo: 'curly', ...JUMPSUIT }),
    voice: 'candidate',
    lines: { pass: ['Hey. How do I get the one with the TV?'], stare: ['Hey. How do I get the one with the TV?'] },
  },
  inmateDuck: {
    look: man({ skin: 0xf0c8a8, hair: 0xb8b4a8, hairdo: 'long', old: true, build: 'slim', ...JUMPSUIT }),
    voice: 'detector',
    lines: { stare: ["The duck's mine. I did the duck."], pass: ["The duck's mine. I did the duck."] },
  },
  inmatePremium: {
    look: man({ skin: 0xd1a07e, hair: 0x3b2618, hairdo: 'short', build: 'heavy', ...JUMPSUIT }),
    voice: 'cryptoBro',
    lines: {
      pass: ["No, I got out Monday. I'm just finishing the season."],
      stare: ["No, I got out Monday. I'm just finishing the season."],
      gun: ['Okay, okay! Take the fish!'],
      shot: ['Okay, okay! Take the fish!'],
    },
  },
};

export type Post = {
  /** Which of the level's `residents`. */
  id: string;
  /** Knocked off their spot: they stay where they got up. */
  off?: true;
};

/** A gun out this close (m), pointed roughly their way, and their hands go up. */
const GUN_NEAR = 9;
/** They notice a shot from this far (m); a taser or a fight from nearer. */
const HEARD = { shot: 30, taser: 14, fight: 10 } as const;

const placeOf = (level: Level, id: string) => level.residents?.find((r) => r.id === id);

/** Puts everybody who belongs in the level's buildings in their places. */
export function spawnResidents(world: World): void {
  for (const r of world.level.residents ?? []) {
    if (!RESIDENTS[r.id]) throw new Error(`nobody is called "${r.id}" in residents.ts`);
    world.walkers.push({
      pos: { x: r.at.x, y: heightAt(world.level, r.at.x, r.at.z), z: r.at.z },
      yaw: r.yaw,
      walk: '',
      next: 0,
      speed: 0,
      phase: 0,
      post: { id: r.id },
      ...(r.seat ? { up: r.seat } : {}),
    });
  }
}

/** On their seat right now (nothing going on, and never knocked off it). */
const settled = (w: Walker): boolean => !w.post!.off && !(w.react && w.react.delay <= 0);

/** The pose of somebody at their post, or undefined for an ordinary passer-by. */
export function postPose(level: Level, w: Walker): string | undefined {
  if (!w.post || w.down) return undefined;
  const r = placeOf(level, w.post.id);
  if (!r || !settled(w)) return undefined;
  return r.seat !== undefined ? 'seated' : r.pose;
}
/** How their body really is, for rounds and falls. */
export const postBody = (level: Level, w: Walker): readonly number[] =>
  POSES[(postPose(level, w) ?? 'idle') as keyof typeof POSES] ?? POSES.idle;

/** Something loud: whoever is at their post and near enough gets down (called by `hear` in crowd.ts). */
export function postsHear(world: World, at: { x: number; z: number }, why: 'shot' | 'taser' | 'fight'): void {
  for (const [i, w] of world.walkers.entries()) {
    if (!w.post || w.down || w.stop) continue;
    const d = Math.hypot(w.pos.x - at.x, w.pos.z - at.z);
    if (d > HEARD[why]) continue;
    const mode = why === 'shot' ? 'duck' : 'freeze';
    // Still down behind the desk from the last one: a while longer.
    const delay = w.react && w.react.delay <= 0 ? 0 : 0.1 + d / 60 + (i % 5) * 0.09;
    w.react = { mode, delay, t: 5 + (i % 4), then: 0, speed: 0, from: { x: at.x, z: at.z }, why };
  }
}

/** An officer close by with a gun out and turned their way, whom they can see. */
function gunAt(world: World, w: Walker): { x: number; z: number } | undefined {
  return world.officers.find((o) => {
    if (!o.alive || o.seated || !(o.weapon > 0)) return false;
    const [dx, dz] = [w.pos.x - o.pos.x, w.pos.z - o.pos.z];
    const d = Math.hypot(dx, dz);
    if (d > GUN_NEAR || dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw) < d * 0.8) return false;
    return lineOfSight(world, { ...o.pos, y: 1.5 }, { ...w.pos, y: 1.45 }, true);
  })?.pos;
}

const toward = (v: number, to: number, step: number): number =>
  Math.abs(to - v) <= step ? to : v + Math.sign(to - v) * step;

/** One tick of somebody at their post. */
export function postStep(world: World, w: Walker): void {
  const post = w.post!;
  const r = placeOf(world.level, post.id);
  if (!r) return;
  const re = w.react;
  if (re && re.delay > 0) re.delay = Math.max(0, re.delay - DT);
  else if (re && (re.t -= DT) <= 0) delete w.react;
  if (!w.react || w.react.why === 'gun') {
    const gun = (world.tick + r.id.length) % 3 === 0 ? gunAt(world, w) : undefined;
    if (gun)
      w.react = {
        mode: 'freeze',
        delay: w.react ? 0 : 0.25,
        t: 1.6,
        then: 0,
        speed: 0,
        from: { x: gun.x, z: gun.z },
        why: 'gun',
      };
  }
  // Shoved or carried well off their spot: that is where they are now.
  if (Math.hypot(w.pos.x - r.at.x, w.pos.z - r.at.z) > 1.4) post.off = true;
  const calm = settled(w);
  if (!post.off) {
    const to = calm ? r.at : (r.stand ?? r.at);
    w.pos.x = toward(w.pos.x, to.x, 1.6 * DT);
    w.pos.z = toward(w.pos.z, to.z, 1.6 * DT);
  }
  const up = toward(w.up ?? 0, calm ? (r.seat ?? 0) : 0, 1.6 * DT);
  if (up) w.up = up;
  else delete w.up;
  let yaw = r.yaw;
  if (w.react && !calm) yaw = Math.atan2(w.react.from.x - w.pos.x, w.react.from.z - w.pos.z);
  else if (post.off) yaw = w.yaw;
  w.yaw = wrapAngle(w.yaw + wrapAngle(yaw - w.yaw) * Math.min(1, 7 * DT));
}

/** They hit the floor: that seat is empty from now on. */
export function offPost(w: Walker): void {
  if (!w.post) return;
  w.post.off = true;
  delete w.up;
}
