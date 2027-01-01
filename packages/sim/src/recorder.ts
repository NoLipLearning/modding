import { inCuffs, stopPose } from './streetStop';
import { postPose } from './residents';
import { emsFrame } from './ems';
import { HANDLER, bodyFrame } from './bodies';
import { reelFrame } from './carHit';
import { fleetFrame } from './fleet';
import { tasedFrame } from './tased';
import { critterFrame } from './critters';
import { swarmFrame } from './swarm';
import { fpvFrame } from './fpv';
import { crewFrame, fireFrame } from './fireCrew';
import { messFrame } from './mess';
import { lineFrame } from './fireLines';
import { waysFrame } from './fireWays';
import { faceOf } from './faces';
import { risingName } from './rising';
import { easeShown } from './shown';
import { defOf } from './driver/personality';
import { hugsBag, type StageBody } from './stage';
import { clockAt } from '@ci/shared';
import type { Grading, Incident, Intent, SimEvent, Site, Temper } from '@ci/shared';
import { seatHeading } from './stopCar';
import { stripsIn } from './spikes';
import { callKind } from './pacing';
import type { Driver, Frame, Officer, World } from './types';
import { crowdPose } from './crowd';
import { workPose, worksFrame } from './roadwork';
import { othersFrame } from './othersActing';
import { lifePose } from './brain/life';

export type Recording = {
  seed: number;
  incidentId: string;
  /** The call this one was built from by the call generator (missing for ordinary calls). */
  from?: string;
  /** Level and site the call ran in (missing in older recordings, which are all route9). */
  levelId?: string;
  siteId?: string;
  /** The site itself when it was made on the spot (an on-view stop), since the level doesn't list it. */
  site?: Site;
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
  /** What a suspect who means to fight reaches for, and what the review calls him (missing in older recordings: gun, Driver). */
  weapon?: 'gun' | 'knife' | 'phone';
  suspect?: string;
  /** A serious call's own words for the review, the paper and the video (missing otherwise). */
  serious?: Incident['serious'];
  /** The main suspect is a woman, so the review and the video say "she" (missing for a man). */
  suspectSex?: 'f';
  /** The other suspects' sexes in order, when one of them is a woman. */
  extraSexes?: ('m' | 'f')[];
  /** Slumped-driver calls: how the driver was found (missing otherwise). */
  slump?: 'overdose' | 'drunk' | 'startled';
  /** The driver needed first aid when found (a welfare call or an overdose). */
  needsAid?: boolean;
  /** Whether a long gun fit the call (plan L6), and what dispatch called it, for the review. */
  longGun?: 'warranted' | 'unwarranted';
  /** A pursuit's aftermath: the building the car ended up in (plan K5), for the review. */
  crashedInto?: string;
  callKind?: string;
  /** The call's own grading rules (missing: the traffic-stop rubric). */
  grading?: Grading;
  /** Shift modifiers in force (missing: none). */
  mods?: string[];
  /** Call start time, "HH:MM:SS" (missing: the default 02:14:07). */
  clock?: string;
  /** Officer names on a co-op call, host first; frame `others` follow this order after the host. */
  officers?: string[];
  /** How the main suspect read when the call started (missing in older recordings). */
  temper?: Temper;
  /** Traffic stop: who the driver really was, for the review (missing on other calls). */
  stop?: { record: string; reason: string; lied: boolean; personality?: string };
  /** Extra suspects (same order as each frame's `extras`): name, intent, and how each ended up. */
  extras?: { label: string; intent: Intent; state: string; escaped: boolean; dead: boolean; look?: Look }[];
};

type Look = { skin: number; top: number; bottom: number; hair: number };

function officerFrame(world: World, o: Officer): Frame['officer'] {
  return {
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
    ...(o.seated ? { seated: true } : {}),
    ...(o.seated && o.perch ? { perch: o.perch } : {}),
    ...(o.down ? { lying: true } : {}),
    ...bodyFrame(world, `officer:${world.officers.indexOf(o)}`),
    ...(o.longGun ? { lg: o.longGun.id } : {}),
    ...(o.ext ? { bottle: true as const } : {}),
  };
}

