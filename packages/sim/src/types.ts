import type { HeardOf } from './dialogue/heardOf';
import type { SceneState } from './scene';
import type { OfficerJump } from './jump';
import type { Closing } from './closing';
import type { ShotsFired } from './shotsFired';
import type { Critters } from './critters';
import type { Swarm, SwarmFrame } from './swarm';
import type { Fpv, FpvFrame } from './fpv';
import type { K9Mode, K9Unit } from './k9';
import type { Tossed } from './k9Find';
import type { Wildcard } from './driver/wildcards';
import type { Shooter } from './driver/shootout';
import type { HeatState } from './heat';
import type { GrabState } from './grab';
import type { ActPick, ActState } from './actScene';
import type { Fighter, HordeState } from './horde';
import type { OfficerWound } from './officerWounds';
import type { Story } from './dialogue/story';
import type { PersonalityState } from './driver/personality';
import type { Windup } from './tells';
import type { Fight } from './driver/fight';
import type { LegDrop } from './driver/legShot';
import type { TemperState } from './driver/temper';
import type { Face } from './faces';
import type { Brain } from './brain/traits';
import type { Litter, PieceState, StageBody, StageFrame } from './stage';
import type { CrowdState, Reaction } from './crowd';
import type { LifeState } from './brain/life';
import type { TellKind } from './dialogue/talk';
import type { Floor } from './dialogue/floor';
import type {
  BigGun,
  CommandId,
  DangerKind,
  Equipment,
  Incident,
  Intent,
  Level,
  RagdollStyle,
  SimEvent,
  Site,
  CivilianBehavior,
  TwistId,
  Temper,
  TimeOfDay,
  Vec3,
} from '@ci/shared';
import type { Legs } from './gait';
import type { Fallen, Going } from './bodies';
import type { Reel } from './carHit';
import type { Pile } from './driver/pile';
import type { Ragdoll } from './ragdoll/body';
import type { EmsCall } from './ems';
import type { Fire, FireWatch } from './fires';
import type { FireCrew, CrewAct } from './fireCrew';
import type { Tased, TasedFrame } from './tased';
import type { Jet } from './water';
import type { Rng } from './rng';
import type { RoomState } from './rooms';
import type { BackupBrain, BackupCall } from './backup';
import type { ModId } from './modifiers';

export const TICK_HZ = 30;
export const DT = 1 / TICK_HZ;

export type Weapon = 0 | 1 | 2 | 3 | 4; // holstered, pistol, taser, pepper spray, long gun (from the trunk)

/** The long guns a patrol car carries in its trunk (see `longGuns.ts`). */
export type LongGunId = 'beanbag' | 'shotgun' | 'rifle';
/** One long gun and the rounds left in it and spare. */
export type LongGun = {
  id: LongGunId;
  mag: number;
  spare: number;
  /** While loading shell by shell: when the next shell is in (0 or missing = not loading). */
  loadAt?: number;
};

export type PlayerInput = {
  move: { x: number; z: number };
  yaw: number;
  pitch: number;
  sprint: boolean;
  crouchToggle: boolean;
  aim: boolean;
  fire: boolean;
  weapon?: Weapon;
  reload: boolean;
  flashlightToggle: boolean;
  command?: CommandId;
  /** A question from the call's story (docs/dialogue.md), "accuse", or "callout:<fact>". */
  ask?: string;
  /** Solo microphone question already spoken by the player. No recording or words in this input. */
  spokenAsk?: boolean;
  /** The talk key was held a moment longer: the line is said firmly. */
  firm?: boolean;
  interact: boolean;
  aid: boolean;
  clear: boolean;
  /** Hold to lean: -1 left, 1 right. */
  lean?: number;
  /** Crack a closed door open a little (or close a cracked one). */
  peek?: boolean;
  /** Kick the door in front of you open (breaks locks, startles whoever is inside). */
  kick?: boolean;
  /** Answer the radio: take the call dispatch is offering (patrol shift). */
  answer?: boolean;
  /** In a patrol car: switch the siren (a held light key). */
  siren?: boolean;
  /** In a patrol car, either seat: switch the car radio on or off (plan S6). */
  carRadio?: boolean;
  /** The notebook is open (only the ride-along tutorial reads it; it is not sent over the wire). */
  notes?: boolean;
  /** Held: skip the ride-along's current step (it does the step for you). Solo ride-along only. */
  skipStep?: boolean;
  /** At a patrol car's trunk: take this long gun (yours goes back first), or put yours back. */
  trunkGun?: LongGunId | 'return';
  /** Held: bandage your own wound (see `officerWounds.ts`). */
  bandage?: boolean;
  /** Plan 13: shove whoever is right in front of you (a held key; acts on the press). */
  shove?: boolean;
  /** Plan 13 step 4: jump (held; acts on the press). Climbs a low ledge right in front. */
  jump?: boolean;
};

/** Plan 13: the officer's fists (see `fists.ts`). Missing until he first punches or shoves. */
export type OfficerFists = {
  /** When the current punch's wind-up started; -1 = not punching. */
  windAt: number;
  hand: 'L' | 'R';
  /** No new punch before this time (recovery, longer after a miss). */
  nextAt: number;
  nextShoveAt: number;
  lastFire: boolean;
  lastShove: boolean;
  /** Seconds of reeling left after a fist landed on him (aim wobbles). */
  reel: number;
};

/** Plan 13: a suspect's fists: a rush and a big hook (see `fists.ts`). */
export type DriverFists = {
  /** When his wind-up started (the tell); -1 = not swinging. */
  windAt: number;
  hand: 'L' | 'R';
  /** Where the officer stood when the wind-up started (stepping away dodges it). */
  from: { x: number; z: number };
  /** Time until he may swing again. */
  cd: number;
  /** Seconds of the follow-through pose left (a miss spins him half round). */
  follow: number;
  /** How long this swing's wind-up lasts (from who he is, fixed when it starts). */
  windLen?: number;
  missed: boolean;
  /** Fist hits that landed on an officer this call. */
  landed: number;
  /** Seconds he is off balance after a shove or a punch (takedowns work better). */
  stagger: number;
};

export type Limb = 'handL' | 'armL' | 'handR' | 'armR' | 'legL' | 'legR';
/** A limb that came off: which, and where it lies on the ground (`ry` is how it is turned). */
export type LostLimb = { limb: Limb; at: { x: number; z: number }; ry: number };

