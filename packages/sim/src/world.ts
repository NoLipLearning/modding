import { updateRoadwork } from './roadwork';
import { updateTownJokes } from './townJokes';
import { stepBodies } from './bodies';
import { standClear } from './personalSpace';
import { updateCarHits } from './carHit';
import { bandaging, updateWounds } from './officerWounds';
import { placeSwarm, swarmHash, updateSwarm } from './swarm';
import { placeCritters, updateCritters } from './critters';
import { fpvFlying, fpvHash, placeFpv, standBeside, updateFpv } from './fpv';
import { planK9, updateK9 } from './k9';
import { updateToss } from './k9Find';
import { updateHide } from './k9Track';
import { updateSecrets } from './secrets';
import {
  dressSite,
  heightAt,
  hilly,
  levelGeometry,
  siteLevel,
  type Equipment,
  type Incident,
  type Intent,
  type Level,
  type Site,
  type Vec3,
} from '@ci/shared';
import { DEFAULT_EQUIPMENT } from './equipment';
import { createRng } from './rng';
import { OFFICER_RADIUS, updateOfficerMovement } from './player';
import { clearSpot, navGrid, walkable } from './nav';
import { rollStory } from './dialogue/story';
import { talkInput, updateDialogue } from './dialogue/talk';
import { POSES } from './skeleton';
import { updateDriver } from './driver/ai';
import { startStage } from './stage';
import { startPile } from './driver/pile';
import { applyPersonalityMood } from './driver/personality';
import { newTemper, rollTemper } from './driver/temper';
import { driverBrain, feedBrains } from './brain/attach';
import { MOOD_START, updateMood } from './driver/mood';
import { applyTwists, rollTwists, updateTwists } from './driver/twists';
import { dashArrive, rollWildcard, updateWildcard } from './driver/wildcards';
import { startShootout, updateBreakOut } from './driver/shootout';
import { updateHeat } from './heat';
import { updateGrab } from './grab';
import { COMMANDS, issueCommand } from './commands';
import type { CommandId } from '@ci/shared';
import { updateCamOff, updateDispatch, updateMission } from './mission';
import { districtLine } from './districts';
import { updateTutorial } from './tutorial';
import { updateNudge } from './nudge';
import { updateClosing } from './closing';
import { updateShotsFired } from './shotsFired';
import { driverFire, driverStab, officerFire, updateReload } from './combat';
import { updateLongGunLoad } from './beanbag';
import { updateLongGunPeople } from './longGunPeople';
import { updateInteractions } from './interactions';
import { updateOfficerFists } from './fists';
import { ACT_S, actInput, placeActor, updateAct } from './actScene';
import { hordePickUp, startHorde, updateHorde } from './horde';
import { updateStop } from './stop';
import { recordFrame } from './recorder';
import { pointAt } from './points';
import { initRooms, updateRooms } from './rooms';
import { updateCars, updateSeated } from './vehicle';
import { placeStopCar, updateStopCar } from './stopCar';
import { updatePassing } from './passing';
import { updateTraffic, updateWalkers } from './traffic';
import { updateFleet } from './fleet';
import { radioFor } from './menu';
import { updateSpikes } from './spikes';
import { updatePursuit } from './pursuit';
import { shoveFromChase } from './pursuitTraffic';
import { updateTries } from './pursuitTries';
import { updateDowned } from './officerDown';
import { createCivilians, updateCivilians } from './civilians/ai';
import { shutDoorAt, updateDoors } from './doors';
import { updateStickyDoors } from './stickyDoors';
import { backupInput, updateBackupArrival } from './backup';
import { modIntentOdds, modMood, moonLine, partnerQuip, PARTNER, weatherLine } from './modifiers';
import { updateEms } from './ems';
import { updateBooms } from './emsBoom';
import { civOf, HIDDEN_Y, suspectOf } from './emsPatient';
import { updateFires } from './fires';
import { waysHash } from './fireWays';
import { updateMess } from './mess';
import { updateSmoke } from './smoke';
import { updateFireCrew } from './fireCrew';
import { holdExtinguisher } from './extinguisher';
import { holdHose } from './hoseHold';
import { asSuspect, nearestSuspect, targetSuspect } from './suspects';
import { updateReactions } from './dialogue/beats';
import { updateInterruptions } from './dialogue/interrupt';
import { updateSilence } from './dialogue/silence';
import { updateUnasked } from './dialogue/unasked';
import { updateBleed } from './bleed';
import { stepBlind } from './handsOn';
import { stepTumble } from './tumble';
import { noteTone, twoAtOnce } from './dialogue/delivery';
import { doLineActs, sayActs } from './dialogue/gestures';
import { actOthers } from './othersActing';
import { updateJolts } from './jolts';
import { updateAttention } from './dialogue/attention';
import { settleFaces } from './stage';
import { bringStrangers, updateCrew } from './crew';
import { updateMuck } from './muck';
import { newScene, sceneHeld, sceneKeys, updateScene } from './scene';
import { updateTrip } from './trip';
import { newFloor, say, talkKeys, updateFloor } from './dialogue/floor';
import { DT, type Driver, type Officer, type PlayerInput, type World, type WorldOpts } from './types';

