import type { Equipment, Incident, Intent, Level, Site, Vec3 } from '@ci/shared';
import { DEFAULT_EQUIPMENT } from './equipment';
import { createRng } from './rng';
import { updateOfficerMovement } from './player';
import { POSES } from './skeleton';
import { updateDriver } from './driver/ai';
import { MOOD_START, updateMood } from './driver/mood';
import { applyTwists, rollTwists, updateTwists } from './driver/twists';
import { issueCommand } from './commands';
import { updateDispatch, updateMission } from './mission';
import { driverFire, driverStab, officerFire, updateReload } from './combat';
import { updateInteractions } from './interactions';
import { recordFrame } from './recorder';
import { pointAt } from './points';
import { initRooms, updateRooms } from './rooms';
import { createCivilians, updateCivilians } from './civilians/ai';
import { updateDoors } from './doors';
import { DT, type Driver, type Officer, type PlayerInput, type World, type WorldOpts } from './types';

function rollIntent(world: World): Intent {
  const mode = world.opts.driverMode;
  if (mode === 'asHappened') return world.incident.asHappened.intent;
  if (mode !== 'random') return mode;
  const r = world.rng.next();
  const { fight, comply } = world.incident.intents;
  return r < fight ? 'fight' : r < fight + comply ? 'comply' : 'flee';
}

function newOfficer(eq: Equipment, start: Vec3): Officer {
  return {
    pos: { ...start },
    vel: { x: 0, y: 0, z: 0 },
    yaw: Math.PI,
    pitch: 0,
    crouch: false,
    hp: 100,
    alive: true,
    weapon: 1,
    ammo: eq.pistol.magSize,
    mags: eq.pistol.mags,
    taser: 1,
    taserSpares: eq.taser.spareCartridges,
    aimBlend: 0,
    recoil: 0,
    nextShot: 0,
    reloadUntil: 0,
    reloadDoneAt: 0,
    taserDoneAt: 0,
    fl: true,
    cuffProg: 0,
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
    gunOut: false,
    knifeOut: false,
    phoneOut: false,
    fireCd: 0,
    path: [],
    pathAt: 0,
    firstShot: 1,
    wounded: false,
    legHits: 0,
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
    settledLogged: false,
    prevPose: pose.slice(),
    prevPos: { ...seat },
    prevYaw: 0,
    mood: { ...MOOD_START.comply },
    stayKneel: false,
    handsBehind: false,
    waistGun: false,
    drawAt: 0,
    surrenderAt: 0,
    stallOuts: 0,
    liedAboutCar: false,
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
  return (level.sites ?? []).filter((s) => s.kinds.includes(incident.site.kind));
}

/**
 * Where the call happens. A level without sites hosts the call on its own points; otherwise the
 * named site (or the first that fits) must be tagged with the incident's kind.
 */
function pickSite(level: Level, incident: Incident, id?: string): Site | null {
  if (!level.sites?.length) {
    if (id) throw new Error(`level ${level.id} has no sites (asked for "${id}")`);
    return null;
  }
  const fits = matchingSites(level, incident);
  const site = id ? fits.find((s) => s.id === id) : fits[0];
  if (!site)
    throw new Error(
      `level ${level.id} has no ${id ? `site "${id}" for` : 'site for'} kind "${incident.site.kind}"`,
    );
  return site;
}

export function createWorld(level: Level, incident: Incident, opts: WorldOpts): World {
  const equipment = opts.equipment ?? DEFAULT_EQUIPMENT;
  const at = { level, site: pickSite(level, incident, opts.site) };
  const onFoot = !!incident.roles.driver.onFoot;
  const world: World = {
    t: 0,
    tick: 0,
    seed: opts.seed,
    rng: createRng(opts.seed),
    rngFx: createRng((opts.seed ^ 0x5bd1e995) >>> 0),
    level,
    site: at.site,
    incident,
    opts,
    equipment,
    intent0: 'comply',
    officer: newOfficer(equipment, rolePoint(at, incident.roles.officer?.start, 'playerStart')),
    driver: newDriver(rolePoint(at, incident.roles.driver.seat, 'driverSeat'), onFoot),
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
    },
    frames: [],
    twists: [],
    doors: (level.doors ?? []).map((d) => ({
      open: !!d.open,
      angle: d.open ? d.openAngle : 0,
      peek: false,
      locked: !!d.locked && !d.open,
      fast: false,
    })),
    rooms: initRooms(level),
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
    },
  };
  const d = world.driver;
  d.intent = rollIntent(world);
  world.intent0 = d.intent;
  const [e0, e1] = incident.roles.driver.exitAfter;
  d.exitAt = world.rng.range(e0, e1);
  d.firstShot = world.rng.range(0.7, 1.2);
  d.mood = { ...MOOD_START[d.intent] };
  if (onFoot) {
    // No car to step out of: the real call's beats start counting from the first second.
    const beat = incident.beats.find((b) => b.id === 'reach');
    if (beat && !incident.roles.driver.onSight) d.beatAt = world.rng.range(beat.after[0], beat.after[1]);
  }
  world.twists = rollTwists(world);
  applyTwists(world);
  world.civilians = createCivilians(world);
  return world;
}

export function emptyInput(world: World): PlayerInput {
  return {
    move: { x: 0, z: 0 },
    yaw: world.officer.yaw,
    pitch: world.officer.pitch,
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

/** Advances the simulation by exactly one fixed tick (1/30 s). */
export function step(world: World, input: PlayerInput): void {
  world.t += DT;
  world.tick += 1;
  updateDoors(world);
  updateOfficerMovement(world, input);
  updateReload(world, input.reload);
  if (input.fire) officerFire(world);
  if (input.command) issueCommand(world, input.command);
  updateInteractions(world, input);
  updateDispatch(world);
  updateMood(world);
  updateTwists(world);
  updateDriver(world, { fire: driverFire, stab: driverStab });
  updateCivilians(world);
  updateRooms(world);
  updateMission(world);
  recordFrame(world);
}

/** True once the mission has ended and its closing delay has passed. */
export function isFinished(world: World): boolean {
  return world.mission.ended && world.t >= world.mission.endAt;
}

/** Short FNV-1a hash of the observable state, for determinism checks. */
export function stateHash(world: World): string {
  const o = world.officer;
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
    d.ragdoll ? d.ragdoll.pos[6]! : -1,
    d.ragdoll ? d.ragdoll.pos[7]! : -1,
    d.ragdoll ? d.ragdoll.pos[8]! : -1,
  ].map((v) => (typeof v === 'number' ? v.toFixed(4) : v));
  let h = 0x811c9dc5;
  for (const ch of parts.join('|')) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16);
}