export type DriverMode = 'random' | 'asHappened' | Intent;
/** 'random' rolls twists from the incident's odds; omitted means none (keeps scripted tests exact). */
export type TwistMode = 'random' | 'asHappened' | 'none' | TwistId[];
export type WorldOpts = {
  seed: number;
  /** The shift's time of day (walks, wait points and night-only lines follow it). Default night. */
  time?: TimeOfDay;
  driverMode: DriverMode;
  ragdoll?: RagdollStyle;
  twists?: TwistMode;
  /** True: force a K9 unit onto a traffic stop, arriving at once (tests and previews). False: no K9 on this call. */
  k9?: boolean;
  /** False: the K9 can't be radioed for (asked already this shift, or a first shift). */
  k9Ask?: false;
  /** Weapon numbers; defaults to content/equipment/default.json. */
  equipment?: Equipment;
  /** Which level site hosts the call; defaults to the first that fits the incident's kind. */
  site?: string;
  /** A site made on the spot (a car pulled over anywhere on the map), used instead of `site`. */
  siteDef?: Site;
  /**
   * A quiet patrol world between calls on a shift: just the officers and the map. No suspect,
   * bystanders, dispatch, objectives or recording; the incident is only a placeholder.
   */
  patrol?: boolean;
  /** Free roam (with `patrol`): anybody on the street can be stopped and cuffed. */
  freeRoam?: boolean;
  /** Two friends act out a call of their own on the empty map (with `patrol`; see `actScene.ts`). */
  act?: ActPick;
  /** Plan 13: the hidden horde arena, "Mandatory Overtime" (see `horde.ts`). */
  horde?: boolean;
  /** Horde only: the big-jump dev switch. */
  bigJump?: boolean;
  /** A call on a Patrol Shift: it keeps the shift's sky instead of the incident's own `env`. */
  inShift?: boolean;
  /** Dispatch gave the call's details on the drive over: the scene does not start with them again. */
  briefed?: boolean;
  /** Shift modifiers in force (see `modifiers.ts`); a call inside a shift carries the shift's. */
  mods?: readonly ModId[];
  /** Story vars pinned for this run (an on-view stop is always for speeding), over the rolled ones. */
  storyVars?: Record<string, string>;
  /** What the officers did at an earlier call of the shift: somebody here has heard (dialogue/heardOf.ts). */
  heardOf?: HeardOf;
  /** Pins the main suspect's temperament (calm, nervous, drunk, hostile) instead of rolling one. */
  temper?: Temper;
  /** Pins the driver's personality (content/dialogue/personalities.json) instead of rolling one. */
  personality?: string;
  /** Pins a traffic stop's driver record (the story cast: clean, expired, suspended, dui, warrant, stolen). */
  record?: string;
  /** The ride-along's patrol world: its tutorial steps run between calls too (see rideAlong.ts). */
  rideAlong?: boolean;
  /** A round in the leg takes a suspect down, and he crawls off (driver/legShot.ts). Not in today's calls. */
  legShots?: boolean;
  /** Somebody having the cuffs put on is turned round, back to the officer (driver/turned.ts). Not in today's calls. */
  handsOn?: boolean;
  /** How often an ambulance blows up as it drives off with somebody, 0 to 1 (tests, previews, the developer menu). */
  boom?: number;
};

/** The suspect's hidden state (0-100). Never shown directly; the hint bar shows visible cues. */
export type Mood = { fear: number; anger: number; panic: number; deception: number };

/** What the officer did that the review grades as procedure. */
export type Procedure = {
  explained: boolean;
  askedWeapons: boolean;
  searchedAt: number;
  deescalated: number;
  aggression: number;
  emsCalled: boolean;
  backupCalled: boolean;
  lastAggroAt: number;
  aimAggroT: number;
  lastOrder: string;
  lastOrderAt: number;
  orderStreak: number;
  /** Each order's last saying: when, which take (1 calmest), and how many times in a row. */
  said?: Partial<Record<CommandId, { at: number; take: number; n: number }>>;
  /** Questions already asked (the quick list stops offering them). */
  asked: CommandId[];
  /** Lines worth saying next because of what the person just said, offered until `followUntil`. */
  followUps: CommandId[];
  followUntil: number;
  /** Traffic stop: a license check under way (laptop or radio) and when its answer comes. */
  licenseRun: { at: number; how: 'laptop' | 'radio' } | null;
  /** Traffic stop: the field sobriety tests under way (steps still to say) and their verdict. */
  sobrietyRun: { steps: { at: number; text: string }[]; pass: boolean } | null;
  sobrietyDone: boolean;
};

export type Officer = {
  /** Something all over the bodycam (muck.ts). */
  muck?: import('./muck').Muck;
  /** Plan 13: fists and shove. */
  fist?: OfficerFists;
  /** Plan 13 step 4: hop and climb (feet height is `pos.y`). */
  jump?: OfficerJump;
  /** Plan 13 step 11: the horde prop in hand (co-op: each officer their own). */
  carry?: { id: string; hits: number };
  /** Plan 13 step 9: lost the pistol in a grab (can't draw it again this call). */
  disarmed?: boolean;
  /** Shown to the other players and in the co-op review ("Unit 2"). Missing for a solo officer. */
  name?: string;
  pos: Vec3;
  vel: Vec3;
  yaw: number;
  pitch: number;
  crouch: boolean;
  hp: number;
  alive: boolean;
  weapon: Weapon;
  ammo: number;
  mags: number;
  taser: number;
  /** Spare taser cartridges on the belt. */
  taserSpares: number;
  /** Pepper spray bursts left. */
  pepper: number;
  aimBlend: number;
  recoil: number;
  nextShot: number;
  reloadUntil: number;
  reloadDoneAt: number;
  taserDoneAt: number;
  fl: boolean;
  cuffProg: number;
  /** The suspect (index) the probes of the spent cartridge are still in, so the trigger can send another cycle; -1 for none. */
  taserLink: number;
  deathT: number;
  lastFire: boolean;
  lastInteract: boolean;
  /** No second kick before this time. */
  kickReadyAt: number;
  /** Cuffing started from the command wheel continues without holding X. */
  autoCuff: boolean;
  /** Current lean, -1 (left) to 1 (right); walls limit it. */
  lean: number;
  /** In a car seat (the camera sits lower; walking and shooting are off). */
  seated?: boolean;
  /** How much higher than in a cruiser this seat is (m): the ambulance's cab. */
  perch?: number;
  /** Set on the AI backup officer: what he's doing. No player drives him. */
  ai?: BackupBrain;
  /** Plan 16 N1: the backup officer's traits and a short memory (players have none). */
  brain?: Brain;
  /** Carrying a spike strip (see `spikes.ts`). */
  strip?: boolean;
  /** Has a fire hose in both hands (see `hoseHold.ts`). */
  hose?: import('./hoseHold').HoseHold;
  /** Has the fire extinguisher out of a cruiser's trunk (see `extinguisher.ts`). */
  ext?: import('./extinguisher').Extinguisher;
  /** On the ground and able to be got back up (see `officerDown.ts`): since when, until when, how far a partner has got, and the tick they last held on. */
  down?: {
    at: number;
    until: number;
    prog: number;
    heldAt: number;
    tased?: boolean;
    winded?: boolean;
  };
  /** Times got back up this call. */
  revived?: number;
  /** Their player has dropped out of a co-op game: they stand idle and cannot be hurt until the player is back. */
  away?: boolean;
  /** A long gun from the trunk: in hand while `weapon` is 4, slung on the back otherwise. */
  longGun?: LongGun;
  /** A two-handed job refused while a long gun was in hand, and why (the HUD says so briefly). */
  refused?: { t: number; why: string };
  /** Hits taken this call, where, and the bleed (see `officerWounds.ts`). Never carried to the next call. */
  wound?: OfficerWound;
};

