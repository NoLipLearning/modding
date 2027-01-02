// From packages/sim/src/fpv.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Runner
    {
        public string mode;
        /// <summary>Which way of doing it (see `VARIANTS`), and the last one used per mode, so none comes twice in a row.</summary>
        public double v;
        public Table<double?> last;
        /// <summary>Under a net since then; 0 when not.</summary>
        public double net;
        /// <summary>How many tries at getting them out it has had so far, and which way of fighting it they start with.</summary>
        public double pulls;
        public double fit;
        /// <summary>When this mode began and when it is over.</summary>
        public double at;
        public double until;
        /// <summary>What is still in the bag.</summary>
        public List<string> bag;
        /// <summary>No close pass counts on this one before then.</summary>
        public double safe;
        public double spokeAt;
        public Vec3 goal;
        /// <summary>0 calm (as calm as it gets) to 1.</summary>
        public double panic;
        /// <summary>Lines used so far, per list.</summary>
        public Table<double?> used;
        /// <summary>Caught, hurt or gone: not part of the chase any more.</summary>
        public bool @out;
    }

    /// <summary>One drone: what belongs to its own pilot. The rest of `Fpv` is the chase, which they share.</summary>
    public sealed partial class Flight
    {
        public Vec3 pos;
        public Vec3 vel;
        /// <summary>The picture's own angles: yaw and pitch as an officer's, roll positive to the left.</summary>
        public double yaw;
        public double pitch;
        public double roll;
        /// <summary>How far the body leans, forward and to the right (radians).</summary>
        public FpvTilt tilt;
        public double throttle;
        /// <summary>How bad the picture is, 0 to 1.</summary>
        public double snow;
        /// <summary>Wrecked: the next one is up then.</summary>
        public double spareAt;
        public double swipes;
        /// <summary>Last close pass, for the words on screen.</summary>
        public FpvClose close;
        public double bumpAt;
        /// <summary>Nets loaded, and when the last one went.</summary>
        public double ammo;
        public double shotAt;
        public bool fireHeld;
        /// <summary>Close passes in a row, each soon after the last.</summary>
        public double combo;
        public double best;
    }

    public sealed partial class FpvTilt
    {
        public double f;
        public double r;
    }

    public sealed partial class FpvClose
    {
        public double at;
        public double d;
        public double si;
        public double items;
        public bool both;
    }

    public sealed partial class Fpv
    {
        public Vec3 pos;
        public Vec3 vel;
        /// <summary>The picture's own angles: yaw and pitch as an officer's, roll positive to the left.</summary>
        public double yaw;
        public double pitch;
        public double roll;
        /// <summary>How far the body leans, forward and to the right (radians).</summary>
        public FpvTilt tilt;
        public double throttle;
        /// <summary>How bad the picture is, 0 to 1.</summary>
        public double snow;
        /// <summary>Wrecked: the next one is up then.</summary>
        public double spareAt;
        public double swipes;
        /// <summary>Last close pass, for the words on screen.</summary>
        public FpvClose close;
        public double bumpAt;
        /// <summary>Nets loaded, and when the last one went.</summary>
        public double ammo;
        public double shotAt;
        public bool fireHeld;
        /// <summary>Close passes in a row, each soon after the last.</summary>
        public double combo;
        public double best;
        public string phase;
        /// <summary>When this phase began.</summary>
        public double at;
        /// <summary>The other officers' drones: officer 1's first.</summary>
        public List<IFlight> wing;
        /// <summary>1 full, 0 flat: they all went up together, so it is one clock for everybody.</summary>
        public double battery;
        /// <summary>Wrecked so far, everybody's together.</summary>
        public double lost;
        public double dice;
        public List<Runner> runners;
        /// <summary>Things in each bag at the start.</summary>
        public double full;
        /// <summary>Co-op: the two run different ways until then (0: they are together), and when they do it next.</summary>
        public double apart;
        public double apartAt;
        public double told;
        /// <summary>In the air, and how many landed on somebody.</summary>
        public List<NetShot> nets;
        /// <summary>One that is coming off somebody: pulled away by `by`, or down over that one's own head (`on`).</summary>
        public FpvShed shed;
        public double caught;
        public double score;
        /// <summary>Won: it holds itself up and circles them, instead of falling out of the sky with a flat battery.</summary>
        public bool held;
        public bool skip;
        /// <summary>How it ended.</summary>
        public string why;
        /// <summary>The last thing they did as a pair, and what the other one still has to say about it.</summary>
        public double gag;
        /// <summary>How many times they have split up.</summary>
        public double parted;
        public FpvAnswer answer;
    }

    public sealed partial class FpvShed
    {
        public double at;
        public double until;
        public double from;
        public double by;
        public bool on;
        public Vec3 to;
    }

    public sealed partial class FpvAnswer
    {
        public double at;
        public double i;
        public string kind;
    }

    public sealed partial class Crew2
    {
        public double loot;
        public double pace;
        public double swat;
        public double first;
        public double apart;
        public double together;
    }

    public sealed partial class SwipeHit
    {
        public double i;
        public double dist;
        public double speed;
    }

    public sealed partial class RunnerMove
    {
        public List<double> pose;
        public double yaw;
        public double rate;
        public double turn;
    }

    /// <summary>One drone as recorded.</summary>
    public sealed partial class FlightFrame
    {
        public Vec3 pos;
        public double yaw;
        public double pitch;
        public double roll;
        public List<double> tilt;
        public double throttle;
        public double snow;
        public double speed;
        public double swipes;
        public bool? dead;
        public FpvFrameClose close;
        public double ammo;
        public double combo;
        public double best;
        /// <summary>Nobody is flying it (the line dropped): it isn't there.</summary>
        public bool? off;
    }

    public sealed partial class FpvFrameClose
    {
        public double at;
        public double d;
        public double items;
        public bool both;
    }

    public sealed partial class FpvFrame
    {
        public Vec3 pos;
        public double yaw;
        public double pitch;
        public double roll;
        public List<double> tilt;
        public double throttle;
        public double snow;
        public double speed;
        public double swipes;
        public bool? dead;
        public FpvFrameClose close;
        public double ammo;
        public double combo;
        public double best;
        /// <summary>Nobody is flying it (the line dropped): it isn't there.</summary>
        public bool? off;
        public string phase;
        /// <summary>When this phase began.</summary>
        public double at;
        /// <summary>The other officers' drones, officer 1's first.</summary>
        public List<IFlightFrame> wing;
        public double battery;
        public double lost;
        public double left;
        /// <summary>What each of them still has in the bag, and how many things that were.</summary>
        public List<double> bags;
        /// <summary>Close passes it takes to load a net.</summary>
        public double every;
        public double full;
        public string why;
        /// <summary>They run different ways right now.</summary>
        public bool? apart;
        public double score;
        public double caught;
        /// <summary>Nets in the air: where, which way, how far open.</summary>
        public List<FpvFrameNets> nets;
        /// <summary>Runners under a net, and since when.</summary>
        public List<FpvFrameNetted> netted;
        /// <summary>A net coming off `from`: into the hands of `by` (-1: nobody), or over their head (`on`), and down at `to`.</summary>
        public FpvFrameShed shed;
    }

    public sealed partial class FpvFrameNets
    {
        public Vec3 pos;
        public double yaw;
        public double pitch;
        public double open;
    }

    public sealed partial class FpvFrameNetted
    {
        public double si;
        public double at;
        public double? by;
        public bool? up;
    }

    public sealed partial class FpvFrameShed
    {
        public double at;
        public double from;
        public double by;
        public bool on;
        public Vec3 to;
    }

    public sealed partial class Shape14
    {
        public Vec3 pos;
        public double yaw;
        public double pitch;
        public double roll;
        public List<double> tilt;
        public double throttle;
        public double snow;
        public double speed;
        public double swipes;
        public double ammo;
        public double combo;
        public double best;
        public string phase;
        /// <summary>When this phase began.</summary>
        public double at;
        /// <summary>The other officers' drones, officer 1's first.</summary>
        public List<IFlightFrame> wing;
        public double battery;
        public double lost;
        public double left;
        /// <summary>What each of them still has in the bag, and how many things that were.</summary>
        public List<double> bags;
        /// <summary>Close passes it takes to load a net.</summary>
        public double every;
        public double full;
        public string why;
        /// <summary>They run different ways right now.</summary>
        public bool? apart;
        public double score;
        public double caught;
        /// <summary>Nets in the air: where, which way, how far open.</summary>
        public List<FpvFrameNets> nets;
        /// <summary>Runners under a net, and since when.</summary>
        public List<FpvFrameNetted> netted;
        /// <summary>A net coming off `from`: into the hands of `by` (-1: nobody), or over their head (`on`), and down at `to`.</summary>
        public FpvFrameShed shed;
    }

    public static class FpvRules
    {
        /// <summary>Seconds of flying the player gets from one charge.</summary>
        public const double FPV_BATTERY_S = 110;

        /// <summary>What one of them costs the department.</summary>
        public const double FPV_PRICE = 4200;

        /// <summary>Nobody can take the first flight away before this (seconds).</summary>
        public const double FPV_SKIP_AFTER = 4;

        /// <summary>The same for the opening.</summary>
        public const double FPV_OPEN_SKIP = 1.5;

        /// <summary>A pass this close (m, from the body) and this fast (m/s) counts.</summary>
        internal const double SWIPE_M = 1.9;

        internal const double SWIPE_SPEED = 5.5;

        /// <summary>It never gets nearer to somebody than this (m).</summary>
        internal const double PERSON_R = 0.55;

        internal const double DRONE_R = 0.17;

        /// <summary>Shoulder to shoulder (m).</summary>
        internal const double BESIDE_M = 0.95;

        internal const double G = 9.81;

        internal const double CEILING = 16;

        internal const double SPARE_S = 1.5;

        /// <summary>The next pass within this many seconds goes on the same streak.</summary>
        internal const double COMBO_S = 7;

        /// <summary>
        /// What each drone past the first adds, so more officers have more to do and not less (Eric, Dec 26: harder in co-op):
        /// more in the bags, quicker feet, nets that take longer to load and are off sooner (`fpvNets.ts`), and a better
        /// chance that the bag swung at a drone that hangs still knocks it out of the air. They also run apart for a while.
        /// Nobody starts with a net loaded then: two at once would be over in a second.
        /// </summary>
        internal static readonly Crew2 CREW = new Crew2 {
            loot = 4,
            pace = 0.22,
            swat = 0.25,
            first = 9,
            apart = 13,
            together = 8,
        };

        /// <summary>Two drones nearer than this touch (m), and meeting this fast (m/s) neither flies on.</summary>
        internal const double CLASH_M = 0.42;

        internal const double CLASH_HARD = 11;

        internal static IFlight NewFlight(Vec3 pos) =>
            new Flight {
                pos = pos,
                vel = new Vec3 { x = 0, y = 0, z = 0 },
                yaw = 0,
                pitch = -0.1,
                roll = 0,
                tilt = new FpvTilt { f = 0, r = 0 },
                throttle = 0,
                snow = 0,
                spareAt = 0,
                swipes = 0,
                close = null,
                bumpAt = -9,
                ammo = FpvNets.NET_START,
                shotAt = -9,
                fireHeld = false,
                combo = 0,
                best = 0,
            };

        internal static readonly List<string> FLIGHT = Js.Keys(NewFlight(new Vec3 { x = 0, y = 0, z = 0 }));

        internal static IFlight FlightOf(IFlight f) =>
            Js.FromTable<IFlight>(new Table<object>(FLIGHT.ConvertAll(k => ((string, object))(k, f[k]))));

        /// <summary>Officers with a drone in the air: not somebody who lost the line, nor the computer's own officer.</summary>
        internal static List<double> Pilots(World world) =>
            world.officers.FlatMap(
                (o, i) => o.away == true
                || o.ai != null
                || i > world.fpv.wing.Count
                    ? new List<double>()
                    : new List<double> { i }
            );

        /// <summary>How many drones past the first.</summary>
        public static double Wingmen(World world) => Math.Max(0d, Pilots(world).Count - 1);

        /// <summary>Runs `fn` with officer `k`'s drone as `world.fpv`, and as that officer.</summary>
        internal static T AsPilot<T>(World world, double k, Func<T> fn)
        {
            if (!Js.Truthy(k)) return fn();
            var f = world.fpv;
            var host = FlightOf(f);
            double from = world.events.Count;
            var o = world.officer;
            var tag = world.oiTag;
            f.Assign(f.wing.At(k - 1));
            world.officer = world.officers[(int)k];
            world.oiTag = k;
            try
            {
                return fn();
            }
            finally
            {
                f.wing.Put(k - 1, FlightOf(f));
                f.Assign(host);
                world.officer = o;
                world.oiTag = tag;
                for (double i = from; i < world.events.Count; i++) world.events[(int)i].oi = k;
            }
        }

        internal static void AsPilot(World world, double k, Action fn) =>
            AsPilot(world, k, () => { fn(); return true; });

        /// <summary>Everybody on the call has a drone, and the bags hold enough for all of them.</summary>
        internal static void CrewUp(World world, Fpv f)
        {
            double n = world.officers.FindAll(o => o.ai == null).Count - 1;
            if (f.wing.Count >= n) return;
            while (f.wing.Count < n) f.wing.Add(NewFlight(new Vec3(f.pos)));
            foreach (var x in new List<IFlight> { f, Js.Spread(f.wing) }) if (!Js.Truthy(x.swipes)) x.ammo = 0;
            if (f.phase != "open" && f.phase != "tour") return;
            var loot = world.incident.fpv.loot;
            var full = loot.driver.Count + CREW.loot * n;
            f.runners.ForAll(
                (r, i) =>
                {
                    var list = loot[Js.Truthy(i) ? "extra1" : "driver"];
                    for (double k = f.full; k < full; k++) r.bag.Insert(0, list[(int)(k % list.Count)]);
                }
            );
            f.full = full;
        }

        internal static Runner NewRunner(List<string> bag) =>
            new Runner {
                mode = "run",
                v = 0,
                last = new Table<double?>(),
                net = 0,
                pulls = 0,
                fit = 0,
                at = 0,
                until = 0,
                bag = new List<string>(bag),
                safe = 0,
                spokeAt = -9,
                goal = null,
                panic = 0.4,
                used = new Table<double?>(),
                @out = false,
            };

        public static Driver Who(World world, double i) => Suspects.AllSuspects(world).At(i);

        internal static bool? Live(World world) => world.fpv != null ? world.fpv.phase != "done" : (bool?)null;

        /// <summary>The pilot has the goggles on: his keys go to the drone.</summary>
        public static bool FpvFlying(World world) => Live(world) == true;

        public static void PlaceFpv(World world)
        {
            var def = world.incident.fpv;
            if (def == null || world.extras.Count < 1) return;
            // His own car, that he flies it from.
            var park = Points.PointAt(world, "patrolCar");
            if (park != null)
                world.cars.Add(
                    new Vehicle(VehicleRules.NewCar("unit", new Vec3(park) { y = 0 }, Math.PI / 2)) { suv = true }
                );
            // Back to the car, face to the camera, for the opening.
            world.officer.yaw = -Math.PI / 2;
            world.fpv = new Fpv(NewFlight(
                FpvTour.OpenDrone(0, world.officer.pos)
            )) {
                phase = "open",
                at = 0,
                wing = new List<IFlight>(),
                battery = 1,
                lost = 0,
                dice = Js.Ushr(Js.Xor32(world.seed, 0x0f9d7a31), 0),
                runners = new List<Runner> { NewRunner(def.loot.driver), NewRunner(def.loot.extra1) },
                told = 0,
                full = Math.Max((double)def.loot.driver.Count, def.loot.extra1.Count),
                apart = 0,
                apartAt = 0,
                nets = new List<NetShot>(),
                shed = null,
                caught = 0,
                score = 0,
                held = false,
                skip = false,
                why = null,
                gag = GAGS.Count,
                parted = 0,
                answer = null,
            };
            foreach (var i in new List<double> { 0, 1 })
            {
                Suspects.AsSuspect(
                    world,
                    i,
                    () =>
                    {
                        var d = world.driver;
                        var p = FpvTour.TourRunner(i, 0);
                        d.pos = Nav.ClearSpot(world.level, new Vec3 { x = p.x, z = p.z });
                        d.pos.y = SharedTerrain.HeightAt(world.level, d.pos.x, d.pos.z);
                        d.yaw = p.yaw;
                        d.intent = "flee";
                        d.fledOnce = true;
                        d.beatDone = true;
                        DriverActions.SetState(world, "flee");
                    }
                );
            }
        }

        internal static void Phase(World world, string to)
        {
            var f = world.fpv;
            f.phase = to;
            f.at = world.t;
            world.events.Add(new SimEvent { t = world.t, type = "fpvPhase", to = to });
        }

        internal static string Pick(Runner r, string key, List<string> list)
        {
            var n = r.used[key] ?? 0;
            r.used[key] = n + 1;
            return list[(int)(n % list.Count)];
        }

        public static void Yell(World world, double i, string kind, bool cut = false)
        {
            var f = world.fpv;
            var r = f.runners[(int)i];
            if (world.t - r.spokeAt < (cut ? 1.8 : 4)) return;
            r.spokeAt = world.t;
            var said = ((IncidentFpvSwipe)world.incident.fpv[kind])[Js.Truthy(i) ? "extra1" : "driver"];
            // What he answers to being told to split up only fits what she said: line by line, not whichever.
            var text = kind == "split" ? said[(int)((world.seed + f.parted) % said.Count)] : Pick(r, kind, said);
            Suspects.AsSuspect(
                world,
                i,
                () => DialogueFloor.Say(
                    world,
                    new Line { type = "speak", who = "driver", text = text },
                    new SayOpts { how = cut ? "cut" : "remark" }
                )
            );
        }

        /// <summary>One thing falls out of the bag and bounces a little way along.</summary>
        public static void Drop(World world, double i)
        {
            var r = world.fpv.runners[(int)i];
            var item = r.bag.Pop();
            var d = Who(world, i);
            if (!Js.Truthy(item) || d == null) return;
            var a = d.yaw + Math.PI + (FpvDice.Roll(world.fpv) - 0.5) * 1.8;
            var x = d.pos.x + V8.Sin(a) * 0.6;
            var z = d.pos.z + V8.Cos(a) * 0.6;
            world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                new Litter {
                    item = item,
                    pos = new Vec3 { x = x, y = SharedTerrain.HeightAt(world.level, x, z) + 0.01, z = z },
                    ry = FpvDice.Roll(world.fpv) * 6.28,
                },
            };
        }

        public static void Mode(World world, Runner r, string m, double secs, double? v = null)
        {
            var n = FpvPoses.VARIANTS[m] ?? 1;
            if (n > 1)
            {
                var was = r.last[m];
                r.v = Math.Floor(FpvDice.Roll(world.fpv) * (was == null ? n : n - 1));
                if (was != null && r.v >= was.Value) r.v++;
                r.last[m] = r.v;
            }
            else r.v = 0;
            if (v != null) r.last[m] = r.v = v.Value;
            r.mode = m;
            r.at = world.t;
            r.until = world.t + secs;
        }

        /// <summary>
        /// Down they go, always as a loose body. `over`: their own feet, forward. `back`: over backward. `flop`: a dive with
        /// the feet off the ground. `roll`: turned round and laid out sideways. `dir`: thrown that way instead.
        /// </summary>
        public static void Trip(World world, double i, string how = "over", Vec3 dir = null)
        {
            var r = world.fpv.runners[(int)i];
            Suspects.AsSuspect(
                world,
                i,
                () =>
                {
                    var d = world.driver;
                    // The bag stays in the fist, whatever happens to the rest of them.
                    if (d.stage != null) d.stage.hold = null;
                    double s = how == "back" ? -1 : 1;
                    var push = new Table<Push2> {
                        ["over"] = new Push2 { particle = RagdollBody.P.neck, up = 0.25, speed = 2.6 },
                        ["back"] = new Push2 { particle = RagdollBody.P.neck, up = 0.25, speed = 2.6 },
                        ["flop"] = new Push2 { particle = RagdollBody.P.neck, up = 0.55, speed = 3.4, sweep = true },
                        ["roll"] = new Push2 { particle = RagdollBody.P.elbowL, up = 0.3, speed = 3.4, sweep = true },
                    }[how];
                    var ragdoll = RagdollControl.StartRagdoll(
                        world,
                        "fall",
                        new Push {
                            particle = push.particle,
                            dir = dir ?? new Vec3 { x = V8.Sin(d.yaw) * s, y = push.up, z = V8.Cos(d.yaw) * s },
                            speed = push.speed,
                            sweep = push.sweep != null ? true : (bool?)null,
                        }
                    );
                    DriverActions.SetState(world, "prone");
                    world.events.Add(
                        new SimEvent { t = world.t, type = "fall", pos = new Vec3(d.pos), ragdoll = ragdoll }
                    );
                }
            );
            Mode(world, r, "fallen", 1.9 + FpvDice.Roll(world.fpv) * 0.7);
        }

        /// <summary>Every pass this close (m) shakes two things out instead of one.</summary>
        internal const double VERY_CLOSE = 0.75;

        /// <summary>Side by side: near enough to grab hold of each other, or run into each other (m).</summary>
        internal const double TOGETHER_M = 2.4;

        /// <summary>On their feet and able to do something silly about it.</summary>
        internal static bool Nimble(Runner r) =>
            !r.@out
            && !Js.Truthy(r.net)
            && !new List<string> { "fallen", "help", "tug", "hood" }.Contains(r.mode);

        internal static readonly List<string> GAGS = new List<string> { "bonk", "hug", "statue", "shield", "pile" };

        /// <summary>
        /// What the two of them do about it as a pair: run smack into each other, hold each other and scream, stand like
        /// shop dummies so it can't see them, hide behind the other one, or dive and take the other one along.
        /// </summary>
        internal static void PairGag(World world, double i)
        {
            var f = world.fpv;
            var j = 1 - i;
            var k = Math.Floor(FpvDice.Roll(f) * (GAGS.Count - 1));
            if (k >= f.gag) k++;
            f.gag = k;
            var me = f.runners[(int)i];
            var you = f.runners[(int)j];
            var a = Who(world, i).pos;
            var b = Who(world, j).pos;
            var l = Js.Or(SharedMath.Dist2d(a, b), 1);
            var to = new Vec3 { x = (b.x - a.x) / l, y = 0, z = (b.z - a.z) / l };
            var kind = GAGS[(int)k];
            if (kind == "bonk")
            {
                // Both the same way round the same lamp post, so to speak: heads together, and over backward.
                Trip(world, i, "over", new Vec3 { x = -to.x, y = 0.3, z = -to.z });
                Trip(world, j, "over", new Vec3 { x = to.x, y = 0.3, z = to.z });
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "fpvBonk",
                        at = new Vec3 { x = (a.x + b.x) / 2, y = 1.2, z = (a.z + b.z) / 2 },
                    }
                );
            }
            else if (kind == "pile")
            {
                Trip(world, i, "flop", new Vec3(to) { y = 0.5 });
                Trip(world, j, "over", new Vec3(to) { y = 0.15 });
            }
            else
            {
                var secs = 1.5 + FpvDice.Roll(f) * 0.5;
                if (kind == "shield")
                {
                    Mode(world, me, "shield", secs);
                    Mode(world, you, "duck", secs, you.last["duck"] == 3 ? 7 : 3);
                }
                else foreach (var r in new List<Runner> { me, you }) Mode(world, r, kind, secs);
                Yell(world, i, kind, true);
                f.answer = new FpvAnswer { at = world.t + 1.1, i = j, kind = kind };
                return;
            }
            Yell(world, i, "swipe", true);
        }

        /// <summary>Something came past fast and close: past one of them, or past both at once.</summary>
        internal static void Swipe(World world, List<SwipeHit> hit)
        {
            var f = world.fpv;
            f.swipes++;
            f.combo = f.close != null && world.t - f.close.at < COMBO_S ? f.combo + 1 : 1;
            f.best = Math.Max(f.best, f.combo);
            f.score += 100 * Math.Min(5, f.combo) * hit.Count;
            if (f.swipes % FpvNets.NetEvery(f.wing.Count) == 0) f.ammo = Math.Min(FpvNets.NET_MAX, f.ammo + 1);
            var near = hit.Reduce((a, b) => b.dist < a.dist ? b : a);
            var both = f.runners.TrueForAll(Nimble) && SharedMath.Dist2d(
                Who(world, 0).pos,
                Who(world, 1).pos
            ) < TOGETHER_M;
            var pair = both && FpvDice.Roll(f) < 0.55;
            double items = 0;
            foreach (var item in hit.Each())
            {
                var i = item.i;
                var dist = item.dist;
                var speed = item.speed;
                var r = f.runners[(int)i];
                r.panic = Math.Min(1, r.panic + 0.12);
                for (int n = dist < VERY_CLOSE ? 2 : 1; n > 0 && r.bag.Count != 0; n--, items++) Drop(world, i);
                var falls = !pair && r.mode != "fallen" && FpvDice.Roll(f) < (dist < VERY_CLOSE ? 0.55 : 0.28);
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "fpvSwipe",
                        si = i,
                        dist = Js.Round(dist * 10) / 10,
                        speed = Js.Round(speed),
                        n = f.swipes,
                        fell = falls || pair && f.gag == 0 ? true : (bool?)null,
                    }
                );
                if (falls)
                    Trip(
                        world,
                        i,
                        new List<string> { "over", "flop", "roll" }.At(Math.Floor(FpvDice.Roll(f) * 3)) ?? "over"
                    );
                else if (!pair && Nimble(r)) Mode(world, r, "duck", 1.05 + FpvDice.Roll(f) * 0.4);
            }
            // The one it missed ducks too: they do everything together.
            if (!pair && hit.Count == 1 && both) Mode(world, f.runners[(int)(1 - near.i)], "duck", 0.9);
            if (pair) PairGag(world, near.i);
            else Yell(world, near.i, "swipe", true);
            // Somebody else's pass on the other one still counts.
            var passed = f.wing.Count != 0 ? hit.ConvertAll(arg => f.runners[(int)arg.i]) : f.runners;
            foreach (var r in passed) r.safe = world.t + 1.5;
            f.close = new FpvClose { at = world.t, d = near.dist, si = near.i, items = items, both = hit.Count > 1 };
        }

        /// <summary>Places worth running to: the open lot, behind cars, the walk by the shops.</summary>
        internal static readonly List<(double, double, bool?)> SPOTS = new List<(double, double, bool?)> {
            (16.75, -27.2, true),
            (10d, -28.2, true),
            (6.6, -28.4, true),
            (12.7, -8.8, true),
            (19.4, (double)-9, true),
            (23.9, -8.4, true),
            (33.4, -8.6, true),
            (8.2, 9d, true),
            (12.95, 8.9, true),
            (30.4, -31.8, true),
            (21, -47, null),
            (14.6, -49.4, true),
            (8, -20, null),
            (24, -20, null),
            (33, -19.5, null),
            (24, -28, null),
            (25, 2, null),
            (15, 3.5, null),
            (-5, 2, null),
            (-5, -14, null),
            (-5, -30, null),
            (-4, -46, null),
            (14, -41, null),
            (30, -41, null),
        };

        internal static void NextGoal(World world, double i)
        {
            var f = world.fpv;
            var r = f.runners[(int)i];
            var d = Who(world, i);
            double best = -1000000000;
            foreach (var (x, z, _) in SPOTS.Each())
            {
                var far = V8.Hypot(x - d.pos.x, z - d.pos.z);
                if (far < 5 || far > 26) continue;
                var off = V8.Hypot(x - f.pos.x, z - f.pos.z);
                // Split up: as far from where the other one is going as it gets.
                var other = (Js.Truthy(f.apart) ? f.runners[(int)(1 - i)].goal : null) ?? Who(world, 1 - i).pos;
                // Away from it, not too far, and they like to stay together.
                var score = off * 0.5 - far * 0.45 - V8.Hypot(
                    x - other.x,
                    z - other.z
                ) * (Js.Truthy(f.apart) ? -0.9 : 0.3) + FpvDice.Roll(f) * 7 - (r.goal != null
                && r.goal.x == x
                && r.goal.z == z
                    ? 30
                    : 0);
                if (score > best)
                {
                    best = score;
                    r.goal = new Vec3 { x = x, y = 0, z = z };
                }
            }
        }

        /// <summary>How fast they get along while ducking, by way of ducking (m/s): down on a knee, in a spin and hopping are slow.</summary>
        internal static double DUCK_PACE(double v) =>
            v == 2 ? 0 : v == FpvPoses.SPIN ? 0.8 : v == FpvPoses.HOP ? 1.2 : 2.1;

        /// <summary>Runs at the other one's shoulder: level with them, on whichever side there is room.</summary>
        internal static double Beside(World world, Driver d, Driver you, Runner mate, double gap, double most)
        {
            if (gap > 4) return DriverActions.Chase(world, you.pos, Math.Min(most, 5));
            var s = V8.Sin(you.yaw);
            var c = V8.Cos(you.yaw);
            var dx = d.pos.x - you.pos.x;
            var dz = d.pos.z - you.pos.z;
            double side = dx * c - dz * s < 0 ? -1 : 1;
            Vec3 Spot(double k, double ahead) =>
                new Vec3 {
                    x = you.pos.x + c * k * BESIDE_M + s * ahead,
                    y = you.pos.y,
                    z = you.pos.z - s * k * BESIDE_M + c * ahead,
                };
            var going = V8.Hypot(you.pos.x - you.prevPos.x, you.pos.z - you.prevPos.z) / Types.DT;
            var still = going < 0.4 || mate.mode == "hide";
            var k1 = new List<double> { side, -side }.First(x => Nav.Walkable(world.level, you.pos, Spot(x, 0)));
            // No room at either side: right behind them.
            var to = Js.Truthy(k1) ? Spot(k1.Value, still ? 0 : 1.1) : Spot(0, -BESIDE_M);
            var lag = -(dx * s + dz * c);
            if (still && SharedMath.Dist2d(d.pos, to) < 0.3) return you.yaw;
            d.pathAt = Math.Min(d.pathAt, world.t + 0.15);
            return DriverActions.Chase(
                world,
                to,
                Math.Min(most, still ? 2.5 : SharedMath.Clamp(going + lag * 2.2, 0.8, 5.4))
            );
        }

        /// <summary>What a runner does this tick while the drone is up (from `updateDriver`, acting as that suspect).</summary>
        public static RunnerMove FpvRun(World world)
        {
            var f = world.fpv;
            if (f == null || f.phase == "done" || world.si > 1) return null;
            // Whichever drone is nearest is the one they run from, duck under and swing at.
            var pos = world.driver.pos;
            double Far(double k)
            {
                var x = Js.Truthy(k) ? (IFlight)f.wing[(int)(k - 1)] : f;
                return Js.Truthy(x.spareAt) ? 99 : SharedMath.Dist2d(x.pos, pos);
            }
            var k1 = f.wing.Count != 0
            && f.phase != "tour"
                ? Pilots(world).Reduce(0d, (a, b) => Far(b) < Far(a) ? b : a)
                : 0;
            return AsPilot(world, k1, () => RunFrom(world, f));
        }

        internal static RunnerMove RunFrom(World world, Fpv f)
        {
            var i = world.si;
            var r = f.runners[(int)i];
            var d = world.driver;
            if (r.@out) return null;
            var holding = r.bag.Count != 0 ? r.mode != "fallen" : (bool?)null;
            if (holding == true && d.stage != null) d.stage.hold = "lootBag";
            else if (d.stage != null) d.stage.hold = null;
            var toDrone = V8.Atan2(f.pos.x - d.pos.x, f.pos.z - d.pos.z);
            double yaw = default;
            if (f.phase == "open")
            {
                // Getting their breath back, round the corner from the store.
                var p = FpvTour.TourRunner(i, 0);
                r.mode = "spent";
                yaw = p.yaw;
            }
            else if (f.phase == "tour")
            {
                var t = world.t - f.at;
                var p = FpvTour.TourRunner(i, t);
                // Keep the camera's timeline, but never put a runner through a
                // solid just because the next authored mark is on its far side.
                var target = new Vec3 { x = p.x, z = p.z };
                var ahead = FpvTour.TourRunner(i, t + .3);
                bool direct = Nav.Walkable(world.level, d.pos, target);
                if (direct)
                {
                    d.path.Clear();
                    d.path.Add(target);
                    d.pathAt = world.t;
                }
                else if (world.t >= d.pathAt || d.path.Count == 0)
                {
                    var next = new Vec3 { x = ahead.x, z = ahead.z };
                    d.path = Nav.FindPath(world.level, d.pos, next) ?? new List<Vec3>();
                    d.pathAt = world.t + .2;
                }
                var speed = NetContact.Pace(SharedMath.Dist2d(d.pos, target), p.speed);
                d.pos = new Vec3(d.pos);
                var walked = WalkRules.WalkStep(world, d.pos, d.path, speed, DriverActions.BODY_RADIUS);
                var swat = i == 1
                && t > FpvTour.TOUR_SWAT
                && t < FpvTour.TOUR_SWAT + 1.1;
                var duck = FpvTour.TOUR_DUCKS[(int)i].Find(pair => t >= pair[0] && t < pair[0] + pair[1]);
                var was = r.mode;
                r.mode = swat
                    ? "swat"
                    : duck != null ? (t > 29 ? "hide" : "duck") : i == 1 && t % 5.4 < 0.7 ? "look" : "run";
                if (r.mode != was) r.at = world.t;
                // The clip's own moves, in the clip's own places: a different duck each time, the bag for the swing.
                r.v = duck != null
                && r.mode == "duck"
                    ? FpvTour.TOUR_DUCKS[(int)i].IndexOf(duck) % FpvPoses.VARIANTS["duck"].Value
                    : r.mode == "run" ? Math.Floor(t / 6.5 + i) % 2 : 0;
                yaw = r.mode == "swat" || p.speed < 0.1 ? toDrone : direct ? p.yaw : walked.yaw;
            }
            else if (r.mode == "tangle") yaw = FpvNetActs.Blunder(world, 1.3, 0.5);
            else if (r.mode == "hood") yaw = FpvNetActs.Blunder(world, 1.7, 1.1);
            else if (f.phase == "fall")
            {
                // Over: they find each other first, then stand there and look at it.
                var other = f.runners[(int)(1 - i)].@out ? null : Who(world, 1 - i).pos;
                var apart = other != null
                && !Js.Truthy(r.net)
                && r.mode != "fallen" ? SharedMath.Dist2d(d.pos, other) > GATHER_M : (bool?)null;
                if (apart == true)
                {
                    if (r.mode != "run") Mode(world, r, "run", 0);
                    yaw = DriverActions.Chase(world, other, 3.4);
                }
                else
                {
                    if (r.mode != "spent" && !Js.Truthy(r.net)) Mode(world, r, "spent", 99);
                    yaw = toDrone;
                }
            }
            else
            {
                var j = 1 - i;
                var mate = f.runners[(int)j];
                var you = Who(world, j);
                var gap = mate.@out ? 99 : SharedMath.Dist2d(d.pos, you.pos);
                var near = SharedMath.Dist2d(f.pos, d.pos);
                var hover = V8.Hypot(f.vel.x, f.vel.z) < 3.4
                && near < 2.6
                && f.pos.y < 3
                && !Js.Truthy(f.spareAt);
                var helping = FpvNets.Rescue(world, i);
                // The one in front picks the way. The other one stays at their elbow.
                var leads = i == 0
                || Js.Truthy(f.apart)
                || mate.@out
                || mate.net > 0
                && !FpvNetActs.RunsInNet(mate.mode);
                // Split up, it is everybody for themselves.
                var down = !mate.@out
                && !Js.Truthy(mate.net)
                && mate.mode == "fallen"
                && !(Js.Truthy(f.apart)
                && gap > 5);
                if (!helping && world.t > r.until && r.mode != "run" && !FpvNetActs.RunsInNet(r.mode))
                {
                    var together = r.mode == "hide"
                    && !leads
                    && mate.mode == "hide";
                    var nerve = !(near < 4.5
                    && FpvDice.Roll(f) < Types.DT * 3)
                    && world.t < r.at + 6;
                    if (r.mode == "tug"
                            ? !down
                            : r.mode == "sneak" ? near < 8 : !(together || r.mode == "hide" && nerve))
                    {
                        var was = r.mode;
                        // Too dizzy to go on.
                        if (was == "duck" && r.v == FpvPoses.SPIN && FpvDice.Roll(f) < 0.5) Trip(world, i, "roll");
                        else Mode(world, r, "run", 0);
                        if (was != "sneak" && was != "tug") NextGoal(world, i);
                    }
                    else if (r.mode == "sneak" && world.t > r.at + 5) Mode(world, r, "run", 0);
                }
                if (hover
                    && !helping
                    && new List<string> { "run", "hide", "sneak" }.Contains(r.mode)
                    && world.t > r.safe)
                {
                    Mode(world, r, "swat", 1.1);
                    r.safe = world.t + 2.6;
                    Yell(world, i, "swat", true);
                }
                // It is far off: act normal, and walk away on tiptoe with a bag of towels each.
                if (leads
                    && !Js.Truthy(f.apart)
                    && r.mode == "run"
                    && !mate.@out
                    && mate.mode == "run"
                    && gap < 1.8
                    && near > 11
                    && FpvDice.Roll(f) < Types.DT * 0.5)
                {
                    foreach (var x in new List<Runner> { r, mate }) Mode(world, x, "sneak", 0.6);
                    Yell(world, 0, "sneak");
                    f.answer = new FpvAnswer { at = world.t + 1.5, i = 1, kind = "sneak" };
                }
                if (!helping && r.mode == "run" && FpvDice.Roll(f) < Types.DT * 0.16) Mode(world, r, "look", 0.75);
                var toYou = V8.Atan2(you.pos.x - d.pos.x, you.pos.z - d.pos.z);
                if (r.mode == "swat")
                {
                    yaw = toDrone;
                    // The bag comes round at 0.45 s; if it is still there, it gets hit.
                    if (world.t - r.at > 0.45 && world.t - r.at - Types.DT <= 0.45 && near < 1.75 && f.pos.y < 2.2)
                    {
                        world.events.Add(new SimEvent { t = world.t, type = "fpvSwat", si = i, at = new Vec3(f.pos) });
                        f.vel.x += V8.Sin(toDrone) * 7;
                        f.vel.z += V8.Cos(toDrone) * 7;
                        f.vel.y += 2.5;
                        f.tilt.r += 1.3;
                        f.snow = 0.9;
                        f.bumpAt = world.t;
                        if (Js.Truthy(Wingmen(world)) && FpvDice.Roll(f) < CREW.swat * Wingmen(world)) Wreck(world, f);
                    }
                    // A kick that finds nothing: the other foot was not ready for that.
                    if (r.v == 2 && world.t - r.at > 0.8 && world.t - r.at - Types.DT <= 0.8 && FpvDice.Roll(f) < 0.55)
                        Trip(world, i, "back");
                }
                else if (r.mode == "help") yaw = FpvNetActs.HelperWalk(world, f, i);
                else if (r.mode == "tug") yaw = toYou;
                else if (r.mode == "hug") yaw = gap > 0.8 ? DriverActions.Chase(world, you.pos, 2.4) : toYou;
                else if (r.mode == "statue") yaw = d.yaw;
                else if (r.mode == "shield")
                {
                    // Round to the far side of the other one, whichever side that is by now.
                    var a = V8.Atan2(you.pos.x - f.pos.x, you.pos.z - f.pos.z);
                    var back = new Vec3 { x = you.pos.x + V8.Sin(a) * 0.75, y = 0, z = you.pos.z + V8.Cos(a) * 0.75 };
                    if (SharedMath.Dist2d(d.pos, back) > 0.25 && gap < 4) DriverActions.Chase(world, back, 3.6);
                    yaw = toYou;
                }
                else if (r.mode == "hide") yaw = toDrone;
                else if (!helping && down && r.mode == "run")
                {
                    // Back for the one who fell, and up with them.
                    yaw = gap > 1.15 ? DriverActions.Chase(world, you.pos, 3.8) : toYou;
                    if (gap <= 1.15)
                    {
                        Mode(world, r, "tug", 0.5);
                        Yell(world, i, "up", true);
                    }
                }
                else if (!helping && !leads)
                {
                    yaw = Beside(world, d, you, mate, gap, r.mode == "duck" ? DUCK_PACE(r.v) : 9);
                    if (mate.mode == "hide" && r.mode == "run" && gap < 1.5)
                    {
                        Mode(world, r, "hide", 1.6);
                        Yell(world, i, "hide");
                    }
                }
                else
                {
                    if (r.goal == null) NextGoal(world, i);
                    // Waits for the other one, a bit.
                    var wait = helping
                    || Js.Truthy(f.apart)
                    || mate.@out
                    || Js.Truthy(mate.net)
                    || gap < 2.2
                        ? 1
                        : gap < 5 ? 0.6 : 0.35;
                    var pace = r.mode == "duck"
                        ? DUCK_PACE(r.v)
                        : r.mode == "sneak" ? 1.25 : r.mode == "look" ? 3 : 3.3 + r.panic + CREW.pace * Wingmen(world);
                    yaw = r.goal != null ? DriverActions.Chase(world, r.goal, pace * wait) : d.yaw;
                    if (!helping && r.goal != null && SharedMath.Dist2d(d.pos, r.goal) < 0.8)
                    {
                        var cover = SPOTS.Exists(
                            pair => pair.Item3 == true
                            && pair.Item1 == r.goal.x
                            && pair.Item2 == r.goal.z
                        );
                        if (cover && r.mode == "run")
                        {
                            Mode(world, r, "hide", 1.6 + FpvDice.Roll(f) * 2.4);
                            Yell(world, i, "hide");
                        }
                        else NextGoal(world, i);
                    }
                }
                // Can't see where they are going in there.
                if (r.mode == "netrun") yaw += 0.3 * V8.Sin(world.t * 6);
                // Round and round with the arms out.
                if (r.mode == "duck" && r.v == FpvPoses.SPIN) yaw = d.yaw + 1.5;
            }
            // The static navigation grid cannot see vehicles that have moved.
            if (d.state == "flee")
            {
                var x = d.pos.x;
                var z = d.pos.z;
                VehicleRules.CollideCars(world, d.pos, DriverActions.BODY_RADIUS);
                if (x != d.pos.x || z != d.pos.z)
                {
                    Player.Collide(d.pos, DriverActions.BODY_RADIUS, StopCar.GeometryNow(world).solids, world.level.bounds);
                    Doors.CollideDoors(world, d.pos, DriverActions.BODY_RADIUS);
                    d.pos.y = SharedTerrain.HeightAt(world.level, d.pos.x, d.pos.z);
                    d.pathAt = world.t;
                }
            }
            var up = V8.Atan2(f.pos.y - 1.3, Math.Max(0.6, SharedMath.Dist2d(f.pos, d.pos)));
            var side = SharedMath.Clamp(SharedMath.WrapAngle(toDrone - yaw), -1.1, 1.1);
            return new RunnerMove {
                pose = FpvPoses.FpvPose(
                    r.mode,
                    world.t - r.at,
                    world.t + i * 1.7,
                    new FpvPoseAt { up = up, side = side, bag = r.bag.Count > 0, panic = r.panic, v = r.v }
                ),
                yaw = yaw,
                rate = r.mode == "duck" ? 16 : r.mode == "swat" ? 18 : 11,
                turn = r.mode == "swat" ? 12 : 8,
            };
        }

        /// <summary>What a stick position does, second by second: lean the body, push along it, and let the air slow it.</summary>
        internal static void Fly(World world, Fpv f, PlayerInput input)
        {
            var top = input.sprint ? 17.5 : 11.5;
            var sin = V8.Sin(f.yaw);
            var cos = V8.Cos(f.yaw);
            var mz = SharedMath.Clamp(input.move.z, -1, 1);
            var mx = SharedMath.Clamp(input.move.x, -1, 1);
            // Forward is where the camera points, up and down included, so you fly at what you look at.
            var climb = V8.Sin(input.pitch) * (mz > 0 ? mz : 0);
            var want = new Vec3 {
                x = (-sin * mz * (mz < 0 ? 0.6 : 1) + cos * mx * 0.7) * top,
                y = climb * top * 0.85 + (input.jump == true ? 5.5 : 0) - (input.aim ? 5.5 : 0),
                z = (-cos * mz * (mz < 0 ? 0.6 : 1) - sin * mx * 0.7) * top,
            };
            // It slides: slow to turn round, quicker to brake when told to.
            var grip = Js.Truthy(mz) || Js.Truthy(mx) ? 1.9 : 0.85;
            var ax = SharedMath.Clamp((want.x - f.vel.x) * grip, -24, 24);
            var az = SharedMath.Clamp((want.z - f.vel.z) * grip, -24, 24);
            var ay = SharedMath.Clamp((want.y - f.vel.y) * 4.2, -9, 17);
            // The body has to lean before it can push that way, and that takes a moment.
            var fwd = -sin * ax - cos * az;
            var right = cos * ax - sin * az;
            f.tilt.f = SharedMath.Damp(
                f.tilt.f,
                SharedMath.Clamp(V8.Atan2(fwd, G + ay * 0.4), -0.95, 1.05),
                9,
                Types.DT
            );
            f.tilt.r = SharedMath.Damp(
                f.tilt.r,
                SharedMath.Clamp(V8.Atan2(right, G + ay * 0.4), -1.05, 1.05),
                9,
                Types.DT
            );
            // Hard over, some of the push that holds it up is spent sideways: it sinks a little in a tight turn.
            var lift = V8.Cos(f.tilt.f) * V8.Cos(f.tilt.r);
            var gx = V8.Tan(f.tilt.f) * G;
            var gr = V8.Tan(f.tilt.r) * G;
            f.vel.x += (-sin * gx + cos * gr) * Types.DT;
            f.vel.z += (-cos * gx - sin * gr) * Types.DT;
            f.vel.y += (ay - (1 - lift) * 3.2) * Types.DT;
            // A light wobble in the air, the same for everybody.
            f.vel.x += V8.Sin(world.t * 2.3) * 0.25 * Types.DT;
            f.vel.y += V8.Sin(world.t * 3.1 + 1) * 0.4 * Types.DT;
            f.throttle = SharedMath.Damp(
                f.throttle,
                SharedMath.Clamp((G + ay) / Math.Max(0.35, lift) / 34 + V8.Hypot(ax, az) / 60, 0.08, 1),
                12,
                Types.DT
            );
        }

        /// <summary>The picture: heading from the mouse, nose down when it speeds up, up when it brakes, leaning into turns.</summary>
        internal static void Look(Fpv f, PlayerInput input)
        {
            var was = f.yaw;
            f.yaw = FpvTour.TurnTo(f.yaw, input.yaw, 1 - V8.Exp(-14 * Types.DT), 5.5 * Types.DT);
            var rate = SharedMath.WrapAngle(f.yaw - was) / Types.DT;
            f.pitch = SharedMath.Damp(f.pitch, SharedMath.Clamp(input.pitch, -1.3, 1.1) - f.tilt.f * 0.2, 13, Types.DT);
            f.roll = SharedMath.Damp(
                f.roll,
                SharedMath.Clamp(-f.tilt.r * 0.5 + rate * 0.06, -0.68, 0.68),
                11,
                Types.DT
            );
        }

        /// <summary>Keeps it off people: it is steered round them, whatever the pilot does.</summary>
        internal static void People(World world, Fpv f)
        {
            var all = new List<ICivilianOrDriverOrOfficer> {
                world.driver,
                Js.Spread(world.extras.ConvertAll<ICivilianOrDriverOrOfficer>(x1 => x1)),
                Js.Spread(world.civilians.ConvertAll<ICivilianOrDriverOrOfficer>(x2 => x2)),
                Js.Spread(world.officers.Filter((_, i) => i > 0).ConvertAll<ICivilianOrDriverOrOfficer>(x3 => x3)),
            };
            foreach (var p in all.Each())
            {
                var dy = f.pos.y - SharedMath.Clamp(f.pos.y, p.pos.y, p.pos.y + 1.5);
                var dx = f.pos.x - p.pos.x;
                var dz = f.pos.z - p.pos.z;
                var d = V8.Hypot(dx, dy, dz);
                var keep = PERSON_R + 0.25;
                if (d >= keep) continue;
                if (V8.Hypot(dx, dz) < 1e-3 && Math.Abs(dy) < 1e-3) (dx, dz, d) = (V8.Cos(f.yaw), -V8.Sin(f.yaw), 1);
                var n = new Vec3 { x = dx / d, y = dy / d, z = dz / d };
                var into = f.vel.x * n.x + f.vel.y * n.y + f.vel.z * n.z;
                if (into < 0)
                {
                    f.vel.x -= n.x * into;
                    f.vel.y -= n.y * into;
                    f.vel.z -= n.z * into;
                }
                f.pos.x = p.pos.x + n.x * keep;
                f.pos.z = p.pos.z + n.z * keep;
                f.pos.y += n.y * Math.Max(0, keep - d);
            }
        }

        internal const double HARD = 8.5;

        internal static void Knock(World world, Fpv f, Vec3 n, string by)
        {
            var into = -(f.vel.x * n.x + f.vel.y * n.y + f.vel.z * n.z);
            if (into <= 0) return;
            var dead = into > HARD && by != "hedge";
            var k = dead ? 1.1 : 1.45;
            f.vel.x += n.x * into * k;
            f.vel.y += n.y * into * k;
            f.vel.z += n.z * into * k;
            if (into < 1.6 || world.t - f.bumpAt < 0.15) return;
            f.bumpAt = world.t;
            f.snow = Math.Max(f.snow, dead ? 1 : SharedMath.Clamp(into / 9, 0.25, 0.8));
            // Thrown over on the side it hit.
            f.tilt.r += (V8.Cos(f.yaw) * n.x - V8.Sin(f.yaw) * n.z) * into * 0.12;
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "fpvBump",
                    at = new Vec3(f.pos),
                    speed = Js.Round(into),
                    by = by,
                    dead = dead ? true : (bool?)null,
                }
            );
            if (dead) Wreck(world, f);
        }

        /// <summary>That one is gone: down it goes, and the next is on its way.</summary>
        internal static void Wreck(World world, Fpv f)
        {
            f.lost++;
            f.spareAt = world.t + SPARE_S;
            MissionRules.RaiseFlag(world, f.lost >= 3 ? "drones3" : "droneLost");
            var def = world.incident.fpv;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "officer", text = def.crash[(int)((f.lost - 1) % def.crash.Count)] },
                new SayOpts { how = "cut" }
            );
        }

        /// <summary>Where each kind of car's cabin ends at the back, from the middle of the car (as drawn; it starts at 0.95).</summary>
        internal static readonly Table<double?> CABIN_BACK = new Table<double?> {
            ["sedan"] = -1.62,
            ["hatch"] = -2.08,
            ["pickup"] = -1.5,
        };

        internal static readonly WeakMap<Level, List<Box>> cabinsOf = new WeakMap<Level, List<Box>>();

        /// <summary>The parked cars' cabins. Their boxes in the level stop at window height, and a drone would fly in through the glass.</summary>
        public static List<Box> Cabins(Level level)
        {
            var @out = cabinsOf.Get(level);
            if (@out == null)
            {
                @out = level.props.FindAll(p => p.kind == "car").ConvertAll(
                    p =>
                    {
                        var back = CABIN_BACK[Js.Str(p.@params?["type"])] ?? -1.62;
                        var mid = (0.95 + back) / 2;
                        double way = V8.Cos(p.rotY ?? 0) < 0 ? -1 : 1;
                        return new Box {
                            center = new Vec3 {
                                x = p.pos.x,
                                y = RagdollCarSolid.CAR_ROOF / 2,
                                z = p.pos.z + mid * way,
                            },
                            half = new Vec3 { x = 0.9, y = RagdollCarSolid.CAR_ROOF / 2, z = (0.95 - back) / 2 },
                            tag = "car",
                        };
                    }
                );
                cabinsOf.Set(level, @out);
            }
            return @out;
        }

        /// <summary>Walls, cars, poles, trees, the ground, and the edge of what the radio reaches.</summary>
        internal static void Solids(World world, Fpv f)
        {
            foreach (var c in new List<Box>(StopCar.GeometryNow(world).colliders) { Js.Spread(Cabins(world.level)) })
            {
                var q = new Vec3 {
                    x = SharedMath.Clamp(f.pos.x, c.center.x - c.half.x, c.center.x + c.half.x),
                    y = SharedMath.Clamp(f.pos.y, c.center.y - c.half.y, c.center.y + c.half.y),
                    z = SharedMath.Clamp(f.pos.z, c.center.z - c.half.z, c.center.z + c.half.z),
                };
                var dx = f.pos.x - q.x;
                var dy = f.pos.y - q.y;
                var dz = f.pos.z - q.z;
                var d = V8.Hypot(dx, dy, dz);
                if (d >= DRONE_R) continue;
                Vec3 n = null;
                if (d > 1e-5)
                {
                    n = new Vec3 { x = dx / d, y = dy / d, z = dz / d };
                    f.pos = new Vec3 { x = q.x + n.x * DRONE_R, y = q.y + n.y * DRONE_R, z = q.z + n.z * DRONE_R };
                }
                else
                {
                    // Inside it: out through the nearest side.
                    var px = c.half.x - Math.Abs(f.pos.x - c.center.x);
                    var py = c.center.y + c.half.y - f.pos.y;
                    var pz = c.half.z - Math.Abs(f.pos.z - c.center.z);
                    if (py <= px && py <= pz)
                    {
                        n = new Vec3 { x = 0, y = 1, z = 0 };
                        f.pos.y += py + DRONE_R;
                    }
                    else if (px <= pz)
                    {
                        n = new Vec3 { x = Js.Or(Js.Sign(f.pos.x - c.center.x), 1), y = 0, z = 0 };
                        f.pos.x += n.x * (px + DRONE_R);
                    }
                    else
                    {
                        n = new Vec3 { x = 0, y = 0, z = Js.Or(Js.Sign(f.pos.z - c.center.z), 1) };
                        f.pos.z += n.z * (pz + DRONE_R);
                    }
                }
                Knock(world, f, n, c.tag ?? "wall");
            }
            var floor = SharedTerrain.HeightAt(world.level, f.pos.x, f.pos.z) + DRONE_R;
            if (f.pos.y < floor)
            {
                f.pos.y = floor;
                Knock(world, f, new Vec3 { x = 0, y = 1, z = 0 }, "ground");
            }
            var b = world.level.bounds;
            if (f.pos.y > CEILING) f.vel.y -= (f.pos.y - CEILING) * 6 * Types.DT + Math.Max(0, f.vel.y) * 3 * Types.DT;
            // The signal goes before the lot does: it is turned back, softly.
            double m = 4;
            var ox = Math.Max(0, b.minX + m - f.pos.x) - Math.Max(0, f.pos.x - b.maxX + m);
            var oz = Math.Max(0, b.minZ + m - f.pos.z) - Math.Max(0, f.pos.z - b.maxZ + m);
            f.vel.x += ox * 14 * Types.DT;
            f.vel.z += oz * 14 * Types.DT;
            f.pos.x = SharedMath.Clamp(f.pos.x, b.minX + 0.3, b.maxX - 0.3);
            f.pos.z = SharedMath.Clamp(f.pos.z, b.minZ + 0.3, b.maxZ - 0.3);
            var edge = Math.Min(1, (Math.Abs(ox) + Math.Abs(oz)) / m);
            f.snow = Math.Max(edge * 0.5, f.snow - Types.DT * 1.4);
        }

        /// <summary>Two drones in the same piece of air: both bounce off, or neither flies on.</summary>
        internal static void Clash(World world, Fpv f, List<double> on)
        {
            foreach (var (n, a) in on.Entries())
            {
                foreach (var b in on.Slice(n + 1))
                {
                    var x = Js.Truthy(a) ? (IFlight)f.wing[(int)(a - 1)] : f;
                    var y = f.wing[(int)(b - 1)];
                    var d = new Vec3 { x = x.pos.x - y.pos.x, y = x.pos.y - y.pos.y, z = x.pos.z - y.pos.z };
                    var l = V8.Hypot(d.x, d.y, d.z);
                    if (l >= CLASH_M || Js.Truthy(x.spareAt) || Js.Truthy(y.spareAt)) continue;
                    var m = l > 1e-3
                        ? new Vec3 { x = d.x / l, y = d.y / l, z = d.z / l }
                        : new Vec3 { x = 0, y = 1, z = 0 };
                    var v = new Vec3 { x = x.vel.x - y.vel.x, y = x.vel.y - y.vel.y, z = x.vel.z - y.vel.z };
                    var into = -(v.x * m.x + v.y * m.y + v.z * m.z);
                    foreach (var (z, s) in new List<(IFlight, double)> { (x, 1d), (y, (double)-1) })
                    {
                        var @out = (CLASH_M - l) / 2;
                        z.pos = new Vec3 {
                            x = z.pos.x + m.x * s * @out,
                            y = z.pos.y + m.y * s * @out,
                            z = z.pos.z + m.z * s * @out,
                        };
                        if (into <= 0) continue;
                        z.vel.x += m.x * s * into * 0.8;
                        z.vel.y += m.y * s * into * 0.8;
                        z.vel.z += m.z * s * into * 0.8;
                    }
                    if (into < 1.6 || world.t - Math.Max(x.bumpAt, y.bumpAt) < 0.4) continue;
                    var dead = into > CLASH_HARD;
                    var at = new Vec3 {
                        x = (x.pos.x + y.pos.x) / 2,
                        y = (x.pos.y + y.pos.y) / 2,
                        z = (x.pos.z + y.pos.z) / 2,
                    };
                    foreach (var z in new List<IFlight> { x, y })
                    {
                        z.bumpAt = world.t;
                        z.snow = Math.Max(z.snow, SharedMath.Clamp(into / 9, 0.25, 0.8));
                    }
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "fpvBump",
                            at = at,
                            speed = Js.Round(into),
                            by = "drone",
                            dead = dead ? true : (bool?)null,
                        }
                    );
                    if (dead)
                    {
                        f.lost += 2;
                        x.spareAt = y.spareAt = world.t + SPARE_S;
                        MissionRules.RaiseFlag(world, f.lost >= 3 ? "drones3" : "droneLost");
                    }
                    var lines = world.incident.fpv.clash;
                    var text = lines[(int)Math.Floor(FpvDice.Roll(f) * lines.Count)];
                    AsPilot(
                        world,
                        b,
                        () => DialogueFloor.Say(
                            world,
                            new Line { type = "speak", who = "officer", text = text },
                            new SayOpts { how = "remark" }
                        )
                    );
                }
            }
        }

        /// <summary>Any of them can move it along.</summary>
        internal static bool Pressed(List<PlayerInput> inputs) =>
            inputs.Exists(x => x.interact || x.fire || x.jump == true);

        /// <summary>The drone goes up from behind whoever flies it.</summary>
        internal static void Rise(World world, Fpv f)
        {
            var t = world.t;
            var was = f.pos;
            f.pos = FpvTour.OpenDrone(t, world.officer.pos);
            f.vel = new Vec3 {
                x = (f.pos.x - was.x) / Types.DT,
                y = (f.pos.y - was.y) / Types.DT,
                z = (f.pos.z - was.z) / Types.DT,
            };
            f.yaw = -Math.PI / 2;
            f.pitch = 0;
            f.tilt.f = SharedMath.Damp(f.tilt.f, SharedMath.Clamp(f.vel.x * 0.07, 0, 0.8), 8, Types.DT);
            f.throttle = SharedMath.Damp(
                f.throttle,
                Js.Truthy(f.vel.y) || Js.Truthy(f.vel.x) ? 0.75 : t > FpvTour.OPEN_S - 5.4 ? 0.25 : 0,
                5,
                Types.DT
            );
        }

        /// <summary>The opening: the call comes in, he puts the goggles on, and the drone goes up behind him.</summary>
        internal static void Open(World world, Fpv f, List<PlayerInput> inputs)
        {
            var t = world.t;
            foreach (var k in Pilots(world)) AsPilot(world, k, () => Rise(world, f));
            SayDue(world, f, world.incident.fpv.open.lines, t);
            if (t > FPV_OPEN_SKIP && Pressed(inputs)) f.skip = true;
            if (t < FpvTour.OPEN_S && !f.skip) return;
            Phase(world, "tour");
            f.skip = false;
            f.told = 0;
            var p = FpvTour.TourDrone(0);
            f.pos = new Vec3 { x = p.x, y = p.y, z = p.z };
            f.vel = new Vec3 { x = 0, y = 0, z = -4 };
            f.yaw = 0;
            f.pitch = -0.1;
            f.tilt = new FpvTilt { f = 0.4, r = 0 };
            f.throttle = 0.5;
            f.snow = 1;
        }

        /// <summary>Says the lines whose second has come.</summary>
        internal static void SayDue(World world, Fpv f, List<IncidentFpvOpenLines> lines, double t)
        {
            while (f.told < lines.Count
            && lines[(int)f.told].at <= t)
            {
                var l = lines[(int)f.told++];
                if (l.who == "dispatch") DialogueFloor.Say(world, new Line { type = "radio", text = l.text });
                else if (l.who == "officer")
                    DialogueFloor.Say(
                        world,
                        new Line { type = "speak", who = "officer", text = l.text },
                        new SayOpts { how = "listen" }
                    );
                else
                {
                    f.runners[l.who == "extra1" ? 1 : 0].spokeAt = world.t;
                    Suspects.AsSuspect(
                        world,
                        l.who == "extra1" ? 1 : 0,
                        () => DialogueFloor.Say(
                            world,
                            new Line { type = "speak", who = "driver", text = l.text },
                            new SayOpts { how = "listen" }
                        )
                    );
                }
            }
        }

        internal static void Tour(World world, Fpv f, List<PlayerInput> inputs)
        {
            var t = world.t - f.at;
            // The picture comes up out of the snow.
            f.snow = Math.Max(0, f.snow - Types.DT * 1.4);
            var was = new Vec3(f.pos);
            var oldV = new Vec3(f.vel);
            var p = FpvTour.TourDrone(t);
            f.pos = new Vec3 { x = p.x, y = p.y, z = p.z };
            f.vel = new Vec3 {
                x = (p.x - was.x) / Types.DT,
                y = (p.y - was.y) / Types.DT,
                z = (p.z - was.z) / Types.DT,
            };
            var a = world.driver.pos;
            var b = world.extras[0].pos;
            var aim = p.on == 0 ? a : p.on == 1 ? b : new Vec3 { x = (a.x + b.x) / 2, y = a.y, z = (a.z + b.z) / 2 };
            var dx = aim.x - p.x;
            var dz = aim.z - p.z;
            var flatD = V8.Hypot(dx, dz);
            var k = 1 - V8.Exp(-7.5 * Types.DT);
            var old = f.yaw;
            if (flatD > 0.5) f.yaw = FpvTour.TurnTo(f.yaw, V8.Atan2(-dx, -dz), k, 6 * Types.DT);
            f.pitch = SharedMath.Damp(
                f.pitch,
                SharedMath.Clamp(V8.Atan2(aim.y + 0.85 - p.y, Math.Max(flatD, 0.7)), -1.25, 0.3),
                7,
                Types.DT
            );
            var right = (V8.Cos(f.yaw) * (f.vel.x - oldV.x) - V8.Sin(f.yaw) * (f.vel.z - oldV.z)) / Types.DT;
            var rate = SharedMath.WrapAngle(f.yaw - old) / Types.DT;
            f.roll = SharedMath.Damp(f.roll, SharedMath.Clamp(-right * 0.025 + rate * 0.13, -0.8, 0.8), 6, Types.DT);
            f.throttle = SharedMath.Damp(
                f.throttle,
                SharedMath.Clamp(0.35 + V8.Hypot(f.vel.x, f.vel.z) / 26 + f.vel.y * 0.06, 0.15, 1),
                8,
                Types.DT
            );
            SayDue(world, f, world.incident.fpv.tour, t);
            foreach (var item in FpvTour.TOUR_DROPS.Each())
            {
                var at = item[0];
                var i = item[1];
                if (t >= at && t - Types.DT < at) Drop(world, i);
            }
            if (t > FPV_SKIP_AFTER && Pressed(inputs)) f.skip = true;
            if (t < FpvTour.TOUR_S && !f.skip) return;
            Phase(world, "fly");
            for (int j = 0; j < 2; j++)
            {
                var runner = Who(world, j);
                runner.path.Clear();
                runner.pathAt = world.t;
            }
            MissionRules.RaiseFlag(world, "fpvFly");
            f.battery = 1;
            foreach (var r in f.runners.Each())
            {
                Mode(world, r, "run", 0);
                r.safe = world.t + 1;
                r.goal = null;
            }
            // The others come in over the cars, side by side, looking where the picture looked.
            f.apartAt = world.t + CREW.first;
            var yaw = f.yaw;
            var pitch = f.pitch;
            f.wing.ForAll(
                (_, k1) =>
                {
                    AsPilot(
                        world,
                        k1 + 1,
                        () =>
                        {
                            Behind(world, f, yaw, (Js.Truthy(k1 % 2) ? 1 : -1) * 1.8 * (1 + Js.Shr(k1, 1)));
                            f.pitch = pitch;
                        }
                    );
                }
            );
        }

        /// <summary>Co-op: with more than one drone up they stop doing everything together, and one drone can't stay on both.</summary>
        internal static void SplitUp(World world, Fpv f)
        {
            if (f.wing.Count == 0) return;
            if (Js.Truthy(f.apart))
            {
                if (world.t < f.apart) return;
                f.apart = 0;
                f.apartAt = world.t + CREW.together;
                f.runners.ForAll(r => r.goal = null);
            }
            else if (world.t > f.apartAt && Js.Truthy(Wingmen(world)) && f.runners.TrueForAll(Nimble))
            {
                f.apart = world.t + CREW.apart;
                f.parted++;
                foreach (var r in f.runners.Each())
                {
                    Mode(world, r, "run", 0);
                    r.goal = null;
                }
                NextGoal(world, 0);
                NextGoal(world, 1);
                Yell(world, 0, "split", true);
                f.answer = new FpvAnswer { at = world.t + 1.4, i = 1, kind = "split" };
            }
        }

        internal static void Passes(World world, Fpv f)
        {
            var hit = new List<SwipeHit>();
            foreach (var i in new List<double> { 0, 1 })
            {
                var r = f.runners[(int)i];
                var d = Who(world, i);
                if (r.@out || Js.Truthy(r.net) || world.t < r.safe || r.mode == "fallen") continue;
                var dy = f.pos.y - SharedMath.Clamp(f.pos.y, d.pos.y, d.pos.y + 1.4);
                var dist = Math.Max(0, V8.Hypot(f.pos.x - d.pos.x, dy, f.pos.z - d.pos.z) - 0.25);
                var speed = V8.Hypot(
                    f.vel.x - (d.pos.x - d.prevPos.x) / Types.DT,
                    f.vel.y,
                    f.vel.z - (d.pos.z - d.prevPos.z) / Types.DT
                );
                if (dist < SWIPE_M && speed > SWIPE_SPEED) hit.Add(new SwipeHit { i = i, dist = dist, speed = speed });
            }
            if (hit.Count != 0) Swipe(world, hit);
        }

        /// <summary>How near the two of them come to each other when it is over.</summary>
        internal const double GATHER_M = 1.7;

        /// <summary>The chase is over: whoever is still in it puts their hands up.</summary>
        public static void Finish(World world, Fpv f, string why)
        {
            var def = world.incident.fpv;
            Phase(world, "fall");
            f.held = why != "battery";
            f.why = why;
            // A net already in the air can win it while the drone lies in pieces: the picture comes back for the end.
            foreach (var x in new List<IFlight> { f, Js.Spread(f.wing) }) x.spareAt = 0;
            f.apart = 0;
            var both = f.runners.TrueForAll(r => !r.@out);
            if (why != "netted") MissionRules.RaiseFlag(world, why == "dropped" ? "allDropped" : "batteryDead");
            else if (both) MissionRules.RaiseFlag(world, "bothNetted");
            // Whoever lies under a net gets a moment under it for the picture, then climbs out.
            foreach (var r in f.runners) if (Js.Truthy(r.net)) r.until = Math.Min(r.until, world.t + 3.2);
            // "You got us" is for two.
            var @out = why == "netted" && !both ? new List<string>() : def.done[why];
            if (Js.Truthy(@out.At(0)) && !f.runners[0].@out)
                Suspects.AsSuspect(world, 0, () => DriverActions.DriverSay(world, @out[0], true));
            if (Js.Truthy(@out.At(1)) && !f.runners[1].@out)
                Suspects.AsSuspect(world, 1, () => DriverActions.DriverSay(world, @out[1], true));
        }

        /// <summary>A slow turn round the two of them, or round whoever is left, with both in the picture.</summary>
        internal static void Circle(World world, Fpv f, double t, double n)
        {
            var on = new List<double> { 0, 1 }.FindAll(i => !f.runners[(int)i].@out).ConvertAll(i => Who(world, i).pos);
            var mid = new XZ {
                x = on.Reduce(0d, (n1, p) => n1 + p.x) / on.Count,
                z = on.Reduce(0d, (n1, p) => n1 + p.z) / on.Count,
            };
            var apart = Js.Max(on.ConvertAll(p => SharedMath.Dist2d(p, new Vec3(mid) { y = 0 })));
            // Two who ended up far from each other: the nearer one gets the picture.
            if (apart > 4)
            {
                var near = on.Reduce((a, b) => SharedMath.Dist2d(a, f.pos) < SharedMath.Dist2d(b, f.pos) ? a : b);
                (mid.x, mid.z) = (near.x, near.z);
            }
            var a1 = V8.Atan2(f.pos.x - mid.x, f.pos.z - mid.z) + 0.5;
            var r = 2.9 + 0.35 * n + (apart > 4 ? 0 : apart);
            var k = Math.Min(1, t * 1.5) * 1.5;
            f.vel.x = SharedMath.Damp(
                f.vel.x,
                SharedMath.Clamp((mid.x + V8.Sin(a1) * r - f.pos.x) * k, -6, 6),
                5,
                Types.DT
            );
            f.vel.z = SharedMath.Damp(
                f.vel.z,
                SharedMath.Clamp((mid.z + V8.Cos(a1) * r - f.pos.z) * k, -6, 6),
                5,
                Types.DT
            );
            f.vel.y = SharedMath.Damp(f.vel.y, SharedMath.Clamp((2 + 0.45 * n - f.pos.y) * 1.6, -3, 3), 5, Types.DT);
            var d = V8.Hypot(mid.x - f.pos.x, mid.z - f.pos.z);
            f.yaw = FpvTour.TurnTo(
                f.yaw,
                V8.Atan2(f.pos.x - mid.x, f.pos.z - mid.z),
                1 - V8.Exp(-6 * Types.DT),
                5 * Types.DT
            );
            f.pitch = SharedMath.Damp(
                f.pitch,
                SharedMath.Clamp(V8.Atan2(0.6 - f.pos.y, Math.Max(d, 1)), -1, 0.2),
                6,
                Types.DT
            );
            f.roll = SharedMath.Damp(f.roll, 0.06, 5, Types.DT);
            f.tilt = new FpvTilt {
                f = SharedMath.Damp(f.tilt.f, 0.05, 5, Types.DT),
                r = SharedMath.Damp(f.tilt.r, 0.1, 5, Types.DT),
            };
        }

        /// <summary>Drone `n` when it is over: round them, or down on the tarmac.</summary>
        internal static void Settle(World world, Fpv f, double n)
        {
            var t = world.t - f.at;
            var floor = SharedTerrain.HeightAt(world.level, f.pos.x, f.pos.z) + 0.13;
            f.throttle = SharedMath.Damp(f.throttle, f.held ? 0.4 : 0, 3, Types.DT);
            if (f.held) Circle(world, f, t, n);
            else if (f.pos.y > floor + 0.01)
            {
                f.vel.y = Math.Max(f.vel.y - 6 * Types.DT, -5);
                f.vel.x *= V8.Exp(-1.6 * Types.DT);
                f.vel.z *= V8.Exp(-1.6 * Types.DT);
            }
            else
            {
                f.vel = new Vec3 { x = 0, y = 0, z = 0 };
                // On its side on the tarmac, still filming their shoes.
                f.roll = SharedMath.Damp(f.roll, 0.42, 9, Types.DT);
                f.pitch = SharedMath.Damp(f.pitch, 0.12, 9, Types.DT);
            }
            f.pos = new Vec3 {
                x = f.pos.x + f.vel.x * Types.DT,
                y = Math.Max(floor, f.pos.y + f.vel.y * Types.DT),
                z = f.pos.z + f.vel.z * Types.DT,
            };
            var from = f.vel.y;
            People(world, f);
            Solids(world, f);
            if (from < -1 && f.vel.y > 0) f.vel.y *= 0.3;
        }

        internal static void Fall(World world, Fpv f)
        {
            var t = world.t - f.at;
            foreach (var k in Pilots(world)) AsPilot(world, k, () => Settle(world, f, k));
            if (t < (f.held ? 5.5 : 4.2) || f.runners.Some((r, i) => !r.@out && Who(world, i).state != "flee")) return;
            var both = f.runners.TrueForAll(r => !r.@out);
            if (both && t < 12 && SharedMath.Dist2d(Who(world, 0).pos, Who(world, 1).pos) > GATHER_M + 0.1) return;
            Phase(world, "done");
            MissionRules.RaiseFlag(world, "fpvDone");
            foreach (var i in new List<double> { 0, 1 })
            {
                if (!f.runners[(int)i].@out)
                {
                    Suspects.AsSuspect(
                        world,
                        i,
                        () =>
                        {
                            var d = world.driver;
                            d.intent = "comply";
                            d.compliance = 100;
                            d.path = new List<Vec3>();
                            DriverActions.SetState(world, "hands_up");
                        }
                    );
                }
            }
        }

        /// <summary>One tick of the drones and of what they do to the two of them; `all`: every officer's input, in their order.</summary>
        public static void UpdateFpv(World world, List<PlayerInput> all)
        {
            var f = world.fpv;
            if (f == null || f.phase == "done") return;
            CrewUp(world, f);
            var on = Pilots(world);
            var inputs = on.ConvertAll(k => all[(int)k]);
            foreach (var i in new List<double> { 0, 1 })
            {
                var r = f.runners[(int)i];
                var d = Who(world, i);
                if (r.@out) continue;
                // A partner on foot got to them: they are out of the chase and the ordinary rules have them.
                if (!new List<string> { "flee", "rising" }.Contains(d.state) && r.mode != "fallen") r.@out = true;
                if (r.mode == "fallen")
                {
                    if (!new List<string> { "prone", "rising", "flee" }.Contains(d.state)) r.@out = true;
                    else if (d.state == "prone" && world.t > r.until)
                        Suspects.AsSuspect(world, i, () => DriverStruggle.StandUp(world));
                    else if (d.state == "flee")
                    {
                        Mode(world, r, "run", 0);
                        r.safe = world.t + 0.8;
                    }
                }
            }
            if (f.phase == "open")
            {
                Open(world, f, inputs);
                return;
            }
            if (f.phase == "tour")
            {
                on.ForAll((k, n) => (Js.Truthy(k) ? (IFlight)f.wing[(int)(k - 1)] : f).fireHeld = inputs[(int)n].fire);
                Tour(world, f, inputs);
                return;
            }
            on.ForAll((k, n) => AsPilot(world, k, () => FpvNets.ShootNet(world, f, inputs[(int)n])));
            FpvNets.UpdateNets(world, f);
            if (f.answer != null && world.t >= f.answer.at)
            {
                var i = f.answer.i;
                var kind = f.answer.kind;
                f.answer = null;
                if (Nimble(f.runners[(int)i])) Yell(world, i, kind, true);
            }
            if (world.fpv.phase != "fly" && world.fpv.phase != "fall") return;
            if (f.phase == "fall")
            {
                Fall(world, f);
                return;
            }
            if (f.runners.TrueForAll(r => r.@out))
            {
                Phase(world, "done");
                MissionRules.RaiseFlag(world, "fpvDone");
                return;
            }
            SplitUp(world, f);
            if (on.Exists(k => !Js.Truthy((Js.Truthy(k) ? (IFlight)f.wing[(int)(k - 1)] : f).spareAt)))
                f.battery = Math.Max(0, f.battery - Types.DT / FPV_BATTERY_S);
            var up = on.Filter((k, n) => AsPilot(world, k, () => Flight(world, f, inputs[(int)n])));
            Clash(world, f, on);
            if (up.Count == 0) return;
            if (f.runners.TrueForAll(r => r.@out || r.bag.Count == 0)
                && f.runners.TrueForAll(
                    r => !Js.Truthy(r.net)
                    && !new List<string> { "fallen", "hood" }.Contains(r.mode)
                ))
                Finish(world, f, "dropped");
            else if (f.battery <= 0) Finish(world, f, "battery");
        }

        /// <summary>One drone for one tick. False when it is a wreck.</summary>
        internal static bool Flight(World world, Fpv f, PlayerInput input)
        {
            if (Js.Truthy(f.spareAt))
            {
                // Wrecked: it drops where it hit, the picture is snow, and somebody runs to the trunk.
                f.throttle = 0;
                f.snow = 1;
                f.vel = new Vec3 { x = f.vel.x * 0.94, y = f.vel.y - G * Types.DT, z = f.vel.z * 0.94 };
                f.roll += 5 * Types.DT;
                f.pos = new Vec3 {
                    x = f.pos.x + f.vel.x * Types.DT,
                    y = f.pos.y + f.vel.y * Types.DT,
                    z = f.pos.z + f.vel.z * Types.DT,
                };
                var floor = SharedTerrain.HeightAt(world.level, f.pos.x, f.pos.z) + 0.1;
                if (f.pos.y < floor) f.pos.y = floor;
                if (world.t < f.spareAt) return false;
                f.spareAt = 0;
                Launch(world, f, input);
                return false;
            }
            Fly(world, f, input);
            Look(f, input);
            f.pos = new Vec3 {
                x = f.pos.x + f.vel.x * Types.DT,
                y = f.pos.y + f.vel.y * Types.DT,
                z = f.pos.z + f.vel.z * Types.DT,
            };
            People(world, f);
            Solids(world, f);
            if (Js.Truthy(f.spareAt)) return false;
            Passes(world, f);
            return true;
        }

        /// <summary>In the air behind whichever of them is still running, over the cars and `side` metres to the right, pointed at `yaw`.</summary>
        internal static void Behind(World world, Fpv f, double yaw, double side = 0)
        {
            double i = f.runners[0].@out ? 1 : 0;
            var d = Who(world, i);
            var b = world.level.bounds;
            f.yaw = yaw;
            f.pos = new Vec3 {
                x = SharedMath.Clamp(
                    d.pos.x + V8.Sin(f.yaw) * 8 + V8.Cos(f.yaw) * side,
                    Math.Max(b.minX + 5, -5),
                    b.maxX - 5
                ),
                y = 5.5,
                z = SharedMath.Clamp(d.pos.z + V8.Cos(f.yaw) * 8 - V8.Sin(f.yaw) * side, b.minZ + 5, b.maxZ - 5),
            };
            f.vel = new Vec3 { x = 0, y = 0, z = 0 };
            f.tilt = new FpvTilt { f = 0, r = 0 };
            f.roll = 0;
            f.snow = 0.8;
        }

        /// <summary>The spare goes up.</summary>
        internal static void Launch(World world, Fpv f, PlayerInput input)
        {
            Behind(world, f, input.yaw);
            f.pitch = SharedMath.Clamp(input.pitch, -1.3, 1.1);
            world.events.Add(new SimEvent { t = world.t, type = "fpvPhase", to = "spare" });
            var def = world.incident.fpv;
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "officer", text = def.spare[(int)((f.lost - 1) % def.spare.Count)] },
                new SayOpts { how = "remark" }
            );
        }

        internal static double Q(double v) => Js.Round(v * 1000) / 1000;

        internal static IFlightFrame FlightFrame(World world, IFlight f, bool off) =>
            new FlightFrame {
                pos = new Vec3 { x = Q(f.pos.x), y = Q(f.pos.y), z = Q(f.pos.z) },
                yaw = Q(f.yaw),
                pitch = Q(f.pitch),
                roll = Q(f.roll),
                tilt = new List<double> { Q(f.tilt.f), Q(f.tilt.r) },
                throttle = Q(f.throttle),
                snow = Q(f.snow),
                speed = Q(V8.Hypot(f.vel.x, f.vel.y, f.vel.z)),
                swipes = f.swipes,
                ammo = f.ammo,
                combo = f.close != null && world.t - f.close.at < COMBO_S ? f.combo : 0,
                best = f.best,
                dead = Js.Truthy(f.spareAt) ? true : (bool?)null,
                close = f.close != null
                    ? new FpvFrameClose { at = f.close.at, d = f.close.d, items = f.close.items, both = f.close.both }
                    : null,
                off = off ? true : (bool?)null,
            };

        public static FpvFrame FpvFrame(World world)
        {
            var f = world.fpv;
            if (f == null || f.phase == "done") return null;
            var on = Pilots(world);
            return Js.Make(new FpvFrame(FlightFrame(world, f, !on.Contains(0) && on.Count > 0)), o1 =>
            {
                if (f.wing.Count != 0) {
                    o1.wing = f.wing.Map((x, k) => FlightFrame(world, x, !on.Contains(k + 1)));
                }
                o1.phase = f.phase;
                o1.at = f.at;
                o1.battery = Q(f.battery);
                o1.lost = f.lost;
                if (Js.Truthy(f.apart)) {
                    o1.apart = true;
                }
                o1.left = f.runners.Reduce(0d, (n, r) => n + (r.@out ? 0 : r.bag.Count));
                o1.score = f.score;
                o1.caught = f.caught;
                if (f.nets.Count != 0) {
                    o1.nets = f.nets.ConvertAll(
                        n => new FpvFrameNets {
                            pos = new Vec3 { x = Q(n.pos.x), y = Q(n.pos.y), z = Q(n.pos.z) },
                            yaw = Q(V8.Atan2(n.vel.x, n.vel.z)),
                            pitch = Q(V8.Atan2(n.vel.y, V8.Hypot(n.vel.x, n.vel.z))),
                            open = Q(FpvNets.NetOpen(world, n)),
                        }
                    );
                }
                if (f.runners.Exists(r => Js.Truthy(r.net))) {
                    o1.netted = f.runners.FlatMap(
                        (r, si) => Js.Truthy(r.net)
                            ? new List<FpvFrameNetted> {
                                Js.Make(new FpvFrameNetted { si = si, at = r.net }, o2 =>
                                {
                                    if (r.mode == "peel") {
                                        o2.by = si;
                                    } else {
                                        if (f.runners[(int)(1 - si)].mode == "help") {
                                            o2.by = 1 - si;
                                        }
                                    }
                                    if (FpvNetActs.RunsInNet(r.mode)) {
                                        o2.up = true;
                                    }
                                }),
                            }
                            : new List<FpvFrameNetted>()
                    );
                }
                if (f.shed != null) {
                    o1.shed = new FpvFrameShed {
                        at = f.shed.at,
                        from = f.shed.from,
                        by = f.shed.by,
                        on = f.shed.on,
                        to = f.shed.to,
                    };
                }
                o1.bags = new List<double> { f.runners[0].bag.Count, f.runners[1].bag.Count };
                o1.full = f.full;
                o1.every = FpvNets.NetEvery(f.wing.Count);
                if (Js.Truthy(f.why)) {
                    o1.why = f.why;
                }
            });
        }

        /// <summary>The chase as officer `i` flies it: their own drone, with everything they all share. The first flight is one picture for everybody.</summary>
        public static FpvFrame FpvOf(FpvFrame f, double i)
        {
            var own = i > 0 && f?.phase != "tour" ? (IFlightFrame)f?.wing?.At(i - 1) : null;
            if (f == null || own == null) return f;
            var rest = new Shape14(f);
            return Js.Make(new FpvFrame(rest), o1 =>
            {
                o1.Assign(own);
            });
        }

        /// <summary>Is officer `i` one of the pilots?</summary>
        public static bool FpvPilot(FpvFrame f, double i) => f != null && (i == 0 || f.wing?.At(i - 1) != null);

        /// <summary>One drone between two moments.</summary>
        internal static T FlightBetween<T>(T a, IFlightFrame b, double k) where T : IFlightFrame
        {
            // A spare going up is a cut, not a flight across the lot.
            if (b.dead != a.dead) return a;
            double L(double p, double q) => SharedMath.Lerp(p, q, k);
            return Js.Make(Js.Copy(a), o1 =>
            {
                o1.pos = new Vec3 { x = L(a.pos.x, b.pos.x), y = L(a.pos.y, b.pos.y), z = L(a.pos.z, b.pos.z) };
                o1.yaw = a.yaw + SharedMath.WrapAngle(b.yaw - a.yaw) * k;
                o1.pitch = L(a.pitch, b.pitch);
                o1.roll = L(a.roll, b.roll);
                o1.tilt = new List<double> { L(a.tilt[0], b.tilt[0]), L(a.tilt[1], b.tilt[1]) };
                o1.throttle = L(a.throttle, b.throttle);
                o1.snow = L(a.snow, b.snow);
                o1.speed = L(a.speed, b.speed);
            });
        }

        /// <summary>Between two frames of the same chase.</summary>
        public static FpvFrame FpvBetween(FpvFrame a, FpvFrame b, double k)
        {
            if (b == null || a.phase == "open" != (b.phase == "open")) return a;
            // The others' drones are put in their places the moment the first flight ends.
            var jump = a.phase == "tour" && b.phase != "tour";
            double L(double p, double q) => SharedMath.Lerp(p, q, k);
            var nets = b.nets?.Count == a.nets?.Count ? b.nets : null;
            return Js.Make(new FpvFrame(FlightBetween(a, b, k)), o1 =>
            {
                if (a.wing != null && b.wing != null && !jump) {
                    o1.wing = a.wing.Map(
                        (x, i) => b.wing.At(i) != null ? (IFlightFrame)FlightBetween(x, b.wing[(int)i], k) : x
                    );
                }
                if (a.nets != null && nets != null) {
                    o1.nets = a.nets.Map(
                        (n, i) =>
                        {
                            var m = nets[(int)i];
                            return new FpvFrameNets(n) {
                                pos = new Vec3 {
                                    x = L(n.pos.x, m.pos.x),
                                    y = L(n.pos.y, m.pos.y),
                                    z = L(n.pos.z, m.pos.z),
                                },
                                open = L(n.open, m.open),
                            };
                        }
                    );
                }
            });
        }

        /// <summary>For the co-op check: everything that has to be the same on both machines.</summary>
        public static List<double> FpvHash(Fpv f) =>
            new List<double> {
                f.pos.x,
                f.pos.y,
                f.pos.z,
                f.yaw,
                f.battery,
                f.lost,
                f.swipes,
                f.dice,
                f.ammo,
                f.nets.Count,
                f.runners[0].net,
                f.runners[1].net,
                f.runners[0].bag.Count,
                f.runners[1].bag.Count,
                Js.Spread(f.wing.FlatMap(x => new List<double> { x.pos.x, x.pos.y, x.pos.z, x.yaw, x.swipes, x.ammo })),
            };

        /// <summary>Every line of the flight, with who says it: the first flight's in order, then the ones that wait for their moment.</summary>
        public static List<List<string>> FpvLines(IncidentFpv def)
        {
            var @out = new List<IncidentFpvOpenLines>(def.open.lines) {
                Js.Spread(def.tour),
            }.ConvertAll(l => new List<string> { l.who, l.text });
            foreach (var by in new List<IncidentFpvSwipe> {
                def.swipe,
                def.swat,
                def.hide,
                def.netted,
                def.help,
                def.haul,
                def.unwind,
                def.legs,
                def.boot,
                def.hood,
                def.hug,
                def.statue,
                def.shield,
                def.up,
                def.sneak,
                def.split,
            })
                foreach (var who in new List<string> { "driver", "extra1" })
                    foreach (var text in by[who]) @out.Add(new List<string> { who, text });
            foreach (var text in new List<string>(def.net) {
                Js.Spread(def.crash),
                Js.Spread(def.spare),
                Js.Spread(def.clash),
            })
                @out.Add(new List<string> { "officer", text });
            foreach (var pair in Js.Values<List<string>>(def.done))
            {
                pair.ForAll(
                    (text, i) =>
                    {
                        @out.Add(new List<string> { Js.Truthy(i) ? "extra1" : "driver", text });
                    }
                );
            }
            return @out;
        }

        /// <summary>Nearer than this the one you are not talking to is only a hand in front of the camera (m).</summary>
        internal const double CROWDED = 1.7;

        /// <summary>
        /// Down on the ground again: you walk up to one of the two, and the other steps out of the way and stands beside
        /// them. Whoever you look at stays put, so both can be cuffed.
        /// </summary>
        public static void StandBeside(World world)
        {
            var f = world.fpv;
            if (f?.phase != "done" || f.runners.Exists(r => r.@out)) return;
            var two = new List<Driver> { world.driver, world.extras[0] };
            if (two.Exists(d => d.state != "hands_up" || d.ragdoll != null)) return;
            foreach (var o in world.officers.Each())
            {
                double Off(Driver d) =>
                    Math.Abs(SharedMath.WrapAngle(V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z) - o.yaw));
                var part1 = Off(two[0]) <= Off(two[1])
                    ? new List<object> { two[0], two[1] }
                    : new List<object> { two[1], two[0] };
                var on = part1[0];
                var other = part1[1];
                if (SharedMath.Dist2d(o.pos, ((Driver)other).pos) >= CROWDED
                    || SharedMath.Dist2d(o.pos, ((Driver)on).pos) > 6)
                    continue;
                var l = Js.Or(SharedMath.Dist2d(o.pos, ((Driver)on).pos), 1);
                var dx = (((Driver)on).pos.x - o.pos.x) / l;
                var dz = (((Driver)on).pos.z - o.pos.z) / l;
                double side = (((Driver)other).pos.x - o.pos.x) * dz - (((Driver)other).pos.z - o.pos.z) * dx < 0
                    ? -1
                    : 1;
                // Level with the one you talk to, or further along when you are right in front of them.
                var along = Math.Max(l, CROWDED);
                foreach (var s in new List<double> { side, -side })
                {
                    var to = new Vec3 {
                        x = o.pos.x + dx * along + dz * s * 1.1,
                        y = ((Driver)other).pos.y,
                        z = o.pos.z + dz * along - dx * s * 1.1,
                    };
                    var d = SharedMath.Dist2d(((Driver)other).pos, to);
                    var k = Math.Min(1, 1.8 * Types.DT / Js.Or(d, 1));
                    var q = new Vec3(((Driver)other).pos) {
                        x = SharedMath.Lerp(((Driver)other).pos.x, to.x, k),
                        z = SharedMath.Lerp(((Driver)other).pos.z, to.z, k),
                    };
                    if (!Nav.Walkable(world.level, ((Driver)other).pos, q)) continue;
                    ((Driver)other).pos.Assign(new Vec3 { x = q.x, z = q.z });
                    break;
                }
            }
        }
    }
}