function rollIntent(world: World): Intent {
  const mode = world.opts.driverMode;
  if (mode === 'asHappened') return world.incident.asHappened.intent;
  if (mode !== 'random') return mode;
  const r = world.rng.next();
  const { fight, comply } = modIntentOdds(world.incident.intents, world.opts.mods);
  return r < fight ? 'fight' : r < fight + comply ? 'comply' : 'flee';
}

export function newOfficer(eq: Equipment, start: Vec3): Officer {
  return {
    pos: { ...start },
    vel: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
    pitch: 0,
    crouch: false,
    hp: 100,
    alive: true,
    weapon: 0,
    ammo: eq.pistol.magSize,
    mags: eq.pistol.mags,
    taser: 1,
    taserSpares: eq.taser.spareCartridges,
    pepper: eq.pepper.charges,
    aimBlend: 0,
    recoil: 0,
    nextShot: 0,
    reloadUntil: 0,
    reloadDoneAt: 0,
    taserDoneAt: 0,
    fl: true,
    cuffProg: 0,
    taserLink: -1,
    deathT: 0,
    lastFire: false,
    lastInteract: false,
    kickReadyAt: 0,
    autoCuff: false,
    lean: 0,
  };
}

function newDriver(seat: Vec3, onFoot: boolean): Driver {
  const pose = onFoot ? POSES.idle : POSES.sit;
  return {
    state: onFoot ? 'standing' : 'in_car',
    t: 0,
    pos: { ...seat },
    yaw: 0,
    hp: 100,
    intent: 'comply',
    compliance: 20,
    lastCmd: -99,
    cmdCount: {},
    beatAt: 0,
    beatDone: false,
    beatExt: 0,
    lastBeatCompliance: 0,
    gunOut: false,
    knifeOut: false,
    phoneOut: false,
    fireCd: 0,
    path: [],
    pathAt: 0,
    firstShot: 1,
    wounded: false,
    legHits: 0,
    wounds: new Array<number>(11).fill(0),
    bleed: 0,
    dripAt: null,
    drips: 0,
    bleedClock: 0,
    staggerUntil: 0,
    fledOnce: false,
    escaped: false,
    speakAt: 0,
    exitAt: 25,
    aided: false,
    runPhase: 0,
    flinch: 0,
    deadLogged: false,
    bledOut: false,
    pose: pose.slice(),
    blend: pose.slice(),
    doorAngle: 0,
    ragdoll: null,
    ragdolled: false,
    rise: 0,
    tasedCount: 0,
    settledLogged: false,
    prevPose: pose.slice(),
    prevPos: { ...seat },
    prevYaw: 0,
    mood: { ...MOOD_START.comply },
    temper: newTemper(),
    stayKneel: false,
    facingAway: false,
    walkBack: false,
    story: null,
    personality: null,
    askedQ: [],
    followQ: [],
    followQUntil: 0,
    tell: null,
    pending: null,
    handsBehind: false,
    waistGun: false,
    drawAt: 0,
    surrenderAt: 0,
    stallOuts: 0,
    jumpMode: 0,
    jumpDelay: 4,
    atWindowAt: -1,
    liedAboutCar: false,
    slump: null,
    reviveAt: 0,
    brawl: null,
    brawlSeenAt: -1,
    punchT: 0,
  };
}

/** A role's spawn point by name; unknown names are a content error. */
function rolePoint(w: Pick<World, 'level' | 'site'>, name: string | undefined, fallback: string): Vec3 {
  const p = pointAt(w, name ?? fallback);
  if (!p) throw new Error(`level ${w.level.id} has no point "${name ?? fallback}"`);
  return p;
}

/** Sites in this level that fit the incident's kind, in file order. */
export function matchingSites(level: Level, incident: Incident): Site[] {
  const fits = (level.sites ?? []).filter((s) => s.kinds.includes(incident.site.kind));
  // A story call is written for one place: it keeps the first site of its kind (the original).
  return incident.case ? fits.slice(0, 1) : fits;
}

/**
 * Where the call happens. A level without sites hosts the call on its own points; otherwise the
 * named site (or the first that fits) must be tagged with the incident's kind.
 */
function pickSite(level: Level, incident: Incident, seed: number, id?: string): Site | null {
  if (!level.sites?.length) {
    if (id) throw new Error(`level ${level.id} has no sites (asked for "${id}")`);
    return null;
  }
  const fits = matchingSites(level, incident);
  // Each run of a call that fits several places happens at one of them, picked by the seed (without
  // touching the run's dice, so everything else about a seed stays the same).
  const site = id
    ? fits.find((s) => s.id === id)
    : fits[(Math.imul(seed ^ 0x5bd1e995, 2654435761) >>> 0) % fits.length];
  if (!site)
    throw new Error(
      `level ${level.id} has no ${id ? `site "${id}" for` : 'site for'} kind "${incident.site.kind}"`,
    );
  return site;
}