export type DriverState =
  | 'in_car'
  | 'exiting'
  | 'standing'
  | 'reaching'
  | 'holding'
  | 'armed'
  | 'hands_up'
  | 'kneeling'
  | 'prone'
  | 'flee'
  | 'tased'
  /** Back from the taser and fighting to get up off the ground (still a ragdoll). */
  | 'struggling'
  /** Made it up onto hands and knees and is getting to his feet (animated again). */
  | 'rising'
  | 'down'
  | 'cuffed';

export type Driver = {
  /** What the call's stage has them doing, holding and wearing (see `stage.ts`). */
  stage?: StageBody;
  reaction?: import('./dialogue/expressions').ExpressionCue;
  /** Plan 13: his fists, once he squares up to the officer. */
  /** Plan 13 step 7: how he fights from cover on a shootout call. */
  shooter?: Shooter;
  /** Plan 13 wildcard: his next reach comes up with a gun. */
  reachGun?: boolean;
  /** Plan 13 step 12 wildcard: running for a weapon on the ground, here. */
  dashTo?: Vec3;
  /** Where he is running to on a call that names no place for it (see `driver/runOff.ts`). */
  runTo?: Vec3;
  /** Hiding from the officers, where they ran, and how long nobody has seen them (k9Track.ts). */
  hide?: import('./k9Track').Hide;
  trail?: Vec3[];
  unseen?: number;
  fist?: DriverFists;
  /** Dec 19: how he builds up to a fight and struggles under force (see `driver/fight.ts`); plain data. */
  fight?: Fight;
  /** An extra suspect only: their caption and review name, flee point and whether they carry a weapon. */
  extra?: {
    label: string;
    unarmed: boolean;
    fleeTo?: string;
    style?: 'rusher' | 'holdout';
    gun?: BigGun;
  };
  /** A danger tell running (plan 16 N3): the act waits for it to end. See `tells.ts`. */
  windup?: Windup;
  /** The once-per-state wind-up (a charge) that has already run since his last change of state. */
  windupDone?: DangerKind;
  /** When this suspect first showed they meant harm (a reach or a weapon coming out); see `TELL_S`. */
  toldAt?: number;
  /** When this suspect first fired. Their first shot never hits an officer who is not looking their way. */
  firedAt?: number;
  state: DriverState;
  t: number;
  pos: Vec3;
  yaw: number;
  hp: number;
  intent: Intent;
  compliance: number;
  lastCmd: number;
  cmdCount: Record<string, number>;
  beatAt: number;
  beatDone: boolean;
  /** Seconds the reach beat has been pushed back while the officer talks the subject down (cap 20). */
  beatExt: number;
  /** Compliance at the previous beat check, to tell whether it is rising. */
  lastBeatCompliance: number;
  gunOut: boolean;
  /** The gun that is out is a long one (missing: a pistol). */
  big?: BigGun;
  /** The rest of a burst already on its way: rounds left, and when the next one goes. */
  burst?: { left: number; at: number };
  /** Holding a knife (a call whose `reachItem` is a knife). */
  knifeOut: boolean;
  phoneOut: boolean;
  fireCd: number;
  /** Route around walls while chasing or fleeing, and when to plan it again. */
  path: Vec3[];
  pathAt: number;
  firstShot: number;
  wounded: boolean;
  legHits: number;
  /** The K9 had them down (k9Chase.ts): in his underwear for the rest of the call. */
  pantsDown?: boolean;
  /** Damage taken per hit area (the 11 `HIT_PARTS`), and how fast the wounds bleed (0 = not at all). */
  wounds: number[];
  /** Limbs a shotgun took off (`limbs.ts`), and where each one lies. */
  lost?: LostLimb[];
  bleed: number;
  /** Where the last drop of the blood trail fell, and how many have fallen. */
  dripAt: { x: number; z: number } | null;
  drips: number;
  /** The aid clock: 0 when they went down, 1 when the bleeding kills them. */
  bleedClock: number;
  /** Reeling from a hit to the head until this time. */
  staggerUntil: number;
  fledOnce: boolean;
  /** Taken off his feet by a round in the leg (driver/legShot.ts). */
  legDrop?: LegDrop;
  /** Where a short bolt (`boltFor`) started. */
  boltFrom?: { x: number; z: number };
  /** Running: the officers he couldn't see, or who were far off, when he set off (`headedOff.ts`)... */
  forgot?: number[];
  /** ...and he has run straight into one of them, which happens to him once. */
  metOne?: true;
  /** The spot outside the door he is making for (`waysOut`), or null once he is through it. */
  wayOut?: Vec3 | null;
  escaped: boolean;
  /** Being pulled out of the car (state `exiting`), rather than getting out. */
  pulled?: boolean;
  /** Cuffed and sitting in the back of the officer's patrol car. */
  loaded?: boolean;
  speakAt: number;
  exitAt: number;
  aided: boolean;
  runPhase: number;
  /** The step they are in the middle of, while they move (see `gait.ts`). */
  stride?: import('./gait').Stride;
  /** How far their arms are into a stagger right now; it comes and goes, so nothing snaps (`unsteady.ts`). */
  sway?: number;
  /** The leg they turned up already limping on (the call's `stage`). */
  sore?: import('./gait').Legs;
  flinch: number;
  deadLogged: boolean;
  bledOut: boolean;
  pose: number[];
  blend: number[];
  doorAngle: number;
  /** Active ragdoll body (null while animated). */
  ragdoll: Ragdoll | null;
  /** True while he is (or was last) a ragdoll; cleared if he fights his way back up after a tase. */
  ragdolled: boolean;
  /** 0-1: how close he is to getting back up while struggling after a tase. */
  rise: number;
  /** Back on his feet and going for the weapon he dropped (only someone who meant to fight). */
  grab?: boolean;
  /** How many taser cycles have hit him this call (each one makes fighting on less likely). */
  tasedCount: number;
  /** On the wire: nothing more is screamed before this moment (`taseScreams`). */
  screamAt?: number;
  /** Tased through the window: locked up in the seat while it lasts (see `tased.ts`). */
  zapped?: Tased;
  /** Knocked flat by a car: when he has had enough of lying there (see `carHit.ts`). */
  floored?: number;
  /** Shot while handcuffed: he goes down, and the cuffs stay on. */
  inCuffs?: true;
  /** Hit in the seat or on the way out of the car: when he tumbles out of the door, limp (see `outOfTheSeat`). */
  fallOut?: number;
  settledLogged: boolean;
  /** Last tick's animated body, so a ragdoll starts with the body's motion. */
  prevPose: number[];
  prevPos: Vec3;
  prevYaw: number;
  mood: Mood;
  /** "Get on your knees" keeps him kneeling instead of going prone. */
  stayKneel: boolean;
  /** "Turn around": he keeps his back to the officer while he stands or has his hands up. */
  facingAway: boolean;
  /** "Walk backwards toward my voice": he backs up toward the officer, back turned, until close. */
  walkBack: boolean;
  /** His story for this call, and what the officer knows of it (null: the call has none). */
  story: Story | null;
  /** Story questions asked so far. */
  askedQ: string[];
  /** Questions his last answer opened up, offered until `followQUntil`. */
  followQ: string[];
  followQUntil: number;
  /** His personality for this call (null: the call has none), and what it is doing right now. */
  personality: PersonalityState | null;
  /** A tell showing right now (hesitating, looking away...). */
  tell: { kind: TellKind; until: number } | null;
  /** An answer held back by a hesitation. */
  pending: { at: number; text: string } | null;
  handsBehind: boolean;
  /** Told to turn round while still in the car: he does it as soon as he is out and on his feet. */
  givesUp?: true;
  /** Cuffed standing up, and still on his feet. */
  onFeet?: boolean;
  /** Gun hidden in his waistband (twist), until found or drawn. */
  waistGun: boolean;
  /** Time he pulls the waistband gun (0 = not scheduled). */
  drawAt: number;
  /** Time a fake surrender turns into a reach (0 = not scheduled). */
  surrenderAt: number;
  stallOuts: number;
  /** Jump-out twist: how he picks his moment (0 = officer close, 1 = after the window, 2 = officer walking back). */
  jumpMode: 0 | 1 | 2;
  /** Jump-out twist: seconds after reaching the window before he bails (mode 1). */
  jumpDelay: number;
  /** When the officer first stood at his window (-1 = not yet). */
  atWindowAt: number;
  liedAboutCar: boolean;
  /** Slumped at the wheel (a slumped-driver call): why, until he wakes or is helped. */
  slump: 'overdose' | 'drunk' | 'startled' | null;
  /** Given Narcan: when he comes to (0 = not given). */
  reviveAt: number;
  /** In a fight with this civilian when the officer arrives (a bar fight), until it's broken up. */
  brawl: string | null;
  /** When the brawler first saw the officer (-1 = not yet). */
  brawlSeenAt: number;
  /** Seconds left of the punch being thrown. */
  punchT: number;
  /** How he reads at a glance: rolled at the start, flipped by how he is treated (see `driver/temper.ts`). */
  temper: TemperState;
  /** Plan 16 N1: traits and a short memory, rolled from their own stream (plain JSON). */
  brain?: Brain;
};

