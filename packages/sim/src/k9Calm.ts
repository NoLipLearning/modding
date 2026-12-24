import { dist2d, type Vec3 } from '@ci/shared';
import { hashId } from './brain/traits';
import { civActive, civSettle } from './civilians/ai';
import { lineSeconds, say, sceneLine } from './dialogue/floor';
import { bump } from './driver/mood';
import type { K9Unit } from './k9';
import { radio } from './mission';
import { findPath } from './nav';
import { createRng } from './rng';
import { scenePlaying } from './scene';
import { asSuspect, mainSuspect, suspectAt } from './suspects';
import { DT, type Civilian, type Driver, type World } from './types';
import { walkStep } from './walk';

/**
 * The K9 calms people down (Eric's K9 plan). Somebody at the call is frightened or in tears, with empty
 * hands and standing still: he walks over by himself, sits, and leans on their leg. While he is there
 * their fear, panic and anger come down a little every second, and they talk more easily, up to a limit.
 * Once per person per call. He never goes near a weapon: if one comes out he goes back to his handler.
 */
export type K9Calm = {
  /** Who: "s0" is the main suspect, "s1" the next one, "c:<id>" a bystander. */
  who: string;
  phase: 'go' | 'lean' | 'back';
  /** When he set off (this time). */
  goAt: number;
  pathAt: number;
  /** Which side of them he sits on (a direction from them). */
  side: { x: number; z: number };
  /** Seconds he has leaned, how much easier they talk for it, and how many of their two lines are said. */
  leaned: number;
  eased: number;
  said: number;
  saidAt: number;
};

const WALK = 1.7;
/** From the middle of them to the middle of him: standing, and sitting on the ground. */
const SIDE_M = 0.4;
const SIDE_LOW_M = 0.46;
const AHEAD_M = 0.2;
/** They have moved this far from where he sat down: he gets up and comes along. */
const LEFT_M = 0.35;
const LEAN_S = 20;
/** He gives them this much longer if they have not got a word in yet. */
const LEAN_MORE_S = 12;
/** How far off he notices somebody, and how much lead his handler gives him. */
const NOTICE_M = 22;
const LEAD_M = 6;
/** Mood a second, and how low he can bring it; what he adds to a suspect's compliance, and up to where. */
const EASE = { fear: [2.6, 20], panic: [2.4, 10], anger: [1.5, 10] } as const;
const COMPLY_S = 2;
const COMPLY_ADDS = 20;
const COMPLY_TOP = 70;
/** A bystander has pulled themselves together after this long. */
const SETTLE_S = 8;
/** He gives up walking to somebody after this long. */
const GO_S = 15;
const FIRST_LINE_S = 1.2;
const SECOND_LINE_S = 7;
/** On the person-in-crisis call he waits this far off until there is nothing in anybody's hand. */
const WAIT_M = 8;

const CRYING = ['tearful', 'chokingUp', 'sniffling', 'devastated', 'terrified', 'panicked', 'trembling'];
const WEAPONS = ['knife', 'boxCutter', 'pinchedPistol', 'pistol', 'shotgun', 'rifle', 'lmg'];

/** Said to the dog, then to the officer. The man by the pond has his own, and nobody makes a joke there. */
export const CALM_DOG_LINES = [
  'Oh. Hey. Hi, buddy.',
  "Okay. Okay, you're heavy.",
  "He's just leaning on me. Hi.",
];
export const CALM_OFFICER_LINES = [
  "Okay. I'm okay. What do you wanna know?",
  "Can he stay? I'll talk. Just, can he stay?",
  "You should've sent him over first.",
];
export const CALM_CIV_DOG_LINES = [
  'Hi, puppy. Hi. Oh my God, hi.',
  "Oh, you're so warm. Okay. Okay.",
  'Are you supposed to be over here?',
];
export const CALM_CIV_OFFICER_LINES = [
  'Sorry. I can talk now. What do you need?',
  'Nobody else came over. Just him.',
  "I'm okay. Don't take him yet, though.",
];
export const CRISIS_DOG_LINES = ['Hey, buddy.', "Hi. You're warm."];
export const CRISIS_OFFICER_LINES = ['Can he stay?', "He's just sitting here."];
export const CRISIS_RADIO =
  "K9 Unit 9 on scene. No sniffing. Sergeant Biscuit's just here to sit. He's the only one of us who took the class.";

/** The person-in-crisis call: he may come, only for this, and he is never sent after anybody there. */
export const isCrisis = (world: World): boolean =>
  world.incident.id === 'person-in-crisis' && !world.incident.real && !world.horde;

type Target = { d?: Driver; c?: Civilian };

