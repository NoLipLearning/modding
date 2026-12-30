/**
 * The one door between Unity and the game's rules. The rules (`packages/sim`) are bundled as they are, with
 * nothing changed, and run inside Unity. Every tick Unity hands over what the player pressed, and gets back
 * where everybody is, what was said and what can be said next. Nothing in here decides anything.
 */
import { lipsDone, useWorkers } from './page';
import * as stage from './stage';
import {
  actorTake,
  buildCatalog,
  lineKey,
  speakerSlot,
  suspectSlot,
  takeKey,
  type SimEvent,
} from '@ci/shared';
import {
  canCuff,
  createWorld,
  emptyInput,
  eyeOf,
  forwardKinematics,
  isAsk,
  lineLabel,
  lineText,
  quickLines,
  ragdollSkeleton,
  stateHash,
  step,
  visibleCues,
  type Frame,
  type LineId,
  type PlayerInput,
  type World,
} from '@ci/sim';

type Catalog = ReturnType<typeof buildCatalog>;
/** What the player did this tick, as Unity sends it: only what is not at rest. */
export type Pressed = Partial<PlayerInput> & { line?: string };

const JOINTS = [
  'hips', 'spine', 'neck', 'shoulderL', 'elbowL', 'handL', 'shoulderR', 'elbowR', 'handR', 'hipL', 'kneeL', 'hipR', 'kneeR',
] as const; // prettier-ignore

let cat: Catalog;
let world: World;
let log: Pressed[] = [];
let look = 0;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** The recordings a line could play, best first: the person's own voice, then the role's shared one. */
function clips(voice: string, text: string, take = 1, slot?: string): string[] {
  const key = lineKey(text);
  const out: string[] = [];
  for (let n = take; n >= 1; n--) {
    const own = actorTake(slot, voice as 'driver', takeKey(key, n));
    if (own) out.push(`cast/${own}`);
  }
  for (let n = take; n >= 1; n--) out.push(`${voice}/${takeKey(key, n)}`);
  return out;
}

type Say = {
  who: string;
  text: string;
  /** Whose mouth it is. */
  slot: string;
  clips: string[];
  at: 'radio' | 'officer' | 'driver';
  dur: number;
  loud: number;
};

function said(w: World, e: SimEvent): Say | null {
  const persona = w.driver.personality?.id;
  const line = (who: string, voice: string, at: Say['at'], text: string, s: { dur?: number; take?: number; loud?: number }): Say => ({
    who,
    text,
    slot: at === 'officer' ? 'officer' : at === 'radio' ? '' : (speakerSlot(w.incident.id, e, persona) ?? ''),
    clips: clips(voice, text, s.take, voice === 'officer' ? undefined : speakerSlot(w.incident.id, e, persona)),
    at,
    dur: s.dur ?? 0,
    loud: s.loud ?? 0,
  }); // prettier-ignore
  switch (e.type) {
    case 'radio':
      return line(e.from ?? 'Dispatch', e.from ? 'civilian' : 'dispatch', 'radio', e.text, e);
    case 'cmd':
    case 'ask':
      return line('You', 'officer', 'officer', e.text, e);
    case 'speak':
      if (e.who === 'dispatch') return line('Dispatch', 'dispatch', 'radio', e.text, e);
      if (e.who === 'driver')
        return w.driver.hp > 0
          ? line(w.incident.roles.driver.label ?? 'Driver', 'driver', 'driver', e.text, e)
          : null;
      if (e.who === 'officer') return line('You', 'officer', 'officer', e.text, e);
      return line(e.who, e.who, 'driver', e.text, e);
    default:
      return null;
  }
}