/** What a civilian is doing right now. */
export type CivState = 'idle' | 'film' | 'argue' | 'handsUp' | 'cower' | 'kneel' | 'walk' | 'gone' | 'down';
/** Why a civilian is walking. */
export type CivGoal = 'come' | 'leave' | 'back' | 'flee';

export type Civilian = {
  id: string;
  name: string;
  behavior: CivilianBehavior;
  state: CivState;
  /** Seconds in the current state. */
  t: number;
  pos: Vec3;
  yaw: number;
  hp: number;
  pose: number[];
  blend: number[];
  path: Vec3[];
  goal: CivGoal | null;
  /** When they got off the call; they walk on until nobody can see them (`onward.ts`). */
  left?: number;
  /** On the way out of sight: how close they have got to the next corner (m), and when. */
  leaving?: { best: number; at: number };
  /** How many times each order has been given to them. */
  told: Record<string, number>;
  /** Something frightening has happened (shots, a kicked door, a gun out). */
  scared: boolean;
  /** The call has told them to walk off (`send` in a trigger). */
  sent?: true;
  phoneOut: boolean;
  speakAt: number;
  runPhase: number;
  /** The step they are in the middle of, while they move (see `gait.ts`). */
  stride?: import('./gait').Stride;
  /** How far their arms are into a stagger right now; it comes and goes, so nothing snaps (`unsteady.ts`). */
  sway?: number;
  /** The leg they turned up already limping on (the call's `stage`). */
  sore?: import('./gait').Legs;
  /** Seconds left of reeling from a punch. */
  stagger: number;
  /** Plan 13: a horde fighter's brain (see `horde.ts`). */
  fighter?: Fighter;
  /** Plan 16 N1: traits and a short memory. */
  brain?: Brain;
  /** Plan 16 N5: reacting to a gunshot or a taser (see `crowd.ts`). */
  react?: Reaction;
  /** What the call's stage has them doing, holding and wearing (see `stage.ts`). */
  stage?: StageBody;
};

export type GroundGun = { visible: boolean; pos: Vec3; ry: number; item?: 'gun' | 'knife'; big?: BigGun };

export type Mission = {
  ended: boolean;
  endAt: number;
  firstForce: { t: number; kind: string; afterCmd: boolean } | null;
  cmdTotal: number;
  cmdReadyAt: number;
  dispatchIdx: number;
  /** Why the call ended ('' while running). */
  endReason: string;
  /** Objective status, same order as `incident.objectives`. */
  objectives: ObjectiveStatus[];
  /** Which `incident.triggers` have fired. */
  triggersFired: boolean[];
  /** Flags set by triggers (scenario-local state). */
  flags: string[];
  /** Flags a scene has set going that go up later (`in`), and when. */
  due?: { flag: string; at: number }[];
  /** Set once required objectives left open at the end have been failed. */
  finalized: boolean;
  /** Never-stuck help (see `nudge.ts`): when the call last moved, how far the help has gone, events read. */
  nudge?: { since: number; level: number; seen: number };
  /** What closes a call the script can't (see `closing.ts`). */
  closing?: Closing;
  /** The first shot of the call, called in and answered (see `shotsFired.ts`). */
  shots?: ShotsFired;
  /** Why the last Code 4 was refused, and when (the HUD shows it for a few seconds). */
  refused?: { t: number; why: string };
  /** Ride-along tutorial progress: the current step, when it came up (-1 until announced), and where the officer started. */
  tut?: { step: number; at: number; x: number; z: number; yaw: number };
};

export type ObjectiveStatus = 'active' | 'done' | 'failed';

/** A limp body on the ground: 45 particle floats, drawn with `ragdollSkeleton` (see `bodies.ts`). */
export type LimpBody = readonly number[];