/** The main suspect fell before the call began (a welfare check). */
const startedDown = (w: World): boolean => !w.si && !!w.incident.roles.driver.startsDown;

function suspectFrame(w: World, d: Driver, startedDown = false): Frame['driver'] {
  const t = w.t;
  // Hit at the wheel he slumps in the seat for a moment before he falls out of it.
  const slumps = d.fallOut !== undefined && !d.ragdoll;
  const seat =
    d.state === 'in_car' || d.state === 'exiting' || d.loaded || slumps ? seatHeading(w, d) : undefined;
  return {
    pos: { ...d.pos },
    yaw: d.yaw,
    pose: d.pose.slice(),
    ...(d.stride && !d.ragdoll ? { stride: { ...d.stride } } : {}),
    gunOut: d.gunOut,
    ...(d.gunOut && d.big ? { big: d.big } : {}),
    knifeOut: d.knifeOut,
    phoneOut: d.phoneOut,
    ...(d.state === 'cuffed' ? { cuffs: true as const } : {}),
    doorAngle: d.doorAngle,
    ...(d.state === 'in_car' || d.loaded || slumps ? { inCar: true as const } : {}),
    ...(seat !== undefined ? { seatYaw: seat } : {}),
    ragdoll: d.ragdoll ? Array.from(d.ragdoll.pos) : null,
    ...(d.pantsDown ? { pantsDown: true as const } : {}),
    ...(d.zapped && d.state === 'in_car' ? tasedFrame(d.zapped, t) : {}),
    ...(d.lost?.length ? { lost: d.lost.map((l) => ({ ...l, at: { ...l.at } })) } : {}),
    face: faceOf(d, startedDown),
    ...(d.reaction && !d.slump && d.hp > 0 && t < (d.reaction.release ?? d.reaction.until)
      ? { expression: d.reaction }
      : {}),
    ...(d.personality ? { personality: d.personality.id } : {}),
    ...(d.hp > 0 ? stageFrame(d.stage, t) : stageFrame(d.stage, Infinity)),
  };
}

/**
 * The recording's memory budget. Every tick used to be kept for the whole call: about 3 MB a minute
 * on a call and 9 MB a minute in the horde, without end. Now the last minute stays at full rate (the
 * live view and the newest moments), older stretches thin out (10 a second, then 1 a second after
 * ten minutes), and the seconds around a shot, a hit or a crash keep 10 a second however old they
 * are. The video blends between kept frames, so thinned stretches still play smoothly.
 */
export const FRAME_BUDGET = {
  /** Thin the recording this often (ticks). */
  every: 300,
  /** Younger than this (s): every frame kept. */
  fullFor: 60,
  /** Then one frame per this many seconds, until `coarseAfter`. */
  midGap: 0.1,
  coarseAfter: 600,
  coarseGap: 1,
  /** Seconds either side of a key moment kept at `midGap`. */
  keyPad: 2,
  /**
   * The horde never plays an incident video (a results line, then the title screen), so it keeps only
   * this many seconds: enough to draw the view and catch a co-op partner up. Its recording used to
   * grow about 4 MB a minute for ten minutes, and the browser got slower and slower cleaning up after
   * it (Eric, Dec 19: "horde becomes increasingly laggy each wave").
   */
  hordeKeep: 15,
} as const;

/** Horde: drops every frame older than `FRAME_BUDGET.hordeKeep` seconds. */
export function trimHordeFrames(world: World): void {
  const fr = world.frames;
  const from = world.t - FRAME_BUDGET.hordeKeep;
  let i = 0;
  while (i < fr.length - 2 && fr[i]!.t < from) i++;
  if (i > 0) fr.splice(0, i);
}

/** Moments the incident video and the best-moment replay cut to. */
const KEY_EVENTS = new Set([
  'shot',
  'hordeShot',
  'officerHit',
  'civilianHit',
  'brawlHit',
  'carHit',
  'punch',
  'stab',
  'swing',
  'tased',
  'takedown',
  'limbOff',
  'dead',
  'officerDown',
  'officerFell',
  'carCrash',
  'crash',
  'cuffed',
  'grab',
  'emsBoom',
]);

