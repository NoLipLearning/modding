import { clearPerson } from './bodies';
import { setOff, strideAmount, strideRate, swing } from './gait';
import { castFor } from './cast';
import { damp, dist2d, wrapAngle, type Vec3 } from '@ci/shared';
import { civSay } from './civilians/ai';
import { endMission } from './mission';
import { findPath } from './nav';
import { officerFalls, upSoon } from './officerDown';
import { ELBOW_ROOM, makeRoom } from './personalSpace';
import { lineOfSight } from './raycast';
import { POSES } from './skeleton';
import { walkStep } from './walk';
import { DT, type Civilian, type Officer, type World } from './types';
import { HOOK, officerFistsOf } from './fists';
import { civilianTell } from './tells';
import { createRng } from './rng';

/**
 * Plan 13, step 2: "Mandatory Overtime", the hidden horde arena. Paid Leave PD needs you to work a
 * riot, unpaid. Waves of townspeople come at you; wave 1 is fists, then knives, then pistols.
 *
 * Fighters are bystanders (`Civilian`) with a `fighter` brain: light, already drawn by the client,
 * already hit by bullets. A fixed pool of bodies is reused: a fighter on the floor too long (past
 * the body cap) is cleared away and comes back later as someone new, so nothing grows without end.
 *
 * The crowd rule (the "battle circle"): only a few attack at once. The rest hold a ring round the
 * officer, strafe and taunt until a slot frees up. Anyone winding up behind him shouts first.
 */

export const HORDE = {
  /** Bodies in the pool (the client draws one person per slot). */
  pool: 22,
  /** Most fighters up at once. */
  aliveCap: 12,
  /** Most fighters lying on the floor; past this the oldest is cleared away. */
  bodyCap: 10,
  /** People with a fist or a knife allowed to swing at once, and with a gun allowed to shoot. */
  meleeSlots: 2,
  shooterSlots: 1,
  ring: [3, 4.5],
  breather: 6,
  /** The fight stays inside this far of where it started (an invisible police line). */
  fence: 24,
  spawnNear: 10,
  spawnFar: 30,
  run: 3.4,
  walk: 1.6,
  knifeWindup: 0.6,
  knifeDamage: [18, 28],
  gunAim: 0.8,
  gunHit: 0.3,
  gunRange: 14,
  gunDamage: [10, 18],
} as const;

export type FighterWeapon = 'fist' | 'knife' | 'pistol';

/**
 * Plan 16 N6: what a rioter is up to. One small steering rule each (see `tickFighter`):
 * - attacker: rushes the officer (the old default).
 * - circler: runs round to the officer's side or back first, then closes in.
 * - leader: exactly one a wave. Tougher, bolder, comes first; the others tighten up behind him.
 * - runner: panics and flees for a few seconds when a rioter near him goes down.
 * (A thrower would need a throw mechanic; there is none yet, so it is left out.)
 */
export type HordeRole = 'attacker' | 'circler' | 'leader' | 'runner';

/**
 * Role weights per wave, the one table (index = wave - 1, the last row is used from then on).
 * The leader is not rolled: each wave has exactly one, and at least one circler is guaranteed.
 */
export const ROLE_WEIGHTS: readonly Record<Exclude<HordeRole, 'leader'>, number>[] = [
  { attacker: 5, circler: 3, runner: 0 },
  { attacker: 4, circler: 3, runner: 1 },
  { attacker: 4, circler: 3, runner: 2 },
];

export const ROLES = {
  /** Leader: a bit more hp, and a short first wait before his first swing. */
  leaderHp: 130,
  leaderCd: 0.2,
  /** Circler: aims for this many degrees off the officer's facing, at this distance. */
  flankAngle: 110,
  flankRadius: 3.6,
  /** He counts as round the side once he is more than this many degrees off the officer's facing. */
  flankedAngle: 75,
  /** ...and gives up circling after this long (he must not hang about forever). */
  flankGiveUp: 8,
  /** Followers tighten the ring by this much while a leader is up and fighting. */
  followTighten: 1.2,
  /** Runner: panics when a rioter this close goes down, and flees this long. */
  scareRadius: 7,
  fleeFor: 4,
  fleeRun: 14,
} as const;