function targetOf(world: World, who: string): Target {
  if (who.startsWith('c:')) {
    const c = world.civilians.find((x) => x.id === who.slice(2));
    return c ? { c } : {};
  }
  const d = suspectAt(world, Number(who.slice(1)));
  return d ? { d } : {};
}

const holdsWeapon = (p: Driver | Civilian): boolean => WEAPONS.includes(p.stage?.hold ?? '');

/** A weapon in anybody's hand, or an officer aiming: no place for a dog. */
function danger(world: World): boolean {
  return (
    [world.driver, ...world.extras].some(
      (d) =>
        d.hp > 0 &&
        !d.escaped &&
        (d.gunOut || d.knifeOut || holdsWeapon(d) || ['armed', 'reaching', 'holding'].includes(d.state)),
    ) ||
    world.civilians.some((c) => civActive(c) && (!!c.fighter || holdsWeapon(c))) ||
    world.officers.some((o) => o.alive && o.weapon !== 0 && o.aimBlend > 0.6)
  );
}

/** Somebody he can sit with: on their feet or knees, not running, fighting or in cuffs. */
function sittable(world: World, { d, c }: Target): boolean {
  if (c)
    return (
      civActive(c) &&
      c.hp > 0 &&
      !c.fighter &&
      c.stagger <= 0 &&
      c.goal !== 'flee' &&
      c.goal !== 'leave' &&
      ![world.driver, ...world.extras].some((x) => x.brawl === c.id)
    );
  return (
    !!d &&
    d.hp > 0 &&
    !d.escaped &&
    d.hide?.phase !== 'down' &&
    !d.ragdoll &&
    !d.brawl &&
    !d.windup &&
    !d.fight?.stage &&
    (d.fist?.windAt ?? -1) < 0 &&
    ['standing', 'hands_up', 'kneeling'].includes(d.state)
  );
}

function upset(world: World, { d, c }: Target): boolean {
  const face = (d ?? c)?.stage?.face;
  if (face && (face.release ?? 0) > world.t && CRYING.includes(face.name)) return true;
  if (c) return c.scared || c.behavior === 'panic' || c.behavior === 'freeze';
  return !!d && d.mood.anger < 70 && (d.mood.fear >= 50 || d.mood.panic >= 40);
}

/** Everybody he might go to, in a fixed order. */
const people = (world: World): string[] => [
  's0',
  ...world.extras.map((_x, i) => `s${i + 1}`),
  ...world.civilians.map((c) => `c:${c.id}`),
];

/** Whoever is worst off and nearest, or nobody. */
function nextOne(world: World): string | undefined {
  const k = world.k9!;
  let best: string | undefined;
  let bestM = NOTICE_M;
  for (const who of isCrisis(world) ? ['s0'] : people(world)) {
    if (k.calmed?.includes(who)) continue;
    const t = targetOf(world, who);
    if (!sittable(world, t) || !(isCrisis(world) || upset(world, t))) continue;
    const m = dist2d(k.dog.pos, (t.d ?? t.c)!.pos);
    if (m < bestM) [best, bestM] = [who, m];
  }
  return best;
}

const low = (p: Driver | Civilian): boolean => p.stage?.body === 'sitFloor';

/**
 * The side of them he sits on: always the one where he can lean on them and still look the same way as
 * they do, so whoever they are talking to gets his face and not his back.
 */
function sideOf(p: Driver | Civilian): { x: number; z: number } {
  return { x: -Math.cos(p.yaw), z: Math.sin(p.yaw) };
}

/** Walks him to a spot, round the walls. True when he is there. */
function walkTo(world: World, calm: K9Calm, to: Vec3): boolean {
  const k = world.k9!;
  const far = dist2d(k.dog.pos, to);
  if (far < 0.05) return true;
  k.dog.mode = 'walk';
  if (far < 0.9) {
    // The last steps, right up against them.
    const s = Math.min(1, (WALK * 0.6 * DT) / far);
    k.dog.yaw = Math.atan2(to.x - k.dog.pos.x, to.z - k.dog.pos.z);
    k.dog.pos.x += (to.x - k.dog.pos.x) * s;
    k.dog.pos.z += (to.z - k.dog.pos.z) * s;
    return false;
  }
  if (world.t >= calm.pathAt || !k.path.length) {
    k.path = findPath(world.level, k.dog.pos, to) ?? [];
    calm.pathAt = world.t + 0.4;
  }
  if (k.path.length) k.dog.yaw = walkStep(world, k.dog.pos, k.path, WALK, 0.2).yaw;
  return false;
}

/** His handler lets him get on with it: he stays back, and only follows when the lead runs out. */
function handlerWaits(world: World): void {
  const { dog, handler: h } = world.k9!;
  const d = dist2d(h.pos, dog.pos);
  h.yaw = Math.atan2(dog.pos.x - h.pos.x, dog.pos.z - h.pos.z);
  if (d <= LEAD_M) return;
  walkStep(world, h.pos, [{ ...dog.pos }], WALK, 0.25);
}