export function createWorld(level: Level, incident: Incident, opts: WorldOpts): World {
  const equipment = opts.equipment ?? DEFAULT_EQUIPMENT;
  // The call's own pieces stand at the place it happens (see shared stage.ts).
  const site = opts.patrol
    ? null
    : dressSite(level, opts.siteDef ?? pickSite(level, incident, opts.seed, opts.site), incident);
  // The site's own cars, lamps and rooms join the shared map for this call.
  const onSite = siteLevel(level, site);
  // A story mission can bring its own sky (a daytime call on the night map).
  const lv = incident.env && !opts.patrol && !opts.inShift ? { ...onSite, env: incident.env } : onSite;
  const at = { level: lv, site };
  // The walking grid for this call's level, built now while the call loads rather than the first
  // time someone walks somewhere (which stalled a frame mid-call).
  navGrid(lv);
  const locks = incident.lockedDoors ?? [];
  const sticks = incident.stickyDoors ?? [];
  const onFoot = !!incident.roles.driver.onFoot;
  const world: World = {
    t: 0,
    tick: 0,
    seed: opts.seed,
    ...(opts.time ? { time: opts.time } : {}),
    rng: createRng(opts.seed),
    rngFx: createRng((opts.seed ^ 0x5bd1e995) >>> 0),
    level: lv,
    site,
    incident,
    opts,
    equipment,
    cars: [],
    walkers: [],
    intent0: 'comply',
    slump0: null,
    officer: newOfficer(
      equipment,
      rolePoint(at, opts.patrol ? undefined : incident.roles.officer?.start, 'playerStart'),
    ),
    officers: [],
    driver: newDriver(
      opts.patrol ? { x: 0, y: -50, z: 0 } : rolePoint(at, incident.roles.driver.seat, 'driverSeat'),
      onFoot,
    ),
    extras: [],
    si: 0,
    oiTag: 0,
    floor: newFloor(),
    groundGun: { visible: false, pos: { x: 0, y: 0, z: 0 }, ry: 0 },
    events: [],
    mission: {
      ended: false,
      endAt: 0,
      firstForce: null,
      cmdTotal: 0,
      cmdReadyAt: 0,
      dispatchIdx: 0,
      endReason: '',
      objectives: (incident.objectives ?? []).map(() => 'active' as const),
      triggersFired: (incident.triggers ?? []).map(() => false),
      flags: [],
      finalized: false,
      ...(incident.tutorial ? { tut: { step: 0, at: -1, x: 0, z: 0, yaw: 0 } } : {}),
    },
    frames: [],
    twists: [],
    doors: (lv.doors ?? []).map((d) => ({
      open: !!d.open,
      angle: d.open ? d.openAngle : 0,
      peek: false,
      locked: (!!d.locked || locks.some((id) => d.id === id || d.id.endsWith(`:${id}`))) && !d.open,
      fast: false,
      ...(sticks.some((id) => d.id === id || d.id.endsWith(`:${id}`)) ? { sticky: true as const } : {}),
    })),
    rooms: initRooms(lv),
    civilians: [],
    twistsFired: [],
    proc: {
      explained: false,
      askedWeapons: false,
      searchedAt: -1,
      deescalated: 0,
      aggression: 0,
      emsCalled: false,
      backupCalled: false,
      lastAggroAt: -99,
      aimAggroT: 0,
      lastOrder: '',
      lastOrderAt: -99,
      orderStreak: 0,
      asked: [],
      followUps: [],
      followUntil: -99,
      licenseRun: null,
      sobrietyRun: null,
      sobrietyDone: false,
    },
  };
  world.officers.push(world.officer);
  if (incident.scenes?.length && !opts.patrol && !opts.horde) world.scene = newScene();
  const d = world.driver;
  // At a patrol-map site, arrive facing the call (the suspect) instead of a fixed direction.
  if (site && !opts.patrol) {
    const o = world.officer;
    // On a doorstep that would be the wall beside the door, so there it is the door.
    const look = shutDoorAt(world, o.pos, 2) ?? d.pos;
    o.yaw = Math.atan2(o.pos.x - look.x, o.pos.z - look.z);
  }
  // A real call that happened in daylight: nobody walks up with the flashlight on.
  if (incident.real && incident.when && !incident.when.includes('night')) world.officer.fl = false;
  if (site?.yaw !== undefined) d.yaw = site.yaw;
  d.intent = rollIntent(world);
  world.intent0 = d.intent;
  const [e0, e1] = incident.roles.driver.exitAfter;
  d.exitAt = world.rng.range(e0, e1);
  // A driver who stays seated ignores the timer (an explicit exitAt still works).
  if (incident.roles.driver.staysInCar) d.exitAt = 1e9;
  d.firstShot = world.rng.range(0.7, 1.2);
  d.mood = modMood({ ...MOOD_START[d.intent] }, opts.mods);
  if (incident.roles.driver.startsDown) {
    // A welfare call: he's already on the floor, hurt, and stays there until helped.
    d.state = 'down';
    d.wounded = true;
    d.pose = POSES.down.slice();
    d.blend = POSES.down.slice();
    d.prevPose = POSES.down.slice();
  }
  if (incident.roles.driver.slumped) {
    // Someone written as a drunk has only had a few, whatever he does next.
    const drunk = d.intent === 'comply' || incident.roles.driver.temper === 'drunk';
    d.slump = drunk ? 'drunk' : d.intent === 'flee' ? 'overdose' : 'startled';
    d.pose = POSES.slump.slice();
    d.blend = POSES.slump.slice();
    d.prevPose = POSES.slump.slice();
    world.slump0 = d.slump;
    if (d.slump === 'overdose') d.exitAt = 1e9;
  }
  if (onFoot) {
    // No car to step out of: the real call's beats start counting from the first second.
    const beat = incident.beats.find((b) => b.id === 'reach');
    if (beat && !incident.roles.driver.onSight) d.beatAt = world.rng.range(beat.after[0], beat.after[1]);
  }
  if (opts.patrol) {
    // Nobody to deal with between calls: the placeholder suspect waits out of sight, under the map.
    d.exitAt = 1e9;
    d.escaped = true;
    world.mission.objectives = [];
    world.mission.triggersFired = [];
    if (opts.act) {
      world.act = { yes: [], held: [], left: ACT_S };
      placeActor(world, 0);
    }
    return world;
  }
  world.twists = rollTwists(world);
  applyTwists(world);
  rollWildcard(world);
  world.civilians = createCivilians(world);
  const foe = incident.roles.driver.brawlWith;
  if (foe && world.civilians.some((c) => c.id === foe)) {
    // A fight in progress: the reach beat waits until the officer breaks it up.
    d.brawl = foe;
    d.beatAt = 0;
  }
  world.extras = createExtras(world, at);
  startShootout(world);
  d.story = rollStory(world, d, 0);
  applyPersonalityMood(d);
  rollTemper(world, d, 0);
  d.brain = driverBrain(world, d, 'driver');
  // The story is the main suspect's: a lookout or second suspect has none of their own yet.
  placeStopCar(world);
  placeCritters(world);
  placeSwarm(world);
  startStage(world);
  startPile(world);
  placeFpv(world);
  if (opts.horde) startHorde(world);
  return world;
}

