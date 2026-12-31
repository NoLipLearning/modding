import { viewPass } from './render/viewPass';
const tasers = viewPass('tasers', 97);
import { createSwarmView, type SwarmTargets, type SwarmView } from './render/swarmView';
import { drawnDoor } from './render/carShapes';
import { RAIL_TOP } from './render/railKit';
import { act, performanceAt } from './render/expression';
import { elsewhere } from './render/elsewhere';
import { placeDoor } from './render/doorOff';
import { createLiftCrew, lastMoved, liftPose } from './render/liftCrew';
import { eyeState } from './render/attention';
import * as THREE from 'three';
import { setCarsAt, setWalls } from './render/offWalls';
import { createDogCarry } from './render/dogCarry';
import { createDogView, loadDog, type DogView } from './render/dogView';
import { toonUnique } from './render/style';
import { createRaccoonView, type RaccoonView } from './render/raccoonView';
import { createGroundLimbs } from './render/groundLimbs';
import { carSits, groundY } from './render/terrain';
import { createUnderfoot } from './render/underfoot';
import { createSceneProps } from './render/sceneProps';
import type { TimeOfDay } from '@ci/shared';
import { renderTime, setRenderTime } from './render/timeOfDay';
import {
  driverSkeletonFromFrame,
  HANDLER,
  lightSkin,
  medicWho,
  officerWho,
  cotLift,
  ON_COT,
  crewPose,
  POSES,
  ragdollSkeleton,
  rollLook,
  streetLook,
  workLook,
  walkerId,
  walkerIndex,
  walkerWho,
  RESIDENTS,
  streetSlot,
  type Frame,
  type Look,
  type TasedFrame,
  fpvPilot,
  CLING,
  onTheWay,
} from '@ci/sim';
import { buildLevelView, type LevelView } from './render/levelView';
import type { NightLook } from './render/style';
import { lookFrom } from './render/faceRig';
import { lens } from './render/unseen';
import { officerLook } from './render/officerLooks';
import { prebuild } from './render/sculpt';
import { swell } from './render/swell';
import { sculptAhead } from './render/sculpt/ahead';
import { judgeCollar } from './render/courtKit';
import { createHumanView, NECK, type HumanColors, type HumanView } from './render/humanView';
import type { LifeInput } from './render/life';
import { dressPilot, pilotPose } from './render/fpvPilot';
import { bentTo, holds, WALKER_ID } from './render/holds';
import { drawOther, hurtArms, weaponOut } from './render/otherPeople';
import { ACT_LONG, actOf, actPose, type OfficerAct } from './render/officerActs';
import { createHitStars } from './render/hitStars';
import { createFlashLights, type FlashLights } from './render/lights';
import { createCarViews } from './render/carViews';
import { createSpikeStrips, type SpikeStrips } from './render/spikeStrip';
import { createWarmKit } from './render/warmKit';
import { createFleetView } from './render/fleetDrone';
import { createFpvDrone } from './render/fpvDrone';
import { createFireDepartment } from './render/fireDepartment';
import { CREW_LOOKS } from './render/fireCrewKit';
import { createLitter } from './render/carryKit';
import { createMessView } from './render/messView';
import { createBoomFx } from './render/boomFx';
import { createCrashFx, type CrashFx } from './render/crashFx';
import { createRamFx } from './render/ramFx';
import { buildGurney } from './render/ambulance';
import { createMedicKit } from './render/medicKit';
import { createRoadworkView } from './render/roadworkView';
import { createRain } from './render/rain';
import { createCharacterRig, loadCharacterAssets } from './render/character';
import { createAttention, type Attention, type Person } from './render/gaze';
import { mouths, OFFICER_MOUTH } from './audio/mouthTrack';
import {
  BIG_GUNS,
  clamp,
  suspectSlot,
  siteExtrasOf,
  wrapAngle,
  type CivilianDef,
  type Level,
  type SimEvent,
} from '@ci/shared';

export type WorldViews = {
  /** Loose things a call's scenes move about. */
  /** The spot between the K9's ears, in the world, or null when he isn't here. */
  dogCrown(out: THREE.Vector3): THREE.Vector3 | null;
  /** A raccoon or the K9 was hit. */
  animalHit(e: SimEvent): void;
  /** Leaves the K9 out of this picture (after `applyFrame`): it is taken by his own camera. */
  hideDog(): void;
  sceneProps: ReturnType<typeof createSceneProps>;
  /** The level on show; replaced by `setLevel`. */
  readonly level: LevelView;
  readonly scene: THREE.Scene;
  /** Spike strips on the road and the outline of the one being carried. */
  readonly strips: SpikeStrips;
  /** Smashed building fronts: rubble, glass, dust, steam and smoke. */
  readonly crashes: CrashFx;
  /** Shows another level (no-op when it's already the one on show). People, camera and lights stay. */
  setLevel(level: Level): void;
  /** A modifier's night (Heatwave, Rain Night, Full Moon) for the levels shown from now on; null for the usual one. Rebuilds the level on show. */
  /** A shift modifier's night colours, and the time of day the town is drawn at (null: the level's own). */
  setLook(look: NightLook | null, time?: TimeOfDay | null, ownClock?: boolean): void;
  driver: HumanView;
  officer: HumanView;
  /** Everybody who has a body now, shown or not. */
  people(): (HumanView | null | undefined)[];
  flashes: FlashLights;
  camera: THREE.PerspectiveCamera;
  /** Skinned pack characters (when loaded) or the code-built box people. */
  useCharacterModels(on: boolean): void;
  /** Bystanders on show, one per incident civilian (rebuilt only when the list changes). */
  civilians: HumanView[];
  setSpeechScene(id: string, seed?: number): void;
  /** Sets up a body for each civilian of a call (or none), dressed as `looks` says (same order). */
  setCivilians(defs: readonly CivilianDef[] | undefined, looks?: readonly Look[]): void;
  /**
   * Builds one body ahead of time for a call the unit is driving to (hidden until the call uses
   * it), so arriving does not have to build everyone in the same frame. True when it built one.
   */
  prewarmBody(looks: readonly Look[]): boolean;
  /** Sculpts one part (a head, a trunk) these people will need, so no frame has a whole body to do. False when none is missing. */
  prewarmShapes(looks: readonly Look[]): boolean;
  /** Puts in place, out of sight, what may turn up mid-call (the K9 unit, wounds), for its shaders to be built with the rest, and has the crews' bodies sculpted on the side. */
  readyForAnything(): void;
  /** Everyone with a big head from the next frame on, or back to normal (the powder, sim/src/trip.ts). */
  setBig(on: boolean): void;
  /** Builds one big-head shape these people (and the ambulance crew) will need. False when none is missing. */
  prewarmBig(looks: readonly Look[]): boolean;
  /** Throws away bodies built ahead that no call used. */
  dropPrewarmed(): void;
  /** Dresses the main suspect for this run (box colours, and the light or dark skinned character). */
  setDriverLook(look: Look): void;
  /** Extra suspects' bodies, same order as `incident.roles.extras`. */
  extras: HumanView[];
  /** Sets up a body for each extra suspect of a call (or none). */
  setExtras(
    looks: readonly ({ skin: number; top: number; bottom: number; hair: number } | undefined)[] | undefined,
  ): void;
  /** The body a shot landed on (a suspect, a bystander, a passer-by, a medic, a firefighter or the K9 handler), if there is one. */
  bodyHit(hit: Extract<SimEvent, { type: 'shot' }>['hit']): HumanView | undefined;
  /** Knocks a body back for a hit that lands (a shot, a punch): it wobbles as it recovers. */
  jolt(e: SimEvent): void;
  /** Puts the driver, door and dropped gun where a frame says. */
  applyFrame(f: Frame): void;
  /** Co-op: one body and name tag per officer on the call (`names`, host first), except yours (`me`). */
  /** `looks`: who somebody is dressed as instead of an officer (acting out a scene). */
  setTeammates(names: readonly string[], me: number, looks?: readonly (HumanColors | null)[]): void;
  /** Dresses your own officer (seen in the incident video) in a uniform colourway; this computer only. */
  setUniform(top: number, bottom: number): void;
  /** Bodies of the other officers, same order as the call's officers (yours is null). */
  teammates: (HumanView | null)[];
  /** Puts the other officers where a frame says. */
  applyTeammates(f: Frame, recorded?: boolean): void;
  /** Plan 13: an officer's punch, shove, hop or hands-on act, for their body (partners and the video). */
  officerAct(e: SimEvent): void;
  /** Draws officer `i` of the recording on body `h`, already put in place: moves, tools, face and voice. */
  /** The drone call: after everybody is posed. `flown`: whose drone this picture comes from (an officer's number), or -1. */
  applyFpv(f: Frame, flown: number): void;
  /** The drones after the building, and what they are after. */
  applySwarm(f: Frame, targets: SwarmTargets): void;
  /** Whose eyes the next frames are seen through (an officer's number), or nobody's. */
  wearer(oi: number | null): void;
  drawOfficer(h: HumanView, i: number, o: Frame['officer'], f: Frame, recorded: boolean): void;
};