/** One of their lines, only into a silence. On a call with a scene playing, only if its next line is far enough off. */
function speak(world: World, calm: K9Calm, lines: readonly string[]): boolean {
  const f = world.floor;
  if (f.now.talk || f.now.radio || world.t < f.freeAt.talk || f.waiting.some((w) => w.lane === 'talk'))
    return false;
  const text = createRng((world.seed ^ hashId(`k9calm:${calm.who}:${calm.said}`)) >>> 0).pick(lines);
  const si = calm.who.startsWith('s') ? Number(calm.who.slice(1)) : 0;
  const civ = calm.who.startsWith('c:') ? calm.who.slice(2) : undefined;
  const line = civ
    ? { type: 'speak' as const, who: 'civilian' as const, civ, text }
    : { type: 'speak' as const, who: 'driver' as const, text, ...(si ? { si } : {}) };
  if (scenePlaying(world)) {
    const s = world.scene!;
    const node = world.incident.scenes![s.on]!.nodes.find((n) => n.id === s.node);
    const until = s.forkAt >= 0 ? s.forkAt + (node?.fork?.silence?.after ?? 99) : s.at;
    if (s.away.since >= 0 || until - world.t < lineSeconds(text, line.who) + 0.25) return false;
    return sceneLine(world, line) > 0;
  }
  if (!say(world, line, { how: 'remark' })) return false;
  const { d, c } = targetOf(world, calm.who);
  (d ?? c)!.speakAt = Math.max((d ?? c)!.speakAt, world.t + 6);
  return true;
}

function talk(world: World, calm: K9Calm, at: Vec3): void {
  if (calm.said >= 2 || world.mission.ended) return;
  const crisis = isCrisis(world);
  const civ = calm.who.startsWith('c:');
  if (calm.said === 0) {
    if (calm.leaned < FIRST_LINE_S) return;
    if (!speak(world, calm, crisis ? CRISIS_DOG_LINES : civ ? CALM_CIV_DOG_LINES : CALM_DOG_LINES)) return;
  } else {
    // The man by the pond has less time: the talk is nearly done when he puts the blade down.
    if (calm.leaned < (crisis ? 3 : SECOND_LINE_S) || world.t < calm.saidAt + (crisis ? 2 : 5)) return;
    if (!world.officers.some((o) => o.alive && dist2d(o.pos, at) < 10)) return;
    if (
      !speak(world, calm, crisis ? CRISIS_OFFICER_LINES : civ ? CALM_CIV_OFFICER_LINES : CALM_OFFICER_LINES)
    )
      return;
  }
  calm.said++;
  calm.saidAt = world.t;
}

/** What a second of him does for them. */
function ease(world: World, calm: K9Calm, { d, c }: Target): void {
  const was = calm.leaned;
  calm.leaned += DT;
  if (c) {
    if (was < SETTLE_S && calm.leaned >= SETTLE_S) civSettle(world, c);
    return;
  }
  asSuspect(world, Number(calm.who.slice(1)), () => {
    for (const m of ['fear', 'panic', 'anger'] as const)
      if (d!.mood[m] > EASE[m][1]) bump(world, m, -EASE[m][0] * DT);
  });
  if (calm.eased < COMPLY_ADDS && d!.compliance < COMPLY_TOP) {
    calm.eased += COMPLY_S * DT;
    d!.compliance += COMPLY_S * DT;
  }
}

/** The person-in-crisis call: he comes up quietly behind the officer and sits down to wait. True while he walks. */
function arrive(world: World): boolean {
  const k = world.k9!;
  if (k.phase === 'waiting') {
    // Dispatch gets its first word in before his handler does.
    if (world.t < k.at || world.mission.dispatchIdx < 1 || world.floor.now.radio) return true;
    if (world.mission.ended || world.driver.escaped) {
      k.phase = 'gone';
      return true;
    }
    radio(world, CRISIS_RADIO);
    world.events.push({ t: world.t, type: 'k9', result: 'arrived' });
    const him = mainSuspect(world).pos;
    const d = dist2d(k.home, him) || 1;
    const t = Math.min(1, WAIT_M / d);
    const spot = { x: him.x + (k.home.x - him.x) * t, y: 0, z: him.z + (k.home.z - him.z) * t };
    k.path = findPath(world.level, k.dog.pos, spot) ?? [];
    k.phase = 'approach';
    k.dog.mode = 'walk';
  }
  if (k.phase !== 'approach') return false;
  if (k.path.length) k.dog.yaw = walkStep(world, k.dog.pos, k.path, WALK, 0.2).yaw;
  if (!k.path.length) {
    k.phase = 'result';
    k.since = world.t;
    k.dog.mode = 'sit';
  }
  // Two steps behind him, not on top of the man they came for.
  const h = k.handler.pos;
  if (dist2d(h, k.dog.pos) > 1.8) walkStep(world, h, [{ ...k.dog.pos }], WALK, 0.25);
  k.handler.yaw = Math.atan2(k.dog.pos.x - h.x, k.dog.pos.z - h.z);
  return true;
}