/**
 * The call's extra suspects, on foot at their own points. Their dice come from their own stream,
 * so adding one to a call doesn't reshuffle how the main suspect's call plays out at the start.
 */
function createExtras(world: World, at: Parameters<typeof rolePoint>[0]): Driver[] {
  const defs = world.incident.roles.extras ?? [];
  const rng = createRng((world.seed ^ 0x2c1b3c6d) >>> 0);
  const beat = world.incident.beats.find((b) => b.id === 'reach');
  return defs.map((def, i) => {
    const d = newDriver(rolePoint(at, def.start, 'driverSeat'), true);
    d.extra = {
      label: def.label,
      unarmed: !!def.unarmed,
      ...(def.fleeTo ? { fleeTo: def.fleeTo } : {}),
      ...(def.style ? { style: def.style } : {}),
      ...(def.gun ? { gun: def.gun } : {}),
    };
    const mode = world.opts.driverMode;
    const odds = def.intents ?? world.incident.intents;
    const r = rng.next();
    d.intent =
      mode === 'asHappened'
        ? (def.asHappened ?? world.incident.asHappened.intent)
        : mode !== 'random'
          ? mode
          : r < odds.fight
            ? 'fight'
            : r < odds.fight + odds.comply
              ? 'comply'
              : 'flee';
    d.exitAt = 1e9;
    d.firstShot = rng.range(0.7, 1.2);
    d.mood = modMood({ ...MOOD_START[d.intent] }, world.opts.mods);
    rollTemper(world, d, i + 1);
    d.brain = driverBrain(world, d, `extra${i}`);
    d.yaw = world.driver.yaw;
    if (beat && !world.incident.roles.driver.onSight) d.beatAt = rng.range(beat.after[0], beat.after[1]);
    return d;
  });
}

/** A do-nothing input for officer `i` (default: the host): keeps the current view. */
export function emptyInput(world: World, i = 0): PlayerInput {
  return idleInput(world.officers[i] ?? world.officer);
}

/** Most officers on one call. */
export const MAX_OFFICERS = 5;

/**
 * Where the n-th officer (0 = host) starts: beside the start point, stepping sideways and back
 * until the spot is clear of walls and cars.
 */
function spawnPoint(world: World, n: number): Vec3 {
  // Hard up against his car there is no straight walk from where he stands: measured from beside him then.
  const base = clearSpot(world.level, world.officers[0]!.pos);
  const yaw = world.officers[0]!.yaw;
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);
  const bx = Math.sin(yaw);
  const bz = Math.cos(yaw);
  const tries: [number, number][] = [];
  for (const back of [0, 1, 2, 3])
    for (const side of [n, -n, n + 1, -(n + 1)]) tries.push([side * 0.9, back * 0.9]);
  // In a room there may be no space that far to the side: behind the others will do.
  for (const back of [1, 2, 3]) for (const side of [0, 1, -1, 2, -2]) tries.push([side * 0.9, back * 0.9]);
  const { solids } = levelGeometry(world.level);
  const bounds = world.level.bounds;
  const m = OFFICER_RADIUS + 0.05;
  for (const [side, back] of tries) {
    const p = { x: base.x + rx * side + bx * back, y: base.y, z: base.z + rz * side + bz * back };
    const inside =
      p.x > bounds.minX + m && p.x < bounds.maxX - m && p.z > bounds.minZ + m && p.z < bounds.maxZ - m;
    const hit = solids.some(
      (s) => p.x > s.minX - m && p.x < s.maxX + m && p.z > s.minZ - m && p.z < s.maxZ + m,
    );
    const near = world.officers.some((o) => Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 0.7);
    if (inside && !hit && !near && walkable(world.level, base, p)) return p;
  }
  return { ...base };
}