export type Frame = {
  /** First officer shot this tick, before damage can force a drop or a fall. */
  atShot?: { si: number; driver: Frame['driver']; groundGun: Frame['groundGun'] };
  t: number;
  officer: {
    pos: Vec3;
    /** Officer velocity (m/s); drives the camera's walking bob so it's smooth at any render rate. */
    vel: Vec3;
    yaw: number;
    pitch: number;
    crouch: boolean;
    weapon: Weapon;
    aimBlend: number;
    recoil: number;
    fl: boolean;
    alive: boolean;
    hp: number;
    lean: number;
    /** In a car seat. */
    seated?: boolean;
    /** How much higher than in a cruiser they sit (m): the ambulance. */
    perch?: number;
    /** On the ground, able to be got back up (the officer's `down`). */
    lying?: boolean;
    /** On the ground: the limp body. */
    body?: LimpBody;
    /** The long gun carried (in hand when `weapon` is 4, slung otherwise). */
    lg?: LongGunId;
    /** Holding a fire extinguisher. */
    bottle?: true;
  };
  /** Drivable cars, same order as `world.cars` (missing when there are none). */
  cars?: {
    pos: Vec3;
    yaw: number;
    lights: boolean;
    siren: boolean;
    speed: number;
    police: boolean;
    color?: number;
    ambulance?: boolean;
    engine?: true;
    flats?: number;
    wear?: number;
    dents?: { x: number; z: number; deep: number }[];
    blink?: 1 | -1;
    mud?: true;
    /** Nose (1) or tail (-1) down the hole in the road, by how much (0 to 1). */
    pit?: number;
    /** Broken windows, one bit each. */
    glass?: number;
    /** The call's stopped car (drawn by its place, not as traffic), and how far up its window is. */
    stopped?: true;
    window?: number;
    /** Drawn as the railway's pickup. */
    hirail?: true;
    /** Drawn as the patrol SUV, and how far its rear door is open (radians). */
    suv?: true;
    rear?: number;
    /** The ambulance's four doors, and when it blew up. */
    leaves?: [number, number, number, number];
    wreck?: number;
    /** Patrol cars: when the trunk was last opened, and the strips left inside (for the model). */
    trunkAt?: number;
    strips?: number;
  }[];
  /** Broken windows of the cars parked about the place, by `parkedKey` (missing when there are none). */
  glass?: Record<string, number>;
  /** Spike strips on the road (missing when there are none). */
  strips?: { a: { x: number; z: number }; b: { x: number; z: number } }[];
  /** Fleet services' drones and the ammo crate (see `fleet.ts`; missing when there are none). */
  fleet?: ReturnType<typeof import('./fleet').fleetFrame>;
  /** Smashed fronts: where the car went in, which way it was facing, and how long ago (s). */
  crashes?: { x: number; z: number; yaw: number; age: number }[];
  /** The stretch of road that is dug up this shift (see `roadwork.ts`). */
  roadwork?: ReturnType<typeof import('./roadwork').worksFrame>;
  /** Hydrants and fruit stands that are down, and for how long (see `mess.ts`). */
  mess?: (import('./mess').Kerbside & { age: number; vx: number; vz: number })[];
  /** A runaway backed into a patrol car: where, how long ago, and which of `cars` it hit. */
  ram?: { x: number; z: number; age: number; car: number };
  /** Who is stumbling, by id: seconds since, how much of it is left (1 to 0), and `1` for a face full of spray. */
  reels?: Record<string, readonly [since: number, left: number, blind?: 1]>;
  /** The leg each of these is limping on since a car hit them (suspects and bystanders carry theirs in `stride`). */
  limps?: Record<string, 'L' | 'R'>;
  /** The arm each of these was shot in: it hangs (suspects have theirs in their pose). */
  arms?: Record<string, Legs>;
  /** Pedestrians (patrol map only). */
  walkers?: {
    pos: Vec3;
    yaw: number;
    phase: number;
    down?: boolean;
    pose?: string;
    /** Handcuffs on their wrists. */
    cuffs?: true;
    /** One of the men at the roadworks: which. */
    job?: number;
    ride?: number;
    /** Who they are, for somebody who belongs there (`residents.ts`), and how high they are sat. */
    who?: string;
    up?: number;
    body?: LimpBody;
  }[];
  driver: {
    pos: Vec3;
    yaw: number;
    pose: number[];
    gunOut: boolean;
    /** The gun that is out is a long one. */
    big?: BigGun;
    /** Missing in older recordings. */
    knifeOut?: boolean;
    phoneOut: boolean;
    /** Handcuffs on his wrists. */
    cuffs?: true;
    doorAngle: number;
    /** Sitting in a car: their own, or the back of the patrol car. */
    inCar?: true;
    /** Which way that car points, sitting in it or on the way out (missing in older recordings). */
    seatYaw?: number;
    /** Their stride, already swung into `pose` (missing while they stand, and in older recordings). */
    stride?: import('./gait').Stride;
    /** 45 particle floats while ragdolled, else null. */
    ragdoll: number[] | null;
    /** Limbs taken off, and where each lies. */
    lost?: LostLimb[];
    pantsDown?: true;
    /** Tased where they sit (on the ground the ragdoll shows it). */
    tased?: TasedFrame;
    /** The face they wear (plan C9; missing in older recordings). */
    face?: Face;
    personality?: string;
    expression?: import('./dialogue/expressions').ExpressionCue;
    listening?: { since: number; officer: number };
  } & StageFrame;
  groundGun: GroundGun;
  /** Door angles, same order as `level.doors`. */
  doors: number[];
  /** The doors with a wedge under them just now. */
  wedged?: number[];
  /** The doors that are off their hinges: which, how far along (0 to 1), and to which side. */
  lifted?: { i: number; k: number; side: number }[];
  /** The other officers on a co-op call, same order as `world.officers` minus the first. */
  others?: Frame['officer'][];
  /** Civilians, same order as `incident.civilians` (missing in older recordings). */
  civilians?: ({
    pos: Vec3;
    yaw: number;
    pose: number[];
    phone: boolean;
    gone: boolean;
    body?: LimpBody;
    stride?: import('./gait').Stride;
  } & StageFrame)[];
  /** Pieces of the call's scene that have changed, and things people put down or dropped (see `stage.ts`). */
  pieces?: World['pieces'];
  litter?: World['litter'];
  /** Extra suspects, same order as `world.extras` (missing when the call has none). */
  extras?: Frame['driver'][];
  /** Faces and gestures of the medics, firefighters, handler and passers-by, by name (see `others.ts`). */
  acting?: Record<string, import('./othersActing').OtherFrame>;
  /** The ambulance crew on scene and their gurney (missing until they arrive). */
  k9?: {
    /** `up`: thrown into the air, or lying on a car (m over the ground). */
    dog: { pos: Vec3; yaw: number; mode: K9Mode; item?: string; up?: number };
    handler: {
      pos: Vec3;
      yaw: number;
      down?: boolean;
      body?: LimpBody;
      item?: string;
      pose?: 'crawl' | 'getUp';
    };
  };
  /** Raccoons, `CRITTER_STRIDE` numbers each (see `critters.ts`): the ones up, and the dead lying still. */
  critters?: { up: number[]; dead: number[] };
  /** The drones and what is left of the building (see `swarm.ts`). */
  swarm?: SwarmFrame;
  /** The drone the officer is flying (see `fpv.ts`); gone once the goggles are off. */
  fpv?: FpvFrame;
  ems?: {
    medics: {
      pos: Vec3;
      yaw: number;
      pose: number[];
      /** Which of the two this is (0, the one who treats, when missing), and what they have in their hand. */
      i?: number;
      item?: string;
      /** Metres off the ground: up in the ambulance. */
      up?: number;
      down?: boolean;
      body?: LimpBody;
    }[];
    /** `up`: how far its wheels are off the ground. `deck`: how high the mattress is above them. */
    gurney: { pos: Vec3; yaw: number; up?: number; tilt?: number; deck: number; load?: boolean } | null;
    /** The open bag beside the patient, and the defibrillator. */
    kit?: { x: number; z: number; yaw: number; defib?: true };
    /** What has been put on the patient, and who that is: `bandage` is the part of them (see `HIT_PARTS`). */
    on?: { id: string; mask?: true; pads?: true; bandage?: number };
    /** The dead, under a sheet: ids. */
    covered?: string[];
  };
  /** What is on fire, or still smoking (missing when nothing has been). `own`: the scene draws its flames. */
  fires?: {
    x: number;
    y: number;
    z: number;
    size: number;
    heat: number;
    steam: number;
    /** Seconds since it was lit, and since it went out. */
    age: number;
    out?: number;
    own?: true;
  }[];
  /** Burning ground, embers, tyres, foam and the blanket (`fireWays.ts`). */
  fireWays?: import('./fireWays').WaysFrame;
  /** Fire running along the ground (`fireLines.ts`): x, z and how high it burns, over and over. */
  fireLines?: number[];
  /**
   * The fire department (see `fireCrew.ts`). `crew` while they are only on their way: how many bodies to
   * have ready. What somebody is doing is a name and how long they have been at it (`crewPose`).
   */
  fireCrew?: {
    crew: number;
    men: { i: number; x: number; z: number; yaw: number; act: CrewAct; for: number; ride?: number; y?: number; body?: LimpBody }[]; // prettier-ignore
    /** Water in the air: whose nozzle, how it leaves it, how long it flies and whether it ends on the ground. */
    jets: (Jet & { man: number; t: number; hit?: true; by?: number })[];
    /** Nozzles in an officer's hands, or in nobody's (`hoseHold.ts`). */
    held?: import('./hoseHold').HeldHose[];
  };
};