/** Rolls one wave's roles: the leader first, a guaranteed circler somewhere, the rest by weight. */
export function planRoles(stream: ReturnType<typeof createRng>, wave: number, size: number): HordeRole[] {
  const row = ROLE_WEIGHTS[Math.min(wave, ROLE_WEIGHTS.length) - 1]!;
  const kinds = Object.keys(row) as Exclude<HordeRole, 'leader'>[];
  const total = kinds.reduce((a, k) => a + row[k], 0);
  const rest: HordeRole[] = [];
  for (let i = 0; i < Math.max(0, size - 2); i++) {
    let r = stream.next() * total;
    let pick: HordeRole = 'attacker';
    for (const k of kinds) {
      if (r < row[k]) {
        pick = k;
        break;
      }
      r -= row[k];
    }
    rest.push(pick);
  }
  rest.splice(Math.floor(stream.next() * (rest.length + 1)), 0, 'circler');
  return (['leader', ...rest] as HordeRole[]).slice(0, Math.max(1, size));
}

export type Fighter = {
  /** Plan 16 N6: his role (absent = attacker, e.g. a heat-call fighter). */
  role?: HordeRole;
  /** Circler: which side he goes round (+1 or -1), and whether he has got round yet. */
  flankSide?: number;
  flanked?: boolean;
  /** Circler: the compass angle round the officer he is heading for, fixed when he sets off (so a turning officer does not make him double back). */
  flankA?: number;
  /** When he was made (circlers give up circling after a while). */
  bornAt?: number;
  /** Runner: flees until this time (-1 or absent: not scared). */
  fleeUntil?: number;
  weapon: FighterWeapon;
  /** Plan 13 step 11: a horde special (a tough guy, a wedding guest). */
  special?: 'tough' | 'wedding';
  /** Holds an attack slot this tick. */
  slot: boolean;
  windAt: number;
  hand: 'L' | 'R';
  from: { x: number; z: number };
  cd: number;
  follow: number;
  missed: boolean;
  /** Ring side he strafes toward (+1 or -1) and when he next changes his mind. */
  strafe: number;
  strafeAt: number;
  downAt: number;
  pathAt: number;
  /** Co-op: which officer he is after (the nearest one standing; re-picked when that one drops). */
  target?: number;
};

export type HordeState = {
  wave: number;
  /** Fighters still to come this wave. */
  toSpawn: number;
  /** Next wave starts at this time (the breather); -1 while a wave is on. */
  nextWaveAt: number;
  downed: number;
  /** Co-op: how many each officer put on the floor (by officer index; missing in older saves). */
  downedBy?: number[];
  center: { x: number; z: number };
  /** Fist hits that landed on the officer this run (the first two cannot put him down). */
  landed: number;
  /** Plan 13 step 11: things lying about to pick up and swing (each officer's held one is `Officer.carry`). */
  props?: HordeProp[];
  /** Plan 16 N6: the horde's own role stream (state of a seeded rng; never `world.rng`), and this wave's roles still to hand out. */
  roleRng?: number;
  rolePlan?: HordeRole[];
};

/** Officers still in the fight. */
const standing = (world: World) => world.officers.filter((o) => o.alive && !o.away);