/** Adds another officer to the call (a co-op player joining). Returns its index. */
export function addOfficer(world: World, name?: string): number {
  if (world.officers.length >= MAX_OFFICERS) throw new Error(`a call holds at most ${MAX_OFFICERS} officers`);
  const o = newOfficer(world.equipment, spawnPoint(world, world.officers.length));
  o.yaw = world.officers[0]!.yaw;
  // Players come before the AI backup officer, so a player's number matches on every world.
  let at = world.officers.findIndex((x) => x.ai);
  if (at < 0) at = world.officers.length;
  o.name = name ?? `Unit ${at + 1}`;
  world.officers.splice(at, 0, o);
  for (const car of world.cars) car.seats = car.seats.map((s) => (s >= at ? s + 1 : s));
  placeActor(world, at);
  bringStrangers(world);
  return at;
}

/**
 * Takes an officer off the call (a player left). Their body stays if they were down; otherwise
 * they simply leave. The host (index 0) can't be removed.
 */
export function removeOfficer(world: World, i: number): void {
  if (i <= 0 || i >= world.officers.length) throw new Error(`no officer ${i} to remove`);
  world.officers.splice(i, 1);
  world.fpv?.wing.splice(i - 1, 1);
  world.officer = world.officers[0]!;
}

/**
 * A co-op player dropped out (`away`) or came back. While away their officer stands idle, is ignored
 * by the suspect and cannot be hurt.
 */
export function setOfficerAway(world: World, oi: number, away: boolean): void {
  const o = world.officers[oi];
  if (!o || o.ai) return;
  if (away) o.away = true;
  else delete o.away;
}

/** The officer the suspect and bystanders react to: the nearest one still standing. */
export function focusOfficer(world: World): number {
  const d = world.driver.pos;
  let best = 0;
  let bestD = Infinity;
  world.officers.forEach((o, i) => {
    if (!o.alive || o.away) return;
    const dist = Math.hypot(o.pos.x - d.x, o.pos.z - d.z);
    if (dist < bestD) {
      bestD = dist;
      best = i;
    }
  });
  return best;
}

/** Runs `fn` acting as officer `i`, tagging the events it makes with that officer (if `tag`). */
function asOfficer(world: World, i: number, fn: () => void, tag = true): void {
  const from = world.events.length;
  world.officer = world.officers[i]!;
  world.oiTag = tag ? i : 0;
  try {
    fn();
  } finally {
    world.officer = world.officers[0]!;
    world.oiTag = 0;
  }
  if (tag && i > 0) for (let k = from; k < world.events.length; k++) world.events[k]!.oi = i;
}

/** Advances the simulation by exactly one fixed tick (1/30 s). */
export function step(world: World, input: PlayerInput): void {
  stepAll(world, [input]);
}

/** The full moon's, the rain's and the cameras' dispatch warnings and the rookie partner's remarks, on a call. */
function updateModLines(world: World): void {
  const mods = world.opts.mods;
  if (!mods?.length) return;
  const moon = moonLine(mods, world.seed, world.t, DT);
  if (moon) say(world, { type: 'radio', text: moon }, { aside: true });
  const weather = weatherLine(mods, world.seed, world.t, DT, (world.time ?? 'night') === 'night');
  if (weather) say(world, { type: 'radio', text: weather }, { aside: true });
  const quip = partnerQuip(mods, world.seed, world.t, DT, 41);
  if (quip) say(world, { type: 'radio', text: quip, from: PARTNER.toUpperCase() }, { aside: true });
}

/** Dispatch's word about the part of town the call landed in (district flavour), once. */
function updateDistrictLine(world: World): void {
  if (world.incident.tutorial || world.mission.ended) return;
  const line = districtLine(world.level, world.site, world.seed, world.t, DT);
  if (line) say(world, { type: 'radio', text: line }, { aside: true });
}

/**
 * One tick with every officer's input (same order as `world.officers`; a missing input stands
 * still). Each officer moves and acts in turn, then the suspect and bystanders react to whoever
 * is nearest. With one officer this is exactly `step`.
 */