/** The driver's seat in a car's own frame (matches the suspect's seat in the stopped sedan). */
const SEAT = { x: 0.42, z: 0.15 };

/** A raccoon hanging on to your own chest: this far in front of the camera, and its feet this far under it (m). */
const ON_LENS = { out: 0.36, down: 0.44 };

/** What a fist hits, for `bodyHit`: only whose body it is matters. */
const FIST = {
  zone: 'head',
  part: 0,
  local: { x: 0, y: 0, z: 0 },
  p: { x: 0, y: 0, z: 0 },
  n: { x: 0, y: 1, z: 0 },
} as const;
/** Where on somebody a punch lands: this high, and this far out of their face, toward the fist (metres). */
const JAW = { up: 1.3, out: 0.2 };

/** A name floating over a teammate's head. */
function nameTag(text: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.font = '600 34px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(0,0,0,0.75)';
  g.strokeText(text, 128, 32);
  g.fillStyle = '#9fd4ff';
  g.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }),
  );
  sprite.scale.set(0.9, 0.225, 1);
  sprite.position.y = 2.15;
  sprite.renderOrder = 10;
  sprite.name = 'nameTag';
  return sprite;
}

/** Standing about, on a seat or against a wall. */
type Way = 'stand' | 'sit' | 'lean';

/** How far off somebody sitting indoors is drawn (m): across the street and through the window, no more. */
const RESIDENTS_SEEN = 40;

/** How long a hit shows on the face of somebody who is on their feet (again). */
const SORE_S = 1.5;
/** On the ground or on the gurney: limp, or posed lying (older recordings). */
export const civLies = (c: NonNullable<Frame['civilians']>[number]): boolean =>
  !!c.body || (c.pose[0] ?? 1) < 0.35;
/** A bystander's face once they have been hit: hurt until they are up again, and still when they died of it. */
export const civFace = (hit: { hurt: number; dead: number } | undefined, t: number, lies: boolean) => {
  if (!hit || t < hit.hurt) return undefined;
  if (t >= hit.dead) return 'out';
  return lies || t < hit.hurt + SORE_S ? 'pain' : undefined;
};

/**
 * The body an event's wounds and blood go on: a suspect's, unless a round hit somebody else. Nobody at all
 * when that person has no body here, never the suspect in their place.
 */
export const woundedBody = (
  e: SimEvent,
  views: Pick<WorldViews, 'bodyHit' | 'extras' | 'driver'>,
): HumanView | undefined =>
  e.type === 'shot' && e.hit?.kind === 'civilian'
    ? views.bodyHit(e.hit)
    : ((e.si ? views.extras[e.si - 1] : undefined) ?? views.driver);

/**
 * Takes a body out of the scene for good and frees what it held on the graphics card. Bodies are
 * rebuilt for every call (bystanders, extra suspects, walkers), so one left undisposed is a leak.
 * Materials are shared between bodies and stay; only meshes' own geometry and sprite pictures go.
 */
export function dropBody(h: HumanView): void {
  // Release replacement meshes and restore the originals so traversal can free both.
  h.disposePerformance();
  h.heal();
  h.root.removeFromParent();
  h.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh || (o as THREE.SkinnedMesh).isSkinnedMesh) m.geometry?.dispose();
    const sp = o as THREE.Sprite;
    if (sp.isSprite) {
      sp.material.map?.dispose();
      sp.material.dispose();
    }
  });
}

const _eye = new THREE.Vector3();
/** How high their eyes were when last drawn. */
const eyesOf = (h: HumanView) =>
  h.pivots.neck ? _eye.setFromMatrixPosition(h.pivots.neck.matrixWorld).y + 0.29 : 1.4;

/** Everybody who can look or be looked at in this frame. */
function whoIsThere(
  f: Frame,
  driver: HumanView,
  extras: HumanView[],
  civilians: HumanView[],
  civName: (i: number) => string,
  civOut: (i: number) => boolean,
  walkers: HumanView[],
): Map<string, Person> {
  const all = new Map<string, Person>();
  [f.officer, ...(f.others ?? [])].forEach((o, i) =>
    all.set(`o${i}`, {
      x: o.pos.x,
      z: o.pos.z,
      y: o.pos.y + (o.lying || !o.alive ? 0.3 : o.crouch ? 1 : 1.4),
      side: 'officer',
      out: !o.alive,
      armed: o.alive && (o.weapon === 1 || o.weapon === 4) && o.aimBlend > 0.5,
      aim: o.yaw + Math.PI,
    }),
  );
  const suspect = (d: Frame['driver'] | undefined, h: HumanView | undefined, i: number) => {
    if (d && h)
      all.set(`s${i}`, {
        x: d.pos.x,
        z: d.pos.z,
        y: eyesOf(h),
        side: 'suspect',
        sex: h.look().sex === 'f' ? 'f' : 'm',
        out: !!d.ragdoll || d.face === 'out',
        armed: d.gunOut,
      });
  };
  suspect(f.driver, driver, 0);
  extras.forEach((h, i) => suspect(f.extras?.[i], h, i + 1));
  civilians.forEach((h, i) => {
    const c = f.civilians?.[i];
    if (!c || c.gone) return;
    const sex = h.look().sex === 'f' ? 'f' : 'm';
    all.set(civName(i), { x: c.pos.x, z: c.pos.z, y: eyesOf(h), side: 'other', sex, out: civOut(i) });
  });
  f.walkers?.forEach((w, i) =>
    all.set(`c:${walkerId(i)}`, {
      x: w.pos.x,
      z: w.pos.z,
      y: w.down ? 0.3 : 1.4,
      side: 'other',
      ...(walkers[i] ? { sex: walkers[i].look().sex === 'f' ? 'f' : 'm' } : {}),
      out: !!(w.down || w.body),
    }),
  );
  const crew = f.ems?.medics.filter((m) => !m.down && !m.body) ?? [];
  crew.forEach((m, i) =>
    all.set(i ? `m${i}` : 'm', { x: m.pos.x, z: m.pos.z, y: m.pos.y + 1.4, side: 'other' }),
  );
  f.fireCrew?.men.forEach((m) =>
    all.set(`f${m.i}`, { x: m.x, z: m.z, y: 1.4, side: 'other', out: !!m.body || m.act === 'down' }),
  );
  if (f.k9) all.set('h', { x: f.k9.handler.pos.x, z: f.k9.handler.pos.z, y: 1.4, side: 'other' });
  return all;
}

/** How an officer on foot stands: gun low or aimed, and down on bent knees when they crouch. */
export function officerPose(o: Frame['officer']): number[] {
  const pose = POSES.offLow.map((v, k) => v + ((POSES.offAim[k] ?? v) - v) * o.aimBlend);
  if (o.crouch)
    for (const [k, v] of [
      [2, 0.3],
      [4, -0.25],
      [6, -0.3],
      [9, -0.3],
    ] as const)
      pose[k]! += v;
  if (o.crouch) pose[0] = 0.4;
  return pose;
}

/** Poses a suspect's body (main or extra) from a frame: ragdoll, or animated and facing the officer. */
/** Whether the body joins in: in a call we wrote (a Real Call's moves are the video's), with no weapon out. */
function actingOf(
  scene: string,
  f: Frame,
  p: { expression?: Frame['driver']['expression']; hold?: string; phone?: boolean; phoneOut?: boolean },
  hurt: boolean,
): Pick<LifeInput, 'acting'> {
  if (scene.startsWith('real-')) return {};
  const off = hurt || weaponOut(f);
  const e = p.expression;
  const holding = !!(p.hold || p.phone || p.phoneOut);
  return { acting: { off, holding, ...(e?.take ? { take: { at: e.from, kind: e.take } } : {}) } };
}

