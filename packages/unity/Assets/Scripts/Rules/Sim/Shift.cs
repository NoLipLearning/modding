// From packages/sim/src/shift.ts, changed by hand since: converting it again would undo that (tools/unity/rules-check/README.md)
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftCall
    {
        /// <summary>1, 2, 3… in the order dispatch offered them.</summary>
        public double n;
        public string incidentId;
        public string siteId;
        /// <summary>An on-view stop's scene, made where the car pulled over (the map doesn't list it).</summary>
        public Site site;
        /// <summary>"Domestic disturbance" (the incident title without its story place).</summary>
        public string kind;
        /// <summary>The K9 turned up on this one (he comes to one call a shift at most).</summary>
        public bool? k9;
        /// <summary>An officer radioed for him on this one (once a shift, whatever dispatch said).</summary>
        public bool? k9Asked;
        /// <summary>"Alder Court" (from the site id).</summary>
        public string place;
        /// <summary>Where dispatch sends you: the site's street address or landmark (else its place name).</summary>
        public string address;
        /// <summary>Dispatch has repeated an unanswered offer once.</summary>
        public bool? repeated;
        public double seed;
        /// <summary>Story vars pinned for this call (an on-view stop is for speeding).</summary>
        public Table<string> storyVars;
        public string state;
        public double offeredAt;
        public double? acceptedAt;
        /// <summary>En-route updates dispatch has passed on during the drive.</summary>
        public double? updates;
        public ShiftCallExchange exchange;
        /// <summary>The call's details, for dispatch to give on the drive (then `briefed`: the scene skips them).</summary>
        public string brief;
        public bool? briefed;
        public double? startedAt;
        public double? endedAt;
        /// <summary>When everyone was first (or last told they were) far from the open call, and whether dispatch has said so.</summary>
        public double? awaySince;
        public bool? awayTold;
        /// <summary>Where to go: the site's start point.</summary>
        public Vec3 at;
        /// <summary>The shift's big one, its finale (see shiftShape.ts).</summary>
        public bool? big;
        /// <summary>Fog of Paperwork: what dispatch said, when it was not quite the truth (`kind` and `address` are real).</summary>
        public ITold told;
        /// <summary>
        /// How it went. `ia`: Internal Affairs' verdict and the department's cover story, shown the moment
        /// the call ends on patrol (Dec 20, Eric: the payoff used to wait for the shift report).
        /// </summary>
        public ShiftCallResult result;
        /// <summary>The call's recording, for its incident video.</summary>
        public Recording recording;
        /// <summary>
        /// What happened on the call, kept apart from `recording` because a co-op snapshot drops
        /// recordings: a player who joins later must still hear the same after-call radio.
        /// </summary>
        public List<string> happened;
        /// <summary>What people will have heard about it, and whether somebody has brought it up (dialogue/heardOf.ts).</summary>
        public string deed;
        public bool? broughtUp;
        /// <summary>The first-shift call is set up to be easy and funny: a pinned driver, always compliant.</summary>
        public ShiftCallPinned pinned;
        /// <summary>A pursuit to stop with a spike strip: it plays out on the patrol map (see `pursuit.ts`).</summary>
        public bool? pursuit;
        /// <summary>A car on the patrol map this call is staged around: it leaves the map when the call starts.</summary>
        public string carId;
    }

    public sealed partial class ShiftCallExchange
    {
        public string key;
        public double at;
        public bool? replied;
    }

    public sealed partial class ShiftCallResult
    {
        public string grade;
        public double score;
        public string outcome;
        public ShiftCallResultIa ia;
    }

    public sealed partial class ShiftCallResultIa
    {
        public string consequence;
        public string memo;
        public string cover;
    }

    public sealed partial class ShiftCallPinned
    {
        public string personality;
        public string record;
    }

    /// <summary>What dispatch and the officers say on the radio during the shift (not during a call).</summary>
    public sealed partial class ShiftLine
    {
        public double t;
        public string who;
        public string text;
        /// <summary>For a passer-by's line (`local`): what the captions call them.</summary>
        public string name;
        /// <summary>Where a passer-by stood as they said it, and the slot whose voice and mouth it is (streetTalk.ts).</summary>
        public Vec3 at;
        public string slot;
    }

    public sealed partial class ShiftOpts
    {
        public double seed;
        /// <summary>The calls dispatch can send; each runs at any site of the map that fits its kind.</summary>
        public List<IIncident> incidents;
        /// <summary>Shift length in seconds (default 30 minutes, 15 on a first shift).</summary>
        public double? length;
        /// <summary>
        /// A new player's first Patrol Shift (solo, never a Daily): the first call comes within seconds,
        /// is always an easy and funny traffic stop, and the shift is 15 minutes long.
        /// </summary>
        public bool? firstShift;
        /// <summary>One of a new player's first three shifts: shorter gaps between calls (plan W6).</summary>
        public bool? early;
        /// <summary>Officer names, host first (default one officer, "Unit 12").</summary>
        public List<string> names;
        public string driverMode;
        public object twists;
        public Equipment equipment;
        public RagdollStyle ragdoll;
        /// <summary>Modifiers in force for the whole shift (see `modifiers.ts`).</summary>
        public List<string> mods;
        /// <summary>The UTC date ("YYYY-MM-DD") when this is a Daily Shift; only a label for the sim.</summary>
        public string daily;
        /// <summary>The time of day, when the player picked one; otherwise it is rolled from the seed.</summary>
        public string time;
        /// <summary>
        /// The ride-along: this incident's tutorial steps run the shift (see rideAlong.ts). Dispatch sends
        /// only its one call, nothing else happens on the radio, and the shift ends when that call does.
        /// </summary>
        public IIncident tutorial;
        /// <summary>The spike-strip pursuit: `always` asks for it as the first call, `never` leaves it out (default: now and then).</summary>
        public string spike;
        /// <summary>
        /// The Spike Strip mission: the pursuit comes out within seconds, nothing else is sent, and the
        /// shift ends once the chase (and the driver after it) is dealt with, with a named ending.
        /// </summary>
        public bool? pursuitRun;
        /// <summary>No clock and nothing you have to do (see freeRoam.ts). Always in the evening for now.</summary>
        public bool? freeRoam;
    }

    public sealed partial class Shift
    {
        public double t;
        public double tick;
        public double seed;
        public Rng rng;
        public Level level;
        public ShiftOpts opts;
        /// <summary>Day, dusk or night, fixed for the whole shift (both co-op players share it).</summary>
        public string time;
        public double length;
        /// <summary>The quiet world between calls.</summary>
        public World patrol;
        /// <summary>The call under way, when the officers are on scene.</summary>
        public World call;
        public List<ShiftCall> calls;
        public double nextCallAt;
        /// <summary>When the next car speeds past (an on-view stop you can choose to make).</summary>
        public double nextOnViewAt;
        /// <summary>The speeder out there now, and when it gets away.</summary>
        public FireWaysHats speeder;
        /// <summary>On-view moments (plan P8, see sights.ts): the one showing now, when the next comes, and those seen.</summary>
        public SightNow sight;
        public double? nextSightAt;
        public List<string> sightsSeen;
        public double? sightsDone;
        /// <summary>What people on the street have said (see streetTalk.ts).</summary>
        public StreetState street;
        public List<ShiftLine> radio;
        public bool ended;
        public string endReason;
        /// <summary>Spike Strip mission: what the chase left, the ending it earned, and when to wrap up.</summary>
        public ChaseFacts chase;
        public ChaseEnding chaseEnding;
        public double? wrapAt;
        /// <summary>The last call is done and they are on their way back to the station, since `at` (see shiftShape.ts).</summary>
        public Tased home;
        /// <summary>Free roam: when they were asked whether they mean to sign off, and the call that goes wrong.</summary>
        public FloorLastAsk bye;
        public ShiftGasFire gasFire;
        /// <summary>Ride-along: seconds the skip key has been held.</summary>
        public double? skipHeld;
        /// <summary>First shift: the moments Sgt. Dozer has already spoken to.</summary>
        public List<string> dozer;
        /// <summary>Filler radio lines played so far (plan W6).</summary>
        public double? fills;
        /// <summary>Banter whose moment came while the radio was busy: it waits for the next quiet stretch in its window.</summary>
        public ShiftBanterDue banterDue;
    }

    public sealed partial class ShiftGasFire
    {
        public double at;
        public double? told;
        public bool? lit;
    }

    public sealed partial class ShiftBanterDue
    {
        public string text;
        public double until;
    }

    public sealed partial class More
    {
        public double cars;
        public double people;
    }

    public sealed partial class ByDist
    {
        public SpikePoint p;
        public double d;
    }

    public sealed partial class Dist
    {
        public double d;
        public IIncident inc;
        public string siteId;
    }

    public sealed partial class HeardFromResult
    {
        public HeardOf heardOf;
    }

    public sealed partial class Shape16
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

    public static class ShiftRules
    {
        internal static readonly Table<List<string>> JsonAfterCall = Content.Load<Table<List<string>>>("dialogue/afterCall.json");

        /// <summary>
        /// Patrol Shift: one map, the officers on it, a clock, and the calls dispatch sends. Between calls
        /// the officers patrol a quiet world; an accepted call runs as an ordinary call world at its site
        /// (so the AI, review and video work exactly as in a story mission), then they are back on patrol.
        /// Deterministic from the seed and the inputs, like a call, so co-op can run it in lockstep.
        /// </summary>
        /// <summary>Why an on-view stop was made (the traffic stop's `reason` var).</summary>
        public const string ON_VIEW_REASON = "doing 58 in a 35";

        /// <summary>Where a stop of your own is, in the list of calls. Nobody says it.</summary>
        internal const string ON_VIEW = "on view";

        /// <summary>Seconds dispatch waits for an answer before giving the call to another unit.</summary>
        public const double OFFER_FOR = 30;

        /// <summary>Seconds an accepted call can stay unreached before dispatch gives it to another unit.</summary>
        public const double EN_ROUTE_FOR = 240;

        /// <summary>How close (metres) an officer must get to the call's site for it to start.</summary>
        public const double ARRIVE_RADIUS = 15;

        /// <summary>When the first call comes, and the gap after each call ends or is handed off (seconds).</summary>
        internal static readonly List<double> FIRST_CALL = new List<double> { 12, 20 };

        /// <summary>The gap after a call in a new player's first three shifts (plan W6).</summary>
        internal static readonly List<double> EARLY_GAP = new List<double> { 15, 30 };

        /// <summary>
        /// The bottom of the call table (plan W11): one or two endings in the bot's runs, so a new player
        /// would likely see them end the same flat way. Not offered in a player's first three shifts.
        /// </summary>
        public static readonly JsSet<string> LATER_CALLS = new JsSet<string>(new List<string> {
            "room-four",
            "checkout-time",
            "motel-noise",
            "report-an-officer",
        });

        internal static double NextGap(Shift shift)
        {
            if (shift.opts.freeRoam == true) return shift.rng.Range(FreeRoam.ROAM_GAP[0], FreeRoam.ROAM_GAP[1]);
            if (ShiftShape.BigNext(shift, 30) && shift.calls.FromEnd(1)?.state != "handedOff")
                return shift.rng.Range(ShiftShape.REST[0], ShiftShape.REST[1]);
            var g = shift.opts.early == true
            || shift.opts.firstShift == true
                ? EARLY_GAP
                : PatrolGap(shift.calls.ConvertAll<IPatrolGapCalls>(x1 => x1));
            return shift.rng.Range(g[0], g[1]);
        }

        /// <summary>The same on a first shift: a new player should not stand around.</summary>
        internal static readonly List<double> FIRST_SHIFT_CALL = new List<double> { 8, 12 };

        /// <summary>A shift is 15 minutes (Eric, Dec 25), or 30 if you pick the long one.</summary>
        public static readonly double FIRST_SHIFT_LENGTH = 15 * 60;

        public static readonly double SHIFT_LENGTH = 15 * 60;

        public static readonly double LONG_SHIFT_LENGTH = 30 * 60;

        /// <summary>The ride-along has no clock to beat; this is only a backstop.</summary>
        public static readonly double RIDE_ALONG_LENGTH = 60 * 60;

        /// <summary>The first call's driver: one of the funny ones, never a violent record.</summary>
        internal static readonly List<string> FIRST_SHIFT_PERSONALITIES = new List<string> {
            "chief",
            "stoner",
            "streamer",
            "traveler",
        };

        internal static readonly List<string> FIRST_SHIFT_RECORDS = new List<string> {
            "clean",
            "expired",
            "suspended",
        };

        /// <summary>The traffic stop incident a first shift opens with.</summary>
        internal const string FIRST_SHIFT_INCIDENT = "traffic-stop";

        /// <summary>Sgt. Dozer's welcome on a first shift.</summary>
        public const string FIRST_SHIFT_LINE = "Car's right there. F to get in. Take your time, I'm not in a rush.";

        // A breather after a long scene. A handoff or a run of quick calls brings dispatch back sooner.
        public static List<double> PatrolGap(List<IPatrolGapCalls> calls)
        {
            var last = calls.FromEnd(1);
            if (last == null || last.state == "handedOff") return new List<double> { 15, 20 };
            var duration = (last.endedAt ?? 0) - (last.startedAt ?? 0);
            if (duration > 120 || last.kind == "Pursuit") return new List<double> { 24, 30 };
            return duration < 45 ? new List<double> { 15, 20 } : new List<double> { 18, 26 };
        }

        /// <summary>No new calls this close to the end of the shift.</summary>
        internal const double LAST_CALL_BEFORE_END = 90;

        /// <summary>Gap between speeders, and how long one stays catchable (seconds).</summary>
        internal static readonly List<double> ON_VIEW_GAP = new List<double> { 60, 150 };

        internal const double SPEEDER_FOR = 45;

        /// <summary>Ambient cars and pedestrians on the map.</summary>
        /// <summary>Cars and passers-by out on the town: busiest by day, fewest at night (one cap on people, the costly part).</summary>
        internal static readonly Table<double?> TRAFFIC_CARS = new Table<double?> {
            ["day"] = 10,
            ["dusk"] = 9,
            ["night"] = 8,
        };

        internal static readonly Table<double?> PEDESTRIANS = new Table<double?> {
            ["day"] = 12,
            ["dusk"] = 11,
            ["night"] = 10,
        };

        internal static string PlaceName(string siteId) =>
            siteId.SplitBy(Js.Re(@"[-:]", "")).ConvertAll(
                w => w == "st" ? "St" : w.CharOr(0).ToUpperInvariant() + w.Slice(1)
            ).Join(" ");

        /// <summary>The loadout the shift's worlds start with: the options' own, with the modifiers' changes.</summary>
        internal static Equipment EquipmentOf(ShiftOpts opts)
        {
            return Js.Truthy(opts.mods?.Count)
                ? Modifiers.ModEquipment(opts.equipment ?? EquipmentRules.DEFAULT_EQUIPMENT, opts.mods)
                : opts.equipment;
        }

        public static Shift CreateShift(Level level, ShiftOpts opts)
        {
            if (opts.incidents.Count == 0) throw new Exception("a shift needs at least one kind of call");
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(opts.seed, 0x2c1b3c6d), 0));
            var time = (opts.time ?? (opts.freeRoam == true ? "dusk" : null)) ?? SharedTimeOfDay.ShiftTime(
                opts.seed,
                new ShiftTimeO { mods = opts.mods != null ? opts.mods : null, firstShift = opts.firstShift == true }
            );
            var tut = opts.tutorial;
            var patrol = WorldRules.CreateWorld(
                level,
                (IIncident)tut ?? opts.incidents[0],
                new WorldOpts {
                    seed = opts.seed,
                    time = time,
                    driverMode = "comply",
                    patrol = true,
                    rideAlong = tut != null ? true : (bool?)null,
                    freeRoam = opts.freeRoam == true ? true : (bool?)null,
                    crowds = opts.crowds,
                    crowd = opts.crowd,
                    mods = Js.Truthy(opts.mods?.Count) ? opts.mods : null,
                    equipment = EquipmentOf(opts) != null ? EquipmentOf(opts) : null,
                    ragdoll = opts.ragdoll != null ? opts.ragdoll : null,
                }
            );
            var names = Js.Truthy(opts.names?.Count) ? opts.names : new List<string> { "Unit 12" };
            patrol.officer.name = names[0];
            foreach (var name in names.Slice(1)) WorldRules.AddOfficer(patrol, name);
            // One patrol car for the unit, parked where the map says (else beside the start point).
            var p0 = level.points["playerStart"];
            var carAt = level.points["patrolCarStart"] ?? new Vec3(p0) { x = p0.x - 1.6 };
            patrol.cars.Add(VehicleRules.NewCar("unit", carAt, 0));
            SecondCar(patrol);
            // Everyone starts the shift looking at the car they are about to get into.
            foreach (var o in patrol.officers.Each())
                o.yaw = SharedMath.WrapAngle(V8.Atan2(-(carAt.x - o.pos.x), -(carAt.z - o.pos.z)));
            var works = tut != null
            || opts.firstShift == true
            || opts.pursuitRun == true
                ? null
                : RoadworkRules.RollRoadwork(level, opts.seed);
            if (works != null) patrol.roadwork = works;
            var more = opts.freeRoam == true
                ? new More { cars = FreeRoam.ROAM_CARS, people = FreeRoam.ROAM_PEOPLE }
                : new More { cars = 0, people = 0 };
            Traffic.SpawnAmbient(patrol, TRAFFIC_CARS[time].Value + more.cars, PEDESTRIANS[time].Value + more.people);
            if (opts.crowds == true) Gather.Strollers(patrol, (int)Math.Round(Gather.STREETS * Gather.Of(patrol)));
            Residents.SpawnResidents(patrol);
            RoadworkRules.HireWorkers(patrol);
            var first = opts.firstShift == true;
            var shift = new Shift {
                t = 0,
                tick = 0,
                seed = opts.seed,
                rng = rng,
                level = level,
                opts = opts,
                time = time,
                length = opts.length ?? (opts.pursuitRun == true
                    ? PURSUIT_RUN_LENGTH
                    : tut != null
                        ? RIDE_ALONG_LENGTH
                        : first
                            ? FIRST_SHIFT_LENGTH
                            : opts.freeRoam == true ? FreeRoam.FREE_ROAM_LENGTH : SHIFT_LENGTH),
                patrol = patrol,
                call = null,
                calls = new List<ShiftCall>(),
                nextCallAt = tut != null
                    ? double.PositiveInfinity
                    : opts.pursuitRun == true
                        ? PURSUIT_RUN_CALL
                        : rng.Range(
                            Js.Let(first
                                ? FIRST_SHIFT_CALL
                                : opts.freeRoam == true ? FreeRoam.ROAM_FIRST : FIRST_CALL, out var t1)[0],
                            t1[1]
                        ),
                nextOnViewAt = tut != null
                || opts.pursuitRun == true
                    ? double.PositiveInfinity
                    : rng.Range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]),
                speeder = null,
                radio = new List<ShiftLine>(),
                ended = false,
                endReason = "",
            };
            if (first && tut == null) Say(shift, "sergeant", FIRST_SHIFT_LINE);
            return shift;
        }

        /// <summary>The world the officers are in right now: the call on scene, else the patrol world.</summary>
        public static World ShiftWorld(Shift shift)
        {
            return shift.call ?? shift.patrol;
        }

        /// <summary>The call dispatch is offering or the officers are driving to, if any.</summary>
        public static ShiftCall PendingCall(Shift shift)
        {
            var c = shift.calls.FromEnd(1);
            return c != null && (c.state == "offered" || c.state == "enRoute") ? c : null;
        }

        /// <summary>One tick of the shift, with one input per officer.</summary>
        public static void StepShift(Shift shift, List<PlayerInput> inputs)
        {
            if (shift.ended) return;
            shift.t += Types.DT;
            shift.tick += 1;
            var tutorial = shift.opts.tutorial != null;
            if (tutorial) inputs = RideAlong.RideAlongTick(shift, inputs);
            FirstShift.DozerTick(shift, text => Say(shift, "sergeant", text));
            if (shift.call != null)
            {
                WorldRules.StepAll(shift.call, inputs);
                if (WorldRules.IsFinished(shift.call)) CloseCall(shift);
                else LeftTheScene(shift);
                return;
            }
            WorldRules.StepAll(shift.patrol, inputs);
            var alive = shift.patrol.officers.FindAll(o => o.alive);
            // Knocked over by a car is a few seconds on the ground, not the end of the shift.
            if (alive.Count == 0 && !shift.patrol.officers.Exists(o => o.away != true && OfficerDown.UpSoon(o)))
            {
                EndShift(shift, "Officer down.");
                return;
            }
            // A call that is ringing or being answered is the job: a car that pulls over for the lights is not
            // a second one (playtest Dec 13: a stop took over a call that was never accepted).
            var busy = PendingCall(shift) != null;
            // Nor does it pull over where there is no stop to run: it was taken out of the street, and nothing came of it.
            shift.patrol.noPullover = busy || RoadsideCall(shift) == null || Roadside(shift) == null;
            var stopped = Traffic.PulledOver(shift.patrol);
            var run = shift.opts.pursuitRun == true;
            if (stopped != null && shift.patrol.noPullover == true)
            {
                // It had already pulled over as the call came in: let it carry on.
                stopped.ai.mode = "drive";
                stopped.ai.behindT = 0;
            }
            else if (stopped != null && !ChaseOn(shift) && !run)
            {
                StartOnView(shift, stopped.id);
                return;
            }
            if (!run) UpdateSpeeder(shift);
            if (run && shift.wrapAt != null && shift.t >= shift.wrapAt.Value)
            {
                EndShift(shift, "Chase over.");
                return;
            }
            Sights.UpdateSights(shift, (who, text, name) => Say(shift, who, text, name));
            if (!tutorial && shift.opts.firstShift != true && !run)
            {
                RadioFollowup(shift);
                var ringing = PendingCall(shift)?.state == "offered";
                var st = shift.street ??= new StreetState {
                    last = -99,
                    said = new List<string>(),
                    met = new List<double>(),
                    heard = new Table<double?>(),
                };
                // Nobody minds hearing one again an hour later; a street with nothing left to say is worse.
                if (shift.opts.freeRoam == true && st.said.Count > 60)
                {
                    st.said = new List<string>();
                    st.met = new List<double>();
                }
                var l = StreetTalk.StreetTalk_(
                    shift.patrol,
                    st,
                    Types.DT,
                    shift.seed,
                    RadioQuiet(shift),
                    ringing
                    || shift.sight != null
                );
                if (l != null)
                    shift.radio.Add(
                        new ShiftLine {
                            t = shift.t,
                            who = "local",
                            text = l.text,
                            at = new Vec3(shift.patrol.walkers[(int)l.wi].pos),
                            slot = StreetTalk.StreetSlot(
                                l.wi,
                                (object)shift.patrol.walkers[(int)l.wi].post?.id ?? shift.patrol.walkers[(int)l.wi].job
                            ),
                        }
                    );
            }
            var quip = tutorial ? null : Modifiers.PartnerQuip(shift.opts.mods, shift.seed, shift.t, Types.DT, 55);
            if (Js.Truthy(quip)) Say(shift, "partner", quip);
            var c = PendingCall(shift);
            if (shift.opts.freeRoam == true)
            {
                FreeRoam.UpdateGasFire(shift, RadioQuiet(shift), (who, text) => Say(shift, who, text));
                // The press of a partner who answered the same call a moment later is not a goodbye.
                var answered = shift.t - (shift.calls.FromEnd(1)?.acceptedAt ?? -99) < FreeRoam.ANSWERED_S;
                double by = c?.state == "offered" || answered ? -1 : inputs.FindIndex(i => i?.answer == true);
                if (FreeRoam.SignedOff(shift, by))
                {
                    EndShift(shift, "End of shift.");
                    return;
                }
            }
            // In the last stretch no call comes out, so an overdue nextCallAt must not hold the radio silent.
            var noMoreCalls = shift.home != null || shift.t >= shift.length - LAST_CALL_BEFORE_END;
            // Idle chatter: only in a quiet stretch, never close to a call coming out or on top of a line.
            var due = Banter.BanterLine(shift.seed, shift.t, Types.DT, shift.time, shift.patrol.officers.Count);
            // Calls come quickly, so a line whose moment lands on a busy radio waits (until its window ends).
            if (Js.Truthy(due))
                shift.banterDue = new ShiftBanterDue {
                    text = due,
                    until = (Math.Floor(shift.t / Banter.BANTER_EVERY) + 1) * Banter.BANTER_EVERY,
                };
            if (shift.banterDue != null && shift.t >= shift.banterDue.until) shift.banterDue = null;
            var chat = shift.banterDue?.text;
            if (Js.Truthy(chat)
                && !tutorial
                && c == null
                && (noMoreCalls
                || shift.nextCallAt - shift.t > 8)
                && RadioQuiet(shift) > 6)
            {
                shift.banterDue = null;
                Say(shift, "dispatch", chat);
            }
            else if (!tutorial
                && c?.state != "offered"
                && (c?.state == "enRoute"
                || noMoreCalls
                || shift.nextCallAt - shift.t > 6)
                && RadioQuiet(shift) > Laughs.FILL_AFTER)
                Say(shift, "dispatch", Laughs.FillLine(shift.seed, (shift.fills = (shift.fills ?? 0) + 1).Value - 1));
            if (c?.state == "offered")
            {
                if (inputs.Exists(i => i?.answer == true))
                {
                    c.state = "enRoute";
                    c.acceptedAt = shift.t;
                    if (c.pursuit == true)
                    {
                        PursuitRules.StartPursuit(
                            shift.patrol,
                            new StartPursuitOpts {
                                point = c.siteId,
                                seed = c.seed,
                                countdown = SpikeCountdown(shift, c),
                            }
                        );
                        Say(shift, "officer", $"{shift.patrol.officers[0].name}, copy. Spikes at {c.address}.");
                    }
                    else
                        Say(
                            shift,
                            "officer",
                            $"{shift.patrol.officers[0].name}, copy. En route to {((ITold)c.told ?? c).address}."
                        );
                }
                else if (tutorial)
                {
                }
                else if (shift.t >= c.offeredAt + OFFER_FOR)
                {
                    c.state = "handedOff";
                    Say(
                        shift,
                        "dispatch",
                        c.pursuit == true
                            ? SPIKE_UNANSWERED
                            : $"Unit 14, take the {c.kind.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")} at {c.address}."
                    );
                    shift.nextCallAt = shift.t + NextGap(shift);
                    if (run)
                    {
                        shift.chase = new ChaseFacts(Chase.ChaseFacts(shift.patrol)) { outcome = "unanswered" };
                        shift.wrapAt = shift.t + 6;
                    }
                }
                else if (shift.opts.freeRoam != true && c.repeated != true && shift.t >= c.offeredAt + OFFER_FOR / 2)
                {
                    c.repeated = true;
                    Say(shift, "dispatch", $"{shift.patrol.officers[0].name}, do you copy?");
                }
            }
            else if (c?.state == "enRoute" && c.pursuit == true)
            {
                // The chase plays out on the patrol map; the call is over when the chase is.
                var p = shift.patrol.pursuit;
                if (p?.phase == "missed" && c.repeated != true)
                {
                    c.repeated = true;
                    c.address = "wherever he ends up";
                }
                if (p == null || p.phase == "over")
                {
                    c.exchange = null;
                    c.state = "done";
                    c.endedAt = shift.t;
                    if (p?.endedAt != null) c.at = new Vec3(p.endedAt);
                    if (run) shift.chase = Chase.ChaseFacts(shift.patrol, p?.startedAt ?? 0);
                    Say(shift, "dispatch", p?.outcome == "spiked" ? SPIKE_DONE : SPIKE_MISSED);
                    // The driver is still there: the aftermath is the next call (plan K5).
                    var after = Aftermath.AftermathCall(shift);
                    if (after != null)
                    {
                        shift.calls.Add(after.call);
                        Say(shift, "dispatch", after.radio);
                    }
                    else if (run) shift.wrapAt = shift.t + 8;
                    else shift.nextCallAt = shift.t + NextGap(shift);
                }
            }
            else if (c?.state == "enRoute")
            {
                if (alive.Exists(o => V8.Hypot(o.pos.x - c.at.x, o.pos.z - c.at.z) <= ARRIVE_RADIUS))
                    StartCall(shift, c);
                else if (tutorial)
                {
                }
                else if (Js.Truthy(c.brief) && c.briefed != true && shift.t >= (c.acceptedAt ?? 0) + BRIEF_AFTER)
                {
                    // The details come on the drive, so the scene starts with the people in it and not the radio.
                    c.briefed = true;
                    Say(shift, "dispatch", c.brief);
                }
                else if (EnRouteDue(shift, c))
                {
                    // A long drive: the caller has more to say (plan W12, livelier drives).
                    var k = (c.updates = (c.updates ?? 0) + 1).Value - 1;
                    Say(shift, "dispatch", Drives.EnRouteLine(shift.seed, c.n, k, c.address));
                }
                else if (shift.t >= shift.length && !ShiftShape.inFinale(shift))
                {
                    // Time's up and they never got there: dispatch cancels and the shift ends.
                    c.state = "handedOff";
                    Say(
                        shift,
                        "dispatch",
                        $"{shift.patrol.officers[0].name}, disregard, Unit 14 will handle. End of shift."
                    );
                    EndShift(shift, "End of shift.");
                    return;
                }
                else if (shift.t >= (c.acceptedAt ?? c.offeredAt) + EN_ROUTE_FOR)
                {
                    c.state = "handedOff";
                    Say(
                        shift,
                        "dispatch",
                        $"{shift.patrol.officers[0].name}, we'll reassign. Unit 14, take the {c.kind.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")} at {c.place}."
                    );
                    shift.nextCallAt = shift.t + NextGap(shift);
                }
            }
            else if (ShiftShape.HeadingHome(shift, shift.length - LAST_CALL_BEFORE_END))
            {
                if (shift.home == null)
                {
                    shift.home = new Tased { at = shift.t };
                    Say(shift, "dispatch", ShiftShape.HOME_LINE);
                }
                else if (ShiftShape.IsHome(shift, inputs.Exists(i => i?.answer == true)))
                {
                    EndShift(shift, "End of shift.");
                    return;
                }
            }
            else if (shift.t >= shift.length && !tutorial)
            {
                EndShift(shift, "End of shift.");
                return;
            }
            else if (shift.t >= shift.nextCallAt && shift.t < shift.length - LAST_CALL_BEFORE_END)
            {
                OfferCall(shift);
            }
        }

        /// <summary>True when an en-route update is due: its time has come and the radio has been quiet a moment.</summary>
        internal static bool EnRouteDue(Shift shift, ShiftCall c)
        {
            var at = Drives.EN_ROUTE_UPDATES.At(c.updates ?? 0);
            if (at == null || c.pursuit == true || c.acceptedAt == null) return false;
            return shift.t >= c.acceptedAt.Value + at.Value && RadioQuiet(shift) > 3;
        }

        /// <summary>How far from the scene (and the suspect) counts as having left it, and how long before dispatch asks.</summary>
        internal const double LEFT_SCENE_M = 70;

        internal const double LEFT_SCENE_S = 30;

        internal const double LEFT_SCENE_AGAIN_S = 60;

        /// <summary>
        /// Everyone wandered or drove off with the call still open: dispatch says so, and says how to close
        /// it, so a new player is never left in limbo. Chasing the suspect is not leaving.
        /// </summary>
        internal static void LeftTheScene(Shift shift)
        {
            var w = shift.call;
            var c = shift.calls.Find(x => x.state == "onScene");
            if (c == null || c.pursuit == true || w.mission.tut != null || w.mission.ended) return;
            bool Far(Officer o, XZ p) => V8.Hypot(o.pos.x - p.x, o.pos.z - p.z) > LEFT_SCENE_M;
            var crew = w.officers.FindAll(o => o.ai == null && o.alive);
            if (crew.Count == 0 || !crew.TrueForAll(o => Far(o, c.at) && Far(o, w.driver.pos)))
            {
                c.awaySince = null;
                return;
            }
            c.awaySince ??= shift.t;
            if (shift.t - c.awaySince.Value < (c.awayTold == true ? LEFT_SCENE_AGAIN_S : LEFT_SCENE_S)) return;
            c.awaySince = shift.t;
            c.awayTold = true;
            Say(
                shift,
                "dispatch",
                $"Unit 12, your {c.kind.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")} at {c.address} is still open. Head back, or call Code 4 to close it out."
            );
        }

        /// <summary>Sums up a finished call's recording into `happened` (small enough to go in a co-op snapshot).</summary>
        public static void NoteWhatHappened(ShiftCall c)
        {
            var ev = c.recording?.events ?? new List<SimEvent>();
            var h = new List<string>();
            if (ev.Exists(e => e.type == "shot")) h.Add("shot");
            if (ev.Exists(e => e.type == "tased" || e.type == "takedown")) h.Add("force");
            if (ev.Exists(e => e.type == "cuffed")) h.Add("custody");
            if (ev.Exists(e => e.type == "radio" && Js.Re(@"requesting backup", "i").IsMatch(e.text))) h.Add("backup");
            c.happened = h;
        }

        /// <summary>Officer radio calls that mean the moment has turned serious.</summary>
        internal static readonly JsSet<string> URGENT_CMDS = new JsSet<string>(new List<string> {
            "shotsFired",
            "backup",
            "ems",
        });

        /// <summary>Gunfire, an officer down, a crash or a shots-fired call on the patrol map in the last `secs` seconds.</summary>
        internal static bool EmergencyLately(Shift s, double secs)
        {
            var from = s.patrol.t - secs;
            for (int i = s.patrol.events.Count - 1; i >= 0; i--)
            {
                var e = s.patrol.events[i];
                if (e.t < from) break;
                if (e.type == "shot"
                    || e.type == "officerDown"
                    || e.type == "stab"
                    || e.type == "crash"
                    || e.type == "carCrash"
                    || e.type == "cmd"
                    && URGENT_CMDS.Has(e.id))
                    return true;
            }
            return false;
        }

        /// <summary>Each exchange belongs to one call. Never hold an offer, a briefing or an emergency behind it.</summary>
        public static void RadioFollowup(Shift s)
        {
            var c = s.calls.FromEnd(1);
            if (c == null
                || s.call != null
                || s.ended
                || s.t >= s.length
                || c.told != null
                || c.state != "done"
                && c.state != "enRoute")
                return;
            var driving = c.state == "enRoute";
            if (driving && (c.pursuit == true || Js.Truthy(c.brief) && c.briefed != true)) return;
            if (!driving && (s.nextCallAt - s.t < 8 || c.endedAt == null)) return;
            var elapsed = s.t - (driving ? c.acceptedAt : c.endedAt).Value;
            if (elapsed < (driving ? 10 : 5) || elapsed > 23 || RadioQuiet(s) < 1.25) return;
            if (c.exchange != null)
            {
                // A joke after "shots fired" is not a joke (ChatGPT repro, Dec 19): drop the reply for good.
                if (c.exchange.replied != true && EmergencyLately(s, s.t - c.exchange.at)) c.exchange.replied = true;
                if (c.exchange.replied == true
                    || s.t - c.exchange.at > 8
                    || !Modifiers.HasMod(s.opts.mods, "rookie")
                    || s.t - c.exchange.at < 3)
                    return;
                if (s.radio.FromEnd(1)?.t != c.exchange.at) return;
                c.exchange.replied = true;
                Say(s, "partner", JsonAfterCall[c.exchange.key][1]);
                return;
            }
            if (EmergencyLately(s, 10)) return;
            string key = null;
            if (driving)
            {
                if (s.patrol.officers.Exists(o => o.alive && V8.Hypot(o.pos.x - c.at.x, o.pos.z - c.at.z) < 65)) return;
                if (c.incidentId == "birch-produce") key = "fruit";
                else if (c.incidentId == "spin-cycle") key = "laundry";
                else if (c.repeated == true) key = "late";
                else if (c.acceptedAt != null && c.acceptedAt.Value - c.offeredAt < 2) key = "fast";
                else return;
            }
            else
            {
                var h = c.happened ?? new List<string>();
                if (c.pursuit == true) key = s.patrol.pursuit?.outcome == "spiked" ? "spikes" : "missed";
                else if (h.Contains("shot")) key = "shots";
                else if (h.Contains("force")) key = "force";
                else if (h.Contains("custody")) key = "custody";
                else if (h.Contains("backup")) key = "backup";
                else key = Js.Truthy(c.n % 2) ? "peace" : "quiet";
            }
            c.exchange = new ShiftCallExchange { key = key, at = s.t };
            Say(s, "dispatch", JsonAfterCall[key][0]);
        }

        internal static double RadioQuiet(Shift shift)
        {
            var last = shift.radio.FromEnd(1);
            return last != null ? shift.t - (last.t + DialogueFloor.LineSeconds(last.text, "dispatch")) : 99;
        }

        /// <summary>How long after "copy, en route" dispatch gives the call's details.</summary>
        internal const double BRIEF_AFTER = 3.5;

        internal static void Say(Shift shift, string who, string text, string name = null)
        {
            shift.radio.Add(
                new ShiftLine { t = shift.t, who = who, text = text, name = Js.Truthy(name) ? name : null }
            );
        }

        internal static void EndShift(Shift shift, string reason)
        {
            shift.ended = true;
            if (shift.opts.pursuitRun == true)
                shift.chaseEnding = Chase.ChaseEnding(shift.chase ?? Chase.ChaseFacts(shift.patrol));
            shift.endReason = reason;
            foreach (var c in shift.calls) if (c.state == "offered" || c.state == "enRoute") c.state = "handedOff";
            var bye = shift.time == "night" ? "Good night." : "Go home.";
            Say(shift, "dispatch", reason == "End of shift." ? $"All units, shift change. {bye}" : reason);
        }

        /// <summary>Picks a kind of call and a free site that fits it, and puts it out on the radio.</summary>
        /// <summary>Whether a pursuit is on its way through the patrol map.</summary>
        internal static bool ChaseOn(Shift shift) =>
            shift.patrol.pursuit != null
            && shift.patrol.pursuit.phase != "over";

        public const string SPIKE_UNANSWERED = "All units, forget the pursuit. He stopped. He hit a building.";

        public const string SPIKE_DONE = "All units, pursuit's over, he's stopped. Who was that? That was good.";

        public const string SPIKE_MISSED = "All units, pursuit's over. He stopped on his own. Fire's on the way.";

        /// <summary>How the chasing unit asks for help ({name}, {what}, {where}).</summary>
        public const string SPIKE_REQUEST = "{name}, it's Unit 14. We're behind {what}, he won't stop. Can you get spikes across {where}? You got about a minute.";

        /// <summary>A whole number from the shift's seed, without touching its dice (so other calls stay as they were).</summary>
        internal static double Seeded(double seed, double salt, double n)
        {
            var h = Js.Ushr(Js.Xor32(seed, Js.Imul(salt + 1, 2654435761d)), 0);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 16)), 2246822507d);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 13)), 3266489909d);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 16)), 0) % n;
        }

        /// <summary>
        /// Whether the next call out is the pursuit: at most once a shift, in about one shift in three,
        /// never the first call, and not on the ride-along. On a first shift it is the finale (plan K7):
        /// the call offered once the shift is in its last few minutes, after a couple of ordinary calls.
        /// </summary>
        internal static bool WantsSpike(Shift shift)
        {
            var mode = shift.opts.spike;
            if (shift.opts.pursuitRun == true) return !shift.calls.Exists(c => c.pursuit == true);
            if (mode == "never" || shift.opts.tutorial != null || OpenPoints(shift).Count == 0) return false;
            if (shift.calls.Exists(c => c.pursuit == true)) return false;
            if (mode == "always") return true;
            if (shift.opts.firstShift == true)
                return shift.calls.Count >= FINALE_AFTER
                && shift.length - shift.t <= FINALE_S;
            // One finale in four is the runaway; by day, with fewer big calls to pick from, every other one.
            if (ShiftShape.isShaped(shift))
                return ShiftShape.BigNext(shift)
                && !Js.Truthy(Seeded(shift.seed, 77, shift.time == "day" ? 2 : 4));
            return shift.calls.Count == SpikeCallIndex(shift.seed);
        }

        /// <summary>A first shift's finale: the pursuit comes in the last this-many seconds, after at least this many calls.</summary>
        public const double FINALE_S = 300;

        /// <summary>Spike Strip mission: how long it may run at most, and when the pursuit comes out (s).</summary>
        public static readonly double PURSUIT_RUN_LENGTH = 15 * 60;

        public const double PURSUIT_RUN_CALL = 4;

        public const double FINALE_AFTER = 2;

        /// <summary>Which call of a shift with this seed is the pursuit (0 is the first call), or -1 for none.</summary>
        public static double SpikeCallIndex(double seed) => Seeded(seed, 77, 3) == 0 ? 1 + Seeded(seed, 78, 2) : -1;

        /// <summary>Seconds the player gets: about a minute, more when the spot is a long way off.</summary>
        internal static double SpikeCountdown(Shift shift, ShiftCall c)
        {
            var o = shift.patrol.officers[0].pos;
            var far = V8.Hypot(c.at.x - o.x, c.at.z - o.z);
            return Math.Min(90, Math.Max(PursuitRules.PURSUIT_S, far / 6 + 35));
        }

        /// <summary>The roads a chase can come down this shift: not one that is dug up.</summary>
        internal static List<SpikePoint> OpenPoints(Shift shift) =>
            PursuitRail.SpikePoints(shift.level).FindAll(p => !RoadworkRules.NeedsWorks(shift.patrol.roadwork, p.path));

        /// <summary>The chasing units ask for a spike strip at a point near the player.</summary>
        internal static void OfferSpike(Shift shift)
        {
            var o = shift.patrol.officers[0].pos;
            var byDist = OpenPoints(shift).ConvertAll(
                p => new ByDist { p = p, d = V8.Hypot(p.at.x - o.x, p.at.z - o.z) }
            ).SortJs((a, b) => a.d - b.d);
            var close = byDist.FindAll(x => x.d <= 200);
            var pool = close.Count != 0 ? close : byDist.Slice(0, 1);
            var seed = Seeded(shift.seed, 79 + shift.calls.Count, V8.Pow(2, 31) - 1);
            var point = pool[(int)Seeded(seed, 1, pool.Count)].p;
            shift.calls.Add(
                new ShiftCall {
                    n = shift.calls.Count + 1,
                    incidentId = "spike-intercept",
                    siteId = point.id,
                    kind = "Pursuit",
                    place = point.name,
                    address = point.name,
                    seed = seed,
                    state = "offered",
                    offeredAt = shift.t,
                    at = new Vec3 { x = point.at.x, y = 0, z = point.at.z },
                    pursuit = true,
                    big = shift.opts.firstShift == true || ShiftShape.BigNext(shift) ? true : (bool?)null,
                }
            );
            Say(
                shift,
                "dispatch",
                SPIKE_REQUEST.Replace1(
                    "{name}",
                    shift.patrol.officers[0].name ?? "Unit 12"
                ).Replace1("{what}", PursuitLines.RunnerFor(seed).what).Replace1("{where}", point.name)
            );
        }

        internal static void OfferCall(Shift shift)
        {
            if (WantsSpike(shift))
            {
                OfferSpike(shift);
                return;
            }
            if (shift.opts.pursuitRun == true) return;
            var options = new List<IPacingShape>();
            foreach (var inc in shift.opts.incidents.Each())
                if (SharedTimeOfDay.RunsAt(inc.when, shift.time) && inc.site.kind != Aftermath.AFTERMATH_KIND)
                    foreach (var s in WorldRules.MatchingSites(shift.level, inc))
                        options.Add(new PacingShape { inc = inc, siteId = s.id });
            // A call you have had does not come from dispatch again until the next shift (Eric, Dec 24): the slumped
            // driver came four times in one. Cars you pull over yourself are not dispatch's calls.
            var had = new JsSet<string>(shift.calls.ConvertAll(c => c.incidentId));
            var unseen = options.FindAll(o => !had.Has(o.inc.id));
            if (unseen.Count != 0) options = unseen;
            // A first shift's calls are picked: the easy traffic stop, then one new thing each, close by.
            var opening = shift.opts.firstShift == true && shift.calls.Count == 0;
            if (shift.opts.firstShift == true)
            {
                var o = shift.patrol.officers[0].pos;
                var dist = options.ConvertAll(
                    x =>
                    {
                        var site = shift.level.sites.Find(s => s.id == x.siteId);
                        var p = site.points?["playerStart"] ?? shift.level.points["playerStart"];
                        return new Dist(x) { d = V8.Hypot(p.x - o.x, p.z - o.z) };
                    }
                );
                options = FirstShift.FirstShiftOptions(shift, dist).ConvertAll(
                    arg => (IPacingShape)new PacingShape { inc = arg.inc, siteId = arg.siteId }
                );
            }
            // The calls that measure weakest (docs/call-table.md, plan W11) wait until a player's fourth shift.
            if (shift.opts.early == true || shift.opts.firstShift == true)
            {
                var ready = options.FindAll(o => !LATER_CALLS.Has(o.inc.id));
                if (ready.Count != 0) options = ready;
            }
            // A laugh in every shift: a loud call early, never two dry ones in a row (plan W6).
            var tones = shift.calls.ConvertAll(
                c =>
                {
                    var inc = shift.opts.incidents.Find(i => i.id == c.incidentId);
                    return inc != null ? Laughs.ToneOf((IToneOfInc)inc) : "wry";
                }
            );
            var gas = shift.opts.freeRoam == true
            && !had.Has("pump-dispute")
                ? FreeRoam.GasCall(shift, options)
                : new List<IPacingShape>();
            options = ShiftShape.ShapeOptions(
                shift,
                ShiftShape.BigNext(shift) || gas.Count != 0 ? options : Laughs.ToneOptions(tones, options)
            );
            if (gas.Count != 0) options = gas;
            // Pacing (plan P8): no kind or place twice running, and spread over the town's districts. A first
            // shift keeps its picked, close-by calls and only avoids the same place twice.
            var last = shift.calls.FromEnd(1)?.siteId;
            var fresh = options.FindAll(o => o.siteId != last);
            var earlier = shift.calls.ConvertAll(
                c => new PacedCall {
                    kind = c.kind,
                    siteId = c.siteId,
                    district = Pacing.DistrictOf(shift.level, c.siteId),
                }
            );
            // The finale goes where it goes: spreading it over the town sent the same far district every night.
            var pool = shift.opts.firstShift == true
            || ShiftShape.BigNext(shift)
                ? (fresh.Count != 0 ? fresh : options)
                : Pacing.PaceOptions(shift.level, earlier, options);
            if (pool.Count == 0)
            {
                shift.nextCallAt = shift.t + 60;
                return;
            }
            var part1 = shift.rng.Pick(pool);
            if (Protest.Due(shift) && options.Find(o => Protest.IsCall(o.inc.id)) is { } march) part1 = march;
            var inc1 = part1.inc;
            var siteId = part1.siteId;
            var site1 = shift.level.sites.Find(s => s.id == siteId);
            var at = site1.points?["playerStart"] ?? shift.level.points["playerStart"];
            var call = new ShiftCall {
                n = shift.calls.Count + 1,
                incidentId = inc1.id,
                siteId = siteId,
                kind = Pacing.CallKind(inc1),
                place = PlaceName(siteId),
                address = site1.address ?? PlaceName(siteId),
                seed = Math.Floor(shift.rng.Next() * V8.Pow(2, 31)),
                state = "offered",
                offeredAt = shift.t,
                at = new Vec3(at),
                big = ShiftShape.BigNext(shift) ? true : (bool?)null,
            };
            if (Protest.IsCall(inc1.id)) Protest.Sent(call);
            if (opening && inc1.id == FIRST_SHIFT_INCIDENT)
            {
                var known = FIRST_SHIFT_PERSONALITIES.FindAll(
                    id => DriverPersonality.PERSONALITIES.Exists(p => p.id == id)
                );
                call.pinned = new ShiftCallPinned {
                    personality = shift.rng.Pick(known.Count != 0 ? known : FIRST_SHIFT_PERSONALITIES),
                    record = shift.rng.Pick(FIRST_SHIFT_RECORDS),
                };
            }
            if (Modifiers.HasMod(shift.opts.mods, "fog"))
            {
                var told = Modifiers.FogTold(call.kind, call.address, shift.rng.Next(), shift.rng.Next());
                if (told != null) call.told = told;
            }
            // The briefing can be given on the drive when it needs nothing the scene has yet to roll (a name,
            // a plate) and the fog has not changed what dispatch says.
            var first = inc1.dispatch.At(0)?.text;
            if (first?.Contains("{address}") == true && call.told == null && shift.opts.tutorial == null)
            {
                var text = first.Replace1("{address}", Protest.IsCall(inc1.id) ? call.address : site1.address ?? "your location");
                if (!text.Contains("{")) call.brief = text;
            }
            shift.calls.Add(call);
            var heard = (ITold)call.told ?? call;
            Say(
                shift,
                "dispatch",
                $"{shift.patrol.officers[0].name}, {heard.kind.ToLowerInvariant()} at {heard.address}. Can you take it?"
            );
        }

        /// <summary>What an officer carries from one world into the next; timers are per world and start fresh.</summary>
        internal static void Carry(Officer from, Officer to)
        {
            to.pos = new Vec3(from.pos);
            to.yaw = from.yaw;
            to.pitch = from.pitch;
            to.crouch = from.crouch;
            to.hp = from.hp;
            // Only winded, they get their feet back on the way in: the new world has no clock for it.
            to.alive = from.alive || OfficerDown.UpSoon(from);
            // A long gun goes back in the trunk at the end of every call (plan 08, L2).
            to.weapon = from.weapon == 4 ? 0 : from.weapon;
            to.ammo = from.ammo;
            to.mags = from.mags;
            to.taser = from.taser;
            to.taserSpares = from.taserSpares;
            to.pepper = from.pepper;
            to.fl = from.fl;
            if (from.name != null) to.name = from.name;
            if (from.strip == true) to.strip = true;
            else to.strip = null;
            if (from.away == true) to.away = true;
            else to.away = null;
        }

        /// <summary>The K9 comes to one call a shift at most, and never on a first shift or the ride-along.</summary>
        internal static bool NoDog(Shift shift) =>
            shift.opts.firstShift == true
            || shift.opts.tutorial != null
            || shift.calls.Exists(c => c.k9 == true);

        /// <summary>And he can be radioed for once a shift, on top of the visit he makes by himself.</summary>
        internal static bool NoAsking(Shift shift) =>
            shift.opts.firstShift == true
            || shift.opts.tutorial != null
            || shift.calls.Exists(c => c.k9Asked == true);

        /// <summary>The latest thing they did that nobody has brought up yet, for somebody at the next call.</summary>
        internal static HeardFromResult HeardFrom(Shift shift)
        {
            if (shift.calls.FindAll(c => c.broughtUp == true).Count >= DialogueHeardOf.HEARD_MAX)
                return new HeardFromResult();
            var c1 = shift.calls.FindAll(x => Js.Truthy(x.deed) && x.broughtUp != true).FromEnd(1);
            return c1 != null
                ? new HeardFromResult { heardOf = new HeardOf { deed = c1.deed, call = c1.incidentId, n = c1.n } }
                : new HeardFromResult();
        }

        /// <summary>The camera's clock in a shift, in seconds of the day: it starts at 14:05, 19:05 or 23:55 and only counts on. Past midnight it is over 86400.</summary>
        public static double DayClock(Shift shift) =>
            (shift.time == "day" ? 14 * 60 + 5 : shift.time == "dusk" ? 19 * 60 + 5 : 23 * 60 + 55) * 60 + shift.t;

        internal static void StartCall(Shift shift, ShiftCall c)
        {
            Ems.EndPatrolEms(shift.patrol);
            var tut = shift.opts.tutorial?.id == c.incidentId ? (IIncident)shift.opts.tutorial : null;
            var inc = (IIncident)tut ?? shift.opts.incidents.Find(i => i.id == c.incidentId);
            var w = WorldRules.CreateWorld(
                shift.level,
                inc,
                Js.Make(new WorldOpts {
                    seed = c.seed,
                    time = shift.time,
                    inShift = true,
                    startClock = DayClock(shift),
                    handsOn = shift.patrol.opts.handsOn,
                    crowds = (shift.patrol.opts as WorldOpts)?.crowds,
                    crowd = (shift.patrol.opts as WorldOpts)?.crowd,
                    briefed = c.briefed == true ? true : (bool?)null,
                    storyVars = c.storyVars != null ? c.storyVars : null,
                    driverMode = tut != null
                        ? "asHappened"
                        : c.pinned != null ? "comply" : shift.opts.driverMode ?? "random",
                    twists = tut != null || c.pinned != null ? (object)"none" : (object)shift.opts.twists ?? "random",
                    personality = c.pinned != null ? c.pinned.personality : null,
                    record = c.pinned != null ? c.pinned.record : null,
                }, o1 =>
                {
                    if (!(tut != null)) {
                        o1.Assign(HeardFrom(shift));
                    }
                    if (c.site != null) {
                        o1.siteDef = c.site;
                    } else {
                        o1.site = c.siteId;
                    }
                    if (Js.Truthy(shift.opts.mods?.Count)) {
                        o1.mods = shift.opts.mods;
                    }
                    if (EquipmentOf(shift.opts) != null) {
                        o1.equipment = EquipmentOf(shift.opts);
                    }
                    if (shift.opts.ragdoll != null) {
                        o1.ragdoll = shift.opts.ragdoll;
                    }
                    if (NoDog(shift)) {
                        o1.k9 = false;
                    }
                    if (NoAsking(shift)) {
                        o1.k9Ask = false;
                    }
                    if (Protest.IsCall(c.incidentId)) {
                        Protest.Opts(o1);
                        (o1.time, o1.k9, o1.k9Ask) = (shift.time, false, false);
                    }
                })
            );
            // A roadside stop has your car in its scene already (behind the stopped car, light bar on):
            // the unit's car becomes that one, and everyone starts on foot at the stop.
            var staged = w.site?.adds?.props?.Exists(p => p.id == "patrol") == true;
            shift.patrol.officers.ForAll(
                (o, i) =>
                {
                    if (i > 0) WorldRules.AddOfficer(w, o.name);
                    var to = w.officers[(int)i];
                    var at = new Vec3(to.pos);
                    Carry(o, to);
                    if (staged) to.pos = at;
                }
            );
            if (Protest.On(w)) Protest.Arrived(w);
            if (!staged)
            {
                w.cars = UnitCars(shift).ConvertAll(
                    arg =>
                    {
                        var car = new Shape16(arg);
                        return new Vehicle(car) {
                            pos = new Vec3(car.pos),
                            seats = new List<double>(car.seats),
                            speed = 0,
                        };
                    }
                );
            }
            w.officers.ForAll((o, i) => o.seated = w.cars.Exists(car => car.seats.Contains(i)));
            // A building the pursuit drove into stays smashed through the calls after it (the aftermath is
            // played right in front of it). Times are moved onto the call's clock, so their age carries on.
            if (Js.Truthy(shift.patrol.crashes?.Count))
                w.crashes = shift.patrol.crashes.ConvertAll(
                    k => new WorldCrashes(k) { at = new XZ(k.at), t = k.t - shift.patrol.t + w.t }
                );
            if (shift.patrol.roadwork != null) w.roadwork = new Roadwork(shift.patrol.roadwork);
            MessRules.MoveMess(shift.patrol, w);
            if (shift.patrol.told != null) w.told = new List<string>(shift.patrol.told);
            if (!staged) w.drove = true;
            // A drone on its way comes to the call too, unless the car it is for stays behind.
            if (!staged || shift.patrol.fleet?.jobs.Exists(j => j.kind == "repair") != true)
                FleetRules.MoveFleet(shift.patrol, w);
            if (Js.Truthy(c.carId)) shift.patrol.cars = shift.patrol.cars.FindAll(car => car.id != c.carId);
            c.state = "onScene";
            c.startedAt = shift.t;
            if (c.told != null) Say(shift, "dispatch", Modifiers.FOG_CORRECTION(c.kind, c.address));
            // The ride-along's steps go on from where the drive left them.
            if (tut != null && shift.patrol.mission.tut != null) w.mission.tut = shift.patrol.mission.tut;
            shift.call = w;
        }

        internal static void CloseCall(Shift shift)
        {
            var w = shift.call;
            var c = shift.calls.Find(x => x.state == "onScene");
            // (A march keeps only its last seconds on film, and nobody is arrested: no video of it, and its own words.)
            var march = Protest.On(w);
            var recording = march ? null : Recorder.ToRecording(w);
            var review = march ? null : ReviewRules.ComputeReview(recording);
            c.exchange = null;
            c.state = "done";
            c.endedAt = shift.t;
            c.recording = recording;
            // With no end to it, the oldest films make room (a co-op copy has none of them anyway).
            if (shift.opts.freeRoam == true)
                foreach (var old in shift.calls.FindAll(x => x.recording != null).Slice(0, -FreeRoam.ROAM_VIDEOS))
                    old.recording = null;
            if (w.k9 != null && w.k9.asked != true && w.k9.phase != "waiting") c.k9 = true;
            if (Js.Truthy(w.k9Asked)) c.k9Asked = true;
            if (w.told != null) shift.patrol.told = w.told;
            if (w.roadwork != null) shift.patrol.roadwork.bits = w.roadwork.bits;
            MessRules.MoveMess(w, shift.patrol);
            NoteWhatHappened(c);
            var deed = DialogueHeardOf.DeedOf(w);
            if (Js.Truthy(deed)) c.deed = deed;
            // He never got round to it: the next one may.
            var from = shift.calls.Find(x => x.n == w.opts.heardOf?.n);
            if (from != null && w.scene?.heard != null) from.broughtUp = true;
            c.result = march ? Protest.Result(w) : new ShiftCallResult {
                grade = review.grade,
                score = review.score,
                outcome = review.outcome,
                ia = review.ia != null
                    ? new ShiftCallResultIa {
                        consequence = review.ia.consequence,
                        memo = review.ia.memo,
                        cover = review.ia.cover,
                    }
                    : null,
            };
            // The backup officer and his car stay at the scene.
            w.officers.ForAll(
                (o, i) =>
                {
                    if (o.ai == null
                    && shift.patrol.officers.At(i) != null) Carry(o, shift.patrol.officers[(int)i]);
                }
            );
            // Anyone who went down is back for the next call (medical leave is short, and fully paid).
            foreach (var o in shift.patrol.officers.Each())
            {
                OfficerDown.BackOnDuty(o, 100);
                // The big can goes back in the trunk.
                if (march) (o.pepper, o.weapon) = (EquipmentRules.DEFAULT_EQUIPMENT.pepper.charges, 0);
            }
            var traffic = shift.patrol.cars.FindAll(car => car.ai != null);
            // Long guns go back in the trunk at the end of every call (plan 08, L2).
            foreach (var car in w.cars.Each()) car.guns = null;
            // Nor does an ambulance that was about to go up take that with it into the next one.
            foreach (var car in w.cars.Each()) car.fuse = null;
            // The car they had stopped goes with the call, wherever it has rolled to.
            // (An officer still sat in the ambulance keeps it until the next one: somebody has to bring it back.)
            var ours = w.cars.FindAll(
                car => !new List<string> { Backup.BACKUP_CAR, Points.STOP_CAR, Points.PASSING }.Contains(car.id)
                && (car.ambulance != true
                || car.crewed != true
                && car.seats.Exists(s => s >= 0))
            );
            if (ours.Count != 0) shift.patrol.cars = new List<Vehicle>(ours) { Js.Spread(traffic) };
            else
            {
                // Back from a roadside stop: the unit's car is where the scene's patrol car stood.
                var car = UnitCars(shift).At(0);
                var p = w.level.props.Find(x => x.id == "patrol");
                if (car != null && p != null)
                {
                    car.pos = new Vec3(p.pos);
                    car.yaw = p.rotY ?? 0;
                    car.speed = 0;
                    car.seats = car.seats.ConvertAll(_1 => (double)-1);
                }
            }
            shift.patrol.officers.ForAll((o, i) => o.seated = shift.patrol.cars.Exists(car => car.seats.Contains(i)));
            FleetRules.MoveFleet(w, shift.patrol);
            shift.call = null;
            shift.nextCallAt = shift.t + NextGap(shift);
            if (!shift.patrol.officers.Exists(o => o.alive))
            {
                EndShift(shift, "Officer down.");
                return;
            }
            if (shift.opts.tutorial != null)
            {
                EndShift(shift, "Ride-along done.");
                return;
            }
            if (shift.opts.pursuitRun == true)
            {
                EndShift(shift, "Chase over.");
                return;
            }
            Say(shift, "officer", $"{shift.patrol.officers[0].name}, clear from {(c.place == ON_VIEW ? "the traffic stop" : c.place)}.");
        }

        /// <summary>A cruiser seats two: from this many officers the unit gets a second one (plan O6).</summary>
        public const double SECOND_CAR_AT = 3;

        public const string SECOND_CAR = "unit2";

        /// <summary>Where the second cruiser parks, in the first one's frame: behind, ahead, then either side.</summary>
        internal static readonly List<XZ> SECOND_SPOTS = new List<XZ> {
            new XZ { x = 0, z = -6.2 },
            new XZ { x = 0, z = 6.2 },
            new XZ { x = 3.2, z = 0 },
            new XZ { x = -3.2, z = 0 },
            new XZ { x = 0, z = -9 },
            new XZ { x = 6.4, z = 0 },
            new XZ { x = -6.4, z = 0 },
        };

        /// <summary>
        /// With three or more officers, parks a second cruiser beside the unit's car so nobody is left on
        /// foot. Does nothing when there is one already, the unit has no car here, or no spot fits.
        /// </summary>
        public static bool SecondCar(World w)
        {
            if (w.officers.Count < SECOND_CAR_AT || w.cars.Exists(c => c.id == SECOND_CAR)) return false;
            var first = w.cars.Find(
                c => c.police
                && c.ai == null
                && c.rail == null
                && c.id != Backup.BACKUP_CAR
                && c.ambulance != true
            );
            if (first == null) return false;
            var s = V8.Sin(first.yaw);
            var c1 = V8.Cos(first.yaw);
            var probe = VehicleRules.NewCar(SECOND_CAR, first.pos, first.yaw);
            foreach (var o in SECOND_SPOTS.Each())
            {
                probe.pos = new Vec3 {
                    x = first.pos.x + o.x * c1 + o.z * s,
                    y = first.pos.y,
                    z = first.pos.z - o.x * s + o.z * c1,
                };
                var clear = w.cars.TrueForAll(k => V8.Hypot(k.pos.x - probe.pos.x, k.pos.z - probe.pos.z) > 5.2);
                if (clear && !VehicleRules.CarBlocked(w, probe))
                {
                    w.cars.Add(probe);
                    return true;
                }
            }
            return false;
        }

        /// <summary>The unit's own cars (not the ambient traffic).</summary>
        internal static List<Vehicle> UnitCars(Shift shift)
        {
            return shift.patrol.cars.FindAll(car => car.ai == null && car.rail == null);
        }

        /// <summary>Now and then a car speeds past near the unit; it gets away if nobody lights it up in time.</summary>
        /// <summary>
        /// The traffic stop this shift can run for a car you pull over, if any: one that fits its time, else any. Dispatch only sends you to one
        /// at its hour, but people speed by day too, and what they say at a stop of your own goes with any hour.
        /// </summary>
        internal static IIncident RoadsideCall(Shift shift)
        {
            return shift.opts.incidents.Find(i => i.site.kind == "roadside" && SharedTimeOfDay.RunsAt(i.when, shift.time))
                ?? shift.opts.incidents.Find(i => i.site.kind == "roadside");
        }

        /// <summary>The map's own roadside scene, which is staged round a car you pull over.</summary>
        internal static Site Roadside(Shift shift) => shift.level.sites?.Find(s => s.kinds.Contains("roadside") && s.points?["suspectCar"] != null);

        internal static void UpdateSpeeder(Shift shift)
        {
            var sp = shift.speeder;
            if (sp != null)
            {
                var car = shift.patrol.cars.Find(x => x.id == sp.id);
                if (car?.ai == null || car.ai.mode != "drive" || !car.ai.violator) shift.speeder = null;
                else if (shift.t >= sp.until)
                {
                    car.ai.violator = false;
                    shift.speeder = null;
                    shift.nextOnViewAt = shift.t + shift.rng.Range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]);
                }
                return;
            }
            if (RoadsideCall(shift) == null
                || shift.t < shift.nextOnViewAt
                || PendingCall(shift) != null
                || shift.home != null
                || shift.t >= shift.length - LAST_CALL_BEFORE_END)
                return;
            var o = shift.patrol.officers[0];
            var car1 = Traffic.PickViolator(shift.patrol, o.pos, 12, 70);
            if (car1 == null)
            {
                shift.nextOnViewAt = shift.t + 10;
                return;
            }
            shift.speeder = new FireWaysHats { id = car1.id, until = shift.t + SPEEDER_FOR };
            shift.nextOnViewAt = shift.t + shift.rng.Range(ON_VIEW_GAP[0], ON_VIEW_GAP[1]);
            Say(
                shift,
                "notice",
                "A car just sped past, well over the limit. Turn on your lights (L in the car) to pull it over."
            );
        }

        /// <summary>
        /// A car pulled over for your lights: an on-view traffic stop. The roadside scene from the map's
        /// own roadside site is staged around the stopped car, and the call runs there.
        /// </summary>
        internal static void StartOnView(Shift shift, string carId)
        {
            var inc = RoadsideCall(shift);
            var template = Roadside(shift);
            if (inc == null || template == null) return;
            double i = shift.patrol.cars.FindIndex(c => c.id == carId);
            var car = shift.patrol.cars[(int)i];
            shift.patrol.cars.Splice(i, 1);
            shift.speeder = null;
            var pending = PendingCall(shift);
            if (pending != null)
            {
                pending.state = "handedOff";
                Say(
                    shift,
                    "dispatch",
                    $"Copy your stop. Unit 14, take the {pending.kind.ToLowerInvariant().Replace1(Js.Re(@"^the ", ""), "")} at {pending.address}."
                );
            }
            double n = shift.calls.Count + 1;
            var site = SharedLevel.WithStoppedCar(
                SharedLevel.MoveSite(template, "suspectCar", car.pos, car.yaw, $"onview-{Js.Str(n)}"),
                car.color
            );
            var call = new ShiftCall {
                n = n,
                incidentId = inc.id,
                siteId = site.id,
                site = site,
                kind = "Traffic stop",
                place = ON_VIEW,
                address = ON_VIEW,
                seed = Math.Floor(shift.rng.Next() * V8.Pow(2, 31)),
                storyVars = new Table<string> { ["reason"] = ON_VIEW_REASON, ["stop"] = "patrol" },
                state = "enRoute",
                offeredAt = shift.t,
                acceptedAt = shift.t,
                at = new Vec3(site.points["playerStart"] ?? car.pos),
            };
            shift.calls.Add(call);
            Say(shift, "officer", $"{shift.patrol.officers[0].name}, traffic stop.");
            StartCall(shift, call);
        }
    }
}