export function stepAll(world: World, inputs: readonly PlayerInput[]): void {
  // A co-op client may be viewing as another officer between ticks; the tick itself never is.
  world.officer = world.officers[0]!;
  world.t += DT;
  world.tick += 1;
  updateStickyDoors(world);
  updateDoors(world);
  updateBackupArrival(world, (at) => newOfficer(world.equipment, at));
  if (fpvFlying(world)) {
    // They have the goggles on: their keys fly the drones and they stand where they are.
    const idle = world.officers.map((o) => idleInput(o));
    updateFpv(
      world,
      idle.map((x, i) => inputs[i] ?? x),
    );
    inputs = idle;
  }
  // The picture is still outside, coming in: nobody walks off meanwhile.
  if (world.swarm?.phase === 'open') inputs = world.officers.map((o) => idleInput(o));
  world.officers.forEach((o, i) => {
    asOfficer(world, i, () => {
      // The backup officer thinks for himself; everyone else is a player.
      // Plan 13: a grab for the gun takes over the officer's hands (and the use key) while it lasts.
      const keyed = o.ai ? backupInput(world, o) : actInput(world, i, inputs[i] ?? idleInput(o));
      const input = holdExtinguisher(world, holdHose(world, updateGrab(world, i, keyed)));
      const seated = updateSeated(world, input);
      if (!seated) updateOfficerMovement(world, input);
      updateWounds(world, input);
      updateReload(world, input.reload);
      updateLongGunLoad(world, input.reload);
      // Both hands are on the bandage.
      if (input.fire && !seated && !bandaging(o)) officerFire(world);
      // Plan 13: fists (fire with nothing drawn) and the shove.
      if (!bandaging(o)) updateOfficerFists(world, seated ? { ...input, fire: false, shove: false } : input);
      // A talk key pressed while he is still mid-line is kept and said when he finishes.
      const pressed = world.opts.patrol
        ? {}
        : talkKeys(
            world,
            i,
            {
              ...(input.command ? { command: input.command } : {}),
              ...(input.spokenAsk && input.ask && world.officers.every((o, k) => k === i || o.ai)
                ? { spokenAsk: true }
                : {}),
              ...(input.ask ? { ask: input.ask } : {}),
              ...(input.firm ? { firm: true } : {}),
            },
            (c) => COMMANDS[c as CommandId].group !== 'talk',
          );
      const keys = sceneKeys(world, pressed);
      if (keys.ask && keys.spokenAsk) world.floor.spokenAsk = keys.ask;
      // A stale menu choice must not clear a partner's pending answer.
      if (keys.ask?.startsWith('check:')) {
        if (!targetSuspect(world)) talkInput(world, keys.ask);
        delete keys.ask;
      }
      // Talking to the person: two officers at once confuse them, and how each talks is noticed.
      const cmdGroup = keys.command ? COMMANDS[keys.command as CommandId].group : null;
      if (keys.ask !== undefined || cmdGroup === 'talk') twoAtOnce(world, i);
      if (keys.ask !== undefined || cmdGroup === 'talk' || cmdGroup === 'order')
        noteTone(world, i, !!keys.firm);
      if (keys.command)
        asSuspect(world, targetSuspect(world), () =>
          issueCommand(world, keys.command as CommandId, !!keys.firm),
        );
      // Between calls the radio still reaches fleet services and the ambulance, and nobody else.
      if (world.opts.patrol && input.command && (radioFor(world) as string[]).includes(input.command))
        issueCommand(world, input.command as CommandId);
      if (keys.ask) asSuspect(world, targetSuspect(world), () => talkInput(world, keys.ask!, !!keys.firm));
      if (keys.spokenAsk) delete world.floor.spokenAsk;
      // Plan 13 step 11: in the horde arena the use key picks up things to swing.
      if (world.horde && hordePickUp(world, input.interact && !o.lastInteract))
        o.lastInteract = input.interact;
      else asSuspect(world, nearestSuspect(world), () => updateInteractions(world, input));
      updateSecrets(world);
    });
  });
  updateDowned(world);
  updateTutorial(world, inputs[0]);
  updateTraffic(world);
  updatePursuit(world);
  updateCars(world);
  updateRoadwork(world);
  updateStopCar(world);
  updatePassing(world);
  shoveFromChase(world);
  updateCarHits(world);
  updateSpikes(world);
  updateFleet(world);
  updateTownJokes(world);
  updateMess(world);
  updateTries(world);
  updateWalkers(world);
  updateFires(world);
  updateFireCrew(world);
  updateSmoke(world);
  if (world.opts.patrol) {
    updateBooms(world);
    updateEms(world);
    if (world.ems) standOnHills(world);
    updateAct(world);
    // Nothing to record between calls; keep the last few frames so the view can draw them.
    updateFloor(world);
    sayActs(world);
    actOthers(world);
    updateJolts(world);
    settleFaces(world);
    // Walkers on patrol remember what they saw the officer do (they keep their distance later).
    feedBrains(world);
    updateBleed(world);
    stepBlind(world);
    stepBodies(world);
    stepTumble(world);
    recordFrame(world);
    if (world.frames.length > 8) world.frames.splice(0, world.frames.length - 8);
    return;
  }
  updateDispatch(world);
  updateCamOff(world);
  updateModLines(world);
  updateDistrictLine(world);
  asOfficer(
    world,
    focusOfficer(world),
    () => {
      updateLongGunPeople(world);
      updateMood(world);
      updateTwists(world);
      updateDriver(world, { fire: driverFire, stab: driverStab });
      if (!world.incident.real && !sceneHeld(world)) updateWildcard(world, DT);
      dashArrive(world);
      updateDialogue(world);
      updateStop(world);
      updateCivilians(world);
      updateHorde(world);
      updateHeat(world);
    },
    false,
  );
  // Each extra suspect thinks in turn, reacting to whichever officer is nearest them.
  world.extras.forEach((_x, k) =>
    asSuspect(world, k + 1, () =>
      asOfficer(
        world,
        focusOfficer(world),
        () => {
          updateMood(world);
          updateDriver(world, { fire: driverFire, stab: driverStab });
          updateDialogue(world);
        },
        false,
      ),
    ),
  );
  updateTrip(world);
  updateBooms(world);
  updateEms(world);
  planK9(world, !!world.opts.k9);
  updateToss(world);
  updateHide(world);
  updateK9(world);
  updateCritters(world);
  updateSwarm(world);
  world.officers.forEach((o, i) => !o.ai && asOfficer(world, i, () => updateRooms(world)));
  updateScene(world);
  updateCrew(world);
  updateMuck(world);
  updateBreakOut(world);
  doLineActs(world);
  actOthers(world);
  updateJolts(world);
  settleFaces(world);
  if (!world.incident.real) updateAttention(world);
  updateMission(world);
  updateNudge(world, inputs);
  updateShotsFired(world);
  updateClosing(world);
  updateFloor(world);
  updateReactions(world);
  updateInterruptions(world);
  updateSilence(world);
  updateUnasked(world);
  stepBlind(world);
  updateBleed(world);
  feedBrains(world);
  stepBodies(world);
  stepTumble(world);
  standBeside(world);
  standClear(world);
  standOnHills(world);
  recordFrame(world);
}