/** The nearest standing officer to a spot (the first officer when nobody is standing). */
function nearestOfficer(world: World, at: Vec3): Officer {
  let best = world.officers[0]!;
  let bd = Infinity;
  for (const o of standing(world)) {
    const d = dist2d(o.pos, at);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}

/** The officer this fighter is after: his pick while that one stands, else the nearest. */
function targetOf(world: World, c: Civilian): Officer {
  const f = c.fighter;
  const cur = f?.target !== undefined ? world.officers[f.target] : undefined;
  if (cur && cur.alive && !cur.away) return cur;
  const o = nearestOfficer(world, c.pos);
  if (f) f.target = world.officers.indexOf(o);
  return o;
}

/** Something to swing: a bottle breaks on the first hit, a chair after three, a pool cue after four. */
export type HordePropKind = 'bottle' | 'chair' | 'cue';
export type HordeProp = { id: string; kind: HordePropKind; pos: Vec3; gone: boolean };
export const PROP_KINDS: Record<HordePropKind, { mult: number; hits: number; reach: number; down: number }> =
  {
    bottle: { mult: 2.5, hits: 1, reach: 1.2, down: 0.6 },
    chair: { mult: 2.0, hits: 3, reach: 1.3, down: 0.5 },
    cue: { mult: 1.6, hits: 4, reach: 1.7, down: 0.35 },
  };
/** Special waves: a tough guy every third wave, a wedding party every fourth, a shootout every fifth. */
export const SPECIALS = { toughEvery: 3, weddingEvery: 4, shootoutEvery: 5, toughHp: 260 };

export const HORDE_TAUNTS = [
  'Overtime this, pig!',
  "My HOA won't save you!",
  'I pay your salary!',
  'This is a peaceful riot!',
  'Get him!',
  "You can't arrest all of us!",
  'Is this paid leave?!',
];
const BEHIND = ['HEY!', 'Over here!', 'Behind you, officer!'];

/** The horde's pool of bystander slots, made from one of the call's own (give these to the incident). */
export function hordeCivilians<T extends { id: string; name: string }>(template: T): T[] {
  return Array.from({ length: HORDE.pool }, (_, i) => ({ ...template, id: `h${i}`, name: 'Rioter' }));
}

/** The call the horde runs on (the bar fight's corner of town). */
export const HORDE_INCIDENT = 'bar-fight';
/** That call with its bystanders swapped for the rioter pool (solo start, co-op server and restore). */
export function hordeIncident<I extends { civilians?: { id: string; name: string }[] }>(incident: I): I {
  return { ...incident, civilians: hordeCivilians(incident.civilians![0]!) };
}

/** Turns a freshly made world into the arena: suspect out of the way, everyone off stage. */
export function startHorde(world: World): void {
  const o = world.officer;
  const d = world.driver;
  d.state = 'cuffed';
  d.brawl = null;
  d.pos = { x: o.pos.x, y: -200, z: o.pos.z };
  d.beatAt = 1e9;
  world.extras.length = 0;
  for (const c of world.civilians) {
    c.state = 'gone';
    c.pos = { x: o.pos.x, y: -200, z: o.pos.z };
  }
  world.horde = {
    wave: 0,
    toSpawn: 0,
    nextWaveAt: world.t + 3,
    downed: 0,
    downedBy: world.officers.map(() => 0),
    center: { x: o.pos.x, z: o.pos.z },
    landed: 0,
    props: [],
    roleRng: createRng((world.seed ^ 0x40de5) >>> 0).state(),
    rolePlan: [],
  };
  layProps(world);
}

/** Six things to pick up, scattered round the arena. */
function layProps(world: World): void {
  const h = world.horde!;
  const kinds: HordePropKind[] = ['bottle', 'bottle', 'chair', 'chair', 'cue', 'bottle'];
  h.props = kinds.map((kind, i) => {
    const a = (i / kinds.length) * Math.PI * 2 + world.rng.range(-0.3, 0.3);
    const r = world.rng.range(3, 8);
    return {
      id: `p${i}`,
      kind,
      pos: { x: h.center.x + Math.sin(a) * r, y: 0, z: h.center.z + Math.cos(a) * r },
      gone: false,
    };
  });
}

/** The use key near a prop with nothing drawn picks it up (or swaps). */
export function hordePickUp(world: World, interact: boolean): boolean {
  const h = world.horde;
  const o = world.officer;
  if (!h?.props || !interact || o.weapon !== 0) return false;
  const near = h.props.find((p) => !p.gone && dist2d(p.pos, o.pos) < 1.3);
  if (!near) return false;
  if (o.carry) {
    const held = h.props.find((p) => p.id === o.carry!.id);
    if (held) {
      held.gone = false;
      held.pos = { ...o.pos };
    }
  }
  near.gone = true;
  o.carry = { id: near.id, hits: 0 };
  world.events.push({ t: world.t, type: 'hordeProp', id: near.id, kind: near.kind, phase: 'pick' });
  return true;
}

/** The held thing, if any. */
export function carried(world: World): HordeProp | null {
  const h = world.horde;
  const c = world.officer.carry;
  if (!c || !h?.props) return null;
  return h.props.find((p) => p.id === c.id) ?? null;
}

/** A swing with the held thing landed: wear it, maybe break it. */
export function carryHit(world: World): void {
  const h = world.horde!;
  const p = carried(world);
  const o = world.officer;
  if (!p || !o.carry) return;
  o.carry.hits++;
  if (o.carry.hits >= PROP_KINDS[p.kind].hits) {
    world.events.push({ t: world.t, type: 'hordeProp', id: p.id, kind: p.kind, phase: 'break' });
    o.carry = undefined;
    // A new one turns up somewhere else in the arena a little later.
    const a = world.rng.range(0, Math.PI * 2);
    const r = world.rng.range(4, 9);
    p.pos = { x: h.center.x + Math.sin(a) * r, y: 0, z: h.center.z + Math.cos(a) * r };
    p.gone = false;
  }
}

const waveSize = (wave: number) => 4 + 3 * wave;

function rollWeapon(world: World, wave: number): FighterWeapon {
  const r = world.rng.next();
  if (wave >= 5 && r < 0.2) return 'pistol';
  if (wave >= 3 && r < 0.45) return 'knife';
  return 'fist';
}

/** Somewhere to come from: a named point of the level, not too near and not too far. */
function spawnPoint(world: World): Vec3 {
  const h = world.horde!;
  const pts = Object.values(world.level.points).filter((p) => {
    const dc = Math.hypot(p.x - h.center.x, p.z - h.center.z);
    const doff = Math.min(...standing(world).map((o) => dist2d(p, o.pos)), Infinity);
    return dc < HORDE.fence - 2 && doff > HORDE.spawnNear && doff < HORDE.spawnFar && Math.abs(p.y) < 0.5;
  });
  if (pts.length) {
    const p = world.rng.pick(pts);
    return { x: p.x + world.rng.range(-0.8, 0.8), y: 0, z: p.z + world.rng.range(-0.8, 0.8) };
  }
  const a = world.rng.range(0, Math.PI * 2);
  return { x: h.center.x + Math.sin(a) * 14, y: 0, z: h.center.z + Math.cos(a) * 14 };
}

function spawn(world: World, c: Civilian): void {
  const h = world.horde!;
  c.state = 'idle';
  c.t = 0;
  c.hp = 100;
  c.pos = spawnPoint(world);
  const near = nearestOfficer(world, c.pos);
  c.yaw = Math.atan2(near.pos.x - c.pos.x, near.pos.z - c.pos.z);
  c.path = [];
  c.goal = null;
  c.scared = false;
  c.phoneOut = false;
  c.stagger = 0;
  c.pose = POSES.agitated.slice();
  c.blend = POSES.agitated.slice();
  const shootout = h.wave >= SPECIALS.shootoutEvery && h.wave % SPECIALS.shootoutEvery === 0;
  const tough = h.wave % SPECIALS.toughEvery === 0 && h.toSpawn === waveSize(h.wave);
  const wedding = h.wave % SPECIALS.weddingEvery === 0;
  const role: HordeRole = h.rolePlan?.shift() ?? 'attacker';
  if (tough) c.hp = SPECIALS.toughHp;
  else if (role === 'leader') c.hp = ROLES.leaderHp;
  c.fighter = {
    role,
    ...(role === 'circler'
      ? { flankSide: (h.toSpawn + h.wave) % 2 === 0 ? 1 : -1, flanked: false, bornAt: world.t }
      : {}),
    ...(role === 'runner' ? { fleeUntil: -1 } : {}),
    special: tough ? 'tough' : wedding ? 'wedding' : undefined,
    weapon: shootout ? 'pistol' : tough ? 'fist' : rollWeapon(world, h.wave),
    slot: false,
    windAt: -1,
    hand: 'R',
    from: { x: 0, z: 0 },
    cd: world.rng.range(0.5, 1.5),
    follow: 0,
    missed: false,
    strafe: world.rng.next() < 0.5 ? 1 : -1,
    strafeAt: 0,
    downAt: -1,
    pathAt: 0,
  };
  if (role === 'leader') c.fighter.cd = Math.min(c.fighter.cd, ROLES.leaderCd);
  h.toSpawn--;
  world.events.push({
    t: world.t,
    type: 'hordeSpawn',
    id: c.id,
    weapon: c.fighter.weapon,
    ...(c.fighter.special ? { special: c.fighter.special } : {}),
  });
  if (tough) civSay(world, c, world.rng.pick(["I don't feel pain!", 'Hit me! I dare you!']), true);
  else if (wedding && world.rng.next() < 0.3)
    civSay(world, c, world.rng.pick(['I object!', 'Speak now, pig!', 'Open bar, boys!']), true);
}

/**
 * Which officer put this fighter down: the last officer hit on him in the past few seconds
 * (events an officer makes carry their index, `oi`, the host's left out). -1 when nobody did
 * (he went down some other way).
 */
function downedByWhom(world: World, id: string): number {
  const ev = world.events;
  for (let i = ev.length - 1; i >= 0; i--) {
    const e = ev[i]!;
    if (e.t < world.t - 3) break;
    if (e.type === 'civilianHit' && e.id === id && e.by === 'officer') return e.oi ?? 0;
  }
  return -1;
}

/** One tick of the arena (runs instead of the bystanders' own brains). */
export function updateHorde(world: World): void {
  const h = world.horde;
  if (!h) return;
  // Over once nobody is left standing (in co-op a partner can still get you up).
  if (!world.officers.some((o) => o.alive || upSoon(o))) {
    endMission(world, 3, 'hordeOver');
    return;
  }
  // The police line: the officers stay in the arena.
  for (const o of world.officers) {
    const ox = o.pos.x - h.center.x;
    const oz = o.pos.z - h.center.z;
    const ol = Math.hypot(ox, oz);
    if (ol > HORDE.fence) {
      o.pos.x = h.center.x + (ox / ol) * HORDE.fence;
      o.pos.z = h.center.z + (oz / ol) * HORDE.fence;
    }
  }
  const fighters = world.civilians.filter((c) => c.fighter || c.state === 'gone');
  const up = fighters.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
  // Waves.
  if (h.toSpawn <= 0 && !up.length && h.nextWaveAt < 0) {
    h.nextWaveAt = world.t + HORDE.breather;
    world.events.push({ t: world.t, type: 'hordeWave', wave: h.wave, cleared: true });
  }
  if (h.nextWaveAt >= 0 && world.t >= h.nextWaveAt) {
    h.wave++;
    h.toSpawn = waveSize(h.wave);
    h.nextWaveAt = -1;
    const stream = createRng(h.roleRng ?? 0);
    h.rolePlan = planRoles(stream, h.wave, h.toSpawn);
    h.roleRng = stream.state();
    refill(world);
    world.events.push({ t: world.t, type: 'hordeWave', wave: h.wave, cleared: false });
    if (h.wave % SPECIALS.weddingEvery === 0)
      world.events.push({
        t: world.t,
        type: 'radio',
        text: 'Dispatch: be advised, a wedding reception just let out. All of it.',
      });
    else if (h.wave >= SPECIALS.shootoutEvery && h.wave % SPECIALS.shootoutEvery === 0)
      world.events.push({
        t: world.t,
        type: 'radio',
        text: 'Dispatch: shots fired, multiple armed subjects. Find cover.',
      });
  }
  for (const c of world.civilians)
    if (c.fighter && c.state === 'down' && c.fighter.downAt < 0) {
      c.fighter.downAt = world.t;
      h.downed++;
      const by = downedByWhom(world, c.id);
      if (by >= 0) {
        h.downedBy ??= world.officers.map(() => 0);
        h.downedBy[by] = (h.downedBy[by] ?? 0) + 1;
      }
      scareRunners(world, c);
    }
  // Bodies: past the cap, the oldest is cleared away (and its slot can come back as someone new).
  const down = world.civilians
    .filter((c) => c.fighter && c.state === 'down')
    .sort((a, b) => a.fighter!.downAt - b.fighter!.downAt);
  for (let i = 0; i < down.length - HORDE.bodyCap; i++) clearBody(world, down[i]!);
  if (h.toSpawn > 0 && up.length < HORDE.aliveCap && world.tick % 10 === 0) {
    const free = world.civilians.find((c) => c.state === 'gone');
    if (free) spawn(world, free);
  }
  assignSlots(world, up);
  for (const c of world.civilians) {
    if (!c.fighter) continue;
    c.t += DT;
    if (c.state === 'gone') continue;
    if (c.state === 'down') lieDown(world, c);
    else tickFighter(world, c);
  }
  spread(world);
}

/**
 * They all run for the same officer, and the ring sends several to the same spot: whoever is on their feet
 * makes room for the next one, so a mob is never two people standing in one place (Eric, Dec 24).
 */
function spread(world: World): void {
  const up = world.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
  up.forEach((a, i) => {
    for (const b of up.slice(i + 1)) if (dist2d(a.pos, b.pos) < ELBOW_ROOM) makeRoom(world, a.pos, b.pos);
  });
}

/**
 * A fighter who was hit goes to the ground and stays there. Nothing else poses a downed fighter
 * (the bystander code skips fighters and `tickFighter` skips the downed), so without this he froze
 * on his feet, as if nothing had happened (playtest Dec 13).
 */
function lieDown(world: World, c: Civilian): void {
  for (let i = 0; i < POSES.down.length; i++) c.blend[i] = damp(c.blend[i] ?? 0, POSES.down[i] ?? 0, 9, DT);
  c.pose = c.blend.slice();
  delete c.stride;
}

/** A rioter went down: every runner close by panics and flees for a few seconds. */
function scareRunners(world: World, downed: Civilian): void {
  for (const r of world.civilians) {
    const f = r.fighter;
    if (!f || f.role !== 'runner' || r === downed || r.state === 'down' || r.state === 'gone') continue;
    if (dist2d(r.pos, downed.pos) > ROLES.scareRadius) continue;
    f.fleeUntil = world.t + ROLES.fleeFor;
    f.windAt = -1;
    f.slot = false;
  }
}

const fleeing = (world: World, f: Fighter) => (f.fleeUntil ?? -1) > world.t;
/** A circler who has not yet got round to the officer's side or back may not attack. */
const circling = (f: Fighter) => f.role === 'circler' && !f.flanked;

/** Angle (radians, 0..pi) between where the officer looks and where this rioter stands. */
export function offFacing(o: Officer, at: Vec3): number {
  const to = Math.atan2(-(at.x - o.pos.x), -(at.z - o.pos.z));
  return Math.abs(wrapAngle(to - o.yaw));
}

function clearBody(world: World, c: Civilian): void {
  clearPerson(world, c.id);
  c.state = 'gone';
  c.pos = { x: c.pos.x, y: -200, z: c.pos.z };
  delete c.fighter;
  world.events.push({ t: world.t, type: 'hordeCleared', id: c.id });
}

/** New wave: a full magazine and the belt topped up (the trunk is the department's, not yours). */
function refill(world: World): void {
  for (const o of world.officers) {
    o.ammo = world.equipment.pistol.magSize;
    o.mags = world.equipment.pistol.mags;
    o.taser = 1;
    o.taserSpares = Math.max(o.taserSpares, 2);
    o.pepper = Math.max(o.pepper, 3);
  }
}

/** The battle circle: slots go to the nearest fighters, preferring those the officer can see. */
function assignSlots(world: World, up: Civilian[]): void {
  const n = Math.max(1, standing(world).length);
  const score = (c: Civilian) => {
    const d = dist2d(targetOf(world, c).pos, c.pos);
    // The leader comes first.
    return d + (inView(world, c) ? 0 : 6) - (c.fighter!.role === 'leader' ? 5 : 0);
  };
  const busy = (c: Civilian) => c.fighter!.windAt >= 0 || c.fighter!.follow > 0;
  for (const kind of ['melee', 'gun'] as const) {
    // Each officer standing gets their own share of attackers.
    const cap = (kind === 'melee' ? HORDE.meleeSlots : HORDE.shooterSlots) * n;
    const can = (c: Civilian) => !fleeing(world, c.fighter!) && !circling(c.fighter!);
    up.filter((c) => !can(c)).forEach((c) => (c.fighter!.slot = false));
    const want = up.filter((c) => can(c) && (c.fighter!.weapon === 'pistol') === (kind === 'gun'));
    // Whoever is mid-swing keeps the slot until it's done.
    const keep = want.filter(busy);
    const rest = want.filter((c) => !busy(c)).sort((a, b) => score(a) - score(b));
    want.forEach((c) => (c.fighter!.slot = false));
    [...keep, ...rest].slice(0, Math.max(cap, keep.length)).forEach((c) => (c.fighter!.slot = true));
  }
}

/** Within about 100 degrees of where the officer looks. */
function inView(world: World, c: Civilian): boolean {
  const o = targetOf(world, c);
  const to = Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z));
  return Math.abs(wrapAngle(to - o.yaw)) < (50 * Math.PI) / 180;
}