function placeSuspect(
  h: HumanView,
  d: Frame['driver'],
  f: Frame,
  slot: string,
  seed: number,
  shockAge: number,
  key: string,
  attention: Attention,
  scene: string,
): void {
  const target =
    (d.listening?.officer ? f.others?.[d.listening.officer - 1] : undefined)?.pos ?? f.officer.pos;
  const attentive =
    !d.ragdoll &&
    !d.gunOut &&
    !d.knifeOut &&
    !d.phoneOut &&
    (d.pose[0] ?? 0) > 0.45 &&
    d.face !== 'pain' &&
    d.face !== 'out';
  const eyes = attention.look(key, f.t, seed, d.gaze, !!d.attends);
  // What they feel shows whatever their hands are doing: on the ground, on the phone, behind a knife.
  const performance = d.ragdoll ? undefined : performanceAt(d.expression, f.t, d.face);
  if (d.ragdoll && tasers && shockAge >= 0 && shockAge < 5.5 && d.ragdoll.length === 45) {
    const a = tasers.data;
    a[0] = shockAge;
    a[1] = seed + Number(key.slice(1));
    a.set(d.ragdoll, 2);
    tasers.run(2, 47, 45);
    h.applySkeleton(ragdollSkeleton(a.subarray(0, 45)), f.t);
  } else if (d.ragdoll)
    h.applySkeleton(elsewhere.body?.(Number(key.slice(1)), f) ?? driverSkeletonFromFrame(d), f.t);
  else {
    h.root.position.set(d.pos.x, d.pos.y, d.pos.z);
    // Seated with the legs out in front: only the head turns to the window, or the turn
    // would swing the legs and arms out through the car door.
    // Getting out, the body comes round with the head as the legs unfold.
    const inSeat = d.inCar || d.seatYaw !== undefined;
    const folded = clamp((Math.min(-(d.pose[12] ?? 0), -(d.pose[14] ?? 0)) - 0.35) / 0.85, 0, 1);
    const turned = inSeat
      ? wrapAngle(d.yaw - (d.seatYaw ?? 0)) * 0.8 * folded * folded * (3 - 2 * folded)
      : 0;
    const rootYaw = d.yaw - turned;
    h.root.rotation.set(0, rootYaw, 0);
    h.applyLivePose(d.pose, {
      t: f.t,
      who: `suspect:${key.slice(1)}`,
      x: d.pos.x,
      z: d.pos.z,
      yaw: d.yaw,
      voice: mouths.read(slot) & 3,
      lookAt: eyes,
      eyes: eyesOf(h),
      ...(d.fingers ? { fingers: d.fingers } : {}),
      ...(d.folded ? { folded: d.folded } : {}),
      ...(d.stride ? { stride: d.stride } : {}),
      ...actingOf(scene, f, d, d.face === 'pain' || d.face === 'out'),
      ...shaking(d.tased),
      ...reeled(f, `suspect:${key.slice(1)}`),
      ...hurtArms(f, `suspect:${key.slice(1)}`, d.gunOut || !!d.knifeOut || d.phoneOut || !!d.hold),
      // Cuffed behind the back in a scripted scene: walking must not swing the arms.
      ...((d.pose[6] ?? 0) > 0.58 && (d.pose[9] ?? 0) > 0.58 ? { armsHeld: true } : {}),
      ...(attentive && d.listening
        ? { listener: { since: d.listening.since, ...(d.personality ? { personality: d.personality } : {}) } }
        : {}),
    });
    if (!h.rig) act(h.pivots.neck, performance);
    if (turned && h.pivots.neck) h.pivots.neck.rotation.y += turned;
  }
  h.fitRoof(f.t, !!d.inCar && !d.ragdoll);
  h.setLost(d.lost);
  h.setCuffs(!!d.cuffs);
  h.setPants(!!d.pantsDown);
  h.update(f.t);
  h.gun.visible = d.gunOut;
  if (d.gunOut) h.tools.set(d.big ? 4 : 1, 0, f.t, false, d.big);
  h.knife.visible = !!d.knifeOut;
  h.phone.visible = d.phoneOut;
  h.carry.hold(d.gunOut || d.knifeOut || d.phoneOut ? undefined : d.hold);
  h.carry.wear(d.wear);
  h.setBare(!!d.wear?.includes('bare'));
  h.setBareHead(!!d.wear?.includes('bareHead'));
  h.setFace(
    d.face,
    mouths.read(slot),
    attentive ? eyeState(f.t, seed, d.pos, d.yaw, target, d.personality) : 0,
    performance,
    {
      speaking: mouths.speaking(slot),
      shock: shockAge >= 0 && shockAge < TASED_FACE && d.face === 'pain',
      gaze: d.ragdoll || d.phoneOut || d.face === 'pain' ? null : eyes,
    },
  );
  // All of that together can ask for more than a neck has.
  const neck = h.pivots.neck;
  if (neck && !d.ragdoll) neck.rotation.y = clamp(neck.rotation.y, -NECK, NECK);
  holds.body?.(Number(key.slice(1)), h, f, !d.ragdoll, !!d.cuffs);
}

/** For `applyLivePose`: the shaking that goes with it. */
const shaking = (z?: TasedFrame): { tased?: number } => (z ? { tased: z.for } : {});

/** For `applyLivePose`: stumbling, for anybody a car (or anything else) knocked off balance, and limping after. */
export const reeled = (
  f: Frame,
  id: string | undefined,
): { reel?: readonly [number, number, 1?]; limp?: 'L' | 'R' } => {
  const r = id === undefined ? undefined : f.reels?.[id];
  const l = id === undefined ? undefined : f.limps?.[id];
  return { ...(r ? { reel: r } : {}), ...(l ? { limp: l } : {}) };
};

/** How long a tased face shakes. */
const TASED_FACE = 5;