/** On a level with hills, whoever was moved this tick stands on the slope rather than at 0. */
function standOnHills(world: World): void {
  if (!hilly(world.level)) return;
  const lift = (pos: Vec3) => {
    // Parked out of sight below the map: left there.
    if (pos.y > -50) pos.y = heightAt(world.level, pos.x, pos.z);
  };
  for (const d of [world.driver, ...world.extras])
    if (!d.ragdoll && d.state !== 'in_car' && d.state !== 'exiting') lift(d.pos);
  for (const p of [
    ...world.civilians,
    ...world.walkers,
    ...(world.ems?.medics ?? []),
    ...(world.fireCrew?.men ?? []),
    ...(world.k9 ? [world.k9.handler] : []),
  ])
    lift(p.pos);
  // On the medics' stretcher: that much above the slope. In the ambulance: out of sight.
  const e = world.ems;
  for (const id of e ? [...e.taken, ...(e.held && e.patient ? [e.patient] : [])] : []) {
    const p = suspectOf(world, id) ?? civOf(world, id);
    if (p) p.pos.y = e!.held && id === e!.patient ? p.pos.y + e!.lifted : HIDDEN_Y;
  }
}

function idleInput(o: Officer): PlayerInput {
  return {
    move: { x: 0, z: 0 },
    yaw: o.yaw,
    pitch: o.pitch,
    sprint: false,
    crouchToggle: false,
    aim: false,
    fire: false,
    reload: false,
    flashlightToggle: false,
    interact: false,
    aid: false,
    clear: false,
  };
}

/**
 * Points `world.officer` at officer `i` until the next tick, so the HUD, menus and hints read as
 * that player. A co-op client calls it after each tick with its own officer.
 */
export function viewAs(world: World, i: number): void {
  world.officer = world.officers[i] ?? world.officers[0]!;
}

/**
 * Where officer `i` will be once the server has run `inputs` (sent, not yet stepped): a copy of
 * the officer moved through them, so a co-op player's own movement shows at once. The world is
 * left as it was.
 */
export function predictOfficer(world: World, i: number, inputs: readonly PlayerInput[]): Officer {
  const real = world.officers[i]!;
  const ghost: Officer = { ...real, pos: { ...real.pos }, vel: { ...real.vel } };
  // The jump keeps its own clock: guessed on the real one, the press was used up before the server's tick came.
  if (real.jump)
    ghost.jump = { ...real.jump, ...(real.jump.mantle ? { mantle: { ...real.jump.mantle } } : {}) };
  const was = world.officer;
  // A guess makes no sounds and leaves nothing in the record.
  const events = world.events;
  world.events = [];
  world.officers[i] = ghost;
  world.officer = ghost;
  try {
    for (const input of inputs) updateOfficerMovement(world, input);
  } finally {
    world.officers[i] = real;
    world.officer = was;
    world.events = events;
  }
  return ghost;
}

/** True once the mission has ended and its closing delay has passed. */
export function isFinished(world: World): boolean {
  return world.mission.ended && world.t >= world.mission.endAt;
}

