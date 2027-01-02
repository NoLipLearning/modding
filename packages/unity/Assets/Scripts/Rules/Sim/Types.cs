// From packages/sim/src/types.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>One long gun and the rounds left in it and spare.</summary>
    public sealed partial class LongGun
    {
        public string id;
        public double mag;
        public double spare;
        /// <summary>While loading shell by shell: when the next shell is in (0 or missing = not loading).</summary>
        public double? loadAt;
    }

    public sealed partial class PlayerInput
    {
        public XZ move;
        public double yaw;
        public double pitch;
        public bool sprint;
        public bool crouchToggle;
        public bool aim;
        public bool fire;
        public double? weapon;
        public bool reload;
        public bool flashlightToggle;
        public string command;
        /// <summary>A question from the call's story (docs/dialogue.md), "accuse", or "callout:&lt;fact&gt;".</summary>
        public string ask;
        /// <summary>Solo microphone question already spoken by the player. No recording or words in this input.</summary>
        public bool? spokenAsk;
        /// <summary>The talk key was held a moment longer: the line is said firmly.</summary>
        public bool? firm;
        public bool interact;
        public bool aid;
        public bool clear;
        /// <summary>Hold to lean: -1 left, 1 right.</summary>
        public double? lean;
        /// <summary>Crack a closed door open a little (or close a cracked one).</summary>
        public bool? peek;
        /// <summary>Kick the door in front of you open (breaks locks, startles whoever is inside).</summary>
        public bool? kick;
        /// <summary>Answer the radio: take the call dispatch is offering (patrol shift).</summary>
        public bool? answer;
        /// <summary>In a patrol car: switch the siren (a held light key).</summary>
        public bool? siren;
        /// <summary>In a patrol car, either seat: switch the car radio on or off (plan S6).</summary>
        public bool? carRadio;
        /// <summary>The notebook is open (only the ride-along tutorial reads it; it is not sent over the wire).</summary>
        public bool? notes;
        /// <summary>Held: skip the ride-along's current step (it does the step for you). Solo ride-along only.</summary>
        public bool? skipStep;
        /// <summary>At a patrol car's trunk: take this long gun (yours goes back first), or put yours back.</summary>
        public string trunkGun;
        /// <summary>Held: bandage your own wound (see `officerWounds.ts`).</summary>
        public bool? bandage;
        /// <summary>Plan 13: shove whoever is right in front of you (a held key; acts on the press).</summary>
        public bool? shove;
        /// <summary>Plan 13 step 4: jump (held; acts on the press). Climbs a low ledge right in front.</summary>
        public bool? jump;
    }

    /// <summary>Plan 13: the officer's fists (see `fists.ts`). Missing until he first punches or shoves.</summary>
    public sealed partial class OfficerFists
    {
        /// <summary>When the current punch's wind-up started; -1 = not punching.</summary>
        public double windAt;
        public string hand;
        /// <summary>No new punch before this time (recovery, longer after a miss).</summary>
        public double nextAt;
        public double nextShoveAt;
        public bool lastFire;
        public bool lastShove;
        /// <summary>Seconds of reeling left after a fist landed on him (aim wobbles).</summary>
        public double reel;
    }

    /// <summary>Plan 13: a suspect's fists: a rush and a big hook (see `fists.ts`).</summary>
    public sealed partial class DriverFists
    {
        /// <summary>When his wind-up started (the tell); -1 = not swinging.</summary>
        public double windAt;
        public string hand;
        /// <summary>Where the officer stood when the wind-up started (stepping away dodges it).</summary>
        public XZ from;
        /// <summary>Time until he may swing again.</summary>
        public double cd;
        /// <summary>Seconds of the follow-through pose left (a miss spins him half round).</summary>
        public double follow;
        /// <summary>How long this swing's wind-up lasts (from who he is, fixed when it starts).</summary>
        public double? windLen;
        public bool missed;
        /// <summary>Fist hits that landed on an officer this call.</summary>
        public double landed;
        /// <summary>Seconds he is off balance after a shove or a punch (takedowns work better).</summary>
        public double stagger;
    }

    /// <summary>A limb that came off: which, and where it lies on the ground (`ry` is how it is turned).</summary>
    public sealed partial class LostLimb
    {
        public string limb;
        public XZ at;
        public double ry;
    }

    public sealed partial class WorldOpts
    {
        public double seed;
        /// <summary>The shift's time of day (walks, wait points and night-only lines follow it). Default night.</summary>
        public string time;
        public string driverMode;
        public RagdollStyle ragdoll;
        public object twists;
        /// <summary>True: force a K9 unit onto a traffic stop, arriving at once (tests and previews). False: no K9 on this call.</summary>
        public bool? k9;
        /// <summary>False: the K9 can't be radioed for (asked already this shift, or a first shift).</summary>
        public bool? k9Ask;
        /// <summary>Weapon numbers; defaults to content/equipment/default.json.</summary>
        public Equipment equipment;
        /// <summary>Which level site hosts the call; defaults to the first that fits the incident's kind.</summary>
        public string site;
        /// <summary>A site made on the spot (a car pulled over anywhere on the map), used instead of `site`.</summary>
        public Site siteDef;
        /// <summary>
        /// A quiet patrol world between calls on a shift: just the officers and the map. No suspect,
        /// bystanders, dispatch, objectives or recording; the incident is only a placeholder.
        /// </summary>
        public bool? patrol;
        /// <summary>Free roam (with `patrol`): anybody on the street can be stopped and cuffed.</summary>
        public bool? freeRoam;
        /// <summary>Two friends act out a call of their own on the empty map (with `patrol`; see `actScene.ts`).</summary>
        public ActPick act;
        /// <summary>Plan 13: the hidden horde arena, "Mandatory Overtime" (see `horde.ts`).</summary>
        public bool? horde;
        /// <summary>Horde only: the big-jump dev switch.</summary>
        public bool? bigJump;
        /// <summary>A call on a Patrol Shift: it keeps the shift's sky instead of the incident's own `env`.</summary>
        public bool? inShift;
        /// <summary>In a shift: the camera's clock when this call began, in seconds of the day (`ShiftRules.DayClock`).</summary>
        public double? startClock;
        /// <summary>Dispatch gave the call's details on the drive over: the scene does not start with them again.</summary>
        public bool? briefed;
        /// <summary>Shift modifiers in force (see `modifiers.ts`); a call inside a shift carries the shift's.</summary>
        public List<string> mods;
        /// <summary>Story vars pinned for this run (an on-view stop is always for speeding), over the rolled ones.</summary>
        public Table<string> storyVars;
        /// <summary>What the officers did at an earlier call of the shift: somebody here has heard (dialogue/heardOf.ts).</summary>
        public HeardOf heardOf;
        /// <summary>Pins the main suspect's temperament (calm, nervous, drunk, hostile) instead of rolling one.</summary>
        public string temper;
        /// <summary>Pins the driver's personality (content/dialogue/personalities.json) instead of rolling one.</summary>
        public string personality;
        /// <summary>Pins a traffic stop's driver record (the story cast: clean, expired, suspended, dui, warrant, stolen).</summary>
        public string record;
        /// <summary>The ride-along's patrol world: its tutorial steps run between calls too (see rideAlong.ts).</summary>
        public bool? rideAlong;
        /// <summary>A round in the leg takes a suspect down, and he crawls off (driver/legShot.ts). Not in today's calls.</summary>
        public bool? legShots;
        /// <summary>Somebody having the cuffs put on is turned round, back to the officer (driver/turned.ts). Not in today's calls.</summary>
        public bool? handsOn;
        /// <summary>How often an ambulance blows up as it drives off with somebody, 0 to 1 (tests, previews, the developer menu).</summary>
        public double? boom;
    }

    /// <summary>The suspect's hidden state (0-100). Never shown directly; the hint bar shows visible cues.</summary>
    public sealed partial class Mood
    {
        public double fear;
        public double anger;
        public double panic;
        public double deception;
    }

    /// <summary>What the officer did that the review grades as procedure.</summary>
    public sealed partial class Procedure
    {
        public bool explained;
        public bool askedWeapons;
        public double searchedAt;
        public double deescalated;
        public double aggression;
        public bool emsCalled;
        public bool backupCalled;
        public double lastAggroAt;
        public double aimAggroT;
        public string lastOrder;
        public double lastOrderAt;
        public double orderStreak;
        /// <summary>Each order's last saying: when, which take (1 calmest), and how many times in a row.</summary>
        public Table<ProcedureSaidEntry> said;
        /// <summary>Questions already asked (the quick list stops offering them).</summary>
        public List<string> asked;
        /// <summary>Lines worth saying next because of what the person just said, offered until `followUntil`.</summary>
        public List<string> followUps;
        public double followUntil;
        /// <summary>Traffic stop: a license check under way (laptop or radio) and when its answer comes.</summary>
        public ProcedureLicenseRun licenseRun;
        /// <summary>Traffic stop: the field sobriety tests under way (steps still to say) and their verdict.</summary>
        public ProcedureSobrietyRun sobrietyRun;
        public bool sobrietyDone;
    }

    public sealed partial class ProcedureSaidEntry
    {
        public double at;
        public double take;
        public double n;
    }

    public sealed partial class ProcedureLicenseRun
    {
        public double at;
        public string how;
    }

    public sealed partial class ProcedureSobrietyRun
    {
        public List<IncidentDispatch> steps;
        public bool pass;
    }

    public sealed partial class Officer
    {
        /// <summary>Something all over the bodycam (muck.ts).</summary>
        public MuckRulesMuck muck;
        /// <summary>Plan 13: fists and shove.</summary>
        public OfficerFists fist;
        /// <summary>Plan 13 step 4: hop and climb (feet height is `pos.y`).</summary>
        public OfficerJump jump;
        /// <summary>Plan 13 step 11: the horde prop in hand (co-op: each officer their own).</summary>
        public OfficerCarry carry;
        /// <summary>Plan 13 step 9: lost the pistol in a grab (can't draw it again this call).</summary>
        public bool? disarmed;
        /// <summary>Shown to the other players and in the co-op review ("Unit 2"). Missing for a solo officer.</summary>
        public string name;
        public Vec3 pos;
        public Vec3 vel;
        public double yaw;
        public double pitch;
        public bool crouch;
        public double hp;
        public bool alive;
        public double weapon;
        public double ammo;
        public double mags;
        public double taser;
        /// <summary>Spare taser cartridges on the belt.</summary>
        public double taserSpares;
        /// <summary>Pepper spray bursts left.</summary>
        public double pepper;
        public double aimBlend;
        public double recoil;
        public double nextShot;
        public double reloadUntil;
        public double reloadDoneAt;
        public double taserDoneAt;
        public bool fl;
        public double cuffProg;
        /// <summary>The suspect (index) the probes of the spent cartridge are still in, so the trigger can send another cycle; -1 for none.</summary>
        public double taserLink;
        public double deathT;
        public bool lastFire;
        public bool lastInteract;
        /// <summary>No second kick before this time.</summary>
        public double kickReadyAt;
        /// <summary>Cuffing started from the command wheel continues without holding X.</summary>
        public bool autoCuff;
        /// <summary>Current lean, -1 (left) to 1 (right); walls limit it.</summary>
        public double lean;
        /// <summary>In a car seat (the camera sits lower; walking and shooting are off).</summary>
        public bool? seated;
        /// <summary>How much higher than in a cruiser this seat is (m): the ambulance's cab.</summary>
        public double? perch;
        /// <summary>Set on the AI backup officer: what he's doing. No player drives him.</summary>
        public BackupBrain ai;
        /// <summary>Plan 16 N1: the backup officer's traits and a short memory (players have none).</summary>
        public Brain brain;
        /// <summary>Carrying a spike strip (see `spikes.ts`).</summary>
        public bool? strip;
        /// <summary>Has a fire hose in both hands (see `hoseHold.ts`).</summary>
        public HoseHold hose;
        /// <summary>Has the fire extinguisher out of a cruiser's trunk (see `extinguisher.ts`).</summary>
        public ExtinguisherRulesExtinguisher ext;
        /// <summary>On the ground and able to be got back up (see `officerDown.ts`): since when, until when, how far a partner has got, and the tick they last held on.</summary>
        public OfficerDown2 down;
        /// <summary>Times got back up this call.</summary>
        public double? revived;
        /// <summary>Their player has dropped out of a co-op game: they stand idle and cannot be hurt until the player is back.</summary>
        public bool? away;
        /// <summary>A long gun from the trunk: in hand while `weapon` is 4, slung on the back otherwise.</summary>
        public LongGun longGun;
        /// <summary>A two-handed job refused while a long gun was in hand, and why (the HUD says so briefly).</summary>
        public OfficerRefused refused;
        /// <summary>Hits taken this call, where, and the bleed (see `officerWounds.ts`). Never carried to the next call.</summary>
        public OfficerWound wound;
    }

    public sealed partial class OfficerCarry
    {
        public string id;
        public double hits;
    }

    public sealed partial class OfficerDown2
    {
        public double at;
        public double until;
        public double prog;
        public double heldAt;
        public bool? tased;
        public bool? winded;
    }

    public sealed partial class OfficerRefused
    {
        public double t;
        public string why;
    }

    public sealed partial class Driver
    {
        /// <summary>What the call's stage has them doing, holding and wearing (see `stage.ts`).</summary>
        public IStageBody stage;
        public IExpressionCue reaction;
        /// <summary>Plan 13: his fists, once he squares up to the officer.</summary>
        /// <summary>Plan 13 step 7: how he fights from cover on a shootout call.</summary>
        public Shooter shooter;
        /// <summary>Plan 13 wildcard: his next reach comes up with a gun.</summary>
        public bool? reachGun;
        /// <summary>Plan 13 step 12 wildcard: running for a weapon on the ground, here.</summary>
        public Vec3 dashTo;
        /// <summary>Where he is running to on a call that names no place for it (see `driver/runOff.ts`).</summary>
        public Vec3 runTo;
        /// <summary>Hiding from the officers, where they ran, and how long nobody has seen them (k9Track.ts).</summary>
        public Hide hide;
        public List<Vec3> trail;
        public double? unseen;
        public DriverFists fist;
        /// <summary>Dec 19: how he builds up to a fight and struggles under force (see `driver/fight.ts`); plain data.</summary>
        public Fight fight;
        /// <summary>An extra suspect only: their caption and review name, flee point and whether they carry a weapon.</summary>
        public DriverExtra extra;
        /// <summary>A danger tell running (plan 16 N3): the act waits for it to end. See `tells.ts`.</summary>
        public TellsWindup windup;
        /// <summary>The once-per-state wind-up (a charge) that has already run since his last change of state.</summary>
        public string windupDone;
        /// <summary>When this suspect first showed they meant harm (a reach or a weapon coming out); see `TELL_S`.</summary>
        public double? toldAt;
        /// <summary>When this suspect first fired. Their first shot never hits an officer who is not looking their way.</summary>
        public double? firedAt;
        public string state;
        public double t;
        public Vec3 pos;
        public double yaw;
        public double hp;
        public string intent;
        public double compliance;
        public double lastCmd;
        public Table<double?> cmdCount;
        public double beatAt;
        public bool beatDone;
        /// <summary>Seconds the reach beat has been pushed back while the officer talks the subject down (cap 20).</summary>
        public double beatExt;
        /// <summary>Compliance at the previous beat check, to tell whether it is rising.</summary>
        public double lastBeatCompliance;
        public bool gunOut;
        /// <summary>The gun that is out is a long one (missing: a pistol).</summary>
        public string big;
        /// <summary>The rest of a burst already on its way: rounds left, and when the next one goes.</summary>
        public DriverBurst burst;
        /// <summary>Holding a knife (a call whose `reachItem` is a knife).</summary>
        public bool knifeOut;
        public bool phoneOut;
        public double fireCd;
        /// <summary>Route around walls while chasing or fleeing, and when to plan it again.</summary>
        public List<Vec3> path;
        public double pathAt;
        public double firstShot;
        public bool wounded;
        public double legHits;
        /// <summary>The K9 had them down (k9Chase.ts): in his underwear for the rest of the call.</summary>
        public bool? pantsDown;
        /// <summary>Damage taken per hit area (the 11 `HIT_PARTS`), and how fast the wounds bleed (0 = not at all).</summary>
        public List<double> wounds;
        /// <summary>Limbs a shotgun took off (`limbs.ts`), and where each one lies.</summary>
        public List<LostLimb> lost;
        public double bleed;
        /// <summary>Where the last drop of the blood trail fell, and how many have fallen.</summary>
        public XZ dripAt;
        public double drips;
        /// <summary>The aid clock: 0 when they went down, 1 when the bleeding kills them.</summary>
        public double bleedClock;
        /// <summary>Reeling from a hit to the head until this time.</summary>
        public double staggerUntil;
        public bool fledOnce;
        /// <summary>Taken off his feet by a round in the leg (driver/legShot.ts).</summary>
        public LegDrop legDrop;
        /// <summary>Where a short bolt (`boltFor`) started.</summary>
        public XZ boltFrom;
        /// <summary>Running: the officers he couldn't see, or who were far off, when he set off (`headedOff.ts`)...</summary>
        public List<double> forgot;
        /// <summary>...and he has run straight into one of them, which happens to him once.</summary>
        public bool? metOne;
        /// <summary>The spot outside the door he is making for (`waysOut`), or null once he is through it.</summary>
        public Vec3 wayOut;
        public bool? wayOutKnown;
        public bool escaped;
        /// <summary>Being pulled out of the car (state `exiting`), rather than getting out.</summary>
        public bool? pulled;
        /// <summary>Cuffed and sitting in the back of the officer's patrol car.</summary>
        public bool? loaded;
        public double speakAt;
        public double exitAt;
        public bool aided;
        public double runPhase;
        /// <summary>The step they are in the middle of, while they move (see `gait.ts`).</summary>
        public Stride stride;
        /// <summary>How far their arms are into a stagger right now; it comes and goes, so nothing snaps (`unsteady.ts`).</summary>
        public double? sway;
        /// <summary>The leg they turned up already limping on (the call's `stage`).</summary>
        public string sore;
        public double flinch;
        public bool deadLogged;
        public bool bledOut;
        public List<double> pose;
        public List<double> blend;
        public double doorAngle;
        /// <summary>Active ragdoll body (null while animated).</summary>
        public Ragdoll ragdoll;
        /// <summary>True while he is (or was last) a ragdoll; cleared if he fights his way back up after a tase.</summary>
        public bool ragdolled;
        /// <summary>0-1: how close he is to getting back up while struggling after a tase.</summary>
        public double rise;
        /// <summary>Back on his feet and going for the weapon he dropped (only someone who meant to fight).</summary>
        public bool? grab;
        /// <summary>How many taser cycles have hit him this call (each one makes fighting on less likely).</summary>
        public double tasedCount;
        /// <summary>On the wire: nothing more is screamed before this moment (`taseScreams`).</summary>
        public double? screamAt;
        /// <summary>Tased through the window: locked up in the seat while it lasts (see `tased.ts`).</summary>
        public Tased zapped;
        /// <summary>Knocked flat by a car: when he has had enough of lying there (see `carHit.ts`).</summary>
        public double? floored;
        /// <summary>Shot while handcuffed: he goes down, and the cuffs stay on.</summary>
        public bool? inCuffs;
        /// <summary>Hit in the seat or on the way out of the car: when he tumbles out of the door, limp (see `outOfTheSeat`).</summary>
        public double? fallOut;
        public bool settledLogged;
        /// <summary>Last tick's animated body, so a ragdoll starts with the body's motion.</summary>
        public List<double> prevPose;
        public Vec3 prevPos;
        public double prevYaw;
        public Mood mood;
        /// <summary>"Get on your knees" keeps him kneeling instead of going prone.</summary>
        public bool stayKneel;
        /// <summary>"Turn around": he keeps his back to the officer while he stands or has his hands up.</summary>
        public bool facingAway;
        /// <summary>"Walk backwards toward my voice": he backs up toward the officer, back turned, until close.</summary>
        public bool walkBack;
        /// <summary>His story for this call, and what the officer knows of it (null: the call has none).</summary>
        public Story story;
        /// <summary>Story questions asked so far.</summary>
        public List<string> askedQ;
        /// <summary>Questions his last answer opened up, offered until `followQUntil`.</summary>
        public List<string> followQ;
        public double followQUntil;
        /// <summary>His personality for this call (null: the call has none), and what it is doing right now.</summary>
        public PersonalityState personality;
        /// <summary>A tell showing right now (hesitating, looking away...).</summary>
        public PersonalityStateSeatTell tell;
        /// <summary>An answer held back by a hesitation.</summary>
        public IncidentDispatch pending;
        public bool handsBehind;
        /// <summary>Told to turn round while still in the car: he does it as soon as he is out and on his feet.</summary>
        public bool? givesUp;
        /// <summary>Cuffed standing up, and still on his feet.</summary>
        public bool? onFeet;
        /// <summary>Gun hidden in his waistband (twist), until found or drawn.</summary>
        public bool waistGun;
        /// <summary>Time he pulls the waistband gun (0 = not scheduled).</summary>
        public double drawAt;
        /// <summary>Time a fake surrender turns into a reach (0 = not scheduled).</summary>
        public double surrenderAt;
        public double stallOuts;
        /// <summary>Jump-out twist: how he picks his moment (0 = officer close, 1 = after the window, 2 = officer walking back).</summary>
        public double jumpMode;
        /// <summary>Jump-out twist: seconds after reaching the window before he bails (mode 1).</summary>
        public double jumpDelay;
        /// <summary>When the officer first stood at his window (-1 = not yet).</summary>
        public double atWindowAt;
        public bool liedAboutCar;
        /// <summary>Slumped at the wheel (a slumped-driver call): why, until he wakes or is helped.</summary>
        public string slump;
        /// <summary>Given Narcan: when he comes to (0 = not given).</summary>
        public double reviveAt;
        /// <summary>In a fight with this civilian when the officer arrives (a bar fight), until it's broken up.</summary>
        public string brawl;
        /// <summary>When the brawler first saw the officer (-1 = not yet).</summary>
        public double brawlSeenAt;
        /// <summary>Seconds left of the punch being thrown.</summary>
        public double punchT;
        /// <summary>How he reads at a glance: rolled at the start, flipped by how he is treated (see `driver/temper.ts`).</summary>
        public TemperState temper;
        /// <summary>Plan 16 N1: traits and a short memory, rolled from their own stream (plain JSON).</summary>
        public Brain brain;
    }

    public sealed partial class DriverExtra
    {
        public string label;
        public bool unarmed;
        public string fleeTo;
        public string style;
        public string gun;
    }

    public sealed partial class DriverBurst
    {
        public double left;
        public double at;
    }

    public sealed partial class Civilian
    {
        public string id;
        public string name;
        public string behavior;
        public string state;
        /// <summary>Seconds in the current state.</summary>
        public double t;
        public Vec3 pos;
        public double yaw;
        public double hp;
        public List<double> pose;
        public List<double> blend;
        public List<Vec3> path;
        public string goal;
        /// <summary>When they got off the call; they walk on until nobody can see them (`onward.ts`).</summary>
        public double? left;
        /// <summary>On the way out of sight: how close they have got to the next corner (m), and when.</summary>
        public CivilianLeaving leaving;
        /// <summary>How many times each order has been given to them.</summary>
        public Table<double?> told;
        /// <summary>Something frightening has happened (shots, a kicked door, a gun out).</summary>
        public bool scared;
        /// <summary>The call has told them to walk off (`send` in a trigger).</summary>
        public bool? sent;
        public bool phoneOut;
        public double speakAt;
        public double runPhase;
        /// <summary>The step they are in the middle of, while they move (see `gait.ts`).</summary>
        public Stride stride;
        /// <summary>How far their arms are into a stagger right now; it comes and goes, so nothing snaps (`unsteady.ts`).</summary>
        public double? sway;
        /// <summary>The leg they turned up already limping on (the call's `stage`).</summary>
        public string sore;
        /// <summary>Seconds left of reeling from a punch.</summary>
        public double stagger;
        /// <summary>Plan 13: a horde fighter's brain (see `horde.ts`).</summary>
        public Fighter fighter;
        /// <summary>Plan 16 N1: traits and a short memory.</summary>
        public Brain brain;
        /// <summary>Plan 16 N5: reacting to a gunshot or a taser (see `crowd.ts`).</summary>
        public Reaction react;
        /// <summary>What the call's stage has them doing, holding and wearing (see `stage.ts`).</summary>
        public IStageBody stage;
    }

    public sealed partial class CivilianLeaving
    {
        public double best;
        public double at;
    }

    public sealed partial class GroundGun
    {
        public bool visible;
        public Vec3 pos;
        public double ry;
        public string item;
        public string big;
    }

    public sealed partial class Mission
    {
        public bool ended;
        public double endAt;
        public MissionFirstForce firstForce;
        public double cmdTotal;
        public double cmdReadyAt;
        public double dispatchIdx;
        /// <summary>Why the call ended ('' while running).</summary>
        public string endReason;
        /// <summary>Objective status, same order as `incident.objectives`.</summary>
        public List<string> objectives;
        /// <summary>Which `incident.triggers` have fired.</summary>
        public List<bool> triggersFired;
        /// <summary>Flags set by triggers (scenario-local state).</summary>
        public List<string> flags;
        /// <summary>Flags a scene has set going that go up later (`in`), and when.</summary>
        public List<MissionDue> due;
        /// <summary>Set once required objectives left open at the end have been failed.</summary>
        public bool finalized;
        /// <summary>Never-stuck help (see `nudge.ts`): when the call last moved, how far the help has gone, events read.</summary>
        public MissionNudge nudge;
        /// <summary>What closes a call the script can't (see `closing.ts`).</summary>
        public Closing closing;
        /// <summary>The first shot of the call, called in and answered (see `shotsFired.ts`).</summary>
        public ShotsFired shots;
        /// <summary>Why the last Code 4 was refused, and when (the HUD shows it for a few seconds).</summary>
        public OfficerRefused refused;
        /// <summary>Ride-along tutorial progress: the current step, when it came up (-1 until announced), and where the officer started.</summary>
        public MissionTut tut;
    }

    public sealed partial class MissionFirstForce
    {
        public double t;
        public string kind;
        public bool afterCmd;
    }

    public sealed partial class MissionDue
    {
        public string flag;
        public double at;
    }

    public sealed partial class MissionNudge
    {
        public double since;
        public double level;
        public double seen;
    }

    public sealed partial class MissionTut
    {
        public double step;
        public double at;
        public double x;
        public double z;
        public double yaw;
    }

    public sealed partial class TypesFrame
    {
        /// <summary>First officer shot this tick, before damage can force a drop or a fall.</summary>
        public FrameAtShot atShot;
        public double t;
        public OfficerFrame officer;
        /// <summary>Drivable cars, same order as `world.cars` (missing when there are none).</summary>
        public List<FrameCars> cars;
        /// <summary>Broken windows of the cars parked about the place, by `parkedKey` (missing when there are none).</summary>
        public Table<double?> glass;
        /// <summary>Spike strips on the road (missing when there are none).</summary>
        public List<FrameStrips> strips;
        /// <summary>Fleet services' drones and the ammo crate (see `fleet.ts`; missing when there are none).</summary>
        public FrameFleet fleet;
        /// <summary>Smashed fronts: where the car went in, which way it was facing, and how long ago (s).</summary>
        public List<FrameCrashes> crashes;
        /// <summary>The stretch of road that is dug up this shift (see `roadwork.ts`).</summary>
        public FrameRoadwork roadwork;
        /// <summary>Hydrants and fruit stands that are down, and for how long (see `mess.ts`).</summary>
        public List<FrameMess> mess;
        /// <summary>A runaway backed into a patrol car: where, how long ago, and which of `cars` it hit.</summary>
        public FrameRam ram;
        /// <summary>Who is stumbling, by id: seconds since, how much of it is left (1 to 0), and `1` for a face full of spray.</summary>
        public Table<List<double?>> reels;
        /// <summary>The leg each of these is limping on since a car hit them (suspects and bystanders carry theirs in `stride`).</summary>
        public Table<string> limps;
        /// <summary>The arm each of these was shot in: it hangs (suspects have theirs in their pose).</summary>
        public Table<string> arms;
        /// <summary>Pedestrians (patrol map only).</summary>
        public List<FrameWalkers> walkers;
        public SightRulesBody driver;
        public GroundGun groundGun;
        /// <summary>Door angles, same order as `level.doors`.</summary>
        public List<double> doors;
        /// <summary>The doors with a wedge under them just now.</summary>
        public List<double> wedged;
        /// <summary>The doors that are off their hinges: which, how far along (0 to 1), and to which side.</summary>
        public List<FrameLifted> lifted;
        /// <summary>The other officers on a co-op call, same order as `world.officers` minus the first.</summary>
        public List<OfficerFrame> others;
        /// <summary>Civilians, same order as `incident.civilians` (missing in older recordings).</summary>
        public List<FrameCivilians> civilians;
        /// <summary>Pieces of the call's scene that have changed, and things people put down or dropped (see `stage.ts`).</summary>
        public Table<PieceState> pieces;
        public List<Litter> litter;
        /// <summary>Extra suspects, same order as `world.extras` (missing when the call has none).</summary>
        public List<SightRulesBody> extras;
        /// <summary>Faces and gestures of the medics, firefighters, handler and passers-by, by name (see `others.ts`).</summary>
        public Table<OtherFrame> acting;
        /// <summary>The ambulance crew on scene and their gurney (missing until they arrive).</summary>
        public FrameK9 k9;
        /// <summary>Raccoons, `CRITTER_STRIDE` numbers each (see `critters.ts`): the ones up, and the dead lying still.</summary>
        public FrameCritters critters;
        /// <summary>The drones and what is left of the building (see `swarm.ts`).</summary>
        public SwarmFrame swarm;
        /// <summary>The drone the officer is flying (see `fpv.ts`); gone once the goggles are off.</summary>
        public FpvFrame fpv;
        public FrameEms ems;
        /// <summary>What is on fire, or still smoking (missing when nothing has been). `own`: the scene draws its flames.</summary>
        public List<FrameFires> fires;
        /// <summary>Burning ground, embers, tyres, foam and the blanket (`fireWays.ts`).</summary>
        public WaysFrame fireWays;
        /// <summary>Fire running along the ground (`fireLines.ts`): x, z and how high it burns, over and over.</summary>
        public List<double> fireLines;
        /// <summary>
        /// The fire department (see `fireCrew.ts`). `crew` while they are only on their way: how many bodies to
        /// have ready. What somebody is doing is a name and how long they have been at it (`crewPose`).
        /// </summary>
        public FrameFireCrew fireCrew;
    }

    public sealed partial class FrameAtShot
    {
        public double si;
        public SightRulesBody driver;
        public GroundGun groundGun;
    }

    public sealed partial class FrameCars
    {
        public Vec3 pos;
        public double yaw;
        public bool lights;
        public bool siren;
        public double speed;
        public bool police;
        public double? color;
        public bool? ambulance;
        public bool? engine;
        public double? flats;
        public double? wear;
        public List<VehicleDents> dents;
        /// <summary>Sliding sideways, and the handbrake on.</summary>
        public double? drift;
        public bool? hand;
        public double? blink;
        public bool? mud;
        /// <summary>Nose (1) or tail (-1) down the hole in the road, by how much (0 to 1).</summary>
        public double? pit;
        /// <summary>Broken windows, one bit each.</summary>
        public double? glass;
        /// <summary>The call's stopped car (drawn by its place, not as traffic), and how far up its window is.</summary>
        public bool? stopped;
        public double? window;
        /// <summary>Drawn as the railway's pickup.</summary>
        public bool? hirail;
        /// <summary>Drawn as the patrol SUV, and how far its rear door is open (radians).</summary>
        public bool? suv;
        public double? rear;
        /// <summary>The ambulance's four doors, and when it blew up.</summary>
        public List<double> leaves;
        public double? wreck;
        /// <summary>Patrol cars: when the trunk was last opened, and the strips left inside (for the model).</summary>
        public double? trunkAt;
        public double? strips;
    }

    public sealed partial class FrameStrips
    {
        public XZ a;
        public XZ b;
    }

    public sealed partial class FrameCrashes
    {
        public double x;
        public double z;
        public double yaw;
        public double age;
    }

    public sealed partial class FrameRam
    {
        public double x;
        public double z;
        public double age;
        public double car;
    }

    public sealed partial class FrameWalkers
    {
        public Vec3 pos;
        public double yaw;
        public double phase;
        public bool? down;
        public string pose;
        /// <summary>Handcuffs on their wrists.</summary>
        public bool? cuffs;
        /// <summary>One of the men at the roadworks: which.</summary>
        public double? job;
        public double? ride;
        /// <summary>Who they are, for somebody who belongs there (`residents.ts`), and how high they are sat.</summary>
        public string who;
        public double? up;
        public List<double> body;
    }

    public sealed partial class BodyListening
    {
        public double since;
        public double officer;
    }

    public sealed partial class FrameLifted
    {
        public double i;
        public double k;
        public double side;
    }

    public sealed partial class FrameK9
    {
        /// <summary>`up`: thrown into the air, or lying on a car (m over the ground).</summary>
        public FrameK9Dog dog;
        public FrameK9Handler handler;
    }

    public sealed partial class FrameK9Dog
    {
        public Vec3 pos;
        public double yaw;
        public string mode;
        public string item;
        public double? up;
    }

    public sealed partial class FrameK9Handler
    {
        public Vec3 pos;
        public double yaw;
        public bool? down;
        public List<double> body;
        public string item;
        public string pose;
    }

    public sealed partial class FrameCritters
    {
        public List<double> up;
        public List<double> dead;
    }

    public sealed partial class FrameEms
    {
        public List<FrameEmsMedics> medics;
        /// <summary>`up`: how far its wheels are off the ground. `deck`: how high the mattress is above them.</summary>
        public FrameEmsGurney gurney;
        /// <summary>The open bag beside the patient, and the defibrillator.</summary>
        public FrameEmsKit kit;
        /// <summary>What has been put on the patient, and who that is: `bandage` is the part of them (see `HIT_PARTS`).</summary>
        public FrameEmsOn on;
        /// <summary>The dead, under a sheet: ids.</summary>
        public List<string> covered;
    }

    public sealed partial class FrameEmsMedics
    {
        public Vec3 pos;
        public double yaw;
        public List<double> pose;
        /// <summary>Which of the two this is (0, the one who treats, when missing), and what they have in their hand.</summary>
        public double? i;
        public string item;
        /// <summary>Metres off the ground: up in the ambulance.</summary>
        public double? up;
        public bool? down;
        public List<double> body;
    }

    public sealed partial class FrameEmsGurney
    {
        public Vec3 pos;
        public double yaw;
        public double? up;
        public double? tilt;
        public double deck;
        public bool? load;
    }

    public sealed partial class FrameEmsKit
    {
        public double x;
        public double z;
        public double yaw;
        public bool? defib;
    }

    public sealed partial class FrameEmsOn
    {
        public string id;
        public bool? mask;
        public bool? pads;
        public double? bandage;
    }

    public sealed partial class FrameFires
    {
        public double x;
        public double y;
        public double z;
        public double size;
        public double heat;
        public double steam;
        /// <summary>Seconds since it was lit, and since it went out.</summary>
        public double age;
        public double? @out;
        public bool? own;
    }

    public sealed partial class FrameFireCrew
    {
        public double crew;
        public List<FrameFireCrewMen> men;
        /// <summary>Water in the air: whose nozzle, how it leaves it, how long it flies and whether it ends on the ground.</summary>
        public List<FrameFireCrewJets> jets;
        /// <summary>Nozzles in an officer's hands, or in nobody's (`hoseHold.ts`).</summary>
        public List<HeldHose> held;
    }

    public sealed partial class FrameFireCrewMen
    {
        public double i;
        public double x;
        public double z;
        public double yaw;
        public string act;
        public double @for;
        public double? ride;
        public double? y;
        public List<double> body;
    }

    /// <summary>A drivable car (see `vehicle.ts`). Faces (sin yaw, cos yaw).</summary>
    public sealed partial class Vehicle
    {
        public string id;
        public Vec3 pos;
        public double yaw;
        /// <summary>Metres a second along its heading (negative in reverse).</summary>
        public double speed;
        /// <summary>Front wheel angle, radians (positive turns toward +x when facing +z).</summary>
        public double steer;
        public bool lights;
        public bool siren;
        /// <summary>The car radio is on (plan S6): what it plays follows the shift clock, so everyone hears the same.</summary>
        public bool? radio;
        /// <summary>Officer index in each seat (driver, passenger), -1 when empty.</summary>
        public List<double> seats;
        public bool police;
        /// <summary>Paint colour (0xrrggbb); police cars are black and white.</summary>
        public double? color;
        /// <summary>Set on ambient traffic: who drives it is the map's route, not a player.</summary>
        public TrafficAi ai;
        /// <summary>The driver's last pedals and wheel, -1 to 1.</summary>
        public VehicleInput input;
        /// <summary>Sliding: how far the way it is going is turned from the way it points (radians; see `vehicle.ts`).</summary>
        public double? drift;
        /// <summary>The ambulance (see `ems.ts`): drawn as one, and driven by its crew through `input`.</summary>
        public bool? ambulance;
        /// <summary>Its own crew are in it and driving: nobody else can get in.</summary>
        public bool? crewed;
        /// <summary>The crew is at its back doors: it stays where it is, whoever is at the wheel.</summary>
        public bool? loading;
        /// <summary>The fire engine (see `fireCrew.ts`). It is driven like the ambulance (`ambulance` is set too).</summary>
        public bool? engine;
        /// <summary>A patrol SUV with a back seat to put someone in, and how far its rear door is open (radians). The ambulance's back doors too.</summary>
        public bool? suv;
        public double? rear;
        /// <summary>The ambulance's doors, each on its own: back left, back right, cab left, cab right (radians; see `emsDoors.ts`).</summary>
        public List<double> leaves;
        /// <summary>It is going to blow up at `at`, once it has got away from here; and when it did (see `emsBoom.ts`).</summary>
        public VehicleFuse fuse;
        public double? wreck;
        /// <summary>What dispatch has to say about it, a beat after the bang.</summary>
        public string news;
        /// <summary>Seconds a player has driven it into a wall without getting anywhere (see `unstick`).</summary>
        public double? stuck;
        /// <summary>Nose (1) or tail (-1) first in the hole in the road: how far in, and how long its driver has pulled the other way (see `roadwork.ts`).</summary>
        public VehiclePit pit;
        /// <summary>Its broken windows, one bit each (see `PANES` in `carGlass.ts`).</summary>
        public double? glass;
        /// <summary>Flat tyres, one bit each: front left, front right, rear left, rear right (see `spikes.ts`).</summary>
        public double? flats;
        /// <summary>Seconds on flats for fleet repair or temporary civilian limp during a pursuit.</summary>
        public double? flatT;
        /// <summary>Dents in the bodywork: where on it (its left, its front), and how deep (0 to 1).</summary>
        public List<VehicleDents> dents;
        /// <summary>Indicating: 1 left, -1 right. And its wheels are churning up a lawn (see `pursuitStyles.ts`).</summary>
        public double? blink;
        public bool? mud;
        /// <summary>In traffic, sliding on a wet road (see `mess.ts`).</summary>
        public Slide slide;
        /// <summary>How beaten up a cruiser is from crashing, 0 to 1 (missing: not at all; see `fleet.ts`).</summary>
        public double? wear;
        /// <summary>Spike strips still in the car (a patrol car starts with two; missing means untouched).</summary>
        public double? strips;
        /// <summary>World time an officer last opened the trunk (the lid stays up for TRUNK_OPEN_S).</summary>
        public double? trunkAt;
        /// <summary>Long guns still in a patrol car's trunk (missing means untouched: one of each).</summary>
        public List<LongGun> guns;
        /// <summary>
        /// Set on the pursuit's cars (see `pursuit.ts`): metres along the chase path. They are moved along
        /// it by the pursuit, not by the car physics, and nobody can get in.
        /// </summary>
        public double? rail;
        /// <summary>The stopped car of a call (see `stopCar.ts`): the route it is leaving by, and its driver's window (0 open, 1 shut).</summary>
        public string route;
        public double? window;
        public double? windowTo;
        /// <summary>Somebody moving it for its driver: `officer`, or a bystander's id.</summary>
        public string by;
        /// <summary>The railway's pickup, on its rail wheels (see `passing.ts`).</summary>
        public bool? hirail;
        /// <summary>Half its width and length, when it isn't the usual size.</summary>
        public XZ half;
    }

    public sealed partial class VehicleInput
    {
        public double throttle;
        public double steer;
        public bool? handbrake;
    }

    public sealed partial class VehicleFuse
    {
        public double at;
        public XZ from;
        public double call;
        public string patient;
        public double say;
        public bool? end;
    }

    public sealed partial class VehiclePit
    {
        public double end;
        public double deep;
        public double pull;
        public double? @out;
    }

    public sealed partial class VehicleDents
    {
        public double x;
        public double z;
        public double deep;
    }

    /// <summary>A pursuit heading for a spike point on the patrol map (see `pursuit.ts`).</summary>
    public sealed partial class Pursuit
    {
        /// <summary>The spike point's id in the level.</summary>
        public string point;
        public double seed;
        public double startedAt;
        /// <summary>When the runner reaches the spike point (the countdown's zero), and when it comes onto the map.</summary>
        public double hitAt;
        public double enterAt;
        /// <summary>coming: heard on the radio only. chase: on the map. Then spiked or missed, then over.</summary>
        public string phase;
        /// <summary>"a stolen ice cream van", and its paint.</summary>
        public string what;
        public double color;
        /// <summary>The units chasing, in line order ("Unit 14" first).</summary>
        public List<string> units;
        /// <summary>How he drives (see `pursuitStyles.ts`).</summary>
        public string style;
        /// <summary>Radio lines said so far, the one-off cues already used (bits), and the street the runner is on.</summary>
        public double said;
        public double cues;
        public double leg;
        /// <summary>After the strip: when the braking started and each car's own curve (runner first).</summary>
        public PursuitStop stop;
        public string outcome;
        /// <summary>Where the runner ended up.</summary>
        public Vec3 endedAt;
        /// <summary>The spin-out: which crash target, when it left the road, and the curve from there to the wall.</summary>
        public CrashPlan crash;
        /// <summary>It is in the wall.</summary>
        public bool? crashed;
        /// <summary>He backed into the car behind him: where and when, and which car.</summary>
        public PursuitRam ram;
        /// <summary>When it was all over.</summary>
        public double? overAt;
    }

    public sealed partial class PursuitStop
    {
        public double at;
        public List<PursuitStopCars> cars;
    }

    public sealed partial class PursuitStopCars
    {
        public double s0;
        public double v0;
        public double a;
    }

    public sealed partial class PursuitRam
    {
        public double x;
        public double z;
        public double t;
        public string into;
    }

    /// <summary>A spike strip lying on the road, end to end. `by`: the officer who threw it; `t`: when.</summary>
    public sealed partial class Strip
    {
        public XZ a;
        public XZ b;
        public double by;
        public double t;
    }

    /// <summary>How an ambient car drives (see `traffic.ts`).</summary>
    public sealed partial class TrafficAi
    {
        public string route;
        /// <summary>Index of the route point it is heading for.</summary>
        public double next;
        /// <summary>`flat`: stopped at the kerb on flat tyres (not a traffic stop). `yield`: pulled in to let a chase by.</summary>
        public string mode;
        /// <summary>Speeding: an on-view violation you can pull over.</summary>
        public bool violator;
        /// <summary>Seconds a police car with its lights on has been right behind it.</summary>
        public double behindT;
        /// <summary>Where it means to stop at the curb once pulling over.</summary>
        public XZ stopAt;
        /// <summary>Plan 16 N7: sideways shift of its lane, metres, right positive (siren yield, swerve round something).</summary>
        public double? off;
        /// <summary>Seconds it has been stuck behind something.</summary>
        public double? blockedT;
        /// <summary>Seconds before it may honk again.</summary>
        public double? honkCool;
        /// <summary>Seconds of road rage left (stopped, leaning on the horn).</summary>
        public double? rageT;
        /// <summary>Plan 16 N5: seconds left of driving off fast after a shot nearby.</summary>
        public double? scareT;
    }

    /// <summary>Plan 16 N7: traffic's own dice and road-rage log, apart from `world.rng`.</summary>
    public sealed partial class TrafficState
    {
        /// <summary>State of the traffic stream (`createRng`), a plain number so snapshots carry it.</summary>
        public double rng;
        /// <summary>World time of the last road-rage outburst (one per 5 minutes at most).</summary>
        public double? lastRage;
        /// <summary>World time of the last honk anywhere (honks are spaced out map-wide).</summary>
        public double? lastHonk;
    }

    /// <summary>A pedestrian on the patrol map: walks a sidewalk loop, nothing more.</summary>
    public sealed partial class Walker
    {
        public Vec3 pos;
        public double yaw;
        public string walk;
        public double next;
        public double speed;
        public double phase;
        /// <summary>Hit by a round or a dart: lying where they fell, walking no more.</summary>
        public bool? down;
        /// <summary>Stopped at a wait point (a bus stop, a shop window): seconds left, and the look named there.</summary>
        public double? waitT;
        public string pose;
        /// <summary>On the medics' stretcher: how high (m). Below the ground once the ambulance has them.</summary>
        public double? ride;
        /// <summary>Seconds before this walker will stop at a wait point again.</summary>
        public double? waitCool;
        /// <summary>Plan 16 N1: traits and a short memory.</summary>
        public Brain brain;
        /// <summary>Plan 16 N5: reacting to a gunshot or a taser (see `crowd.ts`).</summary>
        public Reaction react;
        /// <summary>NPC life: needs, errands, chats and wariness of the player (see `brain/life.ts`).</summary>
        public LifeState life;
        /// <summary>One of the men at the roadworks: which (see `WORKERS` in `roadwork.ts`). He has no walk to go on.</summary>
        public double? job;
        /// <summary>Somebody who belongs at one spot and never walks (the judge, a man in a cell): see `residents.ts`.</summary>
        public Post post;
        /// <summary>Sitting up on something: this far off the ground (m).</summary>
        public double? up;
        /// <summary>Free roam: stopped by an officer, or in cuffs (see `streetStop.ts`).</summary>
        public Stop stop;
    }

    public sealed partial class World
    {
        /// <summary>Limp bodies of everyone who is not a suspect, by the id a round finds them by (see `bodies.ts`).</summary>
        public Table<Fallen> bodies;
        /// <summary>Knocked off balance and stumbling, by the same ids (see `carHit.ts`).</summary>
        public Table<Reel> reels;
        /// <summary>Everybody else in the bar fight (`driver/pile.ts`).</summary>
        public DriverPilePile pile;
        /// <summary>Who has been dragged out of it, and by which officer (`driver/pull.ts`).</summary>
        public DriverPullPull pull;
        /// <summary>People sneaking out past a big crew, and which of its strangers have come (`crew.ts`).</summary>
        public CrewRulesCrew crew;
        public List<double> strangers;
        /// <summary>People taking each other down (`tumble.ts`): how many so far, and till when.</summary>
        public WorldDomino domino;
        /// <summary>Which leg a car or a round hurt, and until when they limp on it, by the same ids (see `carHit.ts`).</summary>
        public Table<WorldLimps> limps;
        /// <summary>Which arm a round went into, by the same ids: it hangs from then on (see `bleed.ts`).</summary>
        public Table<string> arms;
        /// <summary>Who else is bleeding, by the same ids: how fast, and the drops they have left (see `bleed.ts`).</summary>
        public Table<Bleeding> bleeds;
        /// <summary>When each of them last thumped against a car (see `limpCars.ts`).</summary>
        public Table<double?> thumps;
        /// <summary>How many people have gone down by taser: which fall is dealt next (`ragdoll/tase.ts`).</summary>
        public double? tases;
        /// <summary>Where they were and how fast they were going, so a runner who is hit carries on (see `bodies.ts`).</summary>
        public Table<Going> going;
        /// <summary>Whoever is getting up off the ground, since when and where (`rising.ts`).</summary>
        public Table<RisingRulesRising> rising;
        /// <summary>Where everybody was last seen and which way round (`shown.ts`).</summary>
        public Table<ShownRulesShown> shown;
        /// <summary>Faces and gestures of everyone who is neither a suspect nor a bystander, by name (see `others.ts`).</summary>
        public Table<OtherBody> acting;
        /// <summary>Who jumped at which noise lately, and where they are looking for it (`jolts.ts`).</summary>
        public Jolts jolts;
        /// <summary>Pieces of the call's scene that acts have changed, by id. Replaced, never edited: frames share it.</summary>
        public Table<PieceState> pieces;
        /// <summary>Things people put down or dropped. Replaced, never edited.</summary>
        public List<Litter> litter;
        /// <summary>Where everybody on their feet stood last tick, and since when which two are in each other (personalSpace.ts).</summary>
        public Table<XZ> stood;
        public Table<double?> tight;
        /// <summary>The shift is answering (or being offered) a call: ambient cars ignore lights and don't pull over.</summary>
        public bool? noPullover;
        /// <summary>Plan 16 N7: honks and road rage dice (see `traffic.ts`).</summary>
        public TrafficState traffic;
        /// <summary>Plan 16 N5: the crowd's own dice and how many events it has heard (see `crowd.ts`).</summary>
        public CrowdState crowd;
        /// <summary>Plan 13: the horde arena's waves and counts, on a horde run only.</summary>
        public HordeState horde;
        /// <summary>Acting out a scene: who said yes to being filmed, and the time left.</summary>
        public ActState act;
        public double t;
        public double tick;
        /// <summary>The time of day this world is set at (from its shift); undefined means night.</summary>
        public string time;
        /// <summary>Town secrets: seconds held at a `stand`/`light` one, and presses on a multi-press one, by id.</summary>
        public Table<double?> secretT;
        /// <summary>A long gun has been seen by the suspect, and dispatch has had its say about one (plan L6, once per call).</summary>
        public bool? longGunSeen;
        public bool? longGunRadioed;
        public double seed;
        public Rng rng;
        /// <summary>Cosmetic randomness (ragdoll drama, twitches) kept apart so it can never change outcomes.</summary>
        public Rng rngFx;
        public Level level;
        /// <summary>The incident site the call runs at (null when the level has no sites).</summary>
        public Site site;
        public IIncident incident;
        public IWorldOpts opts;
        /// <summary>Drivable cars (the patrol car on a shift); empty on a story call.</summary>
        public List<Vehicle> cars;
        /// <summary>Pedestrians on the patrol map (empty on a call).</summary>
        public List<Walker> walkers;
        /// <summary>Free roam: how many people have been stopped, how many dropped off, and who has something to say about it.</summary>
        public double? stopsMade;
        public double? booked;
        public List<WorldStopSays> stopSays;
        /// <summary>Plan 16 N1: how many of `events` the people's memories have already heard.</summary>
        public double? brainAt;
        /// <summary>Spike strips lying on the road (missing until one is laid).</summary>
        public List<Strip> strips;
        /// <summary>Fleet services' drone and the crate it leaves, once asked for (see `fleet.ts`).</summary>
        public Fleet fleet;
        /// <summary>The pursuit this patrol has been asked to help stop, once there is one.</summary>
        public Pursuit pursuit;
        /// <summary>Broken windows of the cars parked about the place (see `carGlass.ts`).</summary>
        public Table<double?> glass;
        /// <summary>Fronts a car has gone into this shift (they stay smashed until the shift ends).</summary>
        public List<WorldCrashes> crashes;
        /// <summary>The stretch of road that is dug up this shift (see `roadwork.ts`).</summary>
        public Roadwork roadwork;
        /// <summary>Unit 14 has got a downed player up this call (he does it once).</summary>
        public bool? backupRevived;
        /// <summary>Things the player tried around the chase and the strips, each noted once (see `pursuitTries.ts`).</summary>
        public List<string> tries;
        public Equipment equipment;
        /// <summary>Driver intent as rolled at creation.</summary>
        public string intent0;
        /// <summary>How a slumped driver was found at the start (null for other calls).</summary>
        public string slump0;
        /// <summary>
        /// The officer the sim is acting for right now. Between ticks it is always `officers[0]` (the
        /// host, or the only player); `stepAll` points it at each player in turn, and at the officer
        /// nearest the suspect while the suspect and bystanders think.
        /// </summary>
        public Officer officer;
        /// <summary>Every officer on the call, host first. A solo run has one.</summary>
        public List<Officer> officers;
        /// <summary>
        /// The call's main suspect. While `asSuspect` runs an extra suspect's turn, this points at that
        /// extra instead (and `extras` holds the main one in its place), so the suspect code needs no index.
        /// </summary>
        public Driver driver;
        /// <summary>More suspects on the call (`incident.roles.extras`), in content order. Empty on most calls.</summary>
        public List<Driver> extras;
        /// <summary>Whose turn it is: 0 = the main suspect, n = `extras[n - 1]`. Always 0 between ticks.</summary>
        public double si;
        /// <summary>The officer whose turn is being run when events made now are tagged with them (0: none, or the host).</summary>
        public double oiTag;
        /// <summary>Who is speaking and what is waiting to be said (see dialogue/floor.ts).</summary>
        public DialogueFloorFloor floor;
        public GroundGun groundGun;
        public List<SimEvent> events;
        public Mission mission;
        public List<TypesFrame> frames;
        /// <summary>Twists secretly rolled for this run.</summary>
        public List<string> twists;
        /// <summary>Twists that have already fired.</summary>
        public List<string> twistsFired;
        /// <summary>Plan 13 step 6: this call's wildcard, if one rolled (see `driver/wildcards.ts`).</summary>
        public Wildcard wildcard;
        /// <summary>Where the call's scene script has got to, on a call that has one (see `scene.ts`).</summary>
        public SceneState scene;
        /// <summary>The powder, on a call that has some (see `trip.ts`).</summary>
        public TripState trip;
        /// <summary>Plan 13 step 8: how hot the call has run (bad shooting in front of people).</summary>
        public HeatState heat;
        /// <summary>Plan 13 step 9: a grab for the officer's gun in progress, and whether one already happened.</summary>
        public GrabState grab;
        public bool? grabDone;
        /// <summary>Seconds each officer has stood too close to a fighty suspect (grab.ts). Kept on the world so a join or resync restores it.</summary>
        public List<double> grabClose;
        public Procedure proc;
        public List<DoorState> doors;
        public List<Civilian> civilians;
        /// <summary>Room clearing progress, same order as the level's clearable rooms.</summary>
        public List<RoomState> rooms;
        /// <summary>Backup called on the radio (see `backup.ts`), once it has been.</summary>
        public BackupCall backup;
        /// <summary>The ambulance called on the radio (see `ems.ts`), once it has been.</summary>
        public EmsCall ems;
        /// <summary>Things alight or smoking, what has been shot at, and the fire department once it is called.</summary>
        public List<Fire> fires;
        public List<FireLine> fireLines;
        public FireWays fireWays;
        public FireWatch fireWatch;
        public FireCrew fireCrew;
        public Smoke smoke;
        /// <summary>The call's raccoons (see `critters.ts`); missing on a call without any.</summary>
        public Critters critters;
        /// <summary>The drones after a building (see `swarm.ts`); missing on a call without any.</summary>
        public Swarm swarm;
        /// <summary>The drone call's flight and the two running from it (see `fpv.ts`).</summary>
        public Fpv fpv;
        /// <summary>The K9 unit on a traffic stop (see `k9.ts`): undefined until decided, null when there is none.</summary>
        public K9Unit k9;
        public bool? k9Known;
        /// <summary>An officer radioed for him, and what dispatch said; and what a runner threw (see `k9Find.ts`).</summary>
        public string k9Asked;
        /// <summary>Small jokes already told this shift, when the mayor's office rings, and that you drove here yourself (townJokes.ts).</summary>
        public List<string> told;
        /// <summary>Hydrants and fruit stands that were hit, and what came of it (see `mess.ts`).</summary>
        public MessRulesMess mess;
        public double? mayorCallsAt;
        public bool? drove;
        public Tossed tossed;
    }

    public sealed partial class WorldDomino
    {
        public double n;
        public double until;
    }

    public sealed partial class WorldLimps
    {
        public string leg;
        public double until;
    }

    public sealed partial class WorldStopSays
    {
        public double wi;
        public string cue;
        public double t;
        /// <summary>These very words, instead of one of their lines for the cue.</summary>
        public string text;
    }

    public sealed partial class WorldCrashes
    {
        public string target;
        public XZ at;
        public double yaw;
        public double t;
    }

    /// <summary>`peek`: cracked open a hand's width. `locked` until kicked. `fast`: swinging from a kick.</summary>
    public sealed partial class DoorState
    {
        public bool open;
        public double angle;
        public bool peek;
        public bool locked;
        public bool fast;
        /// <summary>-1 when an officer opened it and it swings the other way from the level's `openAngle` (away from them).</summary>
        public double? dir;
        /// <summary>It swings shut by itself unless somebody holds it or it is wedged (`stickyDoors.ts`).</summary>
        public bool? sticky;
        /// <summary>When the wedge under it slips out, when it was let go of, and whether it has slammed on him before.</summary>
        public double? wedgeUntil;
        public double? letGo;
        public bool? slammed;
        /// <summary>Lifted clean off its hinges (`liftDoor`): how far along that is (0 to 1), and which side of the wall it goes.</summary>
        public double? off;
        public double? offSide;
    }

    public static class Types
    {
        public const double TICK_HZ = 30;

        public static readonly double DT = 1 / TICK_HZ;
    }
}