/** Arms that a pose alone can't show (foldArms.ts in the client). */
const foldedAs = (s: StageBody): Frame['driver']['folded'] => {
  if (hugsBag(s)) return 'hugBag';
  if (s.once || s.move) return undefined;
  return s.arms === 'foldArms' || s.arms === 'hugSelf' || s.arms === 'signing' || s.arms === 'call'
    ? s.arms
    : undefined;
};
/** A phone at the ear lies along the cheek, not up out of the fist, and a bag in the arm stands up. */
const heldAs = (s: StageBody, t: number): string => {
  const as = t === Infinity ? undefined : foldedAs(s);
  if (as === 'call' && s.hold === 'phone') return 'phoneEar';
  return as === 'hugBag' ? 'foodBagArm' : s.hold!;
};

/** What someone holds, wears and looks at because the call's stage says so. */
const stageFrame = (s: StageBody | undefined, t: number) => ({
  ...(s?.hold ? { hold: heldAs(s, t) } : {}),
  ...(s?.wear?.length ? { wear: s.wear } : {}),
  ...(s?.gaze !== undefined ? { gaze: s.gaze } : {}),
  // Somebody who jumped at a noise really looks there, and not away again at once.
  ...(s?.attends && !s.bang ? { attends: true } : {}),
  ...(s?.fingers && s.beats && t !== Infinity
    ? { fingers: s.fingers }
    : // Showing off his arms takes fists: with open hands it is somebody giving up.
      s?.move?.name === 'flex' && t !== Infinity
      ? { fingers: ['fistShake', 'fistShake'] as const }
      : {}),
  ...(s && t !== Infinity && foldedAs(s) ? { folded: foldedAs(s) } : {}),
  ...(s?.face && t < (s.face.release ?? s.face.until) ? { expression: s.face } : {}),
});

/** Someone drew, dropped or swapped something between these two frames: the video must keep both. */
function changedHands(a: Frame, b: Frame) {
  const tool = (x: Frame['officer'], y?: Frame['officer']) =>
    x.weapon !== y?.weapon ||
    x.lg !== y.lg ||
    x.bottle !== y.bottle ||
    x.seated !== y.seated ||
    x.alive !== y.alive;
  const held = (x: Frame['driver'], y?: Frame['driver']) =>
    x.gunOut !== y?.gunOut || x.knifeOut !== y.knifeOut || x.phoneOut !== y.phoneOut || x.hold !== y.hold;
  return (
    tool(a.officer, b.officer) ||
    held(a.driver, b.driver) ||
    a.groundGun.visible !== b.groundGun.visible ||
    a.groundGun.item !== b.groundGun.item ||
    a.groundGun.big !== b.groundGun.big ||
    a.pieces !== b.pieces ||
    a.litter !== b.litter ||
    a.civilians?.some((x, i) => x.hold !== b.civilians?.[i]?.hold || x.wear !== b.civilians?.[i]?.wear) ||
    a.others?.length !== b.others?.length ||
    a.extras?.length !== b.extras?.length ||
    a.others?.some((x, i) => tool(x, b.others?.[i])) ||
    a.extras?.some((x, i) => held(x, b.extras?.[i]))
  );
}

/** Drops frames the budget no longer needs (see `FRAME_BUDGET`). Same input, same result, so co-op stays in step. */
export function thinFrames(world: World): void {
  const fr = world.frames;
  const B = FRAME_BUDGET;
  const fullFrom = world.t - B.fullFor;
  if (fr.length < 3 || fr[1]!.t >= fullFrom) return;
  const keys: number[] = [];
  for (const e of world.events) if (KEY_EVENTS.has(e.type)) keys.push(e.t);
  keys.sort((a, b) => a - b);
  let k = 0;
  const out: Frame[] = [fr[0]!];
  let last = fr[0]!.t;
  for (let i = 1; i < fr.length; i++) {
    const f = fr[i]!;
    if (f.t >= fullFrom) {
      out.push(f);
      continue;
    }
    while (k < keys.length && keys[k]! < f.t - B.keyPad) k++;
    const nearKey = k < keys.length && keys[k]! <= f.t + B.keyPad;
    const gap = nearKey || world.t - f.t < B.coarseAfter ? B.midGap : B.coarseGap;
    // A hair under the gap, so a frame every 3 ticks counts as 0.1 s apart despite rounding.
    if (
      f.atShot ||
      changedHands(f, fr[i - 1]!) ||
      (fr[i + 1] && changedHands(f, fr[i + 1]!)) ||
      f.t - last >= gap - 1e-6
    ) {
      out.push(f);
      last = f.t;
    }
  }
  if (out.length < fr.length) {
    fr.length = 0;
    for (const f of out) fr.push(f);
  }
}