export function createWorldViews(firstLevel: Level, maxAniso: number): WorldViews {
  const scene = new THREE.Scene();
  scene.add(shadowWarmer());
  createUnderfoot(scene);
  let levelData = firstLevel;
  let look: NightLook | null = null;
  /** The whole level as built, and the call site's few additions on top of it (if any). */
  let base = buildLevelView(levelData, maxAniso, scene);
  let extra: LevelView | null = null;
  let level = base;
  const camera = new THREE.PerspectiveCamera(74, 16 / 9, 0.03, 400);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const rain = createRain(scene);
  const driver = createHumanView({ skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f }, scene);
  const officer = createHumanView(officerLook(0), scene);
  officer.root.visible = false;
  officer.gun.visible = true;
  // Skinned characters replace the box bodies once the packs load (they stay boxes without them).
  let driverSkin: 'light' | 'dark' = 'dark';
  void loadCharacterAssets().then((assets) => {
    if (!assets) return;
    driver.setCharacter(createCharacterRig(driver, assets, { skin: driverSkin }, maxAniso));
    officer.setCharacter(createCharacterRig(officer, assets, { skin: 'light' }, maxAniso));
  });
  const groundLimbs = createGroundLimbs(scene);
  const sceneProps = createSceneProps(scene);
  const cars = createCarViews(scene);
  const strips = createSpikeStrips(scene);
  const crashes = createCrashFx(scene);
  const booms = createBoomFx(scene);
  const roadwork = createRoadworkView(scene);
  const mess = createMessView(scene);
  mess.setLevel(firstLevel);
  const ram = createRamFx(scene);
  const fleet = createFleetView(scene);
  const litter = createLitter(scene);
  const fireDept = createFireDepartment(scene);
  fireDept.setLevel(firstLevel);
  const dogCarry = createDogCarry(scene);
  /** Pedestrians on the patrol map, one body per walker (boxes; cheap enough for a dozen). */
  const walkers: HumanView[] = [];
  /** Who each of them is dressed as: somebody who belongs there, one of the road men, or nobody special. */
  const walkerWas: (string | number | undefined)[] = [];
  // Plan 16 N5 polish: each passer-by's pose eases to the next one (kneel, hands up, phone) rather than snapping.
  const walkerBlend: number[][] = [];
  /** What each of them did before what they do now, and since when: how they get up off a bench or a wall. */
  const walkerWay: { was: Way; now: Way; at: number }[] = [];
  let walkerBlendT = 0;
  /** Someone behind the wheel of each traffic car (playtest: the cars drove themselves). */
  const motorists: HumanView[] = [];
  /** A motorist's top half only shows: an outfit and maybe a hat or glasses, no new colours. */
  const wearOf = (n: number) => {
    const { outfit, build, hat, glasses } = rollLook(n * 104729 + 7, 'motorist');
    return { outfit, build, hat, glasses };
  };
  const WALKER_LOOKS = [
    { skin: 0xd1a07e, top: 0x4a5a3a, bottom: 0x2a2c34, hair: 0x3b2618 },
    { skin: 0x6e4630, top: 0x8a3a2a, bottom: 0x3a3a44, hair: 0x0f0c0a },
    { skin: 0xe0b896, top: 0x2f4d6a, bottom: 0x4a3d2c, hair: 0x8a6a3a },
    { skin: 0x9a6a4a, top: 0xb8b4a8, bottom: 0x24262c, hair: 0x1a1410 },
    { skin: 0xc59374, top: 0x5a2a5a, bottom: 0x3a3226, hair: 0x2a2018 },
  ];
  /** The ambulance crew in white uniform shirts (Eric, Dec 26) and their gurney. */
  const medics: HumanView[] = [];
  const MEDIC_LOOKS = [
    {
      skin: 0xc59374,
      top: 0xf2f4f6,
      bottom: 0x1b1f27,
      hair: 0x2a2018,
      gloves: true,
      outfit: 'medic' as const,
    },
    {
      skin: 0x7a5038,
      top: 0xf2f4f6,
      bottom: 0x1b1f27,
      hair: 0x0f0c0a,
      gloves: true,
      outfit: 'medic' as const,
    },
  ];
  /** The K9 unit on a traffic stop: the dog and its handler, made on first sight. */
  let raccoons: RaccoonView | null = null;
  /** Whose eyes the picture is seen through. */
  let worn: number | null = null;
  let drones: SwarmView | null = null;
  /** The drone call's little racer and its nets. */
  const racer = createFpvDrone(scene, (si) => (si ? extras[si - 1] : driver));
  let k9Dog: DogView | null = null;
  /** A runner's pants between his ankles and the dog's teeth: wide at the ankles, a twist at the mouth. */
  const pull = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.13, 1, 9, 3),
    toonUnique({ color: 0xffffff }),
  );
  pull.visible = false;
  pull.castShadow = true;
  scene.add(pull);
  const UP = new THREE.Vector3(0, 1, 0);
  const [teeth, ankle, ankleR] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  void loadDog();
  let k9Handler: HumanView | null = null;
  const gurney = buildGurney(scene);
  gurney.group.visible = false;
  const medicKit = createMedicKit(scene, (id) => bodyWith(id), groundY);
  /** Whoever has this id (`emsPatient.ts` in the sim gives them out). */
  const bodyWith = (id: string): HumanView | undefined => {
    if (id === 'driver') return driver;
    const extra = /^extra(\d+)$/.exec(id);
    if (extra) return extras[Number(extra[1]) - 1];
    const [kind, n] = id.split(':');
    if (n !== undefined && kind === 'walker') return walkers[Number(n)];
    if (n !== undefined && kind === 'fire') return fireDept.crew[Number(n)];
    if (n !== undefined && kind === 'officer') return mates[Number(n)] ?? undefined;
    return civilians[civDefs.findIndex((c) => c.id === id)];
  };
  let mates: (HumanView | null)[] = [];
  let mateKey = '';
  /** Your own officer, seen in the incident video: the body of your seat in the uniform you picked. */
  let seat = 0;
  let uniform: { top: number; bottom: number } | null = null;
  const dressOwn = () => officer.setLook({ ...officerLook(seat), ...uniform });
  let speechScene = '';
  let speechSeed = 0;
  let civDefs: readonly CivilianDef[] = [];
  let civilians: HumanView[] = [];
  let extraKey = '';
  let extras: HumanView[] = [];
  const EXTRA_LOOK = { skin: 0xc9a07a, top: 0x3a2a20, bottom: 0x22252a, hair: 0x241a12 };
  let models = true;
  let assetsLoaded: Awaited<ReturnType<typeof loadCharacterAssets>> = null;
  const CIV_LOOKS = [
    { skin: 0xd1a07e, top: 0x6b2a2a, bottom: 0x3a3a44, hair: 0x3b2618 },
    { skin: 0x6e4630, top: 0x2f5d7a, bottom: 0x24262c, hair: 0x0f0c0a },
    { skin: 0xe0b896, top: 0x8a7a52, bottom: 0x4a3d2c, hair: 0x8a6a3a },
  ];
  let civLooks: readonly Look[] = [];
  /** Bodies built ahead of a call (see `prewarmBody`), by look. */
  const spare = new Map<string, HumanView[]>();
  const SPARE_MAX = 10;
  const spareCount = () => [...spare.values()].reduce((n, l) => n + l.length, 0);
  const HANDLER_LOOK = { skin: 0x8d5a3b, top: 0x1d2b4f, bottom: 0x1a2440, hair: 0x1a1410, vest: true };
  /** The K9 and his handler: made on the way to a call, out of sight, so his arrival stalls nothing. */
  const bringDog = () => {
    if (k9Dog) return;
    k9Dog = createDogView(scene);
    k9Handler = createHumanView(HANDLER_LOOK, scene);
    k9Handler.gun.visible = k9Handler.phone.visible = k9Handler.knife.visible = false;
    k9Dog.root.visible = k9Handler.root.visible = false;
  };
  let warmKit: THREE.Group | null = null;
  /** A body with this look: one built ahead if there is one, else built now. */
  const takeBody = (look: Look): HumanView => {
    const h = spare.get(JSON.stringify(look))?.pop();
    if (!h) return createHumanView(look, scene);
    h.root.visible = true;
    return h;
  };
  const dressCiv = (h: HumanView, i: number) => {
    if (!assetsLoaded) return;
    const look = civLooks[i];
    const skin = look ? (lightSkin(look) ? 'light' : 'dark') : i % 2 ? 'dark' : 'light';
    h.setCharacter(createCharacterRig(h, assetsLoaded, { skin }, maxAniso));
    h.useCharacter(models);
  };
  void loadCharacterAssets().then((assets) => {
    assetsLoaded = assets;
    civilians.forEach(dressCiv);
    extras.forEach((h, i) => dressCiv(h, i + 1));
    mates.forEach((h, i) => h && dressMate(h, i));
  });
  const dressMate = (h: HumanView, i: number) => {
    if (!assetsLoaded) return;
    h.setCharacter(createCharacterRig(h, assetsLoaded, { skin: i % 2 ? 'dark' : 'light' }, maxAniso));
    h.useCharacter(models);
  };
  const acts: (OfficerAct | undefined)[] = [];
  const lifting = createLiftCrew();
  const stood: ({ x: number; z: number } | undefined)[] = [];
  /** Which officer spoke last, and when each suspect was last tased. */
  let talker = 0;
  const tasedAt: number[] = [];
  const attention = createAttention();
  /** When each bystander was first hit, and when they died of it. */
  /** When anybody who is not a suspect was first hit, and when it killed them, by id. */
  const wasHit = new Map<string, { hurt: number; dead: number }>();
  const hitOf = (i: number) => wasHit.get(civDefs[i]?.id ?? '');
  /** On the ground: dead, or only hurt. */
  const lyingFace = (id: string, t: number) => (t >= (wasHit.get(id)?.dead ?? Infinity) ? 'out' : 'pain');
  /** Shot in an arm or a leg and up again: it hurts for a good while, and after that it comes and goes. */
  const soreFace = (id: string | undefined, f: Frame) => {
    const hit = id === undefined ? undefined : wasHit.get(id);
    if (!hit || f.t < hit.hurt || !(f.arms?.[id!] || f.limps?.[id!])) return undefined;
    const s = f.t - hit.hurt;
    return s < 16 || s % 9 < 5 ? ('pain' as const) : undefined;
  };
  /** An officer as anybody else sees them, where `h` already stands: moves, tools, face and voice. */
  const drawOfficer = (h: HumanView, i: number, o: Frame['officer'], f: Frame, recorded: boolean) => {
    const who = officerWho(i);
    const slot = i === talker ? OFFICER_MOUTH : undefined;
    const up = o.alive && !o.lying;
    h.gun.visible = o.alive && !o.seated && o.weapon !== 0 && !fpvPilot(f.fpv, i);
    if (o.seated) {
      // Only whoever is on the left has a wheel to hold.
      const yaw = h.root.rotation.y;
      const car = (f.cars ?? []).find((c) => Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) < 1.7);
      const across = car && (o.pos.x - car.pos.x) * Math.cos(yaw) - (o.pos.z - car.pos.z) * Math.sin(yaw);
      h.applyPose(across !== undefined && across < 0 ? POSES.ride : POSES.sit);
      h.fitRoof(f.t, true);
      h.update(f.t);
      h.setFace(
        o.alive ? undefined : 'out',
        slot ? mouths.read(slot) : 0,
        0,
        performanceAt(o.alive ? f.acting?.[who]?.expression : undefined, f.t, undefined),
        { speaking: slot ? mouths.speaking(slot) : undefined },
      );
      return;
    }
    // Their own gesture says it better than the plain arm for "pointing" and "open hand".
    const arm = acts[i];
    stood[i] = { x: o.pos.x, z: o.pos.z };
    const has =
      up && !o.weapon
        ? lifting.place(i, o.pos, f.t, levelData.doors, f.lifted, lastMoved(f.pieces))
        : undefined;
    // Has hold of somebody, to put the cuffs on: drawn right behind them, bent down to their hands.
    const on = up && !has ? holds.at?.(i, f) : undefined;
    if (has) h.root.position.set(has.x, h.root.position.y, has.z);
    else if (on) h.root.position.set(on.x, h.root.position.y, on.z);
    const flying = up && fpvPilot(f.fpv, i) ? f.fpv : undefined;
    const hose = up && !!f.fireCrew?.held?.some((x) => x.oi === i);
    const bottle = up && !!o.bottle;
    const shown = up && arm?.holds && f.t - arm.t < ACT_LONG[arm.kind] ? arm.holds : undefined;
    h.carry.hold(bottle ? 'extinguisher' : shown);
    h.tools.set(shown ? 0 : o.weapon, o.recoil, f.t, recorded, o.lg);
    const plain = arm && f.acting?.[who] && (arm.kind === 'point' || arm.kind === 'palm') ? undefined : arm;
    drawOther(h, who, f, 501 + i, {
      pose: flying
        ? pilotPose(flying, f.t)
        : hose
          ? crewPose('hose', f.t, i)
          : bottle
            ? crewPose('extinguish', f.t, i)
            : up
              ? has
                ? liftPose(officerPose(o), has.w, f.t, i)
                : on
                  ? bentTo(officerPose({ ...o, aimBlend: 0, crouch: false }), on)
                  : actPose(officerPose(o), plain, f.t)
              : POSES.down,
      limp: o.body,
      x: (has ?? on)?.x ?? o.pos.x,
      z: (has ?? on)?.z ?? o.pos.z,
      yaw: has
        ? o.yaw + Math.PI + wrapAngle(has.yaw - o.yaw - Math.PI) * has.w
        : (on?.yaw ?? o.yaw) + Math.PI,
      eyes: null,
      armsHeld: up && (o.weapon !== 0 || hose || bottle || !!has || !!on),
      clasp: !!flying,
      face: up ? undefined : o.lying ? 'pain' : 'out',
      slot,
    });
    if (on) holds.mate?.(i, h);
    else if (up) holds.hauled?.(i, h, f, o.weapon === 1 || o.weapon === 2);
    // After the pose: the box goes where his hands are now.
    dressPilot(h, flying, f.t);
  };
  const hitStars = createHitStars(scene);
  /** A fist on somebody's jaw: the head goes, the hat with it, and a star says where it landed. */
  const struck = (t: number, h: HumanView, from: THREE.Vector3, k: number, side: number) => {
    const { x, y, z } = h.root.position;
    const dx = x - from.x;
    const dz = z - from.z;
    const l = Math.hypot(dx, dz) || 1;
    h.jolt(t, k, dx, dz, 1.5, side);
    h.knockOff(t, dx, dz);
    hitStars.add(t, new THREE.Vector3(x - (dx / l) * JAW.out, y + JAW.up, z - (dz / l) * JAW.out));
  };
  return {
    get level() {
      return level;
    },
    scene,
    strips,
    crashes,
    sceneProps,
    dogCrown: (out) => k9Dog?.crown(out) ?? null,
    animalHit(e) {
      if (e.type === 'swarmHit' || e.type === 'swarmBoom') (drones ??= createSwarmView(scene)).event(e);
      else if (e.type === 'critterHit') (raccoons ??= createRaccoonView(scene)).hit(e);
      else if (e.type === 'k9Hit') {
        bringDog();
        k9Dog?.hit(e);
      }
    },
    hideDog() {
      if (k9Dog) k9Dog.root.visible = false;
      pull.visible = false; // the cloth ends at his teeth, in mid-air without him
    },
    setLevel(next) {
      sceneProps.apply(null, [], 0);
      if (next === levelData) return;
      fireDept.setLevel(next);
      mess.setLevel(next);
      const shadow = level.shadowMapSize;
      // A call site that only parks cars and hangs lamps on the map already on show: keep the
      // town and add just those. Rebuilding everything froze the game for a moment on arrival.
      const extras = siteExtrasOf(next);
      const onBase = siteExtrasOf(levelData)?.base ?? levelData;
      if (next === onBase || extras?.base === onBase) {
        extra?.dispose();
        extra = null;
        levelData = next;
        setWalls(next);
        if (extras && next !== onBase) {
          extra = buildLevelView(next, maxAniso, scene, look, {
            ...extras,
            parent: base.root,
            lamps: base.lamps,
          });
          extra.setShadowMapSize(shadow);
        }
        level = withExtras(base, extra);
        return;
      }
      extra?.dispose();
      extra = null;
      base.dispose();
      levelData = next;
      level = base = buildLevelView(next, maxAniso, scene, look);
      level.setShadowMapSize(shadow);
    },
    setLook(next, nextTime = null, ownClock = false) {
      const same = next === look && nextTime === renderTime();
      setRenderTime(nextTime, ownClock);
      if (same) return;
      look = next;
      rain.visible = !!look?.rain;
      const shadow = level.shadowMapSize;
      extra?.dispose();
      extra = null;
      base.dispose();
      level = base = buildLevelView(levelData, maxAniso, scene, look);
      level.setShadowMapSize(shadow);
    },
    driver,
    officer,
    camera,
    flashes: createFlashLights(scene),
    get civilians() {
      return civilians;
    },
    bodyHit(hit) {
      if (hit?.kind === 'driver') return hit.si ? extras[hit.si - 1] : driver;
      if (hit?.kind !== 'civilian') return undefined;
      const wi = walkerIndex(hit.id);
      if (hit.id === 'k9:handler') return k9Handler ?? undefined;
      if (hit.id.startsWith('medic:')) return medics[Number(hit.id.slice(6))];
      if (hit.id.startsWith('fire:')) return fireDept.crew[Number(hit.id.slice(5))];
      return wi >= 0 ? walkers[wi] : civilians[civDefs.findIndex((c) => c.id === hit.id)];
    },
    jolt(e) {
      if (e.type === 'shot' && e.hit && (e.hit.kind === 'driver' || e.hit.kind === 'civilian')) {
        const h = this.bodyHit(e.hit);
        const k = e.hit.zone === 'head' ? 1.3 : e.hit.zone === 'torso' ? 1 : 0.6;
        if (h) {
          const { x, y, z } = h.root.position;
          const yaw = h.root.rotation.y;
          const side = (e.hit.p.x - x) * Math.cos(yaw) - (e.hit.p.z - z) * Math.sin(yaw);
          h.jolt(
            e.t,
            k,
            e.dir.x,
            e.dir.z,
            clamp((e.hit.p.y - y - 0.5) / 0.36, 0, 1.6),
            clamp(side, -0.3, 0.3),
          );
        }
        // Plan C8: a head hit knocks the hat (and the glasses) off.
        if (e.hit.zone === 'head') h?.knockOff(e.t, e.dir.x, e.dir.z, 'all');
      } else if (e.type === 'brawlHit') {
        const who = (id: string) =>
          id === 'driver' ? driver : civilians[civDefs.findIndex((c) => c.id === id)];
        const h = who(e.id);
        if (!h) return;
        const from = (who(e.by) ?? driver).root.position;
        struck(e.t, h, from, 1.1, Math.round(e.t * 30) % 2 ? 0.1 : -0.1);
      } else if (e.type === 'punch' && e.phase === 'land' && e.hit && e.by === 'officer') {
        const id = e.target ?? '';
        const h =
          id === 'driver'
            ? e.si
              ? extras[e.si - 1]
              : driver
            : this.bodyHit({ ...FIST, kind: 'civilian', id });
        if (!h) return;
        struck(
          e.t,
          h,
          (this.teammates[e.oi ?? 0]?.root ?? camera).position,
          1.3,
          e.hand === 'L' ? -0.1 : 0.1,
        );
      }
    },
    setDriverLook(look) {
      driver.setLook(look);
      const skin = lightSkin(look) ? 'light' : 'dark';
      if (skin === driverSkin) return;
      driverSkin = skin;
      if (assetsLoaded) {
        driver.setCharacter(createCharacterRig(driver, assetsLoaded, { skin }, maxAniso));
        driver.useCharacter(models);
      }
    },
    setSpeechScene(id, seed = 0) {
      speechSeed = seed;
      speechScene = id;
      tasedAt.length = 0;
      wasHit.clear();
      attention.clear();
      mouths.clear();
    },
    setCivilians(defs = [], looks = []) {
      if (defs === civDefs && JSON.stringify(looks) === JSON.stringify(civLooks)) return;
      for (const h of civilians) dropBody(h);
      civDefs = defs;
      civLooks = looks;
      civilians = defs.map((def, i) => {
        const h = takeBody(looks[i] ?? def.look ?? CIV_LOOKS[i % CIV_LOOKS.length]!);
        h.gun.visible = false;
        h.phone.visible = false;
        dressCiv(h, i);
        return h;
      });
    },
    prewarmBody(looks) {
      // One body per look asked for, counting those already waiting.
      const want = new Map<string, number>();
      for (const l of looks) want.set(JSON.stringify(l), (want.get(JSON.stringify(l)) ?? 0) + 1);
      for (const l of looks) {
        const k = JSON.stringify(l);
        const have = spare.get(k) ?? [];
        if (have.length >= want.get(k)! || spareCount() >= SPARE_MAX) continue;
        const h = createHumanView(l, scene);
        h.root.visible = false;
        spare.set(k, [...have, h]);
        return true;
      }
      return false;
    },
    prewarmShapes(looks) {
      // The ambulance crew, the K9 unit and the fire department may turn up halfway through any call.
      if ([...looks, officerLook(1), ...MEDIC_LOOKS, HANDLER_LOOK, ...CREW_LOOKS].some((l) => prebuild(l)))
        return true;
      const made = !!k9Dog;
      bringDog();
      return !made;
    },
    readyForAnything() {
      bringDog();
      sculptAhead([officerLook(1), ...MEDIC_LOOKS, HANDLER_LOOK, ...CREW_LOOKS]);
      if (!warmKit) scene.add((warmKit = createWarmKit(officerLook(1), [nameTag('')])));
    },
    people() {
      return [
        driver,
        officer,
        ...extras,
        ...civilians,
        ...mates,
        ...medics,
        ...fireDept.crew,
        ...walkers,
        k9Handler,
      ];
    },
    setBig(on) {
      swell(this.people(), on);
    },
    prewarmBig(looks) {
      return [...looks, officerLook(0), ...walkers.map((h) => h.look()), ...MEDIC_LOOKS].some((l) =>
        prebuild({ ...l, big: true }),
      );
    },
    dropPrewarmed() {
      for (const list of spare.values()) for (const h of list) dropBody(h);
      spare.clear();
    },
    get extras() {
      return extras;
    },
    setExtras(looks = []) {
      const key = JSON.stringify(looks);
      if (key === extraKey) return;
      extraKey = key;
      for (const h of extras) dropBody(h);
      extras = looks.map((look, i) => {
        const h = takeBody(look ?? EXTRA_LOOK);
        h.gun.visible = h.knife.visible = h.phone.visible = false;
        dressCiv(h, i + 1);
        return h;
      });
    },
    get teammates() {
      return mates;
    },
    setUniform(top, bottom) {
      uniform = { top, bottom };
      dressOwn();
    },
    setTeammates(names, me, looks) {
      const key = `${me}|${names.join('|')}|${looks?.map((l) => l?.top ?? '').join('|') ?? ''}`;
      if (key === mateKey) return;
      mateKey = key;
      if (seat !== Math.max(0, me)) {
        seat = Math.max(0, me);
        dressOwn();
      }
      for (const h of mates) if (h) dropBody(h);
      mates = names.map((name, i) => {
        if (i === me) return null;
        const h = createHumanView(looks?.[i] ?? officerLook(i), scene);
        h.gun.visible = !looks?.[i];
        h.phone.visible = false;
        h.knife.visible = false;
        h.root.add(nameTag(name));
        dressMate(h, i);
        return h;
      });
    },
    applySwarm(f, targets) {
      if (f.swarm) drones ??= createSwarmView(scene);
      drones?.apply(f.swarm, targets, f.t, camera.position);
    },
    applyFpv(f, flown) {
      racer.apply(f.fpv, flown, f.t);
      // The opening is a shot from a film: nobody has a name over their head.
      for (const h of mates) {
        const tag = h?.root.getObjectByName('nameTag');
        if (tag) tag.visible = f.fpv?.phase !== 'open';
      }
    },
    wearer(oi) {
      worn = oi;
      fireDept.mine(oi);
    },
    drawOfficer,
    officerAct(e) {
      attention.note(e);
      fireDept.note(e);
      if (e.type === 'cmd' || e.type === 'ask' || (e.type === 'speak' && e.who === 'officer'))
        talker = e.oi ?? 0;
      else if (e.type === 'tased') tasedAt[e.si ?? 0] = e.t;
      else if (e.type === 'civilianHit') {
        const was = wasHit.get(e.id) ?? { hurt: Infinity, dead: Infinity };
        wasHit.set(e.id, {
          hurt: Math.min(was.hurt, e.t),
          dead: e.dead ? Math.min(was.dead, e.t) : was.dead,
        });
      } else if (e.type === 'hordeSpawn') wasHit.delete(e.id); // somebody new
      lifting.note(e, (i) => stood[i]);
      const a = actOf(e);
      // With real hands on him (packages/unity/bridge/haul.ts) nobody only reaches out.
      if (a && !(e.type === 'pulled' && holds.haul)) acts[a.oi] = a.act;
    },
    applyTeammates(f, recorded = false) {
      mates.forEach((h, i) => {
        if (!h) return;
        const o = i === 0 ? f.officer : f.others?.[i - 1];
        h.root.visible = !!o;
        if (!o) return;
        if (o.seated) {
          // Sits facing the way the car points (the nearest car is the one they're in).
          const car = (f.cars ?? []).reduce<NonNullable<Frame['cars']>[number] | null>(
            (best, c) =>
              !best ||
              Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z) <
                Math.hypot(best.pos.x - o.pos.x, best.pos.z - o.pos.z)
                ? c
                : best,
            null,
          );
          h.root.position.set(o.pos.x, groundY(o.pos.x, o.pos.z) + (o.perch ?? 0), o.pos.z);
          h.root.rotation.set(0, car?.yaw ?? o.yaw + Math.PI, 0);
          drawOfficer(h, i, o, f, recorded);
          return;
        }
        h.root.position.set(o.pos.x, o.pos.y, o.pos.z);
        h.root.rotation.set(0, o.yaw + Math.PI, 0);
        drawOfficer(h, i, o, f, recorded);
      });
    },
    useCharacterModels(on) {
      models = on;
      for (const h of mates) h?.useCharacter(on);
      driver.useCharacter(on);
      officer.useCharacter(on);
      for (const h of civilians) h.useCharacter(on);
      for (const h of extras) h.useCharacter(on);
    },
    applyFrame(f) {
      lookFrom(camera, speechSeed, f.t);
      lens(camera);
      hitStars.update(f.t, camera);
      setCarsAt(f.cars);
      const shocked = (si: number) => {
        const s = f.t - (tasedAt[si] ?? Infinity);
        return s;
      };
      attention.see(
        whoIsThere(
          f,
          driver,
          extras,
          civilians,
          (i) => `c:${civDefs[i]?.id}`,
          (i) => !!f.civilians?.[i]?.body || civFace(hitOf(i), f.t, true) === 'out',
          walkers,
        ),
      );
      const mainSlot = suspectSlot(speechScene, 0, f.driver.personality);
      placeSuspect(driver, f.driver, f, mainSlot, speechSeed, shocked(0), 's0', attention, speechScene);
      extras.forEach((h, i) => {
        const x = f.extras?.[i];
        h.root.visible = !!x;
        const slot = suspectSlot(speechScene, i + 1);
        if (x)
          placeSuspect(
            h,
            x,
            f,
            slot,
            speechSeed + i + 1,
            shocked(i + 1),
            `s${i + 1}`,
            attention,
            speechScene,
          );
      });
      groundLimbs.apply([
        ...(f.driver.lost ?? []).map((l) => ({ ...l, look: driver.look() })),
        ...(f.extras ?? []).flatMap((x, i) =>
          (x.lost ?? []).map((l) => ({ ...l, look: extras[i]?.look() ?? driver.look() })),
        ),
      ]);
      civilians.forEach((h, i) => {
        const c = f.civilians?.[i];
        h.root.visible = !!c && !c.gone;
        if (!c || c.gone) return;
        h.root.position.set(c.pos.x, c.pos.y, c.pos.z);
        h.root.rotation.set(0, c.yaw, 0);
        const slot = speechScene + '/' + civDefs[i]?.id;
        const eyes = attention.look(`c:${civDefs[i]?.id}`, f.t, speechSeed + i + 51, c.gaze, !!c.attends);
        // Hit: no more faces from the script. The dead lie still, the hurt look it until they are up again.
        const blind = !!reeled(f, civDefs[i]?.id).reel?.[2];
        const face =
          civFace(hitOf(i), f.t, civLies(c)) ?? (c.body || blind ? 'pain' : soreFace(civDefs[i]?.id, f));
        if (c.body)
          h.applySkeleton(ragdollSkeleton(elsewhere.limp?.(civDefs[i]!.id, f, c.body) ?? c.body), f.t);
        else
          h.applyLivePose(c.pose, {
            t: f.t,
            who: civDefs[i]?.id,
            x: c.pos.x,
            z: c.pos.z,
            yaw: c.yaw,
            voice: mouths.read(slot) & 3,
            lookAt: eyes,
            eyes: eyesOf(h),
            ...(c.fingers ? { fingers: c.fingers } : {}),
            ...(c.folded ? { folded: c.folded } : {}),
            ...(c.stride ? { stride: c.stride } : {}),
            ...actingOf(speechScene, f, c, !!face),
            ...reeled(f, civDefs[i]?.id),
            ...hurtArms(f, civDefs[i]?.id, !!(c.hold || c.phone)),
          });
        h.update(f.t);
        const performance = performanceAt(c.expression, f.t, face);
        if (!h.rig) act(h.pivots.neck, performance);
        h.setFace(
          face,
          mouths.read(slot),
          c.body ? 0 : eyeState(f.t, speechSeed + i + 51, c.pos, c.yaw, f.officer.pos),
          performance,
          {
            speaking: mouths.speaking(slot),
            gaze: c.phone ? null : eyes,
            blind,
          },
        );
        h.phone.visible = c.phone && !c.body;
        h.carry.hold(c.phone || c.body ? undefined : c.hold);
        h.carry.wear(c.wear);
        h.setBareHead(!!c.wear?.includes('bareHead'));
        const id = civDefs[i]?.id;
        if (id) holds.bystander?.(id, h, f, !c.body);
      });
      if (level.sedanDoor) level.sedanDoor.rotation.y = drawnDoor(f.driver.doorAngle);
      (f.doors ?? []).forEach((a, i) => {
        const g = level.doors[i];
        const def = levelData.doors?.[i];
        if (g && def)
          placeDoor(
            g,
            def,
            a,
            f.lifted?.find((l) => l.i === i),
          );
        const wedge = g?.getObjectByName('wedge');
        if (wedge) wedge.visible = !!f.wedged?.includes(i);
      });
      const stopped = f.cars?.find((c) => c.stopped);
      level.breakGlass(f.glass);
      if (stopped) level.placeStopCar(stopped);
      cars.apply(
        f.cars?.filter((c) => !c.stopped),
        f.t,
        camera.position,
      );
      fleet.apply(f, camera.position);
      strips.apply(f.strips);
      level.applyPieces(f.pieces, f.t);
      litter.apply(f.litter);
      crashes.apply(f.crashes);
      booms.apply(f.cars, f.t);
      roadwork.apply(f.roadwork, f.t);
      mess.apply(f.mess, f.t, camera.position);
      ram.apply(f.ram, f.ram && f.cars?.[f.ram.car]);
      fireDept.apply(
        f,
        camera.position,
        (id) => (wasHit.has(id) ? lyingFace(id, f.t) : undefined),
        (id) => soreFace(id, f),
        (i) => attention.hears(`f${i}`, f.t, 501 + i),
      );
      const crew = f.ems?.medics ?? [];
      while (crew.length && medics.length < MEDIC_LOOKS.length) {
        const h = createHumanView(MEDIC_LOOKS[medics.length % MEDIC_LOOKS.length]!, scene);
        h.gun.visible = h.phone.visible = h.knife.visible = false;
        medics.push(h);
      }
      medics.forEach((h, i) => {
        const m = crew.find((x, n) => (x.i ?? n) === i);
        h.root.visible = !!m;
        if (!m) return;
        h.root.position.set(m.pos.x, groundY(m.pos.x, m.pos.z) + (m.up ?? 0), m.pos.z);
        h.root.rotation.set(0, m.yaw, 0);
        h.carry.hold(m.item);
        // Arms forward (pushing the gurney, treating): keep them there while the legs walk.
        const busy = !m.down && [6, 9].some((n) => Math.abs((m.pose[n] ?? 0) - (POSES.idle[n] ?? 0)) > 0.3);
        const up = crew.filter((x) => !x.down).indexOf(m);
        const talking = up === 0;
        // Hands on the patient: eyes on the patient, unless they are the one talking.
        const eyes =
          m.body || (busy && !mouths.speaking('medic'))
            ? null
            : attention.look(up ? `m${up}` : 'm', f.t, 301 + i);
        drawOther(h, medicWho(i), f, 301 + i, {
          pose: m.pose,
          limp: m.body,
          x: m.pos.x,
          z: m.pos.z,
          yaw: m.yaw,
          eyes,
          tall: 1.4,
          armsHeld: busy,
          face: m.down ? lyingFace(medicWho(i), f.t) : soreFace(medicWho(i), f),
          ...(talking ? { slot: 'medic' } : {}),
        });
      });
      if (f.critters) raccoons ??= createRaccoonView(scene);
      raccoons?.apply(f.critters, f.t, (oi) => {
        const o = oi ? f.others?.[oi - 1] : f.officer;
        if (!o) return undefined;
        const s = Math.sin(o.yaw);
        const c = Math.cos(o.yaw);
        // On your own camera: right in front of the lens, whichever way that looks by now.
        if (oi === worn) {
          const p = camera.position;
          const e = camera.matrixWorld.elements;
          const yaw = Math.atan2(e[8]!, e[10]!);
          const x = p.x - Math.sin(yaw) * ON_LENS.out;
          return { x, y: p.y - ON_LENS.down, z: p.z - Math.cos(yaw) * ON_LENS.out, yaw };
        }
        return { x: o.pos.x - s * CLING.out, y: o.pos.y + CLING.y, z: o.pos.z - c * CLING.out, yaw: o.yaw };
      });
      if (f.k9) bringDog();
      if (k9Dog && k9Handler) {
        k9Dog.root.visible = k9Handler.root.visible = !!f.k9;
        if (!f.k9) k9Dog.clear();
        if (!f.k9) dogCarry.show(undefined, k9Dog);
        if (!f.k9) pull.visible = false;
        if (f.k9) {
          const { dog, handler } = f.k9;
          k9Dog.update(
            f.t,
            dog.mode,
            { x: dog.pos.x, z: dog.pos.z, yaw: dog.yaw, up: dog.up ?? 0 },
            camera.position,
          );
          // The dog's own ground is flat; on a hill he is lifted onto it.
          k9Dog.root.position.y += groundY(dog.pos.x, dog.pos.z);
          dogCarry.show(dog.item, k9Dog);
          // The man he has by the pants: the cloth stretched from the ankles to his teeth.
          const his =
            dog.mode === 'tug'
              ? [driver, ...extras].find(
                  (h, i) => (i ? f.extras?.[i - 1] : f.driver)?.pantsDown && h.root.visible,
                )
              : undefined;
          pull.visible = !!his && !!k9Dog.mouth(teeth);
          if (his && pull.visible) {
            const { kneeL, kneeR } = his.pivots;
            kneeL!.updateWorldMatrix(true, false);
            kneeR!.updateWorldMatrix(true, false);
            kneeL!.localToWorld(ankle.set(0, -0.17, 0)).add(kneeR!.localToWorld(ankleR.set(0, -0.17, 0)));
            ankle.multiplyScalar(0.5);
            (pull.material as THREE.MeshToonMaterial).color.setHex(his.look().bottom);
            pull.position.copy(ankle).lerp(teeth, 0.5);
            pull.scale.set(1, ankle.distanceTo(teeth), 0.45);
            pull.quaternion.setFromUnitVectors(UP, teeth.sub(ankle).normalize());
          }
          k9Handler.root.position.set(handler.pos.x, groundY(handler.pos.x, handler.pos.z), handler.pos.z);
          k9Handler.root.rotation.set(0, handler.yaw, 0);
          k9Handler.carry.hold(handler.down ? undefined : handler.item);
          drawOther(k9Handler, HANDLER, f, 351, {
            pose: handler.down
              ? POSES.down
              : handler.pose
                ? POSES[handler.pose]
                : handler.item
                  ? POSES.snack
                  : POSES.idle,
            limp: handler.body,
            x: handler.pos.x,
            z: handler.pos.z,
            yaw: handler.yaw,
            eyes: attention.look('h', f.t, 351),
            tall: 1.4,
            face: handler.down || handler.body ? lyingFace(HANDLER, f.t) : soreFace(HANDLER, f),
          });
        }
      }
      const gy = f.ems?.gurney;
      gurney.group.visible = !!gy;
      if (gy) {
        // Stood on its foot end round a tight corner: it turns about its foot wheels.
        const a = gy.tilt ?? 0;
        const s = 0.22 * Math.sin(a);
        gurney.group.position.set(
          gy.pos.x + Math.sin(gy.yaw) * s,
          groundY(gy.pos.x, gy.pos.z) + (gy.up ?? 0) + cotLift(gy.deck, a),
          gy.pos.z + Math.cos(gy.yaw) * s,
        );
        gurney.group.rotation.set(-a, gy.yaw, 0, 'YXZ');
        gurney.set(gy.deck, !!gy.load, !!gy.load && !crew.some((m) => m.item === 'drip'));
      }
      const ws = f.walkers ?? [];
      // Fewer people now, or number 9 is somebody else than last shift: dressed anew from there on.
      const other = ws.findIndex((w, i) => i < walkers.length && walkerWas[i] !== (w.who ?? w.job));
      while (walkers.length > (other < 0 ? ws.length : other)) {
        dropBody(walkers.pop()!);
        walkerBlend.pop();
        walkerWay.pop();
      }
      const blendDt = Math.min(0.1, Math.max(0, f.t - walkerBlendT));
      walkerBlendT = f.t;
      while (walkers.length < ws.length) {
        // Passers-by are dressed by hand (`streetLook`), the same for everyone who sees them.
        const { job, who } = ws[walkers.length]!;
        const look = who
          ? RESIDENTS[who]!.look
          : job !== undefined
            ? workLook(job)
            : streetLook(walkers.length);
        const h = createHumanView(look, scene);
        if (who === 'judge') h.pivots.spine?.add(judgeCollar());
        h.gun.visible = h.phone.visible = h.knife.visible = false;
        walkerWas[walkers.length] = who ?? job;
        walkers.push(h);
      }
      ws.forEach((w, i) => {
        const h = walkers[i]!;
        // Passers-by look at you as they come by, and at whatever is going on near them.
        const eyes = attention.passing(`c:${walkerId(i)}`, f.t, 401 + i);
        // Up on the stretcher, or gone with it.
        h.root.position.set(w.pos.x, groundY(w.pos.x, w.pos.z) + (w.ride ?? w.up ?? 0), w.pos.z);
        h.root.rotation.set(0, w.yaw, 0);
        // The people in the courthouse and the jail are behind walls until you are nearly there.
        h.root.visible =
          (w.ride ?? 0) > -5 &&
          (!w.who || Math.hypot(w.pos.x - camera.position.x, w.pos.z - camera.position.z) < RESIDENTS_SEEN);
        // A passer-by who was hit lies where they fell; the rest walk with the live cycle (knees, arms).
        let pose: readonly number[] = w.ride ? ON_COT : POSES.down;
        if (w.down || w.body) {
          delete walkerBlend[i];
          delete walkerWay[i];
        } else {
          // Plan 16 N5: ducking, frozen or filming after a shot (the sim names the pose).
          const act = w.pose ? POSES[w.pose as keyof typeof POSES] : undefined;
          const want = act ?? POSES.idle;
          const cur = walkerBlend[i];
          const now: Way = w.pose === 'seated' ? 'sit' : w.pose?.startsWith('lean') ? 'lean' : 'stand';
          const way = (walkerWay[i] ??= { was: now, now, at: -9 });
          if (way.now !== now || f.t < way.at) Object.assign(way, { was: way.now, now, at: f.t });
          const since = f.t - way.at;
          // Ease toward the wanted pose (about a quarter of a second, longer down onto a bench or off a
          // wall); the first frame, or a long gap such as a paused tab, takes it straight away.
          const k = cur && blendDt > 0 ? 1 - Math.exp(-(since < 0.8 ? 6 : 14) * blendDt) : 1;
          pose = want.map((v, j) => (cur ? (cur[j] ?? v) + (v - (cur[j] ?? v)) * k : v));
          walkerBlend[i] = pose as number[];
          const going = pose.slice();
          onTheWay(way.was, now, since, going, !w.pose || w.pose === 'seated');
          pose = going;
        }
        h.phone.visible = !w.down && w.pose === 'holdPhone';
        h.smoke.visible = !w.down && /smoke|drag/i.test(w.pose ?? '');
        h.setCuffs(!!w.cuffs);
        // Somebody hit lies hurt; what everyone still up makes of it comes from the sim.
        drawOther(h, walkerWho(i), f, 401 + i, {
          pose,
          limp: w.body,
          x: w.pos.x,
          z: w.pos.z,
          yaw: w.yaw,
          eyes,
          holding: h.phone.visible,
          face: w.down || w.body ? lyingFace(walkerWho(i), f.t) : soreFace(walkerWho(i), f),
          slot: streetSlot(i, w.who ?? w.job),
        });
        holds.body?.(WALKER_ID + i, h, f, !w.down && !w.body, !!w.cuffs);
      });
      // Traffic drivers sit in the driver's seat (same spot as the suspect's in the stopped sedan).
      const civCars = (f.cars ?? []).filter((c) => !c.police && !c.ambulance && !c.stopped);
      while (motorists.length > civCars.length) dropBody(motorists.pop()!);
      while (motorists.length < civCars.length) {
        const n = motorists.length;
        const h = createHumanView(
          { ...WALKER_LOOKS[(n + 2) % WALKER_LOOKS.length]!, ...wearOf(n), sex: n % 2 ? 'f' : 'm' },
          scene,
        );
        h.gun.visible = h.phone.visible = h.knife.visible = false;
        h.applyPose(POSES.sit);
        motorists.push(h);
      }
      civCars.forEach((c, i) => {
        const h = motorists[i]!;
        const s = Math.sin(c.yaw);
        const k = Math.cos(c.yaw);
        // The man in the rail truck sits higher up, and lifts a hand as he goes by.
        h.applyPose(c.hirail ? POSES.sitHand : POSES.sit);
        h.root.position.set(
          c.pos.x + SEAT.x * k + SEAT.z * s,
          (c.hirail ? RAIL_TOP : 0) + carSits(c.pos, c.yaw).y,
          c.pos.z - SEAT.x * s + SEAT.z * k,
        );
        h.root.rotation.set(0, c.yaw, 0);
        h.fitRoof(f.t, true);
        h.update(f.t);
      });
      // What the medics have put on people: once everybody is where they are going to be.
      medicKit.apply(f.ems);
      // The dropped weapon lies where it fell: the pistol or the knife.
      const knife = f.groundGun.item === 'knife';
      const { big } = f.groundGun;
      elsewhere.picture?.(f, camera);
      const flung = f.groundGun.visible ? elsewhere.gun?.(f) : null;
      for (const [g, on] of [
        [level.groundGun, !knife && !big],
        [level.groundKnife, knife],
        ...BIG_GUNS.map((g) => [level.groundBig[g], g === big] as const),
      ] as const) {
        g.visible = f.groundGun.visible && on;
        g.position.set(f.groundGun.pos.x, f.groundGun.pos.y, f.groundGun.pos.z);
        g.rotation.set(0, f.groundGun.ry, 0);
        if (flung) {
          g.position.copy(flung.p);
          g.quaternion.copy(flung.q);
        }
      }
    },
  };
}