/** A drivable car (see `vehicle.ts`). Faces (sin yaw, cos yaw). */
export type Vehicle = {
  id: string;
  pos: Vec3;
  yaw: number;
  /** Metres a second along its heading (negative in reverse). */
  speed: number;
  /** Front wheel angle, radians (positive turns toward +x when facing +z). */
  steer: number;
  lights: boolean;
  siren: boolean;
  /** The car radio is on (plan S6): what it plays follows the shift clock, so everyone hears the same. */
  radio?: boolean;
  /** Officer index in each seat (driver, passenger), -1 when empty. */
  seats: number[];
  police: boolean;
  /** Paint colour (0xrrggbb); police cars are black and white. */
  color?: number;
  /** Set on ambient traffic: who drives it is the map's route, not a player. */
  ai?: TrafficAi;
  /** The driver's last pedals and wheel, -1 to 1. */
  input?: { throttle: number; steer: number; handbrake?: boolean };
  /** Sliding: how far the way it is going is turned from the way it points (radians; see `vehicle.ts`). */
  drift?: number;
  /** The ambulance (see `ems.ts`): drawn as one, and driven by its crew through `input`. */
  ambulance?: boolean;
  /** Its own crew are in it and driving: nobody else can get in. */
  crewed?: boolean;
  /** The crew is at its back doors: it stays where it is, whoever is at the wheel. */
  loading?: boolean;
  /** The fire engine (see `fireCrew.ts`). It is driven like the ambulance (`ambulance` is set too). */
  engine?: true;
  /** A patrol SUV with a back seat to put someone in, and how far its rear door is open (radians). The ambulance's back doors too. */
  suv?: true;
  rear?: number;
  /** The ambulance's doors, each on its own: back left, back right, cab left, cab right (radians; see `emsDoors.ts`). */
  leaves?: [number, number, number, number];
  /** It is going to blow up at `at`, once it has got away from here; and when it did (see `emsBoom.ts`). */
  fuse?: {
    at: number;
    from: { x: number; z: number };
    call: number;
    patient: string;
    say: number;
    end?: true;
  };
  wreck?: number;
  /** What dispatch has to say about it, a beat after the bang. */
  news?: string;
  /** Seconds a player has driven it into a wall without getting anywhere (see `unstick`). */
  stuck?: number;
  /** Nose (1) or tail (-1) first in the hole in the road: how far in, and how long its driver has pulled the other way (see `roadwork.ts`). */
  pit?: { end: 1 | -1; deep: number; pull: number; out?: number };
  /** Its broken windows, one bit each (see `PANES` in `carGlass.ts`). */
  glass?: number;
  /** Flat tyres, one bit each: front left, front right, rear left, rear right (see `spikes.ts`). */
  flats?: number;
  /** Seconds on flats for fleet repair or temporary civilian limp during a pursuit. */
  flatT?: number;
  /** Dents in the bodywork: where on it (its left, its front), and how deep (0 to 1). */
  dents?: { x: number; z: number; deep: number }[];
  /** Indicating: 1 left, -1 right. And its wheels are churning up a lawn (see `pursuitStyles.ts`). */
  blink?: 1 | -1;
  mud?: true;
  /** In traffic, sliding on a wet road (see `mess.ts`). */
  slide?: import('./mess').Slide;
  /** How beaten up a cruiser is from crashing, 0 to 1 (missing: not at all; see `fleet.ts`). */
  wear?: number;
  /** Spike strips still in the car (a patrol car starts with two; missing means untouched). */
  strips?: number;
  /** World time an officer last opened the trunk (the lid stays up for TRUNK_OPEN_S). */
  trunkAt?: number;
  /** Long guns still in a patrol car's trunk (missing means untouched: one of each). */
  guns?: LongGun[];
  /**
   * Set on the pursuit's cars (see `pursuit.ts`): metres along the chase path. They are moved along
   * it by the pursuit, not by the car physics, and nobody can get in.
   */
  rail?: number;
  /** The stopped car of a call (see `stopCar.ts`): the route it is leaving by, and its driver's window (0 open, 1 shut). */
  route?: string;
  window?: number;
  windowTo?: number;
  /** Somebody moving it for its driver: `officer`, or a bystander's id. */
  by?: string;
  /** The railway's pickup, on its rail wheels (see `passing.ts`). */
  hirail?: true;
  /** Half its width and length, when it isn't the usual size. */
  half?: { x: number; z: number };
};

/** A pursuit heading for a spike point on the patrol map (see `pursuit.ts`). */
export type Pursuit = {
  /** The spike point's id in the level. */
  point: string;
  seed: number;
  startedAt: number;
  /** When the runner reaches the spike point (the countdown's zero), and when it comes onto the map. */
  hitAt: number;
  enterAt: number;
  /** coming: heard on the radio only. chase: on the map. Then spiked or missed, then over. */
  phase: 'coming' | 'chase' | 'spiked' | 'missed' | 'over';
  /** "a stolen ice cream van", and its paint. */
  what: string;
  color: number;
  /** The units chasing, in line order ("Unit 14" first). */
  units: string[];
  /** How he drives (see `pursuitStyles.ts`). */
  style?: import('./pursuitStyles').Style;
  /** Radio lines said so far, the one-off cues already used (bits), and the street the runner is on. */
  said: number;
  cues: number;
  leg: number;
  /** After the strip: when the braking started and each car's own curve (runner first). */
  stop?: { at: number; cars: { s0: number; v0: number; a: number }[] };
  outcome?: 'spiked' | 'missed';
  /** Where the runner ended up. */
  endedAt?: Vec3;
  /** The spin-out: which crash target, when it left the road, and the curve from there to the wall. */
  crash?: {
    target: string;
    t0: number;
    dur: number;
    x0: number;
    z0: number;
    yaw0: number;
    x3: number;
    z3: number;
    yaw3: number;
    v0: number;
    wob: number;
  };
  /** It is in the wall. */
  crashed?: boolean;
  /** He backed into the car behind him: where and when, and which car. */
  ram?: { x: number; z: number; t: number; into: string };
  /** When it was all over. */
  overAt?: number;
};