const beforeHit = new WeakMap<World, { t: number; state: NonNullable<Frame['atShot']> }>();
// Called while the shot's target is the active suspect.
export function rememberShot(world: World, si: number): void {
  if (beforeHit.get(world)?.t === world.t) return;
  beforeHit.set(world, {
    t: world.t,
    state: {
      si,
      driver: suspectFrame(world, world.driver, startedDown(world)),
      groundGun: { ...world.groundGun, pos: { ...world.groundGun.pos } },
    },
  });
}
export function recordFrame(world: World): void {
  const shot = beforeHit.get(world);
  beforeHit.delete(world);
  if (world.tick > 0 && world.tick % FRAME_BUDGET.every === 0)
    if (world.horde) trimHordeFrames(world);
    else thinFrames(world);
  const o = world.officers[0] ?? world.officer;
  const driver = suspectFrame(world, world.driver, startedDown(world));
  const line = world.floor.now.talk;
  const extras = world.extras.map((d) => suspectFrame(world, d));
  if (line?.conv && line.until > world.t && line.who.startsWith('officer:')) {
    const i = line.listenerIndex ?? 0;
    const person = i ? world.extras[i - 1] : world.driver;
    const heard = i ? extras[i - 1] : driver;
    if (heard && person && !person.slump && person.hp > 0)
      heard.listening = { since: line.from, officer: Number(line.who.slice(8)) || 0 };
  }
  const others = othersFrame(world);
  const frame: Frame = {
    ...(shot?.t === world.t ? { atShot: shot.state } : {}),
    t: world.t,
    ...reelFrame(world),
    officer: officerFrame(world, o),
    ...(world.officers.length > 1
      ? { others: world.officers.slice(1).map((o) => officerFrame(world, o)) }
      : {}),
    driver,
    ...(extras.length ? { extras } : {}),
    groundGun: { ...world.groundGun, pos: { ...world.groundGun.pos } },
    doors: world.doors.map((d) => d.angle),
    ...(world.doors.some((d) => d.wedgeUntil && d.open)
      ? { wedged: world.doors.flatMap((d, i) => (d.wedgeUntil && d.open ? [i] : [])) }
      : {}),
    ...(world.doors.some((d) => d.off !== undefined)
      ? {
          lifted: world.doors.flatMap((d, i) =>
            d.off === undefined ? [] : [{ i, k: d.off, side: d.offSide ?? 1 }],
          ),
        }
      : {}),
    ...(world.cars.length
      ? {
          cars: world.cars.map((c) => ({
            pos: { ...c.pos },
            yaw: c.yaw,
            lights: c.lights,
            siren: c.siren,
            speed: c.speed,
            police: c.police,
            ...(c.color !== undefined ? { color: c.color } : {}),
            ...(c.ambulance ? { ambulance: true } : {}),
            ...(c.engine ? { engine: true as const } : {}),
            ...(c.flats ? { flats: c.flats } : {}),
            ...(c.wear ? { wear: c.wear } : {}),
            ...(c.dents ? { dents: c.dents } : {}),
            ...(c.drift ? { drift: c.drift } : {}),
            ...(c.input?.handbrake ? { hand: true as const } : {}),
            ...(c.blink ? { blink: c.blink } : {}),
            ...(c.mud ? { mud: true as const } : {}),
            ...(c.pit ? { pit: c.pit.end * c.pit.deep } : {}),
            ...(c.glass ? { glass: c.glass } : {}),
            ...(c.window !== undefined ? { stopped: true, window: c.window } : {}),
            ...(c.hirail ? { hirail: true } : {}),
            ...(c.suv ? { suv: true, rear: c.rear ?? 0 } : {}),
            ...(c.ambulance && c.rear ? { rear: c.rear } : {}),
            ...(c.leaves ? { leaves: c.leaves } : {}),
            ...(c.wreck !== undefined ? { wreck: c.wreck } : {}),
            ...(c.trunkAt !== undefined ? { trunkAt: c.trunkAt } : {}),
            ...(c.police && !c.ambulance ? { strips: stripsIn(c) } : {}),
          })),
        }
      : {}),
    ...(world.glass ? { glass: { ...world.glass } } : {}),
    ...(world.fleet ? { fleet: fleetFrame(world) } : {}),
    ...(world.strips?.length ? { strips: world.strips.map((s) => ({ a: { ...s.a }, b: { ...s.b } })) } : {}),
    ...(world.pursuit?.ram
      ? {
          ram: {
            x: world.pursuit.ram.x,
            z: world.pursuit.ram.z,
            age: world.t - world.pursuit.ram.t,
            car: world.cars.findIndex((c) => c.id === world.pursuit!.ram!.into),
          },
        }
      : {}),
    ...(world.roadwork ? { roadwork: worksFrame(world.roadwork) } : {}),
    ...(world.mess?.knocked.length ? { mess: messFrame(world) } : {}),
    ...(world.crashes?.length
      ? { crashes: world.crashes.map((c) => ({ x: c.at.x, z: c.at.z, yaw: c.yaw, age: world.t - c.t })) }
      : {}),
    ...(world.walkers.length
      ? {
          walkers: world.walkers.map((w, i) => {
            const pose =
              risingName(world, `walker:${i}`) ??
              stopPose(w, world) ??
              crowdPose(w) ??
              postPose(world.level, w) ??
              workPose(w) ??
              lifePose(w);
            return {
              pos: { ...w.pos },
              yaw: w.yaw,
              phase: w.phase,
              ...(w.down ? { down: true } : {}),
              ...(w.job !== undefined ? { job: w.job } : {}),
              ...(pose ? { pose } : {}),
              ...(inCuffs(w) ? { cuffs: true as const } : {}),
              ...(w.ride !== undefined ? { ride: w.ride } : {}),
              ...(w.post ? { who: w.post.id } : {}),
              ...(w.up ? { up: w.up } : {}),
              ...bodyFrame(world, `walker:${i}`),
            };
          }),
        }
      : {}),
    civilians: world.civilians.map((c) => ({
      pos: { ...c.pos },
      yaw: c.yaw,
      pose: c.pose.slice(),
      ...(c.stride ? { stride: { ...c.stride } } : {}),
      phone: c.phoneOut,
      gone: c.state === 'gone',
      ...bodyFrame(world, c.id),
      ...stageFrame(c.stage, world.t),
    })),
    ...(world.pieces ? { pieces: world.pieces } : {}),
    ...(world.litter ? { litter: world.litter } : {}),
    ...(world.swarm ? { swarm: swarmFrame(world.swarm) } : {}),
    ...(world.critters ? { critters: critterFrame(world)! } : {}),
    ...(world.fpv && world.fpv.phase !== 'done' ? { fpv: fpvFrame(world)! } : {}),
    ...(world.k9 && world.k9.phase !== 'waiting' && world.k9.phase !== 'gone'
      ? {
          k9: {
            dog: {
              pos: { ...world.k9.dog.pos },
              yaw: world.k9.dog.yaw,
              mode: world.k9.dog.mode,
              ...(world.k9.down?.y ? { up: world.k9.down.y } : {}),
              ...(world.k9.find?.item && !world.k9.chase ? { item: world.k9.find.item } : {}),
              ...(world.k9.donut?.took ? { item: 'donut' } : {}),
            },
            handler: {
              pos: { ...world.k9.handler.pos },
              yaw: world.k9.handler.yaw,
              ...(world.k9.handler.down ? { down: true } : {}),
              ...(world.k9.donut && !world.k9.donut.took ? { item: 'donut' } : {}),
              ...(risingName(world, HANDLER) ? { pose: risingName(world, HANDLER)! } : {}),
              ...bodyFrame(world, HANDLER),
            },
          },
        }
      : {}),
    ...(world.fires?.length ? { fires: fireFrame(world) } : {}),
    ...(world.fireWays ? { fireWays: waysFrame(world) } : {}),
    ...(world.fireLines?.length ? { fireLines: lineFrame(world) } : {}),
    // (Whoever was shot is still lying there after the engine has left without them.)
    ...(world.fireCrew &&
    (world.fireCrew.phase !== 'gone' || world.fireCrew.men.some((m) => !m.gone && m.act === 'down'))
      ? { fireCrew: crewFrame(world, world.fireCrew) }
      : {}),
    ...(others ? { acting: others } : {}),
    ...(world.ems && world.ems.medics.length ? { ems: emsFrame(world, world.ems) } : {}),
  };
  easeShown(world, frame);
  world.frames.push(frame);
}