/**
 * A speck under the ground that casts a shadow from every light, every frame, with a texture on it.
 * A shadow-casting light builds a second depth shader for the first textured thing it sees, so
 * without this the flashlight swinging onto a textured wall (aiming at a house, say) stalled a frame
 * to compile it mid-call. Never seen: it is below the ground and draws no colour or depth.
 */
function shadowWarmer(): THREE.Mesh {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  tex.needsUpdate = true;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(0.01, 0.01),
    new THREE.MeshBasicMaterial({ map: tex, colorWrite: false, depthWrite: false }),
  );
  m.position.set(0, -20, 0);
  m.castShadow = true;
  m.frustumCulled = false;
  m.name = 'shadowWarmer';
  return m;
}

/** One level view out of a built level and a call site's additions standing on it. */
function withExtras(base: LevelView, extra: LevelView | null): LevelView {
  if (!extra) return base;
  return {
    scene: base.scene,
    root: base.root,
    lamps: base.lamps,
    sedanDoor: extra.sedanDoor ?? base.sedanDoor,
    placeStopCar: extra.sedanDoor ? extra.placeStopCar : base.placeStopCar,
    breakGlass(broken) {
      base.breakGlass(broken);
      extra.breakGlass(broken);
    },
    groundGun: base.groundGun,
    groundBig: base.groundBig,
    groundKnife: base.groundKnife,
    doors: base.doors,
    applyPieces(state, t) {
      base.applyPieces(state, t);
      extra.applyPieces(state, t);
    },
    strobe(t) {
      base.strobe(t);
      extra.strobe(t);
    },
    shiftAt: (k) => base.shiftAt(k),
    get shadowMapSize() {
      return base.shadowMapSize;
    },
    setShadowMapSize(size) {
      base.setShadowMapSize(size);
      extra.setShadowMapSize(size);
    },
    dispose() {
      extra.dispose();
      base.dispose();
    },
  };
}
