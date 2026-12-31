// From packages/sim/src/chaos.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ChaosProblem
    {
        public string kind;
        /// <summary>The call (incident id), or `shift:&lt;level&gt;` for a patrol shift.</summary>
        public string call;
        public double seed;
        /// <summary>Seconds into the run.</summary>
        public double at;
        public string detail;
    }

    public sealed partial class ChaosResult
    {
        public string call;
        public double seed;
        public bool ended;
        public string endReason;
        public double seconds;
        public string grade;
        /// <summary>The review's outcome line ("Suspect fled"), for counting a call's different endings (plan W11).</summary>
        public string outcome;
        /// <summary>Seconds into the call when someone other than the officer first spoke: the first thing to react to.</summary>
        public double? firstTalk;
        /// <summary>The longest stretch of the call (seconds) with nobody speaking and no radio.</summary>
        public double? quietest;
        public List<ChaosProblem> problems;
    }

    public sealed partial class ChaosOpts
    {
        public double seed;
        /// <summary>Give up (and report `neverEnds`) after this much game time. Default 8 minutes.</summary>
        public double? maxSeconds;
        /// <summary>Run the same seed and inputs a second time and compare. Default false.</summary>
        public bool? checkDeterminism;
        public string driverMode;
        /// <summary>The time of day to run at (default night; a shift without it rolls its own from the seed).</summary>
        public string time;
    }

    public sealed partial class PlayResult
    {
        public IShiftOrWorld x;
        public double ticks;
        public List<string> hashes;
    }

    public sealed partial class Shape10
    {
        public double t;
    }

    public sealed partial class People
    {
        public string what;
        public Vec3 pos;
        public bool up;
    }

    public static class Chaos
    {
        /// <summary>
        /// Problems that are listed but don't fail a run: random play can't finish every call.
        /// A car through a person fails the run: walkers now dodge and wait for cars (Dec 8).
        /// </summary>
        public static readonly List<string> CHAOS_WARNINGS = new List<string> { "neverEnds" };

        internal static readonly List<string> GRADES = new List<string> { "S", "A", "B", "C", "D", "F" };

        // Without the K9 and fleet calls, so the bot's old seeds still play the same (qa/k9Find and qa/fleet cover them).
        internal static readonly List<string> COMMAND_IDS = Commands.COMMANDS.Keys().FindAll(
            id => id != "k9"
            && id != "ammo"
            && id != "repair"
        );

        /// <summary>
        /// A restless rookie: walks toward the suspect (around walls, kicking in a door that won't open) or
        /// off somewhere, looks around, shouts random commands, now and then draws, fires, tases, gives aid
        /// and tries to clear the call. Its own random stream (from the seed) makes a run repeatable.
        /// </summary>
        public static Func<World, double, PlayerInput> ChaosBot(double seed)
        {
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(seed, 0x5eedc4a0), 0));
            var mode = "approach";
            double modeLeft = 0;
            var wander = new XZ { x = 0, z = -1 };
            double weapon = 1;
            var aiming = false;
            // The way to the suspect, around walls (looked up again every second), and how long it's been stuck.
            var path = new List<XZ>();
            double pathLeft = 0;
            var last = new XZ { x = 0, z = 0 };
            double stuck = 0;
            return (world, i) =>
            {
                var o = world.officers.At(i) ?? world.officer;
                var @base = WorldRules.EmptyInput(world, i);
                modeLeft -= Types.DT;
                if (modeLeft <= 0)
                {
                    mode = rng.Next() < 0.6 ? "approach" : rng.Next() < 0.7 ? "wander" : "stand";
                    modeLeft = rng.Range(0.5, 4);
                    var a = rng.Range(0, Math.PI * 2);
                    wander = new XZ { x = V8.Sin(a), z = V8.Cos(a) };
                    if (rng.Next() < 0.3) weapon = rng.Pick(new List<double> { 1, 2, 3 });
                    aiming = rng.Next() < 0.35;
                }
                var s = Suspects.MainSuspect(world);
                var dx = s.pos.x - o.pos.x;
                var dz = s.pos.z - o.pos.z;
                var dist = V8.Hypot(dx, dz);
                pathLeft -= Types.DT;
                if (pathLeft <= 0)
                {
                    pathLeft = 1;
                    path = dist > 3
                        ? (Nav.FindPath(world.level, o.pos, s.pos) ?? new List<Vec3>()).ConvertAll<XZ>(x1 => x1)
                        : new List<XZ>();
                }
                while (path.Count > 1 && V8.Hypot(path[0].x - o.pos.x, path[0].z - o.pos.z) < 0.6) path.Shift();
                var moved = V8.Hypot(o.pos.x - last.x, o.pos.z - last.z);
                last = new XZ { x = o.pos.x, z = o.pos.z };
                stuck = mode == "approach" && dist > 2 && moved < 0.01 ? stuck + Types.DT : 0;
                // Facing: the next turn on the way to the suspect (or the suspect, when in sight) most of the
                // time, with a wobble; the bot "walks forward" in its facing.
                var next = path.At(0) ?? s.pos;
                var ax = next.x - o.pos.x;
                var az = next.z - o.pos.z;
                var faceSuspect = mode != "wander" || rng.Next() < 0.2;
                var yaw = faceSuspect ? V8.Atan2(-ax, -az) + rng.Range(-0.25, 0.25) : V8.Atan2(-wander.x, -wander.z);
                double forward = mode == "stand" || mode == "approach" && dist < 1.6 ? 0 : 1;
                var input = new PlayerInput(@base) {
                    move = new XZ { x = rng.Next() < 0.1 ? rng.Range(-1, 1) : 0, z = forward },
                    yaw = yaw,
                    pitch = V8.Atan2(1.25 - 1.38, Math.Max(dist, 0.5)) + rng.Range(-0.1, 0.1),
                    sprint = mode == "approach"
                    && dist > 12
                    && rng.Next() < 0.5,
                    crouchToggle = rng.Next() < 0.004,
                    aim = aiming,
                    fire = aiming
                    && rng.Next() < 0.01,
                    weapon = weapon,
                    reload = rng.Next() < 0.003,
                    flashlightToggle = rng.Next() < 0.003,
                    interact = rng.Next() < 0.05
                    || stuck > 0.8
                    && rng.Next() < 0.2,
                    aid = dist < 2
                    && rng.Next() < 0.03,
                    clear = world.t > 45
                    && rng.Next() < 0.01,
                    peek = rng.Next() < 0.004,
                    kick = rng.Next() < 0.002
                    || stuck > 2
                    && rng.Next() < 0.1,
                    lean = rng.Next() < 0.02 ? rng.Pick(new List<double> { -1, 1 }) : 0,
                    answer = rng.Next() < 0.02,
                    jump = Math.Floor(world.t * 30) % 53 < 2
                    || stuck > 1
                    && Math.Floor(world.t * 30) % 4 < 2,
                };
                if (rng.Next() < Types.DT / 2) input.command = rng.Pick(COMMAND_IDS);
                if (rng.Next() < Types.DT / 20) input.ask = "accuse";
                return input;
            };
        }

        /// <summary>Plays one call start to finish (or to `maxSeconds`) and reports what went wrong.</summary>
        public static ChaosResult ChaosCall(Level level, IIncident incident, ChaosOpts opts)
        {
            var call = incident.id;
            World Make() =>
                WorldRules.CreateWorld(
                    level,
                    incident,
                    new WorldOpts {
                        seed = opts.seed,
                        time = Js.Truthy(opts.time) ? opts.time : null,
                        driverMode = opts.driverMode ?? "random",
                        twists = "random",
                    }
                );
            return RunChaos(
                call,
                opts,
                () => Make(),
                (w, bot) => WorldRules.Step((World)w, bot((World)w, 0)),
                w => (World)w,
                w => WorldRules.IsFinished((World)w)
            );
        }

        /// <summary>Plays a whole patrol shift (patrol, calls dispatch offers, the next call...) the same way.</summary>
        public static ChaosResult ChaosShift(Level level, List<IIncident> incidents, ChaosOpts opts)
        {
            Shift Make() =>
                ShiftRules.CreateShift(
                    level,
                    new ShiftOpts {
                        seed = opts.seed,
                        time = Js.Truthy(opts.time) ? opts.time : null,
                        incidents = incidents.FindAll(i => i.tutorial == null && i.@case == null),
                        names = new List<string> { "Chaos" },
                        length = 10 * 60,
                        driverMode = opts.driverMode ?? "random",
                        twists = "random",
                    }
                );
            return RunChaos(
                $"shift:{level.id}",
                Js.Make(new ChaosOpts { maxSeconds = 25 * 60 }, o1 =>
                {
                    o1.Assign(opts);
                }),
                () => Make(),
                (sh, bot) =>
                {
                    ShiftRules.StepShift((Shift)sh, new List<PlayerInput> { bot(ShiftRules.ShiftWorld((Shift)sh), 0) });
                },
                sh => ShiftRules.ShiftWorld((Shift)sh),
                sh => ((Shift)sh).ended
            );
        }

        internal static ChaosResult RunChaos(
            string call,
            ChaosOpts opts,
            Func<IShiftOrWorld> make,
            Action<IShiftOrWorld, Func<World, double, PlayerInput>> advance,
            Func<IShiftOrWorld, World> worldOf,
            Func<IShiftOrWorld, bool> done
        )
        {
            var maxTicks = Js.Round((opts.maxSeconds ?? 8 * 60) / Types.DT);
            var problems = new List<ChaosProblem>();
            double Problem(string kind, double at, string detail) =>
                problems.Push(
                    new ChaosProblem {
                        kind = kind,
                        call = call,
                        seed = opts.seed,
                        at = Js.Round(at * 10) / 10,
                        detail = detail,
                    }
                );

            PlayResult Play()
            {
                var hashes = new List<string>();
                IShiftOrWorld x = null;
                try
                {
                    x = make();
                }
                catch (Exception e)
                {
                    Problem("crash", 0, $"couldn't start: {ErrText(e)}");
                    return new PlayResult { x = null, ticks = 0, hashes = hashes };
                }
                Func<World, double, PlayerInput> bot = ChaosBot(opts.seed);
                var seen = new JsSet<string>();
                double ticks = 0;
                while (ticks < maxTicks
                && !done(x))
                {
                    try
                    {
                        advance(x, bot);
                    }
                    catch (Exception e)
                    {
                        Problem("crash", ticks * Types.DT, ErrText(e));
                        return new PlayResult { x = null, ticks = ticks, hashes = hashes };
                    }
                    ticks++;
                    if (ticks % 30 == 0)
                    {
                        var w = worldOf(x);
                        var bad = NotANumber(w);
                        if (Js.Truthy(bad))
                        {
                            Problem("notANumber", ticks * Types.DT, bad);
                            return new PlayResult { x = null, ticks = ticks, hashes = hashes };
                        }
                        hashes.Add(WorldRules.StateHash(w));
                    }
                    // The sanity rules: each kind is reported once per run, at the first moment it happens.
                    if (ticks % 6 == 0)
                    {
                        var w = worldOf(x);
                        foreach (var item in Sanity(w))
                        {
                            var kind = item[0];
                            var detail = item[1];
                            if (!seen.Has(kind))
                            {
                                seen.Add(kind);
                                Problem(kind, ticks * Types.DT, detail);
                            }
                        }
                    }
                }
                return new PlayResult { x = x, ticks = ticks, hashes = hashes };
            }

            var first = Play();
            var seconds = Js.Round(first.ticks * Types.DT);
            var result = new ChaosResult {
                call = call,
                seed = opts.seed,
                ended = false,
                endReason = null,
                seconds = seconds,
                grade = null,
                problems = problems,
            };
            if (first.x == null) return result;
            result.ended = done(first.x);
            if (!result.ended)
                Problem("neverEnds", seconds, $"still going after {Js.Str(Js.Round(seconds / 60))} minutes");
            var w1 = worldOf(first.x);
            result.endReason = w1.mission.ended ? w1.mission.endReason : null;
            // A single call is reviewed like the game does at the end; a shift reviews each of its calls as it goes.
            if (!(first.x is Shift))
            {
                try
                {
                    var r = ReviewRules.ComputeReview(Recorder.ToRecording(w1));
                    result.grade = r.grade;
                    result.outcome = r.outcome;
                    var talk = w1.events.FindAll(
                        e => e.type == "speak"
                        || e.type == "cmd"
                        || e.type == "radio"
                        || e.type == "ask"
                    );
                    result.firstTalk = talk.Find(e => e.type == "speak")?.t;
                    double last = 0;
                    double quiet = 0;
                    foreach (var e in new List<IShape10OrSimEvent>(talk.ConvertAll<IShape10OrSimEvent>(x1 => x1)) {
                        new Shape10 { t = w1.t },
                    })
                    {
                        quiet = Math.Max(quiet, e.t - last);
                        last = e.t;
                    }
                    result.quietest = Js.Round(quiet);
                    var bad = BadReview(r);
                    if (Js.Truthy(bad)) Problem("badReview", seconds, bad);
                }
                catch (Exception e)
                {
                    Problem("badReview", seconds, $"the review crashed: {ErrText(e)}");
                }
            }
            if (opts.checkDeterminism == true)
            {
                var again = Play();
                var n = Math.Min((double)first.hashes.Count, again.hashes.Count);
                double at = first.hashes.IndexWhere((h, k) => k < n && h != again.hashes.At(k));
                if (at >= 0)
                    Problem("desync", at + 1, $"the same seed and inputs went different ways after {Js.Str(at + 1)} s");
                else if (first.hashes.Count != again.hashes.Count)
                    Problem(
                        "desync",
                        n,
                        $"one run lasted {Js.Str(first.hashes.Count)} s, the other {Js.Str(again.hashes.Count)} s"
                    );
            }
            return result;
        }

        /// <summary>The first position or health in the world that is not a finite number, described; else null.</summary>
        public static string NotANumber(World w)
        {
            bool Bad(double v) => !Js.IsFinite(v);
            foreach (var (k, o) in w.officers.Entries())
                if (Bad(o.pos.x) || Bad(o.pos.z) || Bad(o.yaw) || Bad(o.hp))
                    return $"officer {Js.Str(k)}: {Fmt(o.pos)} hp {Js.Str(o.hp)}";
            var d = w.driver;
            if (Bad(d.pos.x) || Bad(d.pos.z)) return $"suspect at {Fmt(d.pos)}";
            foreach (var (k, x) in w.extras.Entries())
                if (Bad(x.pos.x) || Bad(x.pos.z)) return $"extra {Js.Str(k)} at {Fmt(x.pos)}";
            foreach (var c in w.civilians.Each())
                if (Bad(c.pos.x) || Bad(c.pos.z)) return $"bystander {c.id} at {Fmt(c.pos)}";
            return null;
        }

        /// <summary>How far past the map's edge counts as out of the map, metres.</summary>
        internal const double OUT_MARGIN = 3;

        /// <summary>A car slower than this is parked or creeping; people may stand against it.</summary>
        internal const double MOVING = 2;

        /// <summary>Parked below the world while off stage (the ambulance crew's patient, see ems.ts).</summary>
        internal static bool IsHidden(Vec3 p) => p.y < -5;

        /// <summary>
        /// What in the world should never be: someone or a car outside the map, or a moving car driving
        /// through a person on their feet. Each entry is the problem and a description of where.
        /// </summary>
        public static List<List<string>> Sanity(World w)
        {
            var @out = new List<List<string>>();
            var b = w.level.bounds;
            bool Outside(Vec3 p) =>
                !IsHidden(p)
                && (p.x < b.minX - OUT_MARGIN
                || p.x > b.maxX + OUT_MARGIN
                || p.z < b.minZ - OUT_MARGIN
                || p.z > b.maxZ + OUT_MARGIN);
            var people = new List<People>(w.officers.Map(
                (o, k) => new People {
                    what = $"officer {Js.Str(k)}",
                    pos = o.pos,
                    up = o.seated != true
                    && o.hp > 0
                    && o.down == null,
                }
            )) {
                Js.Spread(new List<Driver> { w.driver, Js.Spread(w.extras) }.Map(
                    (d, k) => new People {
                        what = Js.Truthy(k) ? $"suspect {Js.Str(k)}" : "suspect",
                        pos = d.pos,
                        up = UPRIGHT.Has(d.state),
                    }
                )),
                Js.Spread(w.civilians.ConvertAll(
                    c => new People {
                        what = $"bystander {c.id}",
                        pos = c.pos,
                        up = c.state != "gone"
                        && c.state != "down",
                    }
                )),
                Js.Spread(w.walkers.Map(
                    (x, k) => new People {
                        what = $"walker {Js.Str(k)}",
                        pos = x.pos,
                        up = x.down != true
                        && !StreetStop.OffStreet(x),
                    }
                )),
            };
            var lost = people.Find(p => Outside(p.pos));
            if (lost != null) @out.Add(new List<string> { "outOfMap", $"{lost.what} at {Fmt(lost.pos)}" });
            else
            {
                // Pursuit cars come in from past the map's edge on purpose (their path starts off stage).
                var car = w.cars.Find(c => c.rail == null && Outside(c.pos));
                if (car != null) @out.Add(new List<string> { "outOfMap", $"car {car.id} at {Fmt(car.pos)}" });
            }
            foreach (var car in w.cars.Each())
            {
                if (Math.Abs(car.speed) < MOVING) continue;
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                foreach (var p in people.Each())
                {
                    if (!p.up || IsHidden(p.pos)) continue;
                    var dx = p.pos.x - car.pos.x;
                    var dz = p.pos.z - car.pos.z;
                    // The person in the car's own frame; well inside the body, not brushing the bumper.
                    var lx = dx * c - dz * s;
                    var lz = dx * s + dz * c;
                    if (Math.Abs(lx) < VehicleRules.CAR_HALF.x - 0.25 && Math.Abs(lz) < VehicleRules.CAR_HALF.z - 0.25)
                    {
                        @out.Add(
                            new List<string> {
                                "carThroughPerson",
                                $"car {car.id} at {Js.Str(Js.Round(Math.Abs(car.speed)))} m/s through {p.what} at {Fmt(p.pos)}",
                            }
                        );
                        return @out;
                    }
                }
            }
            return @out;
        }

        /// <summary>The suspect states that are on their feet out in the open.</summary>
        internal static readonly JsSet<string> UPRIGHT = new JsSet<string>(new List<string> {
            "standing",
            "reaching",
            "holding",
            "armed",
            "hands_up",
            "flee",
        });

        /// <summary>What is impossible about a review, or null when it adds up.</summary>
        public static string BadReview(Review r)
        {
            if (!Js.IsFinite(r.score) || r.score < 0 || r.score > 100) return $"score {Js.Str(r.score)}";
            if (!GRADES.Contains(r.grade)) return $"grade {r.grade}";
            if (!Js.Truthy(r.outcome)) return "no outcome";
            if (r.grade == "S" && r.objectives.Exists(o => o.status == "failed"))
                return "S grade with a failed objective";
            if (r.officerDown && r.grade != "F") return $"officer down but graded {r.grade}";
            if (r.hits > r.shots) return $"{Js.Str(r.hits)} hits from {Js.Str(r.shots)} shots";
            foreach (var (text, pts) in r.items)
                if (!Js.IsFinite(pts)) return $"finding \"{text}\" is worth {Js.Str(pts)}";
            return null;
        }

        internal static string Fmt(XZ p) => $"({Js.Str(Js.Round(p.x * 10) / 10)}, {Js.Str(Js.Round(p.z * 10) / 10)})";

        internal static string ErrText(object e) =>
            e is Exception
                ? (((Exception)e).StackTrace ?? ((Exception)e).Message).SplitBy("\n").Slice(0, 4).Join(" | ")
                : Js.Str(e);

        /// <summary>Shared by the test and the tool: a cheap rng for picking seeds.</summary>
        public static List<double> SeedsFrom(double start, double n)
        {
            var rng = RngRules.CreateRng(start);
            return Js.Range<double>(n, () => Math.Floor(rng.Next() * V8.Pow(2, 31)));
        }
    }
}