/** Short FNV-1a hash of the observable state, for determinism checks. */
export function stateHash(world: World): string {
  const o = world.officers[0] ?? world.officer;
  const d = world.driver;
  const parts = [
    world.tick,
    o.pos.x,
    o.pos.z,
    o.yaw,
    o.hp,
    d.state,
    d.pos.x,
    d.pos.z,
    d.intent,
    d.exitAt,
    d.compliance,
    world.events.length,
    world.floor.waiting.length,
    world.floor.freeAt.talk,
    world.floor.freeAt.radio,
    world.floor.dropped + world.floor.cuts,
    ...(world.act ? [world.act.yes.length, world.act.left] : []),
    ...(world.scene
      ? [
          world.scene.on,
          world.scene.done.length,
          world.scene.node,
          world.scene.step,
          world.scene.at,
          world.scene.other?.on ?? -1,
          world.scene.other?.node ?? '',
        ]
      : []),
    ...(world.trip
      ? [
          world.trip.near,
          world.trip.windAt ?? -1,
          world.trip.oi ?? -1,
          world.trip.threwAt ?? -1,
          world.trip.hitAt ?? -1,
          world.trip.said,
        ]
      : []),
    ...(world.k9
      ? [
          world.k9.phase,
          world.k9.dog.mode,
          world.k9.dog.pos.x,
          world.k9.dog.pos.z,
          world.k9.petBy ?? -1,
          world.k9.hp ?? 100,
        ]
      : []),
    ...(world.ems
      ? [
          world.ems.phase,
          world.ems.part,
          world.ems.patient,
          world.ems.gurney.pos.x,
          world.ems.gurney.pos.z,
          ...world.ems.medics.flatMap((m) => [m.act, m.pos.x, m.pos.z, m.yaw]),
        ]
      : []),
    ...world.doors.flatMap((x) => (x.sticky ? [x.open ? 1 : 0, x.wedgeUntil ?? -1, x.letGo ?? -1] : [])),
    ...world.officers.flatMap((x) => (x.ext ? [x.ext.left, x.ext.next] : [])),
    ...(world.fires ?? []).flatMap((f) => [f.x, f.z, f.heat, f.outAt ?? -1]),
    ...(world.fireLines ?? []).flatMap((l) => [l.id, ...l.lit]),
    ...(world.fireWays ? waysHash(world.fireWays) : []),
    ...(world.fireCrew
      ? [
          ...world.officers.map((x) => x.hose?.load ?? -1),
          ...(world.fireCrew.loose ?? []).flatMap((l) => [l.man, l.x, l.z, l.yaw]),
          world.fireCrew.phase,
          ...world.fireCrew.men.flatMap((m) => [m.act, m.pos.x, m.pos.z, m.yaw]),
        ]
      : []),
    d.ragdoll ? d.ragdoll.pos[6]! : -1,
    d.ragdoll ? d.ragdoll.pos[7]! : -1,
    d.ragdoll ? d.ragdoll.pos[8]! : -1,
    ...world.officers.slice(1).flatMap((x) => [x.pos.x, x.pos.z, x.yaw, x.hp]),
    ...world.extras.flatMap((x) => [x.state, x.pos.x, x.pos.z, x.intent]),
    ...world.cars.flatMap((c) => [
      c.pos.x,
      c.pos.z,
      c.yaw,
      c.speed,
      c.flats ?? 0,
      c.wear ?? 0,
      c.glass ?? 0,
      c.drift ?? 0,
    ]),
    ...Object.entries(world.glass ?? {}).flat(),
    ...(world.fleet?.jobs ?? []).flatMap((j) => [j.kind, j.phase, j.pos.x, j.pos.y, j.pos.z]),
    ...(world.fleet?.crate
      ? [world.fleet.crate.pos.x, world.fleet.crate.pos.z, world.fleet.crate.got.length]
      : []),
    ...world.walkers.flatMap((w) => [w.pos.x, w.pos.z, w.life?.phase ?? '', w.life?.goal?.dest ?? -1]),
    ...(world.fpv ? fpvHash(world.fpv) : []),
    ...(world.swarm ? swarmHash(world.swarm) : []),
    ...(world.critters
      ? [
          world.critters.rng,
          world.critters.killed,
          ...world.critters.list.flatMap((c) => [c.x, c.z, c.st, c.hp]),
        ]
      : []),
    world.strips?.length ?? 0,
    world.pursuit?.phase ?? '',
    world.crashes?.length ?? 0,
    ...(world.roadwork?.bits ?? []).flatMap((b) => (b.tip ? [b.x, b.z, b.yaw] : [])),
    ...world.cars.flatMap((c) => (c.pit ? [c.pit.deep, c.pit.pull] : [])),
    ...(world.mess ? [world.mess.slid.length, ...world.mess.knocked.flatMap((k) => [k.x, k.z, k.at])] : []),
    world.tries?.length ?? 0,
    ...world.officers.map((x) => (x.down ? x.down.prog + 1 : 0) + (x.away ? 10 : 0)),
    ...world.officers.map((x) => `${x.weapon}${x.longGun?.id ?? ''}${x.longGun?.mag ?? ''}`),
    ...world.cars.map((c) => c.guns?.length ?? -1),
    ...Object.entries(world.pieces ?? {}).map(([k, p]) => `${k}:${p.set}`),
    ...world.officers.map((x) => (x.wound ? `${x.wound.bleed}:${x.wound.bandage}` : '')),
  ].map((v) => (typeof v === 'number' ? v.toFixed(4) : v));
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}