/** A spike strip lying on the road, end to end. `by`: the officer who threw it; `t`: when. */
export type Strip = { a: { x: number; z: number }; b: { x: number; z: number }; by: number; t: number };

/** How an ambient car drives (see `traffic.ts`). */
export type TrafficAi = {
  route: string;
  /** Index of the route point it is heading for. */
  next: number;
  /** `flat`: stopped at the kerb on flat tyres (not a traffic stop). `yield`: pulled in to let a chase by. */
  mode: 'drive' | 'pullover' | 'stopped' | 'flat' | 'yield';
  /** Speeding: an on-view violation you can pull over. */
  violator: boolean;
  /** Seconds a police car with its lights on has been right behind it. */
  behindT: number;
  /** Where it means to stop at the curb once pulling over. */
  stopAt?: { x: number; z: number };
  /** Plan 16 N7: sideways shift of its lane, metres, right positive (siren yield, swerve round something). */
  off?: number;
  /** Seconds it has been stuck behind something. */
  blockedT?: number;
  /** Seconds before it may honk again. */
  honkCool?: number;
  /** Seconds of road rage left (stopped, leaning on the horn). */
  rageT?: number;
  /** Plan 16 N5: seconds left of driving off fast after a shot nearby. */
  scareT?: number;
};

/** Plan 16 N7: traffic's own dice and road-rage log, apart from `world.rng`. */
export type TrafficState = {
  /** State of the traffic stream (`createRng`), a plain number so snapshots carry it. */
  rng: number;
  /** World time of the last road-rage outburst (one per 5 minutes at most). */
  lastRage?: number;
  /** World time of the last honk anywhere (honks are spaced out map-wide). */
  lastHonk?: number;
};

/** A pedestrian on the patrol map: walks a sidewalk loop, nothing more. */
export type Walker = {
  pos: Vec3;
  yaw: number;
  walk: string;
  next: number;
  speed: number;
  phase: number;
  /** Hit by a round or a dart: lying where they fell, walking no more. */
  down?: boolean;
  /** Stopped at a wait point (a bus stop, a shop window): seconds left, and the look named there. */
  waitT?: number;
  pose?: string;
  /** On the medics' stretcher: how high (m). Below the ground once the ambulance has them. */
  ride?: number;
  /** Seconds before this walker will stop at a wait point again. */
  waitCool?: number;
  /** Plan 16 N1: traits and a short memory. */
  brain?: Brain;
  /** Plan 16 N5: reacting to a gunshot or a taser (see `crowd.ts`). */
  react?: Reaction;
  /** NPC life: needs, errands, chats and wariness of the player (see `brain/life.ts`). */
  life?: LifeState;
  /** One of the men at the roadworks: which (see `WORKERS` in `roadwork.ts`). He has no walk to go on. */
  job?: number;
  /** Somebody who belongs at one spot and never walks (the judge, a man in a cell): see `residents.ts`. */
  post?: import('./residents').Post;
  /** Sitting up on something: this far off the ground (m). */
  up?: number;
  /** Free roam: stopped by an officer, or in cuffs (see `streetStop.ts`). */
  stop?: import('./streetStop').Stop;
};

