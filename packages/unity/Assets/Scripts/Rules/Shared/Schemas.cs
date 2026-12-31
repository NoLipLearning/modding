// From packages/shared/src/schemas.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FrameMess
    {
        public double x;
        public double z;
        public string kind;
        public double yaw;
        public double age;
        public double vx;
        public double vz;
    }

    public sealed partial class FrameCivilians
    {
        public Vec3 pos;
        public double yaw;
        public List<double> pose;
        public bool phone;
        public bool gone;
        public List<double> body;
        public Stride stride;
        public string hold;
        public List<string> wear;
        public XZ gaze;
        /// <summary>The gaze is only somebody listening, not one the scene asked for: they may glance away.</summary>
        public bool? attends;
        public IExpressionCue expression;
        public List<string> fingers;
        /// <summary>Arms crossed, wrapped round themselves, signing something or a phone at the ear: drawn with a turn of the shoulder that a pose can't hold.</summary>
        public string folded;
    }

    public sealed partial class FrameFireCrewJets
    {
        public double x;
        public double y;
        public double z;
        public double vx;
        public double vy;
        public double vz;
        public double man;
        public double t;
        public bool? hit;
        public double? by;
    }

    public sealed partial class FireWaysEmbers
    {
        public double x;
        public double y;
        public double z;
        public double vx;
        public double vy;
        public double vz;
        public double from;
        public double t;
        public double of;
    }

    public sealed partial class Shape2
    {
        public string @event;
        public ShapeWhere where;
    }

    public sealed partial class Shape3
    {
        public double? after;
        public ShapeNot not;
    }

    public sealed partial class Shape7
    {
        public object act;
    }

    public sealed partial class CallDepthInc
    {
        public string id;
        public string title;
        /// <summary>Order on the mission select (Mission 01, 02...).</summary>
        public double mission;
        /// <summary>The kind of place the call needs; any level site tagged with it can host the call.</summary>
        public IncidentSite site;
        /// <summary>The hand-built level the story mission plays in.</summary>
        public string level;
        /// <summary>The briefing card: call details rows, and the one-line caption on the incident video's title card.</summary>
        public IncidentBriefing briefing;
        public IncidentRoles roles;
        public IncidentRolesExtrasIntents intents;
        public IncidentAsHappened asHappened;
        public List<IncidentBeats> beats;
        public IncidentReachItem reachItem;
        public List<IncidentDispatch> dispatch;
        public string intro;
        /// <summary>Set by the call generator: the call this one was built from (see generator.ts).</summary>
        public string from;
        /// <summary>false keeps the shared walk-on bystanders off this call.</summary>
        public bool? walkOns;
        /// <summary>Scripted steps that teach the controls (the ride-along). Such a call is kept out of the call list and patrol shifts.</summary>
        public List<TutorialStep> tutorial;
        /// <summary>A story call for the case board: kept off the call list, patrol shifts and the co-op list of ordinary calls.</summary>
        public CaseDef @case;
        /// <summary>
        /// Named endings of an everyday call, found the same way as a case's: the first that fits. The
        /// review shows the one found and how many of them the player has found, so a call played again
        /// has something new to chase. Not inherited by calls built on this one.
        /// </summary>
        public List<Ending> endings;
        /// <summary>
        /// The shift times this call fits (its narration names a time, its lines say "tonight"). A patrol
        /// shift only sends it then; left out, any time.
        /// </summary>
        public List<string> when;
        /// <summary>
        /// Whether a long gun from the trunk fits this call (plan 08, step L6): `warranted` for a reported
        /// gun, shots fired or a barricade. On an `unwarranted` call, bringing one costs points and spooks people.
        /// </summary>
        public string longGun;
        /// <summary>
        /// Plan 13 step 7: armed suspects with guns fight from cover (see `driver/shootout.ts`). `later`: nobody
        /// starts it, but the first gun drawn or fired sets off everyone who came to fight.
        /// </summary>
        public object shootout;
        /// <summary>How the scene is dressed and what people are doing in it (see stage.ts). Not inherited by calls built on this one.</summary>
        public Stage stage;
        /// <summary>Jobs for a third and a fourth officer. Not inherited.</summary>
        public IncidentCrew crew;
        /// <summary>
        /// The stopped car can leave (see sim `stopCar.ts`): it and the patrol car behind it are real cars on
        /// this call. `routes`: the ways a scene can send it (`{ "drive": "name" }`), as points along the road
        /// from where it is parked, or `ahead`: straight on for that many metres at up to `top` m/s, wherever it
        /// was stopped (with `away` he is gone after 45 m, and so is the call). With only `ahead` routes the
        /// cars stay part of the scenery until it moves. `half`: half its width and length, if it isn't a sedan.
        /// </summary>
        public IncidentStopCar stopCar;
        /// <summary>
        /// Something that comes through once when a scene says so (`{ "pass": true }`): the rail truck. It goes
        /// in a straight line at `top` m/s and stops for anyone in its way. Flag `passed` after `clear` metres.
        /// </summary>
        public IncidentPassing passing;
        /// <summary>
        /// The officer's patrol car is a real car at the level's `patrolCar` point, standing at `yaw` with its
        /// lights on: somebody in cuffs can be put in the back of it (`{ "do": "load" }`).
        /// </summary>
        public IncidentUnitCar unitCar;
        /// <summary>
        /// Raccoons (see sim `critters.ts`): `count` in the whole call, `up` at most at once. They sit round the
        /// `spots` until the call raises the flag `flood` or one is hurt, then more run in at `from`. The flag
        /// `kibble` drops food by the main person; `goHome` sends them off for good. `raccoonsDone` is raised
        /// when the last one is dead. `big`: how many are old males with no tail. `carYaw`: how the patrol car
        /// stands at the level's `patrolCar` point.
        /// </summary>
        public IncidentCritters critters;
        /// <summary>
        /// Waves of drones after a building (see sim `swarm.ts`). `targets` are what they fly into, `from` where they
        /// come from, `waves` how many of each kind and how many are up at once. The camera flies in for `open` seconds,
        /// then the flag `arrived` goes up. The flag `ready` starts the next wave (it comes by itself after a while).
        /// Raised: `swarmOn` while a wave is up, `clear1`, `clear2`..., `swarmDone` after the last, `dataDown` when the
        /// building has had enough. Listened to: `giveRifle`, `giveShotgun`, `gens`, `townPower`, `deluge`, `unplug`.
        /// </summary>
        public IncidentSwarm swarm;
        /// <summary>
        /// The officer starts at his car and puts the drone goggles on (see sim `fpv.ts`; `open`: the words on the screen
        /// and what is said meanwhile): a set flight round two runners, then the
        /// player flies it (in co-op every officer has one, and it gets harder). The runners are the main suspect and the first extra, both on foot and unarmed.
        /// `tour`: lines at set seconds of the first flight. The rest are said when their moment comes, in any
        /// order. `loot`: what each has in the bag, a piece falls out at every close pass. Flags raised:
        /// `fpvFly` (your turn), `fpvDone` (goggles off), `droneLost`, `drones3`, `allDropped`, `bothNetted`, `batteryDead`.
        /// </summary>
        public IncidentFpv fpv;
        /// <summary>Where the call is, as the officer says it on the radio ("Route 9", "Alder Court 3B").</summary>
        public string place;
        /// <summary>Local time the call starts, "HH:MM:SS", for the camera clock and narration (default 02:14:07).</summary>
        public string clock;
        /// <summary>
        /// Sky, fog and light for the story mission when it isn't the level's own (a daytime call on a
        /// night map). Patrol Shift calls keep the shift's sky.
        /// </summary>
        public LevelEnv env;
        /// <summary>Ways the call can go sideways; up to `maxTwists` are rolled secretly at the start.</summary>
        public List<IncidentTwists> twists;
        public double? maxTwists;
        /// <summary>Doors (by id, building prefix not needed) that start locked while this call runs.</summary>
        public List<string> lockedDoors;
        /// <summary>Doors that swing shut again unless somebody holds them or puts a wedge under them.</summary>
        public List<string> stickyDoors;
        /// <summary>The doors he can run out of: he takes the one the officer he knows about is not at (`headedOff.ts`).</summary>
        public List<string> waysOut;
        /// <summary>Questions and radio calls offered on the wheel for this call (default: all).</summary>
        /// <summary>What the officer says for a wheel command on this call, by command id (others keep their usual words).</summary>
        public Table<string> commandText;
        /// <summary>What dispatch says back for a radio call, where this call has its own answer (plate, plateLie).</summary>
        public Table<string> radioText;
        /// <summary>The suspect's lines for this call, by moment (any left out use the traffic-stop lines on the traffic stop, plain ones elsewhere).</summary>
        public Table<List<string>> lines;
        /// <summary>
        /// What each person yells when force is used on them, by their id in the call ('driver', 'extra1' or a
        /// bystander's), or 'type:nervous' for a driver of that personality. Anyone or anything left out uses
        /// the shared yelps. Not inherited.
        /// </summary>
        public Table<Table<List<string>>> pain;
        public List<string> talk;
        public List<string> radio;
        /// <summary>Other people at the call.</summary>
        public List<CivilianDef> civilians;
        /// <summary>What the officer is asked to do; shown on the HUD and graded on the review.</summary>
        public List<Objective> objectives;
        /// <summary>Scripted reactions: when the condition first holds, run the actions once.</summary>
        public List<Trigger> triggers;
        /// <summary>How the review grades this call (default: the traffic-stop rubric).</summary>
        public Grading grading;
        /// <summary>The suspect's story and this call's own questions (see docs/dialogue.md).</summary>
        public StoryDef story;
        /// <summary>The driver gets a rolled personality (content/dialogue/personalities.json), a traffic stop for now.</summary>
        public bool? personalities;
        /// <summary>
        /// Conversations that play in order, with choices (see scene.ts and docs/scenes.md). Each plays once,
        /// one at a time, the first in the list whose moment has come. Not inherited by calls built on this one.
        /// </summary>
        public List<SceneScript> scenes;
        /// <summary>
        /// The suspect throws a fistful of powder in the officer's face and the rest of the call is a trip:
        /// warped colours, everyone with a big head (sim/src/trip.ts). He does it to an officer within `range`
        /// metres and in plain view for `after_s` seconds, saying one of `throw`; `after` is what gets said
        /// once it has landed, `at` seconds later. Not inherited by calls built on this one.
        /// </summary>
        public IncidentTrip trip;
        /// <summary>Real Calls only (content/real): the card on their own screen.</summary>
        public IncidentReal real;
        /// <summary>
        /// A call that is not a comedy: what the review, the video and the paper say in place of the stock
        /// jokes, by how the main suspect ended up (dead, hurt, in custody, or none of those).
        /// </summary>
        public IncidentSerious serious;
        public string @base;
    }

    public sealed partial class CarSolidCar
    {
        public XZ half;
        public bool? suv;
        public bool? ambulance;
        public bool? engine;
        public Vec3 pos;
        public double yaw;
        public double speed;
    }

    public sealed partial class Best
    {
        public Vec3 start;
        public Vec3 stop;
        public double yaw;
        public double length;
        public double score;
    }

    public sealed partial class Bb
    {
        public double shells;
        public double spareShells;
        /// <summary>Pump between shots.</summary>
        public double fireInterval;
        /// <summary>One shell loads in this long.</summary>
        public double shellTime;
        public double? spread;
        public double range;
        /// <summary>A torso hit inside this distance puts a standing person on the ground; past it, a stagger.</summary>
        public double? knockDownRange;
        /// <summary>Seconds on the ground after a knock-down.</summary>
        public double? downFor;
        /// <summary>A head hit is a serious injury (graded as one); body hits never do damage.</summary>
        public double? headDamage;
        public double? pellets;
        /// <summary>Half-angle of the pellet cone, in radians.</summary>
        public double? cone;
        /// <summary>Per pellet.</summary>
        public EquipmentPistolDamage damage;
        /// <summary>Full damage inside the first distance, falling to `farScale` at the second.</summary>
        public List<double> falloff;
        public double? farScale;
        /// <summary>Limbs can come off inside this distance (step L8).</summary>
        public double? limbRange;
    }

    public sealed partial class Tag
    {
        public double? oi;
    }

    public sealed partial class ChaseEndings
    {
        public string id;
        public string name;
        public string text;
        public Func<ChaseFacts, bool> fits;
    }

    public sealed partial class Iv
    {
        public string intervener;
    }

    public sealed partial class Continuations
    {
        public string label;
        public string open;
        public string question;
        public string detail;
        public string listen;
        public string close;
        public string help;
        public string heard;
        public string afterDetail;
        public string afterListen;
        public string personality;
    }

    public sealed partial class JsonHeardAnswers
    {
        public string label;
        public string say;
        public double? fear;
        public List<string> replies;
        public List<double> hurt;
        public double? anger;
    }

    public sealed partial class JsonHeard
    {
        public Table<List<string>> spots;
        public Table<List<string>> asks;
        public Table<List<JsonHeardPlacesEntry>> places;
        public List<JsonHeardAnswers> answers;
    }

    public sealed partial class NextReactionTurn
    {
        public string ask;
        public string line;
    }

    public sealed partial class JsonCommon
    {
        public List<JsonCommonQuestions> questions;
        public CommonDialogueLines lines;
        public CommonDialogueReactions reactions;
        public CommonDialogueChatReplyInsult interruptions;
        public List<string> lostPlace;
        public CommonDialogueButtIn buttIn;
        public CommonDialogueSilence silence;
        public CommonDialogueChatReplyInsult prompts;
        public CommonDialogueChatReplyInsult cuffed;
        public CommonDialogueChatReplyInsult cuffing;
        public CommonDialogueChatReplyInsult waiting;
        public CommonDialogueComments comments;
        public CommonDialogueChatReplyInsult oneAtATime;
        public CommonDialogueChatReplyInsult alreadyAsked;
        public CommonDialogueAccuse accuse;
        public CommonDialogueAccuse witness;
        public CommonDialogueChat chat;
    }

    public sealed partial class ToneOfInc
    {
        public string id;
        public object @case;
    }

    public sealed partial class Big
    {
        public string big;
    }

    public sealed partial class JsonPersonalities
    {
        public List<JsonPersonalitiesPersonalities> personalities;
    }

    public sealed partial class JsonHooks
    {
        public List<object> hooks;
    }

    public sealed partial class Best4
    {
        public string kind;
        public double? i;
        public double dist;
        public OnFoot p;
        public double? oi;
    }

    public sealed partial class Push2
    {
        public double particle;
        public double up;
        public double speed;
        public bool? sweep;
    }

    public sealed partial class P
    {
        public double x;
        public double y;
        public double z;
        public double on;
    }

    public sealed partial class Shape19
    {
        public double? x;
        public double? z;
    }

    public sealed partial class Line2
    {
        public double? take;
        public double? loud;
        public string acting;
        public string type;
        public double? wait;
        public string text;
        public string from;
        public double? oi;
        public double? si;
        public bool? heard;
        public bool? urgent;
        public double? dur;
        public double? rate;
        public string id;
        public string group;
        public string who;
        /// <summary>The officer, talking in a scene with the main suspect (not to a bystander, or to the room).</summary>
        public string to;
        /// <summary>Said while somebody else at the scene is still talking: both are heard.</summary>
        public bool? over;
        public string tag;
        public string civ;
        public bool? checkin;
        public double? continuation;
        public bool? spoken;
    }

    public sealed partial class Feet
    {
        public double @as;
        public HitParts h;
    }

    public sealed partial class Shape28
    {
        public string name;
        public double? from;
        public double? until;
        public double? release;
        public double? level;
        public string finish;
        public bool? challenged;
        /// <summary>Asked for by the script: shows whatever else is going on, on the ground too.</summary>
        public bool? held;
        /// <summary>The whole body answers with it (takes.ts).</summary>
        public string take;
    }

    public sealed partial class Shape29
    {
        public string start;
        public string label;
        public IncidentRolesExtrasIntents intents;
        public string asHappened;
        public bool? unarmed;
        /// <summary>The big gun he brought. With `hold` in his stage he has it out from the start.</summary>
        public string gun;
        /// <summary>How he fights a shootout: `rusher` charges in the open, `holdout` digs in and never advances.</summary>
        public string style;
        public string temper;
        /// <summary>Level point he runs for when fleeing (default the main suspect's).</summary>
        public string fleeTo;
        public IIncidentRolesDriverLook look;
        public List<double> exitAfter;
        /// <summary>The driver stays seated until ordered out (or a twist makes them): the exit timer and walking up don't.</summary>
        public bool? staysInCar;
        public string seat;
        public bool? onFoot;
        /// <summary>A short bolt: after running this many metres he stops, out of breath, hands up (the ride-along).</summary>
        public double? boltFor;
        /// <summary>On-foot suspects only: the call's beats start when he first sees the officer, not at the start.</summary>
        public bool? onSight;
        /// <summary>Dispatch line when the suspect gets away.</summary>
        public string escapeRadio;
        /// <summary>Starts hurt on the floor at his point (an on-foot role): he needs first aid and E.M.S.</summary>
        public bool? startsDown;
        /// <summary>Starts slumped at the wheel; by intent: flee = overdose, comply = drunk, fight = startled.</summary>
        public bool? slumped;
        /// <summary>On foot: already fighting this civilian when the call starts, until the officer breaks it up.</summary>
        public string brawlWith;
    }

    public sealed partial class PartnerCutsRec
    {
        /// <summary>Officer names on a co-op call, host first; frame `others` follow this order after the host.</summary>
        public List<string> officers;
        public List<SimEvent> events;
        public List<TypesFrame> frames;
        public double duration;
        /// <summary>The call's civilians, same order as each frame's `civilians` (missing in older recordings).</summary>
        public List<IRecordingCivilians> civilians;
    }

    public sealed partial class StepRisingFindResultWho
    {
        public XZ pos;
        public double yaw;
        public object pose;
    }

    public sealed partial class JsonCommonQuestions
    {
        public string id;
        public string label;
        public string text;
        public string gives;
        public List<string> truth;
        public List<string> lie;
        public List<string> opens;
        public string fact;
    }

    public sealed partial class JsonPersonalitiesPersonalities
    {
        public string id;
        public string name;
        public string vibe;
        public JsonPersonalitiesPersonalitiesWeight weight;
        public IJsonPersonalitiesPersonalitiesMood mood;
        public double lieOdds;
        public List<string> seatTells;
        public List<double> tellEvery;
        public JsonPersonalitiesPersonalitiesLines lines;
        public bool? foldsOnRecord;
        public double? refuseLicense;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood2
    {
        public double fear;
        public double panic;
        public double anger;
        public object deception;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesLines
    {
        public List<string> idle;
        public List<string> @out;
        public List<string> arrest;
        public List<string> ticket;
        public List<string> warn;
        public List<string> explain;
        public List<string> recordBad;
        public List<string> chatInsult;
        public List<string> chatThanks;
        public List<string> chatSorry;
        public List<string> chatSmall;
        public object licenseRefuse;
        public object licenseRelent;
    }

    public sealed partial class LevelEnv
    {
        public object background;
        public LevelEnvFog fog;
        public LevelEnvHemi hemi;
        public LevelEnvMoon moon;
    }

    public sealed partial class JsonHeardPlacesEntry
    {
        public List<string> calls;
        public string say;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesWeightRecord
    {
        public double dui;
        public double warrant;
        public double stolen;
        public object clean;
        public object expired;
        public object suspended;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood3
    {
        public double anger;
        public double deception;
        public double fear;
        public object panic;
    }

    public sealed partial class Act
    {
        public string piece;
        public string set;
    }

    public sealed partial class ActionSay
    {
        public string who;
        public string text;
    }

    public sealed partial class IncidentSite
    {
        public string kind;
    }

    public sealed partial class IncidentBriefingRows
    {
        public string k;
        public string v;
    }

    public sealed partial class IncidentBriefing
    {
        public List<IncidentBriefingRows> rows;
        public string caption;
    }

    public sealed partial class IncidentRolesDriver
    {
        public List<double> exitAfter;
        /// <summary>The driver stays seated until ordered out (or a twist makes them): the exit timer and walking up don't.</summary>
        public bool? staysInCar;
        public string seat;
        public bool? onFoot;
        /// <summary>Caption and review name for the suspect (default "Driver").</summary>
        public string label;
        /// <summary>Level point a fleeing suspect runs for, around walls; reaching it is an escape.</summary>
        public string fleeTo;
        /// <summary>A short bolt: after running this many metres he stops, out of breath, hands up (the ride-along).</summary>
        public double? boltFor;
        /// <summary>On-foot suspects only: the call's beats start when he first sees the officer, not at the start.</summary>
        public bool? onSight;
        /// <summary>Dispatch line when the suspect gets away.</summary>
        public string escapeRadio;
        /// <summary>Starts hurt on the floor at his point (an on-foot role): he needs first aid and E.M.S.</summary>
        public bool? startsDown;
        /// <summary>Starts slumped at the wheel; by intent: flee = overdose, comply = drunk, fight = startled.</summary>
        public bool? slumped;
        /// <summary>On foot: already fighting this civilian when the call starts, until the officer breaks it up.</summary>
        public string brawlWith;
        /// <summary>How he fights a shootout (see `driver/shootout.ts`): `rusher` charges, `holdout` never leaves cover.</summary>
        public string style;
        /// <summary>How he reads when the call starts (a story call sets it; otherwise it is rolled).</summary>
        public string temper;
        /// <summary>What the call says about how he looks (the dispatcher's "grey hoodie"); the rest is rolled fresh each run.</summary>
        public IIncidentRolesDriverLook look;
    }

    public sealed partial class IncidentRolesExtrasIntents
    {
        public double fight;
        public double comply;
        public double flee;
    }

    public sealed partial class IncidentRolesExtrasLook
    {
        public double skin;
        public double top;
        public double bottom;
        public double hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        /// <summary>Lines round the eyes and mouth.</summary>
        public bool? old;
        /// <summary>No shoes on. Flip-flops go on top with `wear`.</summary>
        public bool? barefoot;
        /// <summary>In our uniform: another officer who is only there to talk (an acting part, not a partner).</summary>
        public bool? vest;
        /// <summary>Man or woman; missing on a bystander: rolled from the seed.</summary>
        public string sex;
    }

    public sealed partial class IncidentRolesExtras
    {
        public string start;
        public string label;
        public IncidentRolesExtrasIntents intents;
        public string asHappened;
        public bool? unarmed;
        /// <summary>The big gun he brought. With `hold` in his stage he has it out from the start.</summary>
        public string gun;
        /// <summary>How he fights a shootout: `rusher` charges in the open, `holdout` digs in and never advances.</summary>
        public string style;
        public string temper;
        /// <summary>Level point he runs for when fleeing (default the main suspect's).</summary>
        public string fleeTo;
        public IIncidentRolesExtrasLook look;
    }

    public sealed partial class IncidentRoles
    {
        /// <summary>
        /// The call's main suspect. `seat`: point they start at (default `driverSeat`).
        /// `onFoot`: starts standing at that point instead of sitting in a car (no exit, no car orders).
        /// </summary>
        public IncidentRolesDriver driver;
        /// <summary>
        /// More suspects on the same call, each on foot at their own level point. They use the main
        /// suspect's lines and AI; orders go to whichever one the officer is facing. `intents`: their own
        /// odds (default the call's); `unarmed`: reaches for a phone, never a weapon.
        /// </summary>
        public List<IncidentRolesExtras> extras;
        /// <summary>`start`: level point the officer starts at (default `playerStart`).</summary>
        public IncidentRolesOfficer officer;
    }

    public sealed partial class IncidentAsHappened
    {
        public string intent;
        public List<string> twists;
    }

    public sealed partial class IncidentBeats
    {
        public string id;
        public List<double> after;
        public IncidentBeatsRequires requires;
    }

    public sealed partial class IncidentReachItem
    {
        public string fight;
        public string comply;
        public string flee;
    }

    public sealed partial class IncidentDispatch
    {
        public double at;
        public string text;
    }

    public sealed partial class CaseWhenCivilians
    {
        public string id;
        public List<string> @is;
    }

    public sealed partial class CaseWhenExtras
    {
        public string label;
        public List<string> @is;
    }

    public sealed partial class CaseWhenObjectives
    {
        public string id;
        public string @is;
    }

    public sealed partial class StagePieceOff
    {
        public double? x;
        public double? y;
        public double? z;
    }

    public sealed partial class StagePieceSolid
    {
        public double w;
        public double h;
        public double d;
    }

    public sealed partial class StagePersonVersions
    {
        public string hold;
        public List<string> wear;
        public string @do;
        public string arms;
    }

    public sealed partial class IncidentCrewSneaks
    {
        public string who;
        public List<string> caught;
        /// <summary>Not before this flag (the robbery is over, the smoke is up).</summary>
        public string after;
        public IActionSay gone;
    }

    public sealed partial class IncidentCrew
    {
        /// <summary>
        /// A fight that takes every officer there is: each has to pull somebody out of it ("driver" or a bystander's
        /// id) and stay with him. `label`: on the use key; `off`: what he says to that; `back`: when he is let go of.
        /// </summary>
        public Table<IncidentCrewPull> pull;
        /// <summary>
        /// The flag that says the case is settled: until then the suspect waits between the talks, as long as
        /// somebody (with two officers or more) stays anywhere near him.
        /// </summary>
        public string until;
        /// <summary>Who is sure to walk in with the third officer, the fourth...: a bystander's id, or `any` shared walk-on.</summary>
        public List<string> strangers;
        /// <summary>Pieces of the stage an officer can pick up: raises the flag `id`, which a scene's choice asks for.</summary>
        public List<Find> finds;
        /// <summary>
        /// People who try to walk out, one at a time, with three officers or more. `caught`: what they say each time
        /// somebody is in the way (after the last they stay). `gone`: what is said when one gets out.
        /// </summary>
        public List<IncidentCrewSneaks> sneaks;
    }

    public sealed partial class IncidentStopCarRoutes
    {
        public double ahead;
        public double top;
        public bool? away;
    }

    public sealed partial class IncidentStopCar
    {
        public Table<object> routes;
        public XZ half;
    }

    public sealed partial class IncidentPassing
    {
        public XZ from;
        public XZ to;
        public double top;
        public double clear;
    }

    public sealed partial class IncidentUnitCar
    {
        public double yaw;
    }

    public sealed partial class IncidentCritters
    {
        public double count;
        public double up;
        public List<IncidentCrittersSpots> spots;
        public List<XZ> from;
        public double? big;
        public double? carYaw;
    }

    public sealed partial class IncidentSwarmTargets
    {
        public string id;
        public string kind;
        public Vec3 at;
    }

    public sealed partial class IncidentSwarm
    {
        public double open;
        public List<IncidentSwarmTargets> targets;
        public List<XZ> from;
        public List<IncidentSwarmWaves> waves;
    }

    public sealed partial class IncidentFpvOpenLines
    {
        public double at;
        public string who;
        public string text;
    }

    public sealed partial class IncidentFpvSwipe
    {
        public List<string> driver;
        public List<string> extra1;
    }

    public sealed partial class IncidentFpv
    {
        public IncidentFpvOpen open;
        public List<IncidentFpvOpenLines> tour;
        public IncidentFpvSwipe swipe;
        public IncidentFpvSwipe hide;
        public IncidentFpvSwipe swat;
        public IncidentFpvSwipe netted;
        public IncidentFpvSwipe help;
        public IncidentFpvSwipe haul;
        public IncidentFpvSwipe unwind;
        public IncidentFpvSwipe legs;
        public IncidentFpvSwipe boot;
        public IncidentFpvSwipe hood;
        public IncidentFpvSwipe hug;
        public IncidentFpvSwipe statue;
        public IncidentFpvSwipe shield;
        public IncidentFpvSwipe up;
        public IncidentFpvSwipe sneak;
        /// <summary>Co-op: they run different ways.</summary>
        public IncidentFpvSwipe split;
        /// <summary>Co-op: an officer whose drone just met another officer's.</summary>
        public List<string> clash;
        public List<string> net;
        public List<string> crash;
        public List<string> spare;
        public IncidentFpvDone done;
        public IncidentFpvSwipe loot;
    }

    public sealed partial class LevelEnvFog
    {
        public object color;
        public double density;
    }

    public sealed partial class LevelEnvHemi
    {
        public object sky;
        public object ground;
        public double intensity;
    }

    public sealed partial class LevelEnvMoon
    {
        public object color;
        public double intensity;
        public Vec3 pos;
    }

    public sealed partial class IncidentTwists
    {
        public string id;
        public double odds;
        public List<string> intents;
    }

    public sealed partial class GradingProcedure
    {
        public bool? explain;
        public bool? weapons;
        public bool? search;
    }

    public sealed partial class GradingExtras
    {
        public string @event;
        public string text;
        public double pts;
        public Table<object> where;
        public bool? absent;
    }

    public sealed partial class StoryDefCast
    {
        public Table<List<string>> vars;
        /// <summary>A name for this version (a run can be pinned to it).</summary>
        public string id;
        /// <summary>The version a run "as it happened" gets.</summary>
        public bool? asHappened;
        /// <summary>How likely this version is, by intent (default 1 each).</summary>
        public IncidentRolesExtrasIntents weight;
        public Table<IncidentRolesExtrasIntents> lies;
    }

    public sealed partial class SceneNodeFork
    {
        /// <summary>At most four are on offer at a time: the first four that fit.</summary>
        public List<SceneChoice> choices;
        public SceneNodeForkSilence silence;
        /// <summary>
        /// Rock, paper, scissors between the officers (two or more): the three choices are the three hands, in
        /// that order. Everybody picks one unseen, then they are all shown. Whoever is left losing goes to the
        /// choices' `next`; a draw, or more than one still losing, goes to `tie`, which leads back here.
        /// </summary>
        public SceneNodeForkDuel duel;
    }

    public sealed partial class SceneNodeBranch
    {
        public string next;
        public object @if;
    }

    public sealed partial class SceneScriptAway
    {
        public double dist;
        public List<string> lines;
    }

    public sealed partial class SceneScriptProps
    {
        public string kind;
        public Vec3 at;
    }

    public sealed partial class IncidentTrip
    {
        public double range;
        public double after_s;
        public List<IncidentTripThrow> @throw;
        public List<IncidentTripAfter> after;
    }

    public sealed partial class IncidentReal
    {
        /// <summary>One or two plain sentences.</summary>
        public string blurb;
        /// <summary>What it was rebuilt from, in general words: never a name, a place or a link to a person.</summary>
        public string basis;
        /// <summary>Made up to try the machinery, not rebuilt from a video.</summary>
        public bool? practice;
    }

    public sealed partial class IncidentSerious
    {
        /// <summary>What the video and the review call him ("man" reads as "the man").</summary>
        public string noun;
        /// <summary>What became of him.</summary>
        public IncidentSeriousFates fates;
        /// <summary>The department's version; `bystander`: somebody else was hit.</summary>
        public IncidentSeriousCover cover;
        /// <summary>The paper: a headline and the line under it.</summary>
        public IncidentSeriousNews news;
    }

    public sealed partial class LevelResidents
    {
        public string id;
        public XZ at;
        public double yaw;
        public double? seat;
        public XZ stand;
        public string pose;
    }

    public sealed partial class SiteAdds
    {
        public List<Prop> props;
        public List<IAabb> solids;
        public List<Box> colliders;
        public List<Light> lights;
    }

    public sealed partial class LevelSurfaces
    {
        public string kind;
        public IAabb area;
        public string name;
    }

    public sealed partial class LevelRoof
    {
        public IAabb area;
        public double drop;
    }

    public sealed partial class LevelTerrain
    {
        public XZ at;
        public double cell;
        public List<List<double>> heights;
    }

    public sealed partial class LevelHills
    {
        public double x;
        public double z;
        public double rx;
        public double rz;
        public double h;
    }

    public sealed partial class LevelPlace
    {
        public string id;
        public string level;
        public XZ at;
        public string address;
        /// <summary>Site kinds for this copy instead of the placed level's own (two motel rooms, two kinds).</summary>
        public List<string> kinds;
        /// <summary>The part of town this copy is in.</summary>
        public string district;
    }

    public sealed partial class LevelDistricts
    {
        public string name;
        public List<string> radio;
    }

    public sealed partial class LevelWaits
    {
        public XZ at;
        public List<double> secs;
        public string pose;
        public List<string> when;
    }

    public sealed partial class LevelSounds
    {
        public string id;
        public XZ at;
        public double r;
        public List<string> day;
        public List<string> night;
    }

    public sealed partial class LevelLots
    {
        public IAabb area;
        public string kind;
        /// <summary>The edge the bays back onto (parking): north is +z, east is +x.</summary>
        public string facing;
    }

    public sealed partial class BuildingNotes
    {
        public string text;
        public double at;
        public double y;
        public double w;
        public double h;
        public double? glow;
        /// <summary>Which wall: the front (default) or a compass side.</summary>
        public string side;
        public bool? flicker;
        /// <summary>Painted straight on the wall in this colour (no board, no glow): window lettering, ghost signs.</summary>
        public double? paint;
    }

    public sealed partial class LevelLandmarks
    {
        public string kind;
        public XZ at;
        public XZ to;
        public double? rotY;
        public double? h;
        public double? color;
        public string text;
    }

    public sealed partial class LevelEdges
    {
        public string kind;
        public IAabb area;
        public XZ at;
        /// <summary>The way it faces (barricade boards, boats): north is +z, east is +x.</summary>
        public string facing;
        public string text;
        /// <summary>barricade: `closed` (boards and blinkers) or `blocks` (concrete); boat: `fishing`, `row`, `sunk`.</summary>
        public string style;
    }

    public sealed partial class CommonDialogueLines
    {
        public List<string> hesitate;
        public List<string> overshare;
        public List<string> accuseLiar;
        public List<string> accuseHonest;
        public List<string> accuseDenies;
        public List<string> caughtRun;
        public List<string> caughtAngry;
    }

    public sealed partial class CommonDialogueReactions
    {
        public List<string> calm;
        public List<string> nervous;
        public List<string> drunk;
        public List<string> hostile;
        public List<string> officer;
    }

    public sealed partial class CommonDialogueChatReplyInsult
    {
        public List<string> calm;
        public List<string> nervous;
        public List<string> drunk;
        public List<string> hostile;
    }

    public sealed partial class CommonDialogueChat
    {
        public CommonDialogueChatOfficer officer;
        public CommonDialogueChatReply reply;
    }

    public sealed partial class CommonDialogueButtIn
    {
        public List<string> hostile;
        public List<string> drunk;
    }

    public sealed partial class CommonDialogueSilence
    {
        public List<string> liar;
        public List<string> calm;
        public List<string> nervous;
        public List<string> drunk;
        public List<string> hostile;
    }

    public sealed partial class CommonDialogueComments
    {
        public CommonDialogueChatReplyInsult drawn;
        public CommonDialogueChatReplyInsult backup;
        public CommonDialogueChatReplyInsult searchClean;
        public CommonDialogueChatReplyInsult goodCop;
    }

    public sealed partial class CommonDialogueAccuse
    {
        public string label;
        public string text;
    }

    public sealed partial class QuestionBackAnswers
    {
        /// <summary>The short label on the quick list.</summary>
        public string label;
        public string say;
        /// <summary>What he says back (nothing: he just takes it).</summary>
        public string reply;
        public double? anger;
        public double? panic;
        public double? fear;
    }

    public sealed partial class PersonalityDefWeight
    {
        public double? @base;
        public PersonalityDefWeightIntent intent;
        public Table<double?> record;
    }

    public sealed partial class PersonalityDefMood
    {
        public double? fear;
        public double? anger;
        public double? panic;
        public double? deception;
    }

    public sealed partial class EquipmentPistolDamage
    {
        public double head;
        public double torso;
        public double arm;
        public double leg;
    }

    public sealed partial class EquipmentPistol
    {
        public double magSize;
        public double mags;
        public double fireInterval;
        public double reloadTime;
        public double reloadReadyAt;
        public double spreadHip;
        public double spreadAim;
        public double spreadMove;
        public double range;
        public EquipmentPistolDamage damage;
    }

    public sealed partial class EquipmentTaser
    {
        public double spareCartridges;
        public double range;
        public double fireInterval;
        public double reloadTime;
        public double reloadReadyAt;
        public double tasedFor;
    }

    public sealed partial class EquipmentPepper
    {
        public double charges;
        public double range;
        /// <summary>Half-angle of the cone, in radians.</summary>
        public double cone;
        public double fireInterval;
    }

    public sealed partial class EquipmentSuspectPistol
    {
        public List<double> damage;
        public List<double> fireInterval;
        public double baseHit;
        public double hitFalloff;
        public double movingPenalty;
        public double crouchPenalty;
        public List<double> hitRange;
    }

    public sealed partial class EquipmentBeanbag
    {
        public double shells;
        public double spareShells;
        /// <summary>Pump between shots.</summary>
        public double fireInterval;
        /// <summary>One shell loads in this long.</summary>
        public double shellTime;
        public double spread;
        public double range;
        /// <summary>A torso hit inside this distance puts a standing person on the ground; past it, a stagger.</summary>
        public double knockDownRange;
        /// <summary>Seconds on the ground after a knock-down.</summary>
        public double downFor;
        /// <summary>A head hit is a serious injury (graded as one); body hits never do damage.</summary>
        public double headDamage;
    }

    public sealed partial class EquipmentShotgun
    {
        public double shells;
        public double spareShells;
        public double fireInterval;
        public double shellTime;
        public double pellets;
        /// <summary>Half-angle of the pellet cone, in radians.</summary>
        public double cone;
        public double range;
        /// <summary>Per pellet.</summary>
        public EquipmentPistolDamage damage;
        /// <summary>Full damage inside the first distance, falling to `farScale` at the second.</summary>
        public List<double> falloff;
        public double farScale;
        /// <summary>Limbs can come off inside this distance (step L8).</summary>
        public double limbRange;
    }

    public sealed partial class EquipmentRiflePierce
    {
        public List<string> tags;
        public double max;
        public double keep;
    }

    public sealed partial class EquipmentRifle
    {
        public double magSize;
        public double mags;
        public double fireInterval;
        public double reloadTime;
        public double reloadReadyAt;
        public double spreadHip;
        public double spreadAim;
        public double spreadMove;
        public double range;
        public EquipmentPistolDamage damage;
        /// <summary>Goes through thin things: what it passes, how many, and how much damage is left after each.</summary>
        public EquipmentRiflePierce pierce;
    }

    public sealed partial class Shape5
    {
        public List<WalkOn> walkOns;
    }

    public sealed partial class Shape12
    {
        public List<PersonalityDef> personalities;
    }

    public sealed partial class Shape13
    {
        public List<HookDef> hooks;
    }

    public sealed partial class IncidentRolesDriverLook
    {
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        /// <summary>Lines round the eyes and mouth.</summary>
        public bool? old;
        /// <summary>No shoes on. Flip-flops go on top with `wear`.</summary>
        public bool? barefoot;
        /// <summary>In our uniform: another officer who is only there to talk (an acting part, not a partner).</summary>
        public bool? vest;
        /// <summary>Man or woman; missing on a bystander: rolled from the seed.</summary>
        public string sex;
        public double? skin;
        public double? top;
        public double? bottom;
        public double? hair;
    }

    public sealed partial class IncidentRolesOfficer
    {
        public string start;
    }

    public sealed partial class IncidentBeatsRequires
    {
        public List<string> states;
        public double maxCompliance;
    }

    public sealed partial class IncidentCrewPull
    {
        public string label;
        public string off;
        public string back;
    }

    public sealed partial class IncidentCrittersSpots
    {
        public double x;
        public double z;
        public double r;
        public double n;
    }

    public sealed partial class IncidentSwarmWaves
    {
        public double racer;
        public double up;
        public List<double> from;
        public double? bomber;
        public double? boss;
    }

    public sealed partial class IncidentFpvOpen
    {
        public string title;
        public string sub;
        public List<IncidentFpvOpenLines> lines;
    }

    public sealed partial class IncidentFpvDone
    {
        public List<string> dropped;
        public List<string> battery;
        public List<string> netted;
    }

    public sealed partial class SceneNodeForkSilence
    {
        public double after;
        public string next;
    }

    public sealed partial class SceneNodeForkDuel
    {
        public string tie;
    }

    public sealed partial class IncidentTripThrow
    {
        public IActionSay say;
    }

    public sealed partial class IncidentTripAfter
    {
        public double at;
        public IActionSay say;
    }

    public sealed partial class IncidentSeriousFates
    {
        public string dead;
        public string hurt;
        public string held;
        public string free;
    }

    public sealed partial class IncidentSeriousCover
    {
        public string dead;
        public string hurt;
        public string held;
        public string free;
        public string bystander;
    }

    public sealed partial class IncidentSeriousNews
    {
        public List<string> dead;
        public List<string> hurt;
        public List<string> held;
        public List<string> free;
    }

    public sealed partial class CommonDialogueChatOfficer
    {
        public List<string> insult;
        public List<string> thanks;
        public List<string> sorry;
        public List<string> small;
    }

    public sealed partial class CommonDialogueChatReply
    {
        public CommonDialogueChatReplyInsult insult;
        public CommonDialogueChatReplyInsult thanks;
        public CommonDialogueChatReplyInsult sorry;
        public CommonDialogueChatReplyInsult small;
    }

    public sealed partial class PersonalityDefWeightIntent
    {
        public double? fight;
        public double? comply;
        public double? flee;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesWeight
    {
        public JsonPersonalitiesPersonalitiesWeightRecord record;
        public object intent;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood4
    {
        public double fear;
        public double anger;
        public object panic;
        public object deception;
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood5
    {
        public double fear;
        public double panic;
        public object anger;
        public object deception;
    }

    public sealed partial class CaseWhen
    {
        public bool? cuffed;
        public bool? dead;
        public bool? fled;
        public bool? officerDown;
        public bool? injured;
        public double? shotsMax;
        public double? shotsMin;
        /// <summary>The review's outcome line starts with one of these.</summary>
        public List<string> outcome;
        /// <summary>Best grade this ending still accepts ("B" accepts S, A and B), and worst grade it accepts.</summary>
        public string gradeAtLeast;
        public string gradeAtMost;
        /// <summary>Civilians by id and how they must have come out.</summary>
        public List<CaseWhenCivilians> civilians;
        /// <summary>Extra suspects by label and how they must have ended.</summary>
        public List<CaseWhenExtras> extras;
        /// <summary>Objectives by id and their final state.</summary>
        public List<CaseWhenObjectives> objectives;
        /// <summary>A flag the call raised (a scene script's `flag` step, or a trigger's).</summary>
        public string flag;
    }

    public sealed partial class Ending
    {
        public string id;
        public string name;
        public string text;
        public CaseWhen when;
    }

    public sealed partial class CaseDef
    {
        /// <summary>Index into the rank ladder (0 = open from the start).</summary>
        public double rank;
        /// <summary>Shown on the board, and its position on it (1-6).</summary>
        public string title;
        public double slot;
        /// <summary>One line while locked: a carrot, not a spoiler.</summary>
        public string teaser;
        /// <summary>The case file once open.</summary>
        public string blurb;
        public List<Ending> endings;
    }

    /// <summary>
    /// A mission condition, as data. Checked every tick against the world and its event log.
    /// `event` matches a logged event by type, optionally by its fields (`where`) and how many times (`count`).
    /// </summary>
    public sealed partial class Condition
    {
        public string @event;
        public Table<object> where;
        public double? count;
        public double? after;
        public List<string> state;
        public string near;
        public double? radius;
        public string who;
        public string flag;
        public List<object> all;
        public List<object> any;
        public object not;
    }

    public sealed partial class SharedSchemasAction
    {
        public string radio;
        public IActionSay say;
        public string flag;
        public double? end;
        public string reason;
        public string unlock;
        public string lift;
        public string send;
        public IActOrPersonAct act;
    }

    public sealed partial class SceneScript
    {
        public string id;
        public string start;
        public List<SceneNode> nodes;
        /// <summary>Who it is with: they must be near, and it stops if they are hurt. Default the main suspect.</summary>
        public string with;
        /// <summary>It plays even when that person is dead or has left: whatever they would say is left out.</summary>
        public bool? anyway;
        /// <summary>It starts when the officer is this close to them (metres, default 4)...</summary>
        public double? within;
        /// <summary>...and this holds,</summary>
        public object @if;
        /// <summary>With a second officer free to have this talk while another one is going on, this instead of `if`.</summary>
        public object beside;
        /// <summary>...and so does this.</summary>
        public Condition when;
        /// <summary>The talk keys do nothing until it has started (a call built around its opening scene).</summary>
        public bool? first;
        /// <summary>People act out what they say: a line with no `beats` gets some from its words.</summary>
        public bool? acted;
        /// <summary>Does nothing any more: plain talk is equally loud in every scene and outside them (`voiceTone.ts`).</summary>
        public double? talk;
        /// <summary>An order that has its own part: he is ordered (and does it or not), then that part plays.</summary>
        public Table<string> orders;
        /// <summary>The officer walks off further than `dist`: the scene waits, and these are said after him.</summary>
        public SceneScriptAway away;
        /// <summary>
        /// The officer comes closer than `dist`: one of these is said (once each, in order) and then nothing
        /// for a while, or until the officer backs off. Someone set on running does, if they stay that close.
        /// </summary>
        public SceneScriptAway close;
        /// <summary>One of these is said when the player goes off script, by what they did (`any` for the rest).</summary>
        public Table<List<string>> broken;
        /// <summary>Things that would stop the scene, but don't stop this one.</summary>
        public List<string> ignores;
        /// <summary>He does nothing he is told in this scene: an order is given, he answers with a `refuse` line, and it goes on.</summary>
        public bool? stubborn;
        public Table<SceneScriptProps> props;
    }

    public sealed partial class Objective
    {
        public string id;
        public string text;
        public Condition done;
        /// <summary>What it says to everybody but the first officer, when only he has the controls (the drone).</summary>
        public string mate;
        /// <summary>What dispatch says when the player is stuck on it, in plain words (defaults to `text`).</summary>
        public string nudge;
        public Condition failed;
        /// <summary>Optional objectives are shown but never count as failed when the call ends.</summary>
        public bool? optional;
        /// <summary>Kept off the list until this flag is up, and then the one to do now, before any other.</summary>
        public string now;
    }

    public sealed partial class Trigger
    {
        public string id;
        public Condition when;
        public List<SharedSchemasAction> @do;
    }

    public sealed partial class CivilianDef
    {
        public string id;
        /// <summary>Shown in captions and the review ("Neighbor", "Caller").</summary>
        public string name;
        /// <summary>Level point they start at, and the one they walk to when told to leave.</summary>
        public string start;
        public string exit;
        public Table<double?> odds;
        public string asHappened;
        /// <summary>Man or woman, when the call's words say so ("Troy's Mom"); otherwise rolled from the seed.</summary>
        public string sex;
        public IIncidentRolesExtrasLook look;
        /// <summary>Only there when this twist was rolled for the run (default: always there).</summary>
        public string twist;
        /// <summary>Not at the call yet, and too far off to be scared by any of it, until this flag is up.</summary>
        public string until;
        /// <summary>What they say when idle, instead of the stock lines for their behavior.</summary>
        public List<string> say;
        /// <summary>
        /// A comic walk-on: turns up with this chance (0-1) on a run that rolls twists, decided from the
        /// seed alone. `gag` is the line the call's log gives when they arrive. List these last, so a
        /// call without them keeps every other civilian in the same place.
        /// </summary>
        public double? chance;
        public string gag;
        /// <summary>In the pile round a `brawlWith` fight, swinging this (see `driver/pile.ts`), with this on their head.</summary>
        public string brawls;
        public string cap;
    }

    public sealed partial class Grading
    {
        public GradingProcedure procedure;
        /// <summary>Replacement review lines (default: the traffic-stop wording).</summary>
        public Table<string> wording;
        /// <summary>
        /// Endings that earn the no-force bonus, when no round was fired (default: cuffed). cuffed; aided
        /// (first aid given); ems (E.M.S. called); talked (the call was cleared with no force, no escape
        /// and nobody hurt); warned / ticketed (a traffic stop let off with a warning or a citation).
        /// </summary>
        public List<string> goodEndings;
        /// <summary>Extra review lines: points when the event happened (or, with `absent`, when it never did).</summary>
        public List<GradingExtras> extras;
    }

    public sealed partial class TutorialStep
    {
        public string id;
        /// <summary>Short instruction on screen.</summary>
        public string caption;
        /// <summary>What the Sergeant says out loud.</summary>
        public string say;
        public Condition done;
        /// <summary>Seconds the step stays up before it can finish (default 1.5), so it is read.</summary>
        public double? hold;
    }

    public sealed partial class SceneCastInc
    {
        public List<ISceneCastIncCivilians> civilians;
        public ISceneCastIncRoles roles;
    }

    public sealed partial class SceneCastIncCivilians
    {
        public string id;
    }

    public sealed partial class SceneCastIncRoles
    {
        public List<object> extras;
    }

    public sealed partial class Equipment
    {
        public EquipmentPistol pistol;
        public EquipmentTaser taser;
        /// <summary>Pepper spray: a short cone, a few bursts, and it settles a suspect down (see combat.ts).</summary>
        public EquipmentPepper pepper;
        public EquipmentSuspectPistol suspectPistol;
        /// <summary>
        /// Long guns from the cruiser's trunk (plan 08, part L). Numbers only for now: step L1 writes them
        /// down, L3 to L5 make the guns use them. Optional so older equipment files still load.
        /// </summary>
        public EquipmentBeanbag beanbag;
        public EquipmentShotgun shotgun;
        public EquipmentRifle rifle;
    }

    public sealed partial class RagdollStyle
    {
        public double impulse;
        public double gravity;
        public double damping;
        public double limitLoose;
        public double bounce;
        public double spin;
        public double twitch;
        public double stiffDuration;
        public double maxSpeed;
        /// <summary>Chance (0-1) that a hit gets an over-the-top reaction.</summary>
        public double dramaChance;
        /// <summary>Impulse multiplier for an over-the-top reaction.</summary>
        public double dramaBoost;
    }

    public sealed partial class Level
    {
        public string id;
        public IAabb bounds;
        public List<IAabb> solids;
        public List<Box> colliders;
        public List<Prop> props;
        /// <summary>Named spots. Only `playerStart` is required; incidents name the others they use.</summary>
        public Table<Vec3> points;
        public double? version;
        /// <summary>
        /// People who belong here (the judge, the men in the cells): there on patrol, never during a call. What each one
        /// looks like and says is in the sim's `residents.ts`, by `id`. `seat`: they sit, on something this much higher
        /// than a chair; `stand`: where they get up to, clear of the furniture, when something happens.
        /// </summary>
        public List<LevelResidents> residents;
        /// <summary>Hinged doors and gates: closed along +X from the hinge when rotY is 0 (axis-aligned only).</summary>
        public List<Door> doors;
        /// <summary>
        /// Incident sites: places a call can happen, tagged with the kinds of incident they fit.
        /// A site's `points` override the level's points of the same name while a call runs there.
        /// </summary>
        public List<Site> sites;
        public LevelEnv env;
        /// <summary>Ground materials for footsteps; first area that contains the point wins, else grass.</summary>
        public List<LevelSurfaces> surfaces;
        public List<Light> lights;
        /// <summary>What's drawn under everything: the original roadside scene (default) or a plain lot.</summary>
        public string ground;
        /// <summary>
        /// The level is the flat roof of a building: 0 is the roof, and everything outside `area` is `drop` metres
        /// lower. Shots, wrecks and things thrown over the edge go all the way down; a parapet keeps people on it.
        /// </summary>
        public LevelRoof roof;
        /// <summary>
        /// Hills: heights (m, 0 or more) on a square grid from the corner `at`, one row per step along z. People, bodies,
        /// shots and the drawn ground all follow it. Left out, the level is flat. Cars and paths ignore it.
        /// </summary>
        public LevelTerrain terrain;
        /// <summary>
        /// Little grassy hills on ground that is otherwise flat: a smooth hump `h` metres high at `x`, `z`, `rx` by `rz`
        /// metres from its middle to its foot. They work like `terrain` for people, bodies, shots and cars, and add up where
        /// they overlap. Keep streets, doors, props and the places people start off them.
        /// </summary>
        public List<LevelHills> hills;
        public Interior interior;
        /// <summary>
        /// Buildings copied in from other level files, moved by `at`: their walls, rooms, furniture,
        /// doors, collision and lamps, with each of their sites becoming a site here named by `id`.
        /// Expanded when the content catalog is built (see `placeBuildings`).
        /// </summary>
        public List<LevelPlace> place;
        /// <summary>
        /// Parts of town, by key: a name, and radio lines dispatch may add to a call there (Elm Heights
        /// threatens to call the HOA, Birch Flats has seen worse).
        /// </summary>
        public Table<LevelDistricts> districts;
        /// <summary>Loops that ambient traffic drives, in its lane, point to point (patrol map).</summary>
        public List<Walk> routes;
        /// <summary>Loops that pedestrians walk, along the sidewalks (patrol map).</summary>
        public List<Walk> walks;
        /// <summary>
        /// Spots on a walk where a passer-by stops for `secs` [min, max] seconds (a bus stop, a shop
        /// window). `pose` names the look for the client; `when` limits it to times of day.
        /// </summary>
        public List<LevelWaits> waits;
        /// <summary>
        /// Ambient sound zones (client only): within `r` metres of `at` the named loops play, one set by
        /// day and one by night. Loop names are the ones the client synthesises (hum, crickets, water...).
        /// </summary>
        public List<LevelSounds> sounds;
        /// <summary>
        /// Painted ground, drawn only (no collision): parking bays in rows along the `facing` edge, a
        /// plaza's paving, a yard. Houses get their own lawn, driveway and path without one.
        /// </summary>
        public List<LevelLots> lots;
        /// <summary>
        /// Shopfront buildings that are not walked into: a solid box (its collision is added when the
        /// level is decorated) dressed with a wall colour, trim, windows, a door, an awning, a parapet and
        /// a lit sign on the `facing` side. `notes` are small boards along the front (offset from centre).
        /// </summary>
        public List<Building> buildings;
        /// <summary>One-off set pieces, drawn only (a radio mast, a giant donut, transformers, fences, clutter).</summary>
        public List<LevelLandmarks> landmarks;
        /// <summary>
        /// Why the map stops, drawn only: water, a rail bed with crossings, a tree ridge, bare rolling
        /// hills (they rise away from the side they are `facing`), road-end
        /// barricades, a boardwalk, a pier and boats. Anything that should block someone goes in `solids`
        /// and `colliders` like everything else; past `bounds` nothing needs to.
        /// </summary>
        public List<LevelEdges> edges;
        /// <summary>
        /// Places to lay a spike strip for a pursuit (see sim `pursuit.ts`). `name` is what the radio
        /// calls the spot, `at` is where the strip goes, and `path` is the way the runner comes: down the
        /// middle of the road from where it enters the map, through `at`, and on to where it ends up if
        /// nobody stops it.
        /// </summary>
        public List<SpikePoint> spikePoints;
        /// <summary>
        /// Fronts a pursued car can end up in: the point on the wall, the direction into it, how far in the
        /// nose goes (m, 1 if missing), and what Unit 14 says about it.
        /// </summary>
        public List<CrashTarget> crashTargets;
    }

    public sealed partial class Incident
    {
        public string id;
        public string title;
        /// <summary>Order on the mission select (Mission 01, 02...).</summary>
        public double mission;
        /// <summary>The kind of place the call needs; any level site tagged with it can host the call.</summary>
        public IncidentSite site;
        /// <summary>The hand-built level the story mission plays in.</summary>
        public string level;
        /// <summary>The briefing card: call details rows, and the one-line caption on the incident video's title card.</summary>
        public IncidentBriefing briefing;
        public IncidentRoles roles;
        public IncidentRolesExtrasIntents intents;
        public IncidentAsHappened asHappened;
        public List<IncidentBeats> beats;
        public IncidentReachItem reachItem;
        public List<IncidentDispatch> dispatch;
        public string intro;
        /// <summary>Set by the call generator: the call this one was built from (see generator.ts).</summary>
        public string from;
        /// <summary>false keeps the shared walk-on bystanders off this call.</summary>
        public bool? walkOns;
        /// <summary>Scripted steps that teach the controls (the ride-along). Such a call is kept out of the call list and patrol shifts.</summary>
        public List<TutorialStep> tutorial;
        /// <summary>A story call for the case board: kept off the call list, patrol shifts and the co-op list of ordinary calls.</summary>
        public CaseDef @case;
        /// <summary>
        /// Named endings of an everyday call, found the same way as a case's: the first that fits. The
        /// review shows the one found and how many of them the player has found, so a call played again
        /// has something new to chase. Not inherited by calls built on this one.
        /// </summary>
        public List<Ending> endings;
        /// <summary>
        /// The shift times this call fits (its narration names a time, its lines say "tonight"). A patrol
        /// shift only sends it then; left out, any time.
        /// </summary>
        public List<string> when;
        /// <summary>
        /// Whether a long gun from the trunk fits this call (plan 08, step L6): `warranted` for a reported
        /// gun, shots fired or a barricade. On an `unwarranted` call, bringing one costs points and spooks people.
        /// </summary>
        public string longGun;
        /// <summary>
        /// Plan 13 step 7: armed suspects with guns fight from cover (see `driver/shootout.ts`). `later`: nobody
        /// starts it, but the first gun drawn or fired sets off everyone who came to fight.
        /// </summary>
        public object shootout;
        /// <summary>How the scene is dressed and what people are doing in it (see stage.ts). Not inherited by calls built on this one.</summary>
        public Stage stage;
        /// <summary>Jobs for a third and a fourth officer. Not inherited.</summary>
        public IncidentCrew crew;
        /// <summary>
        /// The stopped car can leave (see sim `stopCar.ts`): it and the patrol car behind it are real cars on
        /// this call. `routes`: the ways a scene can send it (`{ "drive": "name" }`), as points along the road
        /// from where it is parked, or `ahead`: straight on for that many metres at up to `top` m/s, wherever it
        /// was stopped (with `away` he is gone after 45 m, and so is the call). With only `ahead` routes the
        /// cars stay part of the scenery until it moves. `half`: half its width and length, if it isn't a sedan.
        /// </summary>
        public IncidentStopCar stopCar;
        /// <summary>
        /// Something that comes through once when a scene says so (`{ "pass": true }`): the rail truck. It goes
        /// in a straight line at `top` m/s and stops for anyone in its way. Flag `passed` after `clear` metres.
        /// </summary>
        public IncidentPassing passing;
        /// <summary>
        /// The officer's patrol car is a real car at the level's `patrolCar` point, standing at `yaw` with its
        /// lights on: somebody in cuffs can be put in the back of it (`{ "do": "load" }`).
        /// </summary>
        public IncidentUnitCar unitCar;
        /// <summary>
        /// Raccoons (see sim `critters.ts`): `count` in the whole call, `up` at most at once. They sit round the
        /// `spots` until the call raises the flag `flood` or one is hurt, then more run in at `from`. The flag
        /// `kibble` drops food by the main person; `goHome` sends them off for good. `raccoonsDone` is raised
        /// when the last one is dead. `big`: how many are old males with no tail. `carYaw`: how the patrol car
        /// stands at the level's `patrolCar` point.
        /// </summary>
        public IncidentCritters critters;
        /// <summary>
        /// Waves of drones after a building (see sim `swarm.ts`). `targets` are what they fly into, `from` where they
        /// come from, `waves` how many of each kind and how many are up at once. The camera flies in for `open` seconds,
        /// then the flag `arrived` goes up. The flag `ready` starts the next wave (it comes by itself after a while).
        /// Raised: `swarmOn` while a wave is up, `clear1`, `clear2`..., `swarmDone` after the last, `dataDown` when the
        /// building has had enough. Listened to: `giveRifle`, `giveShotgun`, `gens`, `townPower`, `deluge`, `unplug`.
        /// </summary>
        public IncidentSwarm swarm;
        /// <summary>
        /// The officer starts at his car and puts the drone goggles on (see sim `fpv.ts`; `open`: the words on the screen
        /// and what is said meanwhile): a set flight round two runners, then the
        /// player flies it (in co-op every officer has one, and it gets harder). The runners are the main suspect and the first extra, both on foot and unarmed.
        /// `tour`: lines at set seconds of the first flight. The rest are said when their moment comes, in any
        /// order. `loot`: what each has in the bag, a piece falls out at every close pass. Flags raised:
        /// `fpvFly` (your turn), `fpvDone` (goggles off), `droneLost`, `drones3`, `allDropped`, `bothNetted`, `batteryDead`.
        /// </summary>
        public IncidentFpv fpv;
        /// <summary>Where the call is, as the officer says it on the radio ("Route 9", "Alder Court 3B").</summary>
        public string place;
        /// <summary>Local time the call starts, "HH:MM:SS", for the camera clock and narration (default 02:14:07).</summary>
        public string clock;
        /// <summary>
        /// Sky, fog and light for the story mission when it isn't the level's own (a daytime call on a
        /// night map). Patrol Shift calls keep the shift's sky.
        /// </summary>
        public LevelEnv env;
        /// <summary>Ways the call can go sideways; up to `maxTwists` are rolled secretly at the start.</summary>
        public List<IncidentTwists> twists;
        public double? maxTwists;
        /// <summary>Doors (by id, building prefix not needed) that start locked while this call runs.</summary>
        public List<string> lockedDoors;
        /// <summary>Doors that swing shut again unless somebody holds them or puts a wedge under them.</summary>
        public List<string> stickyDoors;
        /// <summary>The doors he can run out of: he takes the one the officer he knows about is not at (`headedOff.ts`).</summary>
        public List<string> waysOut;
        /// <summary>Questions and radio calls offered on the wheel for this call (default: all).</summary>
        /// <summary>What the officer says for a wheel command on this call, by command id (others keep their usual words).</summary>
        public Table<string> commandText;
        /// <summary>What dispatch says back for a radio call, where this call has its own answer (plate, plateLie).</summary>
        public Table<string> radioText;
        /// <summary>The suspect's lines for this call, by moment (any left out use the traffic-stop lines on the traffic stop, plain ones elsewhere).</summary>
        public Table<List<string>> lines;
        /// <summary>
        /// What each person yells when force is used on them, by their id in the call ('driver', 'extra1' or a
        /// bystander's), or 'type:nervous' for a driver of that personality. Anyone or anything left out uses
        /// the shared yelps. Not inherited.
        /// </summary>
        public Table<Table<List<string>>> pain;
        public List<string> talk;
        public List<string> radio;
        /// <summary>Other people at the call.</summary>
        public List<CivilianDef> civilians;
        /// <summary>What the officer is asked to do; shown on the HUD and graded on the review.</summary>
        public List<Objective> objectives;
        /// <summary>Scripted reactions: when the condition first holds, run the actions once.</summary>
        public List<Trigger> triggers;
        /// <summary>How the review grades this call (default: the traffic-stop rubric).</summary>
        public Grading grading;
        /// <summary>The suspect's story and this call's own questions (see docs/dialogue.md).</summary>
        public StoryDef story;
        /// <summary>The driver gets a rolled personality (content/dialogue/personalities.json), a traffic stop for now.</summary>
        public bool? personalities;
        /// <summary>
        /// Conversations that play in order, with choices (see scene.ts and docs/scenes.md). Each plays once,
        /// one at a time, the first in the list whose moment has come. Not inherited by calls built on this one.
        /// </summary>
        public List<SceneScript> scenes;
        /// <summary>
        /// The suspect throws a fistful of powder in the officer's face and the rest of the call is a trip:
        /// warped colours, everyone with a big head (sim/src/trip.ts). He does it to an officer within `range`
        /// metres and in plain view for `after_s` seconds, saying one of `throw`; `after` is what gets said
        /// once it has landed, `at` seconds later. Not inherited by calls built on this one.
        /// </summary>
        public IncidentTrip trip;
        /// <summary>Real Calls only (content/real): the card on their own screen.</summary>
        public IncidentReal real;
        /// <summary>
        /// A call that is not a comedy: what the review, the video and the paper say in place of the stock
        /// jokes, by how the main suspect ended up (dead, hurt, in custody, or none of those).
        /// </summary>
        public IncidentSerious serious;
    }

    public sealed partial class Site
    {
        public string id;
        public List<string> kinds;
        /// <summary>A believable street address or landmark, as dispatch says it on the radio.</summary>
        public string address;
        /// <summary>The part of town it is in (a key of the level's `districts`), for flavour lines and pacing.</summary>
        public string district;
        public Table<Vec3> points;
        /// <summary>Which way the scene faces (a stopped car's heading); people in it start turned this way.</summary>
        public double? yaw;
        /// <summary>
        /// Things that are only there while a call runs at this site: the suspect's car and your
        /// patrol car behind it, their collision, the light bar, a placed building's lamps.
        /// </summary>
        public SiteAdds adds;
    }

    public sealed partial class MineWear
    {
        public double? skin;
        public double? top;
        public double? bottom;
        public double? hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        public bool? old;
        public bool? barefoot;
        /// <summary>Man or woman (Eric, Dec 20): body shape, voice and grunts. Missing reads as a man.</summary>
        public string sex;
    }

    public sealed partial class PosedS
    {
        public string body;
        public string arms;
        /// <summary>Still at it. Cleared when something stronger ends it (what they wear stays on).</summary>
        public bool? busy;
        /// <summary>What their body did until when, while it is on its way to what it does now.</summary>
        public StageBodyWas was;
        /// <summary>Seat height (m).</summary>
        public double? h;
        /// <summary>Who or what they are turned to.</summary>
        public string to;
        public StageBodyOnce once;
        public StageBodyWalk walk;
        public StageBodyLook look;
        /// <summary>A whole-body move (acting.ts), since when, and the heading they had then.</summary>
        public StageBodyMove move;
        /// <summary>The face the script asked for.</summary>
        public IExpressionCue face;
        /// <summary>That face came with a line and fades after it; `base` is the one the script had set before it.</summary>
        public StageBodyPassing passing;
        /// <summary>Watching whoever is talking (dialogue/attention.ts), not something the stage has them look at.</summary>
        public bool? attends;
        /// <summary>And it is a noise they look for (`jolts.ts`).</summary>
        public bool? bang;
        /// <summary>Where that is, for the shoulders (`turnToTalk`); `says`: they are the one talking, and to whom.</summary>
        public StageBodyHears hears;
        /// <summary>Small gestures on the words being said, and since when (beats.ts).</summary>
        public List<Doing> beats;
        /// <summary>The gesture each hand is making right now (left, right), for the fingers.</summary>
        public List<string> fingers;
        public bool? shy;
        public bool? hidesBack;
        /// <summary>How much they twitch (unsteady.ts), until told otherwise.</summary>
        public double? twitch;
        public string hold;
        public List<string> wear;
        /// <summary>Where the eyes go this tick instead of the officer (null: straight ahead).</summary>
        public XZ gaze;
    }

    public sealed partial class FireWatchWants
    {
        public double x;
        public double y;
        public double z;
        /// <summary>How far across what is burning is (metres, middle to edge).</summary>
        public double size;
        public string cause;
    }

    public sealed partial class CallKeyInc
    {
        public string id;
        /// <summary>Set by the call generator: the call this one was built from (see generator.ts).</summary>
        public string from;
    }

    public sealed partial class CallTimeIncident
    {
        /// <summary>
        /// The shift times this call fits (its narration names a time, its lines say "tonight"). A patrol
        /// shift only sends it then; left out, any time.
        /// </summary>
        public List<string> when;
        /// <summary>
        /// Sky, fog and light for the story mission when it isn't the level's own (a daytime call on a
        /// night map). Patrol Shift calls keep the shift's sky.
        /// </summary>
        public LevelEnv env;
    }

    public sealed partial class GeometryNowWorld
    {
        /// <summary>The incident site the call runs at (null when the level has no sites).</summary>
        public Site site;
        public Level level;
        /// <summary>Drivable cars (the patrol car on a shift); empty on a story call.</summary>
        public List<Vehicle> cars;
    }

    public sealed partial class AddP
    {
        /// <summary>What they face while there.</summary>
        public XZ look;
        public string kind;
        public List<string> needs;
        public XZ spot;
        /// <summary>A bare bit of wall beside it to lean on with a cigarette, on their way in or out.</summary>
        public PlaceWall wall;
        public List<string> acts;
        public List<double> dwell;
        /// <summary>A bench or a stop: they sit or stand ON it, so its own collision does not stop them on the way in.</summary>
        public bool? through;
    }

    public sealed partial class BrokenInWorld
    {
        /// <summary>Broken windows of the cars parked about the place (see `carGlass.ts`).</summary>
        public Table<double?> glass;
    }

    public sealed partial class BrokenInC
    {
        /// <summary>What its broken windows are filed under: the car's id, or where a parked one stands.</summary>
        public string key;
        public Vehicle vehicle;
    }

    public sealed partial class ReelFrameResult
    {
        /// <summary>The arm each of these was shot in: it hangs (suspects have theirs in their pose).</summary>
        public Table<string> arms;
        /// <summary>Who is stumbling, by id: seconds since, how much of it is left (1 to 0), and `1` for a face full of spray.</summary>
        public Table<List<double?>> reels;
        /// <summary>The leg each of these is limping on since a car hit them (suspects and bystanders carry theirs in `stride`).</summary>
        public Table<string> limps;
    }

    public sealed partial class ReelsNowResult
    {
        /// <summary>Who is stumbling, by id: seconds since, how much of it is left (1 to 0), and `1` for a face full of spray.</summary>
        public Table<List<double?>> reels;
    }

    public sealed partial class CallEndingInc
    {
        /// <summary>
        /// Named endings of an everyday call, found the same way as a case's: the first that fits. The
        /// review shows the one found and how many of them the player has found, so a call played again
        /// has something new to chase. Not inherited by calls built on this one.
        /// </summary>
        public List<Ending> endings;
        /// <summary>A story call for the case board: kept off the call list, patrol shifts and the co-op list of ordinary calls.</summary>
        public CaseDef @case;
    }

    public sealed partial class CollapseDriverH
    {
        public string weapon;
        public double part;
        public string zone;
        public Vec3 dir;
    }

    public sealed partial class StopCarW
    {
        /// <summary>Drivable cars (the patrol car on a shift); empty on a story call.</summary>
        public List<Vehicle> cars;
    }

    public sealed partial class CoverStoryR
    {
        public bool cuffed;
        /// <summary>Taser cartridges fired that hit a suspect, and pepper spray bursts fired.</summary>
        public bool tased;
        /// <summary>Call start time from the recording, "HH:MM:SS" (missing: the default).</summary>
        public string clock;
        public CommonDialogueAccuse truth;
        public bool dead;
        public bool officerDown;
        public double sprayed;
        public bool fled;
        public bool injured;
        public string outcome;
        /// <summary>How each civilian came out of it.</summary>
        public List<ReviewCivilians> civilians;
        /// <summary>Extra suspects and how each ended up (missing on a one-suspect call).</summary>
        public List<ExtraReview> extras;
        /// <summary>Scenario objectives and how each ended ('open' = optional, never done).</summary>
        public List<ReviewObjectives> objectives;
        /// <summary>The worst thing the officer's own fire did to a bystander (missing: nothing).</summary>
        public string bystander;
        /// <summary>A serious call's own headline and the line under it.</summary>
        public List<string> news;
        public double? seed;
        /// <summary>A co-op call: what each officer did, host first (missing on a solo call).</summary>
        public List<OfficerReview> officers;
        public double score;
        /// <summary>This player's officer index on a co-op call, set by the game after the review (missing: 0).</summary>
        public double? you;
        public List<(string, double)> items;
        public double shots;
        public double hits;
        public List<string> mods;
        /// <summary>Which call it was, its seed and the shift modifiers (for the headline; missing in older reviews).</summary>
        public string callId;
        /// <summary>How the main suspect read through the call: where it started, then each flip (missing in older reviews).</summary>
        public List<string> moodPath;
        public string grade;
        public ReviewVerdict verdict;
        public double duration;
        public double cmds;
        /// <summary>How many of them were spent on raccoons (missing: none).</summary>
        public double? pestShots;
        public double unjustified;
        public double driverShots;
        /// <summary>Flags the call raised, for endings that ask for one (left out when there were none).</summary>
        public List<string> flags;
        /// <summary>Rounds or taser darts that hit a civilian.</summary>
        public double civiliansHitByOfficer;
    }

    public sealed partial class SpeakerOfE
    {
        public string who;
        public string civ;
        public double? si;
    }

    public sealed partial class SeatHeadingD
    {
        /// <summary>Cuffed and sitting in the back of the officer's patrol car.</summary>
        public bool? loaded;
    }

    public sealed partial class LightFireF
    {
        public double x;
        public double y;
        public double z;
        /// <summary>The scene's piece this is (it draws its own flames, and the script puts it out).</summary>
        public string piece;
        /// <summary>How far across what is burning is (metres, middle to edge).</summary>
        public double size;
        public string cause;
    }

    public sealed partial class RollF
    {
        public double dice;
    }

    public sealed partial class HowHeEndedR
    {
        public bool cuffed;
        public bool dead;
        public bool injured;
    }

    public sealed partial class LootResult
    {
        public Vec3 at;
        public string what;
    }

    public sealed partial class HitParts
    {
        /// <summary>It is the hand on the end of that forearm.</summary>
        public bool? hand;
        public double r;
        public string zone;
        public string pivot;
        public Vec3 a;
        public Vec3 b;
        /// <summary>The outside of the head: only for a round that misses the head's own zone (see `RIM`).</summary>
        public bool? rim;
    }

    public sealed partial class StreetEntry
    {
        public double top;
        public double bottom;
        public double hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        public bool? old;
        public bool? barefoot;
    }

    public sealed partial class GapCar
    {
        /// <summary>Half its width and length, when it isn't the usual size.</summary>
        public XZ half;
        public Vec3 pos;
        public double yaw;
    }

    public sealed partial class LifeEntry
    {
        /// <summary>Seconds a face lasts before the next.</summary>
        public double? every;
        /// <summary>What the hands or head do as it begins, and now and then while it lasts.</summary>
        public string first;
        public List<string> idle;
        public List<string> faces;
        /// <summary>What they have their eyes on, if it isn't whoever is there.</summary>
        public XZ gaze;
    }

    public sealed partial class ParkedCarWorld
    {
        /// <summary>The incident site the call runs at (null when the level has no sites).</summary>
        public Site site;
        public Level level;
    }

    public sealed partial class ManL
    {
        public double top;
        public double skin;
        public double bottom;
        public double hair;
        public string outfit;
        public string build;
        public string hat;
        public bool? glasses;
        public string hairdo;
        public bool? old;
        public bool? barefoot;
    }

    public sealed partial class MoodCauseRec
    {
        /// <summary>How the main suspect read when the call started (missing in older recordings).</summary>
        public string temper;
    }

    public sealed partial class PatrolGapCalls
    {
        /// <summary>"Domestic disturbance" (the incident title without its story place).</summary>
        public string kind;
        public string state;
        public double? startedAt;
        public double? endedAt;
    }

    public sealed partial class Rest
    {
        public List<ShiftLine> radio;
        public double length;
        /// <summary>Spike Strip mission: what the chase left, the ending it earned, and when to wrap up.</summary>
        public ChaseFacts chase;
        /// <summary>Day, dusk or night, fixed for the whole shift (both co-op players share it).</summary>
        public string time;
        /// <summary>The last call is done and they are on their way back to the station, since `at` (see shiftShape.ts).</summary>
        public Tased home;
        /// <summary>First shift: the moments Sgt. Dozer has already spoken to.</summary>
        public List<string> dozer;
        public double t;
        public double tick;
        public double seed;
        public ShiftOpts opts;
        public bool ended;
        /// <summary>What people on the street have said (see streetTalk.ts).</summary>
        public StreetState street;
        /// <summary>On-view moments (plan P8, see sights.ts): the one showing now, when the next comes, and those seen.</summary>
        public SightNow sight;
        public List<ShiftCall> calls;
        public double nextCallAt;
        /// <summary>When the next car speeds past (an on-view stop you can choose to make).</summary>
        public double nextOnViewAt;
        /// <summary>The speeder out there now, and when it gets away.</summary>
        public FireWaysHats speeder;
        public double? nextSightAt;
        public List<string> sightsSeen;
        public double? sightsDone;
        public string endReason;
        public ChaseEnding chaseEnding;
        public double? wrapAt;
        /// <summary>Free roam: when they were asked whether they mean to sign off, and the call that goes wrong.</summary>
        public FloorLastAsk bye;
        public ShiftGasFire gasFire;
        /// <summary>Ride-along: seconds the skip key has been held.</summary>
        public double? skipHeld;
        /// <summary>Filler radio lines played so far (plan W6).</summary>
        public double? fills;
        /// <summary>Banter whose moment came while the radio was busy: it waits for the next quiet stretch in its window.</summary>
        public ShiftBanterDue banterDue;
    }

    public sealed partial class Rest2
    {
        /// <summary>
        /// The officer the sim is acting for right now. Between ticks it is always `officers[0]` (the
        /// host, or the only player); `stepAll` points it at each player in turn, and at the officer
        /// nearest the suspect while the suspect and bystanders think.
        /// </summary>
        public Officer officer;
        /// <summary>Which arm a round went into, by the same ids: it hangs from then on (see `bleed.ts`).</summary>
        public Table<string> arms;
        /// <summary>Pieces of the call's scene that acts have changed, by id. Replaced, never edited: frames share it.</summary>
        public Table<PieceState> pieces;
        /// <summary>Who has been dragged out of it, and by which officer (`driver/pull.ts`).</summary>
        public DriverPullPull pull;
        /// <summary>Faces and gestures of everyone who is neither a suspect nor a bystander, by name (see `others.ts`).</summary>
        public Table<OtherBody> acting;
        /// <summary>Acting out a scene: who said yes to being filmed, and the time left.</summary>
        public ActState act;
        /// <summary>Backup called on the radio (see `backup.ts`), once it has been.</summary>
        public BackupCall backup;
        /// <summary>
        /// The call's main suspect. While `asSuspect` runs an extra suspect's turn, this points at that
        /// extra instead (and `extras` holds the main one in its place), so the suspect code needs no index.
        /// </summary>
        public Driver driver;
        /// <summary>The ambulance called on the radio (see `ems.ts`), once it has been.</summary>
        public EmsCall ems;
        /// <summary>The K9 unit on a traffic stop (see `k9.ts`): undefined until decided, null when there is none.</summary>
        public K9Unit k9;
        /// <summary>Plan 13 step 9: a grab for the officer's gun in progress, and whether one already happened.</summary>
        public GrabState grab;
        /// <summary>The powder, on a call that has some (see `trip.ts`).</summary>
        public TripState trip;
        public FireCrew fireCrew;
        /// <summary>Where the call's scene script has got to, on a call that has one (see `scene.ts`).</summary>
        public SceneState scene;
        /// <summary>Hydrants and fruit stands that were hit, and what came of it (see `mess.ts`).</summary>
        public MessRulesMess mess;
        /// <summary>The pursuit this patrol has been asked to help stop, once there is one.</summary>
        public Pursuit pursuit;
        /// <summary>The time of day this world is set at (from its shift); undefined means night.</summary>
        public string time;
        /// <summary>A long gun has been seen by the suspect, and dispatch has had its say about one (plan L6, once per call).</summary>
        public bool? longGunSeen;
        /// <summary>Plan 13 step 8: how hot the call has run (bad shooting in front of people).</summary>
        public HeatState heat;
        /// <summary>Plan 13 step 6: this call's wildcard, if one rolled (see `driver/wildcards.ts`).</summary>
        public Wildcard wildcard;
        /// <summary>Room clearing progress, same order as the level's clearable rooms.</summary>
        public List<RoomState> rooms;
        public List<DoorState> doors;
        public List<Civilian> civilians;
        /// <summary>More suspects on the call (`incident.roles.extras`), in content order. Empty on most calls.</summary>
        public List<Driver> extras;
        public List<double> strangers;
        public Mission mission;
        /// <summary>People sneaking out past a big crew, and which of its strangers have come (`crew.ts`).</summary>
        public CrewRulesCrew crew;
        /// <summary>The call's raccoons (see `critters.ts`); missing on a call without any.</summary>
        public Critters critters;
        /// <summary>The drones after a building (see `swarm.ts`); missing on a call without any.</summary>
        public Swarm swarm;
        /// <summary>The drone call's flight and the two running from it (see `fpv.ts`).</summary>
        public Fpv fpv;
        /// <summary>Twists secretly rolled for this run.</summary>
        public List<string> twists;
        /// <summary>Whose turn it is: 0 = the main suspect, n = `extras[n - 1]`. Always 0 between ticks.</summary>
        public double si;
        public Smoke smoke;
        /// <summary>Whoever is getting up off the ground, since when and where (`rising.ts`).</summary>
        public Table<RisingRulesRising> rising;
        /// <summary>Limp bodies of everyone who is not a suspect, by the id a round finds them by (see `bodies.ts`).</summary>
        public Table<Fallen> bodies;
        /// <summary>Knocked off balance and stumbling, by the same ids (see `carHit.ts`).</summary>
        public Table<Reel> reels;
        /// <summary>Everybody else in the bar fight (`driver/pile.ts`).</summary>
        public DriverPilePile pile;
        /// <summary>People taking each other down (`tumble.ts`): how many so far, and till when.</summary>
        public WorldDomino domino;
        /// <summary>Which leg a car or a round hurt, and until when they limp on it, by the same ids (see `carHit.ts`).</summary>
        public Table<WorldLimps> limps;
        /// <summary>Who else is bleeding, by the same ids: how fast, and the drops they have left (see `bleed.ts`).</summary>
        public Table<Bleeding> bleeds;
        /// <summary>When each of them last thumped against a car (see `limpCars.ts`).</summary>
        public Table<double?> thumps;
        /// <summary>How many people have gone down by taser: which fall is dealt next (`ragdoll/tase.ts`).</summary>
        public double? tases;
        /// <summary>Where they were and how fast they were going, so a runner who is hit carries on (see `bodies.ts`).</summary>
        public Table<Going> going;
        /// <summary>Where everybody was last seen and which way round (`shown.ts`).</summary>
        public Table<ShownRulesShown> shown;
        /// <summary>Who jumped at which noise lately, and where they are looking for it (`jolts.ts`).</summary>
        public Jolts jolts;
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
        public double t;
        public double tick;
        /// <summary>Town secrets: seconds held at a `stand`/`light` one, and presses on a multi-press one, by id.</summary>
        public Table<double?> secretT;
        public bool? longGunRadioed;
        public double seed;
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
        /// <summary>Every officer on the call, host first. A solo run has one.</summary>
        public List<Officer> officers;
        /// <summary>The officer whose turn is being run when events made now are tagged with them (0: none, or the host).</summary>
        public double oiTag;
        /// <summary>Who is speaking and what is waiting to be said (see dialogue/floor.ts).</summary>
        public DialogueFloorFloor floor;
        public GroundGun groundGun;
        public List<SimEvent> events;
        public List<TypesFrame> frames;
        /// <summary>Twists that have already fired.</summary>
        public List<string> twistsFired;
        public bool? grabDone;
        /// <summary>Seconds each officer has stood too close to a fighty suspect (grab.ts). Kept on the world so a join or resync restores it.</summary>
        public List<double> grabClose;
        public Procedure proc;
        /// <summary>Things alight or smoking, what has been shot at, and the fire department once it is called.</summary>
        public List<Fire> fires;
        public List<FireLine> fireLines;
        public FireWays fireWays;
        public FireWatch fireWatch;
        /// <summary>An officer radioed for him, and what dispatch said; and what a runner threw (see `k9Find.ts`).</summary>
        public string k9Asked;
        /// <summary>Small jokes already told this shift, when the mayor's office rings, and that you drove here yourself (townJokes.ts).</summary>
        public List<string> told;
        public double? mayorCallsAt;
        public bool? drove;
        public Tossed tossed;
    }

    public sealed partial class BestFallRecs
    {
        public List<TypesFrame> frames;
        public double duration;
    }

    public sealed partial class ViewScoreO
    {
        public Vec3 pos;
        public double yaw;
        public bool alive;
        public double pitch;
        /// <summary>On the ground, able to be got back up (the officer's `down`).</summary>
        public bool? lying;
    }

    public sealed partial class PlanBestRecs
    {
        public List<SimEvent> events;
        public List<TypesFrame> frames;
        public double duration;
    }

    public sealed partial class PickMomentsRec
    {
        public List<SimEvent> events;
        public double duration;
    }

    public sealed partial class BestSpeedP
    {
        /// <summary>Shown at `FALL_SPEED`.</summary>
        public List<double> slow;
    }

    public sealed partial class BestSecondsP
    {
        public double end;
        public double start;
        /// <summary>Shown at `FALL_SPEED`.</summary>
        public List<double> slow;
    }

    public sealed partial class DogCutRec
    {
        public double seed;
        public List<SimEvent> events;
        public List<TypesFrame> frames;
        public double duration;
    }

    public static class SharedSchemas
    {
        /// <summary>The moments `pain` in a call has lines for (`held`: fighting or pinned on the ground).</summary>
        public static readonly List<string> PAIN_KINDS = new List<string> {
            "shot",
            "hit",
            "tased",
            "sprayed",
            "held",
            "running",
            "charging",
            "givesUp",
            "scared",
        };

        public static readonly List<string> FURNITURE_KINDS = new List<string> {
            "sofa",
            "armchair",
            "table",
            "chair",
            "bed",
            "counter",
            "fridge",
            "stove",
            "tv",
            "shelf",
            "dresser",
            "toilet",
            "bathtub",
            "sink",
            "coffeeTable",
            "washers",
        };

        /// <summary>Current level file version. Older files are upgraded by `loadLevel`.</summary>
        public const double LEVEL_VERSION = 1;

        public static readonly List<string> TALK_IDS = new List<string> {
            "license",
            "weapons",
            "whose",
            "calm",
            "explain",
            "arrest",
            "warn",
            "ticket",
            "sobriety",
        };

        /// <summary>Talk lines only a traffic stop offers, unless a call lists them in its own `talk`.</summary>
        public static readonly List<string> STOP_TALK_IDS = new List<string> { "warn", "ticket", "sobriety" };

        public static readonly List<string> RADIO_IDS = new List<string> {
            "backup",
            "plate",
            "ems",
            "shotsFired",
            "runLicense",
            "laptop",
            "k9",
            "ammo",
            "repair",
        };

        /// <summary>Radio lines only a traffic stop offers, unless a call lists them in its own `radio`.</summary>
        public static readonly List<string> STOP_RADIO_IDS = new List<string> { "runLicense", "laptop" };

        public static readonly List<string> CIVILIAN_BEHAVIORS = new List<string> {
            "calm",
            "panic",
            "freeze",
            "film",
            "refuse",
        };

        /// <summary>The long guns a suspect can bring: a shotgun, a rifle, and a belt-fed one.</summary>
        public static readonly List<string> BIG_GUNS = new List<string> { "shotgun", "rifle", "lmg" };

        /// <summary>Ways a call can end well, for the "resolved without force" bonus (see `GradingSchema`).</summary>
        public static readonly List<string> GOOD_ENDINGS = new List<string> {
            "cuffed",
            "aided",
            "ems",
            "talked",
            "warned",
            "ticketed",
        };

        /// <summary>The review lines whose wording a call can replace.</summary>
        public static readonly List<string> GRADING_WORDS = new List<string> {
            "explained",
            "notExplained",
            "weapons",
            "searched",
            "notSearched",
            "resolved",
        };

        /// <summary>Shootout personalities: the default hides and peeks; a rusher charges; a holdout never gives ground.</summary>
        public static readonly List<string> SHOOTER_STYLES = new List<string> { "rusher", "holdout" };

        /// <summary>Everyone who can speak in a call's scenes.</summary>
        public static List<string> SceneCast(ISceneCastInc inc) =>
            new List<string> {
                "officer",
                "driver",
                "dispatch",
                "unit14",
                Js.Spread((inc.roles.extras ?? new List<object>()).Map((_, i) => $"extra{Js.Str(i + 1)}")),
                Js.Spread((inc.civilians ?? new List<ISceneCastIncCivilians>()).ConvertAll(c => c.id)),
            };

        /// <summary>Everything wrong with a scene, as the reader of `content/` says it.</summary>
        public static List<string> ScriptFaults(SceneScript s)
        {
            return SharedScene.SceneFaults(s).ConvertAll(m => $"scene {s.id}: {m}");
        }

        /// <summary>Everything wrong with a call that its parts can't show on their own.</summary>
        public static List<string> IncidentFaults(IIncident inc)
        {
            var @out = new List<string>();
            bool Has(string id) => inc.civilians?.Exists(c => c.id == id) == true;
            var missing = new List<string>((inc.crew?.strangers ?? new List<string>()).FindAll(
                id => id != "any"
                && !Has(id)
            )) {
                Js.Spread((inc.crew?.sneaks ?? new List<IncidentCrewSneaks>()).FlatMap(
                    s => new List<string> {
                        s.who,
                        Js.Spread(s.gone != null ? new List<string> { s.gone.who } : new List<string>()),
                    }
                ).FindAll(id => !Has(id))),
                Js.Spread((inc.crew?.finds ?? new List<Find>()).ConvertAll(
                    f => f.piece
                ).FindAll(p => inc.stage?.pieces?.Exists(x => x.id == p) != true)),
            };
            foreach (var id in missing) @out.Add($"crew: there is no \"{id}\" on this call");
            var people = SceneCast((ISceneCastInc)inc);
            foreach (var s in inc.scenes ?? new List<SceneScript>())
            {
                var names = new List<string> {
                    s.with,
                    Js.Spread(s.nodes.FlatMap(
                        n => n.steps.FlatMap(st => st.say != null ? new List<string> { st.who } : new List<string>())
                    )),
                };
                foreach (var who in new JsSet<string>(names))
                    if (who != null && !people.Contains(who) && !(SharedScene.IsPhoneVoice(who) && who != s.with))
                        @out.Add($"scene {s.id}: nobody here is called \"{who}\"");
            }
            return @out;
        }
    }
}