const free = (k: K9Unit): boolean => k.phase === 'result' || k.phase === 'leaving';

/** Runs all of it. True while the dog is busy with somebody (the rest of his visit waits). */
export function updateCalm(world: World): boolean {
  const k = world.k9!;
  if (world.incident.real || world.horde) return false;
  if (isCrisis(world) && !k.calm && arrive(world)) return true;
  if (!k.calm) {
    if (!free(k) || world.mission.ended) return false;
    // He waits for the man by the pond as long as it takes.
    const { state, escaped, hp } = world.driver;
    if (isCrisis(world) && !k.calmed && state !== 'cuffed' && !escaped && hp > 0) k.since = world.t;
    if (danger(world)) return false;
    const who = nextOne(world);
    if (!who) return false;
    const { d, c } = targetOf(world, who);
    k.calm = {
      who,
      phase: 'go',
      goAt: world.t,
      pathAt: 0,
      side: sideOf((d ?? c)!),
      leaned: 0,
      eased: 0,
      said: 0,
      saidAt: 0,
    };
    k.path = [];
  }
  const calm = k.calm;
  handlerWaits(world);
  const t = targetOf(world, calm.who);
  // At the pond he stays with him to the end.
  const done = calm.leaned > LEAN_S + (calm.said < 2 ? LEAN_MORE_S : 0) && !isCrisis(world);
  // A shut door in the way, or somebody who keeps walking off: he leaves them be.
  const lost = calm.phase === 'go' && world.t - calm.goAt > GO_S;
  if (lost && !isCrisis(world)) k.calmed = [...(k.calmed ?? []), calm.who];
  if (calm.phase !== 'back' && (done || lost || danger(world) || !sittable(world, t))) {
    calm.phase = 'back';
    calm.goAt = world.t;
    calm.pathAt = 0;
    k.path = [];
  }
  if (calm.phase === 'back') {
    const h = k.handler.pos;
    const d = dist2d(h, k.dog.pos);
    const at = {
      x: h.x + ((k.dog.pos.x - h.x) / (d || 1)) * 1.2,
      y: 0,
      z: h.z + ((k.dog.pos.z - h.z) / (d || 1)) * 1.2,
    };
    if (d > 1.3 && world.t - calm.goAt < GO_S && !walkTo(world, calm, at)) return true;
    k.dog.mode = calm.leaned > 0 && !isCrisis(world) ? 'play' : 'sit';
    delete k.calm;
    k.path = [];
    k.phase = 'result';
    k.since = world.t;
    return true;
  }
  const p = (t.d ?? t.c)!;
  const gap = low(p) ? SIDE_LOW_M : SIDE_M;
  // Until he is close he follows them if they turn.
  if (calm.phase === 'go' && dist2d(k.dog.pos, p.pos) > 1.4) calm.side = sideOf(p);
  // A little ahead of their leg, so their hands don't hide his face.
  const spot = {
    x: p.pos.x + calm.side.x * gap + calm.side.z * AHEAD_M,
    y: 0,
    z: p.pos.z + calm.side.z * gap - calm.side.x * AHEAD_M,
  };
  if (calm.phase === 'lean' && dist2d(k.dog.pos, spot) > LEFT_M) {
    calm.phase = 'go';
    calm.goAt = world.t;
    calm.pathAt = 0;
  }
  if (calm.phase === 'go') {
    if (!walkTo(world, calm, spot)) return true;
    calm.phase = 'lean';
    k.path = [];
    if (!k.calmed?.includes(calm.who)) {
      k.calmed = [...(k.calmed ?? []), calm.who];
      // Word of him that never found a quiet moment is no news by now.
      const f = world.floor;
      f.waiting = f.waiting.filter((w) => w.e.text !== CRISIS_RADIO);
      const si = calm.who.startsWith('s') ? Number(calm.who.slice(1)) : 0;
      world.events.push({ t: world.t, type: 'k9', result: 'calm', ...(si ? { si } : {}) });
    }
  }
  // Seated with them on his left: that is the side he leans to (`k9Motion.ts`).
  k.dog.mode = 'lean';
  k.dog.yaw = Math.atan2(calm.side.z, -calm.side.x);
  ease(world, calm, t);
  talk(world, calm, p.pos);
  return true;
}