export type World = {
  /** Limp bodies of everyone who is not a suspect, by the id a round finds them by (see `bodies.ts`). */
  bodies?: Record<string, Fallen>;
  /** Knocked off balance and stumbling, by the same ids (see `carHit.ts`). */
  reels?: Record<string, Reel>;
  /** Everybody else in the bar fight (`driver/pile.ts`). */
  pile?: Pile;
  /** Who has been dragged out of it, and by which officer (`driver/pull.ts`). */
  pull?: import('./driver/pull').Pull;
  /** People sneaking out past a big crew, and which of its strangers have come (`crew.ts`). */
  crew?: import('./crew').Crew;
  strangers?: number[];
  /** People taking each other down (`tumble.ts`): how many so far, and till when. */
  domino?: { n: number; until: number };
  /** Which leg a car or a round hurt, and until when they limp on it, by the same ids (see `carHit.ts`). */
  limps?: Record<string, { leg: 'L' | 'R'; until: number }>;
  /** Which arm a round went into, by the same ids: it hangs from then on (see `bleed.ts`). */
  arms?: Record<string, Legs>;
  /** Who else is bleeding, by the same ids: how fast, and the drops they have left (see `bleed.ts`). */
  bleeds?: Record<string, import('./bleed').Bleeding>;
  /** When each of them last thumped against a car (see `limpCars.ts`). */
  thumps?: Record<string, number>;
  /** How many people have gone down by taser: which fall is dealt next (`ragdoll/tase.ts`). */
  tases?: number;
  /** Where they were and how fast they were going, so a runner who is hit carries on (see `bodies.ts`). */
  going?: Record<string, Going>;
  /** Whoever is getting up off the ground, since when and where (`rising.ts`). */
  rising?: Record<string, import('./rising').Rising>;
  /** Where everybody was last seen and which way round (`shown.ts`). */
  shown?: Record<string, import('./shown').Shown>;
  /** Faces and gestures of everyone who is neither a suspect nor a bystander, by name (see `others.ts`). */
  acting?: Record<string, import('./others').OtherBody>;
  /** Who jumped at which noise lately, and where they are looking for it (`jolts.ts`). */
  jolts?: import('./jolts').Jolts;
  /** Pieces of the call's scene that acts have changed, by id. Replaced, never edited: frames share it. */
  pieces?: Readonly<Record<string, PieceState>>;
  /** Things people put down or dropped. Replaced, never edited. */
  litter?: readonly Litter[];
  /** Where everybody on their feet stood last tick, and since when which two are in each other (personalSpace.ts). */
  stood?: Record<string, { x: number; z: number }>;
  tight?: Record<string, number>;
  /** The shift is answering (or being offered) a call: ambient cars ignore lights and don't pull over. */
  noPullover?: boolean;
  /** Plan 16 N7: honks and road rage dice (see `traffic.ts`). */
  traffic?: TrafficState;
  /** Plan 16 N5: the crowd's own dice and how many events it has heard (see `crowd.ts`). */
  crowd?: CrowdState;
  /** Plan 13: the horde arena's waves and counts, on a horde run only. */
  horde?: HordeState;
  /** Acting out a scene: who said yes to being filmed, and the time left. */
  act?: ActState;
  t: number;
  tick: number;
  /** The time of day this world is set at (from its shift); undefined means night. */
  time?: TimeOfDay;
  /** Town secrets: seconds held at a `stand`/`light` one, and presses on a multi-press one, by id. */
  secretT?: Record<string, number>;
  /** A long gun has been seen by the suspect, and dispatch has had its say about one (plan L6, once per call). */
  longGunSeen?: boolean;
  longGunRadioed?: boolean;
  seed: number;
  rng: Rng;
  /** Cosmetic randomness (ragdoll drama, twitches) kept apart so it can never change outcomes. */
  rngFx: Rng;
  level: Level;
  /** The incident site the call runs at (null when the level has no sites). */
  site: Site | null;
  incident: Incident;
  opts: WorldOpts;
  /** Drivable cars (the patrol car on a shift); empty on a story call. */
  cars: Vehicle[];
  /** Pedestrians on the patrol map (empty on a call). */
  walkers: Walker[];
  /** Free roam: how many people have been stopped, how many dropped off, and who has something to say about it. */
  stopsMade?: number;
  booked?: number;
  stopSays?: { wi: number; cue: 'stare' | 'bump'; t: number }[];
  /** Plan 16 N1: how many of `events` the people's memories have already heard. */
  brainAt?: number;
  /** Spike strips lying on the road (missing until one is laid). */
  strips?: Strip[];
  /** Fleet services' drone and the crate it leaves, once asked for (see `fleet.ts`). */
  fleet?: import('./fleet').Fleet;
  /** The pursuit this patrol has been asked to help stop, once there is one. */
  pursuit?: Pursuit;
  /** Broken windows of the cars parked about the place (see `carGlass.ts`). */
  glass?: Record<string, number>;
  /** Fronts a car has gone into this shift (they stay smashed until the shift ends). */
  crashes?: { target: string; at: { x: number; z: number }; yaw: number; t: number }[];
  /** The stretch of road that is dug up this shift (see `roadwork.ts`). */
  roadwork?: import('./roadwork').Roadwork;
  /** Unit 14 has got a downed player up this call (he does it once). */
  backupRevived?: boolean;
  /** Things the player tried around the chase and the strips, each noted once (see `pursuitTries.ts`). */
  tries?: ('roadblock' | 'inRoad' | 'ownStrip' | 'leftStrip')[];
  equipment: Equipment;
  /** Driver intent as rolled at creation. */
  intent0: Intent;
  /** How a slumped driver was found at the start (null for other calls). */
  slump0: Driver['slump'];
  /**
   * The officer the sim is acting for right now. Between ticks it is always `officers[0]` (the
   * host, or the only player); `stepAll` points it at each player in turn, and at the officer
   * nearest the suspect while the suspect and bystanders think.
   */
  officer: Officer;
  /** Every officer on the call, host first. A solo run has one. */
  officers: Officer[];
  /**
   * The call's main suspect. While `asSuspect` runs an extra suspect's turn, this points at that
   * extra instead (and `extras` holds the main one in its place), so the suspect code needs no index.
   */
  driver: Driver;
  /** More suspects on the call (`incident.roles.extras`), in content order. Empty on most calls. */
  extras: Driver[];
  /** Whose turn it is: 0 = the main suspect, n = `extras[n - 1]`. Always 0 between ticks. */
  si: number;
  /** The officer whose turn is being run when events made now are tagged with them (0: none, or the host). */
  oiTag: number;
  /** Who is speaking and what is waiting to be said (see dialogue/floor.ts). */
  floor: Floor;
  groundGun: GroundGun;
  events: SimEvent[];
  mission: Mission;
  frames: Frame[];
  /** Twists secretly rolled for this run. */
  twists: TwistId[];
  /** Twists that have already fired. */
  twistsFired: TwistId[];
  /** Plan 13 step 6: this call's wildcard, if one rolled (see `driver/wildcards.ts`). */
  wildcard?: Wildcard;
  /** Where the call's scene script has got to, on a call that has one (see `scene.ts`). */
  scene?: SceneState;
  /** The powder, on a call that has some (see `trip.ts`). */
  trip?: import('./trip').TripState;
  /** Plan 13 step 8: how hot the call has run (bad shooting in front of people). */
  heat?: HeatState;
  /** Plan 13 step 9: a grab for the officer's gun in progress, and whether one already happened. */
  grab?: GrabState;
  grabDone?: boolean;
  /** Seconds each officer has stood too close to a fighty suspect (grab.ts). Kept on the world so a join or resync restores it. */
  grabClose?: number[];
  proc: Procedure;
  doors: DoorState[];
  civilians: Civilian[];
  /** Room clearing progress, same order as the level's clearable rooms. */
  rooms: RoomState[];
  /** Backup called on the radio (see `backup.ts`), once it has been. */
  backup?: BackupCall;
  /** The ambulance called on the radio (see `ems.ts`), once it has been. */
  ems?: EmsCall;
  /** Things alight or smoking, what has been shot at, and the fire department once it is called. */
  fires?: Fire[];
  fireLines?: import('./fireLines').FireLine[];
  fireWays?: import('./fireWays').FireWays;
  fireWatch?: FireWatch;
  fireCrew?: FireCrew;
  smoke?: import('./smoke').Smoke;
  /** The call's raccoons (see `critters.ts`); missing on a call without any. */
  critters?: Critters;
  /** The drones after a building (see `swarm.ts`); missing on a call without any. */
  swarm?: Swarm;
  /** The drone call's flight and the two running from it (see `fpv.ts`). */
  fpv?: Fpv;
  /** The K9 unit on a traffic stop (see `k9.ts`): undefined until decided, null when there is none. */
  k9?: K9Unit | null;
  /** An officer radioed for him, and what dispatch said; and what a runner threw (see `k9Find.ts`). */
  k9Asked?: 'coming' | 'asleep';
  /** Small jokes already told this shift, when the mayor's office rings, and that you drove here yourself (townJokes.ts). */
  told?: string[];
  /** Hydrants and fruit stands that were hit, and what came of it (see `mess.ts`). */
  mess?: import('./mess').Mess;
  mayorCallsAt?: number;
  drove?: true;
  tossed?: Tossed;
};

/** `peek`: cracked open a hand's width. `locked` until kicked. `fast`: swinging from a kick. */
export type DoorState = {
  open: boolean;
  angle: number;
  peek: boolean;
  locked: boolean;
  fast: boolean;
  /** -1 when an officer opened it and it swings the other way from the level's `openAngle` (away from them). */
  dir?: -1;
  /** It swings shut by itself unless somebody holds it or it is wedged (`stickyDoors.ts`). */
  sticky?: true;
  /** When the wedge under it slips out, when it was let go of, and whether it has slammed on him before. */
  wedgeUntil?: number;
  letGo?: number;
  slammed?: boolean;
  /** Lifted clean off its hinges (`liftDoor`): how far along that is (0 to 1), and which side of the wall it goes. */
  off?: number;
  offSide?: 1 | -1;
};