/** Where every joint of the suspect is: 13 joints, each a position and three axes (12 numbers). */
function joints(w: World, d: Frame['driver']): number[] {
  let skel;
  if (d.ragdoll) skel = ragdollSkeleton(d.ragdoll);
  else {
    // In the seat only the head turns to the window (the same as `placeSuspect` in the browser game).
    const pose = d.pose.slice();
    const inSeat = d.inCar || d.seatYaw !== undefined;
    const folded = clamp((Math.min(-(pose[12] ?? 0), -(pose[14] ?? 0)) - 0.35) / 0.85, 0, 1);
    const turned = inSeat ? wrap(d.yaw - (d.seatYaw ?? 0)) * 0.8 * folded * folded * (3 - 2 * folded) : 0;
    const yaw = d.yaw - turned;
    const o = w.officer.pos;
    const watching = w.driver.hp > 0 && Math.hypot(o.x - d.pos.x, o.z - d.pos.z) < 7 && (pose[0] ?? 0) > 0.3;
    const want = watching ? clamp(wrap(Math.atan2(o.x - d.pos.x, o.z - d.pos.z) - yaw - (pose[3] ?? 0)), -1.1, 1.1) : (pose[5] ?? 0); // prettier-ignore
    look += (want - look) * 0.18;
    pose[5] = look;
    skel = forwardKinematics(pose, d.pos, yaw);
  }
  const out: number[] = [];
  for (const j of JOINTS) {
    const { p, R } = skel[j];
    out.push(p.x, p.y, p.z, ...(R as unknown as number[]));
  }
  return out.map((n) => Math.round(n * 1e5) / 1e5);
}

export function picture(w: World, events: SimEvent[]) {
  const o = w.officer;
  const d = w.frames[w.frames.length - 1]!.driver;
  const eye = eyeOf(o);
  const lines = w.mission.ended ? [] : quickLines(w);
  const f = w.frames[w.frames.length - 1]!;
  return {
    t: w.t,
    eye: [eye.x, eye.y, eye.z],
    speed: Math.hypot(f.officer.vel.x, f.officer.vel.z),
    weapon: o.weapon,
    aim: f.officer.aimBlend,
    light: f.officer.fl,
    recoil: f.officer.recoil,
    hp: o.hp,
    joints: joints(w, d),
    limp: !!d.ragdoll,
    state: w.driver.state,
    door: d.doorAngle,
    gun: d.gunOut,
    cues: visibleCues(w),
    cuff: canCuff(w),
    lines: lines.map((id) => ({ id, label: lineLabel(w, id), text: lineText(w, id) })),
    goals: (w.incident.objectives ?? []).map((g, i) => [g.text, w.mission.objectives[i]]),
    say: events.map((e) => said(w, e)).filter(Boolean),
    events: events.map((e) => e.type),
    taser: events
      .filter((e) => e.type === 'taser')
      .map((e) => [e.hit, e.a.x, e.a.y, e.a.z, e.b.x, e.b.y, e.b.z]),
    shots: events.flatMap((e) => {
      if (e.type !== 'shot' || !e.hit || !('p' in e.hit)) return [];
      const { from, hit } = e;
      return [[from.x, from.y, from.z, hit.p.x, hit.p.y, hit.p.z]];
    }),
    ended: w.mission.ended,
  };
}

function press(w: World, p: Pressed): PlayerInput {
  const { line, ...rest } = p;
  const inp: PlayerInput = { ...emptyInput(w), ...rest };
  if (line) {
    const id = line as LineId;
    if (isAsk(id)) inp.ask = id.slice(4);
    else inp.command = id;
  }
  return inp;
}

const rules = {
  load(json: string): void {
    const c = JSON.parse(json);
    cat = buildCatalog(c.levels, c.incidents);
  },
  start(id: string, seed: number): string {
    const incident = cat.incidents.find((i) => i.id === id)!;
    world = createWorld(cat.levels[incident.level]!, incident, { seed, driverMode: 'random', twists: 'random' });
    log = [];
    look = 0;
    if ('host' in globalThis) stage.open(world);
    return JSON.stringify({
      driver: world.driver.personality?.id,
      slot: suspectSlot(id, 0, world.driver.personality?.id),
    });
  },
  /** One thirtieth of a second. */
  tick(json: string): string {
    const p: Pressed = JSON.parse(json);
    log.push(p);
    const before = world.events.length;
    step(world, press(world, p));
    return JSON.stringify(picture(world, world.events.slice(before)));
  },
  hash: (): string => stateHash(world),
  /** Everything the player pressed, to play the same call again somewhere else. */
  log: (): string => JSON.stringify(log),
};
(globalThis as unknown as { rules: typeof rules }).rules = rules;
/** The picture (stage.ts). Unity puts its `host` in place first; without one only the rules run. */
(globalThis as unknown as Record<string, unknown>).stage = {
  begin: useWorkers,
  draw: stage.draw,
  out: () => stage.out,
  room: (n: number) => new Float32Array(n),
  speak: stage.speak,
  mime: stage.mime,
  lips: lipsDone,
  names: stage.names,
};
export type Rules = typeof rules;