export function toRecording(world: World): Recording {
  const last = world.frames[world.frames.length - 1];
  return {
    seed: world.seed,
    incidentId: world.incident.id,
    ...(world.incident.from ? { from: world.incident.from } : {}),
    levelId: world.level.id,
    ...(world.site ? { siteId: world.site.id } : {}),
    // A place made on the spot, or dressed for this call: the video needs it as it was.
    ...(world.site && (world.opts.siteDef || world.incident.stage) ? { site: world.site } : {}),
    frames: world.frames,
    events: world.events,
    duration: last ? last.t : 0,
    intent: world.intent0,
    aided: world.driver.aided,
    twists: [...world.twists],
    objectives: (world.incident.objectives ?? []).map(({ id, text, optional }) => ({ id, text, optional })),
    civilians: world.civilians.map(({ id, name }) => ({ id, name })),
    weapon: world.incident.reachItem.fight,
    suspect: world.incident.serious?.noun ?? world.incident.roles.driver.label ?? 'Driver',
    ...(world.incident.serious ? { serious: world.incident.serious } : {}),
    ...(world.incident.roles.driver.look?.sex === 'f' ? { suspectSex: 'f' as const } : {}),
    ...(world.incident.roles.extras?.some((e) => e.look?.sex === 'f')
      ? { extraSexes: world.incident.roles.extras.map((e) => e.look?.sex ?? ('m' as const)) }
      : {}),
    ...(world.slump0 ? { slump: world.slump0 } : {}),
    ...(world.incident.roles.driver.startsDown || world.slump0 === 'overdose' ? { needsAid: true } : {}),
    ...(world.incident.grading ? { grading: world.incident.grading } : {}),
    ...(world.opts.storyVars?.crash ? { crashedInto: world.opts.storyVars.crash } : {}),
    ...(world.incident.longGun
      ? { longGun: world.incident.longGun, callKind: callKind(world.incident) }
      : {}),
    temper: world.driver.temper.start,
    ...(stopInfo(world) ? { stop: stopInfo(world)! } : {}),
    ...(shiftClock(world) ? { clock: shiftClock(world) } : {}),
    ...(world.opts.mods?.length ? { mods: [...world.opts.mods] } : {}),
    ...(world.officers.length > 1 ? { officers: world.officers.map((o, i) => officerName(o, i)) } : {}),
    ...(world.extras.length
      ? {
          extras: world.extras.map((d, i) => {
            const look = world.incident.roles.extras?.[i]?.look;
            return {
              label: d.extra?.label ?? 'Suspect',
              intent: d.intent,
              state: d.state,
              escaped: d.escaped,
              dead: d.hp <= 0,
              ...(look ? { look } : {}),
            };
          }),
        }
      : {}),
  };
}

/** The bodycam clock the officer saw: the shift's hour by day and at dusk, else the call's own (`shownClock` in the client). */
function shiftClock(world: World): string | undefined {
  return world.time && world.time !== 'night'
    ? clockAt(world.time, world.incident.clock)
    : world.incident.clock || undefined;
}

function stopInfo(world: World): Recording['stop'] | null {
  const story = world.driver.story;
  const record = story?.vars.record;
  if (!story || !record) return null;
  return {
    record,
    reason: story.vars.reason ?? '',
    lied: story.facts.some((f) => f.lying && f.id !== 'reason'),
    ...(defOf(world.driver) ? { personality: defOf(world.driver)!.name } : {}),
  };
}

/** An officer's call sign: its name, or "Unit N" by position. */
export function officerName(o: Officer, i: number): string {
  return o.name ?? `Unit ${i + 1}`;
}