function moveTo(world: World, c: Civilian, to: Vec3, speed: number): number {
  const f = c.fighter!;
  if (world.t >= f.pathAt || !c.path.length) {
    c.path = findPath(world.level, c.pos, to) ?? [{ ...to }];
    f.pathAt = world.t + 0.5;
  }
  const { yaw } = walkStep(world, c.pos, c.path, speed, 0.3);
  if (!c.stride) c.runPhase = setOff(c.runPhase);
  c.runPhase += DT * strideRate(speed);
  return yaw;
}

export function tickFighter(world: World, c: Civilian): void {
  const f = c.fighter!;
  const o = world.horde ? targetOf(world, c) : world.officer;
  const dist = dist2d(c.pos, o.pos);
  const face = Math.atan2(o.pos.x - c.pos.x, o.pos.z - c.pos.z);
  f.cd = Math.max(0, f.cd - DT);
  f.follow = Math.max(0, f.follow - DT);
  c.stagger = Math.max(0, c.stagger - DT);
  let pose = POSES.agitated;
  let yaw = face;
  let moving = 0;
  const melee = f.weapon !== 'pistol';
  if (f.follow > 0) {
    const s = f.hand === 'R' ? 1 : -1;
    const spin = f.missed ? s * 1.6 * (1 - f.follow / HOOK.missFollow) : 0;
    pose = f.weapon === 'knife' ? POSES.punch : f.hand === 'R' ? POSES.hookR : POSES.hookL;
    yaw = face + s * 0.5 + spin;
  } else if (c.stagger > 0) {
    f.windAt = -1;
    pose = POSES.shoved;
  } else if (f.windAt >= 0) {
    const windup =
      f.weapon === 'fist' ? HOOK.windup : f.weapon === 'knife' ? HORDE.knifeWindup : HORDE.gunAim;
    if (world.t - f.windAt >= windup - 1e-6) release(world, c, dist);
    pose = f.weapon === 'pistol' ? POSES.aim : f.hand === 'R' ? POSES.hookWindR : POSES.hookWindL;
    if (f.weapon !== 'pistol') yaw = face - (f.hand === 'R' ? 0.6 : -0.6);
  } else if (fleeing(world, f)) {
    // Runner: panic. Away from the officer, inside the police line.
    const a = Math.atan2(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
    const h = world.horde;
    let tx = c.pos.x + Math.sin(a) * ROLES.fleeRun;
    let tz = c.pos.z + Math.cos(a) * ROLES.fleeRun;
    if (h) {
      const dx = tx - h.center.x;
      const dz = tz - h.center.z;
      const l = Math.hypot(dx, dz);
      if (l > HORDE.fence - 2) {
        tx = h.center.x + (dx / l) * (HORDE.fence - 2);
        tz = h.center.z + (dz / l) * (HORDE.fence - 2);
      }
    }
    f.slot = false;
    yaw = moveTo(world, c, { x: tx, y: 0, z: tz }, HORDE.run);
    moving = HORDE.run;
    pose = POSES.run;
  } else if (circling(f)) {
    // Circler: get round to the officer's side or back, then become a plain attacker.
    const off = offFacing(o, c.pos);
    // Picked once, from where the officer faces as he sets off; the officer turning to look at him
    // later must not swing the target across the ring (he used to double back and jitter).
    f.flankA ??= o.yaw + (f.flankSide ?? 1) * ((ROLES.flankAngle * Math.PI) / 180);
    const b = f.flankA;
    const want = {
      x: o.pos.x - Math.sin(b) * ROLES.flankRadius,
      y: 0,
      z: o.pos.z - Math.cos(b) * ROLES.flankRadius,
    };
    if (
      (off > (ROLES.flankedAngle * Math.PI) / 180 && dist < 8) ||
      dist2d(c.pos, want) < 1 ||
      world.t - (f.bornAt ?? world.t) > ROLES.flankGiveUp
    )
      f.flanked = true;
    else {
      yaw = moveTo(world, c, want, HORDE.run);
      moving = HORDE.run;
      pose = POSES.run;
    }
  } else if (melee && f.slot) {
    if (dist > HOOK.reach * 0.9) {
      yaw = moveTo(world, c, o.pos, HORDE.run);
      moving = HORDE.run;
      pose = POSES.run;
    } else if (f.cd <= 0) windUp(world, c);
  } else if (
    !melee &&
    f.slot &&
    dist < HORDE.gunRange &&
    f.cd <= 0 &&
    lineOfSight(world, { ...c.pos, y: 1.5 }, { ...o.pos, y: 1.4 })
  ) {
    windUp(world, c);
  } else {
    // Waiting for a turn: hold the ring, strafe round it, shout.
    const [r0, r1] = HORDE.ring;
    // The ring tightens while a leader is on his feet near the fight: a steady test (not "holds a
    // slot this tick", which flips as slots are handed round and made the followers shuffle in and out).
    const lead = world.civilians.some(
      (x) =>
        x.fighter?.role === 'leader' &&
        x.state !== 'down' &&
        x.state !== 'gone' &&
        !fleeing(world, x.fighter) &&
        dist2d(x.pos, o.pos) < 12,
    );
    const ring =
      f.weapon === 'pistol' ? 9 : (r0 + r1) / 2 - (lead && f.role !== 'leader' ? ROLES.followTighten : 0);
    if (world.t >= f.strafeAt) {
      f.strafe = world.rng.next() < 0.5 ? 1 : -1;
      f.strafeAt = world.t + world.rng.range(1.5, 3.5);
    }
    const a = Math.atan2(c.pos.x - o.pos.x, c.pos.z - o.pos.z) + f.strafe * 0.35;
    const want = { x: o.pos.x + Math.sin(a) * ring, y: 0, z: o.pos.z + Math.cos(a) * ring };
    if (dist2d(c.pos, want) > 0.6) {
      const fast = dist > ring + 3;
      moveTo(world, c, want, fast ? HORDE.run : HORDE.walk);
      moving = fast ? HORDE.run : HORDE.walk;
      pose = fast ? POSES.run : POSES.agitated;
    }
    if (world.rng.next() < DT * 0.06)
      civSay(
        world,
        c,
        world.rng.pick(
          world.rng.next() < 0.6 ? (castFor(world.seed, c.id)?.taunt ?? HORDE_TAUNTS) : HORDE_TAUNTS,
        ),
      );
  }
  // Turn and pose, with a walking leg swing when moving.
  c.yaw = wrapAngle(c.yaw + wrapAngle(yaw - c.yaw) * (1 - Math.exp(-10 * DT)));
  for (let i = 0; i < pose.length; i++) c.blend[i] = damp(c.blend[i] ?? 0, pose[i] ?? 0, 14, DT);
  const out = c.blend.slice();
  delete c.stride;
  if (moving) {
    c.stride = { phase: c.runPhase, amt: strideAmount(moving) };
    swing(out, c.stride);
  }
  c.pose = out;
}

function windUp(world: World, c: Civilian): void {
  const f = c.fighter!;
  const o = world.horde ? targetOf(world, c) : world.officer;
  f.windAt = world.t;
  f.hand = world.rng.next() < 0.5 ? 'L' : 'R';
  f.from = { x: o.pos.x, z: o.pos.z };
  world.events.push({ t: world.t, type: 'hordeWindup', id: c.id, weapon: f.weapon });
  // Plan 16 N3: the same warning every danger gets, so the video and the QA can see it.
  civilianTell(
    world,
    c.id,
    f.weapon === 'pistol' ? 'fire' : 'swing',
    f.weapon === 'fist' ? HOOK.windup : f.weapon === 'knife' ? HORDE.knifeWindup : HORDE.gunAim,
  );
  // Nobody hits you from behind without a sound first.
  if (!inView(world, c)) civSay(world, c, world.rng.pick(BEHIND), true);
  else if (world.rng.next() < 0.3)
    civSay(
      world,
      c,
      world.rng.pick(
        world.rng.next() < 0.6 ? (castFor(world.seed, c.id)?.taunt ?? HORDE_TAUNTS) : HORDE_TAUNTS,
      ),
    );
}

function release(world: World, c: Civilian, dist: number): void {
  const f = c.fighter!;
  const o = world.horde ? targetOf(world, c) : world.officer;
  f.windAt = -1;
  const [c0, c1] = HOOK.cd;
  if (f.weapon === 'pistol') {
    const seen = lineOfSight(world, { ...c.pos, y: 1.5 }, { ...o.pos, y: 1.4 });
    const hit =
      seen && dist < HORDE.gunRange && world.rng.next() < HORDE.gunHit * (1 - dist / (HORDE.gunRange * 1.5));
    f.cd = world.rng.range(1.2, 2.4);
    world.events.push({ t: world.t, type: 'hordeShot', id: c.id, hit });
    if (hit) hurtOfficer(world, c, 'gun', HORDE.gunDamage, o);
    return;
  }
  const moved = Math.hypot(o.pos.x - f.from.x, o.pos.z - f.from.z);
  const reach = f.weapon === 'knife' ? 1.25 : HOOK.reach;
  const hit = o.alive && !o.away && dist <= reach && moved <= HOOK.dodge && world.rng.next() < HOOK.hit;
  f.missed = !hit;
  f.follow = hit ? HOOK.follow : HOOK.missFollow;
  f.cd = world.rng.range(c0, c1) + f.follow;
  world.events.push({
    t: world.t,
    type: 'punch',
    by: 'driver',
    hand: f.hand,
    phase: 'land',
    hit,
    ...(hit ? { target: 'officer' } : {}),
    from: c.id,
  });
  if (hit)
    hurtOfficer(
      world,
      c,
      f.weapon === 'knife' ? 'knife' : 'fist',
      f.weapon === 'knife' ? HORDE.knifeDamage : HOOK.damage,
      o,
    );
}

function hurtOfficer(
  world: World,
  c: Civilian,
  by: 'gun' | 'knife' | 'fist',
  range: readonly [number, number],
  o: Officer = world.officer,
): void {
  const h = world.horde ?? (world.heat ??= { n: 0, interveners: 0, landed: 0, rolled: 0 });
  const dmg = world.rng.range(range[0], range[1]);
  if (by === 'fist') h.landed++;
  o.hp = by === 'fist' && h.landed <= 2 ? Math.max(1, o.hp - dmg) : o.hp - dmg;
  if (by === 'fist') officerFistsOf(o).reel = HOOK.reel;
  const oi = world.officers.indexOf(o);
  const at = { x: Math.round(c.pos.x * 100) / 100, z: Math.round(c.pos.z * 100) / 100 };
  world.events.push({ t: world.t, type: 'officerHit', hp: o.hp, by, at, ...(oi > 0 ? { oi } : {}) });
  if (by === 'fist') world.events.push({ t: world.t, type: 'officerStagger', ...(oi > 0 ? { oi } : {}) });
  if (o.hp <= 0 && o.alive) officerFalls(world, o, c.pos);
}
