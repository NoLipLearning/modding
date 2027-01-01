// From packages/sim/src/pursuit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StartPursuitOpts
    {
        public string point;
        public double seed;
        public double? countdown;
        public string style;
    }

    public sealed partial class PursuitInfoResult
    {
        public Vec3 at;
        public string name;
        public double left;
        public string phase;
    }

    public static class PursuitRules
    {
        /// <summary>
        /// The pursuit (trunk and spikes plan, step K3). Other units are chasing a runner through town and
        /// ask the player to get a spike strip across the road ahead of it.
        ///
        /// The runner and the patrol cars behind it are cars on rails, not free physics: they follow the
        /// spike point's path down the middle of the road on a speed curve worked out once, so the runner
        /// reaches the strip exactly when the countdown says, the cars behind hold their gaps and never
        /// touch, and both co-op players see the same thing. The radio lines come from here too, in order.
        ///
        /// No dice from the world are used: everything is picked from the pursuit's own seed.
        /// </summary>
        /// <summary>How hard a car on its rims slows down (m/s²).</summary>
        internal const double RIM_BRAKE = 8;

        /// <summary>Seconds from the request to the runner reaching the spike point.</summary>
        public const double PURSUIT_S = 60;

        /// <summary>Past the spike point by this much with its tyres whole, the runner has got through (m).</summary>
        internal const double MISSED_AFTER = 12;

        /// <summary>Having got past, how much further it gets before it crashes on its own (m).</summary>
        internal const double MISSED_RUN = 45;

        /// <summary>The slowest a car on its rims rolls while there is still road (m/s).</summary>
        internal const double RIM_COAST = 11;

        internal static void Say(World world, Pursuit p, string cue, double who, Table<string> vars = null)
        {
            vars ??= new Table<string>();
            var table = PursuitLines.PURSUIT_LINES[cue];
            var unit = table[p.units[(int)(who % p.units.Count)]] != null
                ? p.units[(int)(who % p.units.Count)]
                : table.Keys()[0];
            var lines = table[unit];
            var text = lines[(int)PursuitLines.Pick(p.seed, p.said, lines.Count)];
            foreach (var (k, v) in Js.Make(new Table<string> { ["what"] = p.what }, o1 =>
            {
                o1.Merge(vars);
            }).Entries())
                text = text.Replace1($"{{{k}}}", v);
            p.said += 1;
            world.events.Add(new SimEvent { t = world.t, type = "radio", text = text, from = unit.ToUpperInvariant() });
        }

        internal static string Cap(string s) => s.CharOr(0).ToUpperInvariant() + s.Slice(1);

        /// <summary>
        /// Starts a pursuit toward a spike point: the runner will reach it `countdown` seconds from now.
        /// Returns false when the level has no such point or a pursuit is already running.
        /// </summary>
        public static bool StartPursuit(World world, StartPursuitOpts opts)
        {
            var point = PursuitRail.SpikePoints(world.level).Find(p => p.id == opts.point);
            if (point == null || world.pursuit != null && world.pursuit.phase != "over") return false;
            var rail = PursuitRail.RailOf(world.level, point);
            var runner = PursuitLines.RunnerFor(opts.seed);
            // Unit 14, plus one or two of the others.
            var others = PursuitLines.CHASE_CAST.Slice(1);
            var first = PursuitLines.Pick(opts.seed, 2, others.Count);
            var units = new List<string> { "Unit 14", others[(int)first] };
            if (Js.Truthy(PursuitLines.Pick(opts.seed, 3, 2)))
                units.Add(
                    others[(int)((first + 1 + PursuitLines.Pick(opts.seed, 4, others.Count - 1)) % others.Count)]
                );
            var style = opts.style ?? PursuitStyles.StyleFor(world.level, point, opts.seed, units.Count);
            var tAt = PursuitStyles.PlanOf(world.level, point, style, units.Count)?.tAt ?? rail.tAt;
            var hitAt = world.t + Math.Max(opts.countdown ?? PURSUIT_S, tAt + 6);
            world.pursuit = new Pursuit {
                point = point.id,
                seed = opts.seed,
                startedAt = world.t,
                hitAt = hitAt,
                enterAt = hitAt - tAt,
                style = style,
                phase = "coming",
                what = runner.what,
                color = runner.color,
                units = units,
                said = 0,
                cues = 0,
                leg = 0,
            };
            world.events.Add(new SimEvent { t = world.t, type = "pursuit", phase = "coming", point = point.id });
            return true;
        }

        internal const string RUNNER_ID = "runner";

        internal static string ChaserId(double i) => $"chase{Js.Str(i)}";

        /// <summary>Cars that belong to the pursuit (the runner first, then the line behind it).</summary>
        public static List<Vehicle> PursuitCars(World world)
        {
            return world.cars.FindAll(c => c.rail != null);
        }

        internal static void Place(Vehicle car, Rail rail, double s, double speed, double side = 0, double lean = 0)
        {
            var p = PursuitRail.PoseAt(rail, s);
            car.pos.x = p.x + V8.Cos(p.yaw) * side;
            car.pos.z = p.z - V8.Sin(p.yaw) * side;
            car.yaw = p.yaw + lean;
            car.speed = speed;
            car.rail = s;
        }

        /// <summary>Whether a laid strip crosses the path between `from` and `to` metres along it.</summary>
        internal static bool StripAhead(World world, Rail rail, double from, double to)
        {
            var strips = world.strips ?? new List<Strip>();
            if (strips.Count == 0) return false;
            for (double s = from; s <= to; s += 1)
            {
                var p = PursuitRail.PoseAt(rail, s);
                foreach (var st in strips)
                {
                    var dx = st.b.x - st.a.x;
                    var dz = st.b.z - st.a.z;
                    var k = Math.Max(
                        0,
                        Math.Min(1, ((p.x - st.a.x) * dx + (p.z - st.a.z) * dz) / Js.Or(dx * dx + dz * dz, 1))
                    );
                    // A wheel either side of the centre line: near enough is under a tyre.
                    if (V8.Hypot(p.x - st.a.x - dx * k, p.z - st.a.z - dz * k) < 0.75) return true;
                }
            }
            return false;
        }

        internal static bool Once(Pursuit p, double bit)
        {
            if (Js.Truthy(Js.And32(p.cues, Js.Shl(1, bit)))) return false;
            p.cues = Js.Or32(p.cues, Js.Shl(1, bit));
            return true;
        }

        /// <summary>Moves the pursuit on one tick: brings the cars in, drives them, talks on the radio, ends it.</summary>
        public static void UpdatePursuit(World world)
        {
            var p = world.pursuit;
            if (p == null || p.phase == "over") return;
            var point = PursuitRail.SpikePoints(world.level).Find(x => x.id == p.point);
            if (point == null) return;
            var rail = PursuitRail.RailOf(world.level, point);
            // (A chase from before the styles has none.)
            var plan = PursuitStyles.PlanOf(
                world.level,
                point,
                p.style ?? "plain",
                p.units.Count
            ) ?? PursuitStyles.PlanOf(world.level, point, "plain", p.units.Count);
            var tau = world.t - p.enterAt;
            var left = p.hitAt - world.t;
            var cars = PursuitCars(world);
            var runner = cars.Find(c => c.id == RUNNER_ID);

            // The radio before anything is in sight.
            if (p.phase == "coming")
            {
                if (world.t - p.startedAt >= 5 && Once(p, 0))
                    Say(world, p, "coming", 0, new Table<string> { ["street"] = rail.legs[0].street });
                if (left <= 40 && left > plan.tAt + 8 && Once(p, 1)) Say(world, p, "wait", 1);
                if (left <= 26 && left > plan.tAt + 8 && Once(p, 2)) Say(world, p, "wait", 2);
            }
            if (p.phase == "coming" && tau >= 0)
            {
                p.phase = "chase";
                var car = VehicleRules.NewCar(RUNNER_ID, new Vec3 { x = rail.x[0], y = 0, z = rail.z[0] }, 0, false);
                car.color = p.color;
                car.rail = 0;
                world.cars.Add(car);
                world.events.Add(new SimEvent { t = world.t, type = "pursuit", phase = "chase", point = p.point });
                var leg = rail.legs[0];
                Say(world, p, "enter", 1, new Table<string> { ["street"] = leg.street, ["way"] = Cap(leg.way) });
            }
            if (p.phase == "coming") return;

            // The line of patrol cars joins one by one, each a gap behind the last.
            p.units.ForAll(
                (_u, i) =>
                {
                    if (tau < PursuitStyles.GAP_S * (i + 1)
                        || world.cars.Exists(c => c.id == ChaserId(i))
                        || p.stop != null)
                        return;
                    var car = VehicleRules.NewCar(
                        ChaserId(i),
                        new Vec3 { x = rail.x[0], y = 0, z = rail.z[0] },
                        0,
                        true
                    );
                    car.lights = true;
                    car.siren = true;
                    car.rail = 0;
                    world.cars.Add(car);
                }
            );
            var line = new List<string> {
                RUNNER_ID,
                Js.Spread(p.units.Map((_u, i) => ChaserId(i))),
            }.ConvertAll(id => world.cars.Find(c => c.id == id)).FindAll(c => c != null);

            if (p.stop == null)
            {
                // On the timetable: the runner, then each car the same journey a little later.
                line.ForAll(
                    car =>
                    {
                        var i = car.id == RUNNER_ID ? -1 : Js.Num(car.id.Slice(5));
                        var at = PursuitStyles.SpotAt(i < 0 ? plan.runner : plan.units[(int)i], tau);
                        var u = at.s;
                        // Coming up to the end of the road they close up behind the runner instead of piling into it.
                        var k = Math.Max(0, Math.Min(1, (u - (rail.total - 60)) / 60));
                        var s = u - PursuitStyles.STOP_GAP * (i + 1) * k * k * (3 - 2 * k);
                        var before = car.rail ?? 0;
                        Place(car, rail, s, (s - before) / Types.DT, at.side, at.lean);
                    }
                );
                Scene(world, p, plan, line, tau);
                var rs = runner?.rail ?? 0;
                // Each new street, called out as the runner turns onto it.
                while (p.leg + 1 < rail.legs.Count
                && rs >= rail.legs[(int)(p.leg + 1)].s + 4)
                {
                    p.leg += 1;
                    var leg = rail.legs[(int)p.leg];
                    if (p.phase == "chase" && left > 11 && tau < plan.cues.say1 - 2.5)
                        Say(
                            world,
                            p,
                            "turn",
                            p.leg,
                            new Table<string> { ["street"] = leg.street, ["way"] = Cap(leg.way) }
                        );
                }
                if (p.phase == "chase")
                {
                    // (In the middle of his little scene nobody is counting.)
                    var busy = tau > plan.cues.say1 - 3;
                    if (left <= 10 && !busy && Once(p, 3)) Say(world, p, "ten", 0);
                    if (left <= 7 && !busy && Once(p, 4)) Say(world, p, "seven", 1);
                    if (left <= 3 && Once(p, 5)) Say(world, p, "three", 0);
                }
                if (Js.Truthy(runner?.flats))
                {
                    // Tyres gone: everything brakes. The cars behind stop short of the strip, in a line.
                    p.phase = "spiked";
                    p.stop = BrakeLine(world, line, rs + 1.5);
                    world.events.Add(new SimEvent { t = world.t, type = "pursuit", phase = "spiked", point = p.point });
                    Say(world, p, "spiked", PursuitLines.Pick(p.seed, 9, 2));
                }
                else if (p.phase == "chase" && rs > rail.sAt + MISSED_AFTER && !StripAhead(world, rail, rs, rail.total))
                {
                    p.phase = "missed";
                    world.events.Add(new SimEvent { t = world.t, type = "pursuit", phase = "missed", point = p.point });
                    Say(world, p, "missed", 0);
                }
                if (p.phase == "missed" && runner != null && rs > rail.sAt + MISSED_RUN)
                {
                    // Past the strip and a couple of blocks on: he loses it on his own, into the next thing going.
                    var into = PursuitCrash.PlanCrash(world, p, runner);
                    if (into != null)
                    {
                        p.crash = into;
                        p.stop = BrakeLine(world, line, rs + 6);
                        return;
                    }
                }
                if (rs >= rail.total - 0.01 && line.TrueForAll(c => c.speed < 0.05)) Finish(world, p, line);
                return;
            }

            // Braking after the strip: each car on its own curve down to a stop, a little askew.
            var dt = world.t - p.stop.at;
            var moving = false;
            line.ForAll(
                (car, n) =>
                {
                    var st = p.stop.cars.At(n);
                    if (st == null) return;
                    if (n == 0 && (p.crashed == true || p.crash != null || p.phase == "spiked"))
                    {
                        if (p.crashed != true && RunAtWall(world, p, car, rail)) moving = true;
                        return;
                    }
                    var tStop = st.v0 / st.a;
                    var tt = Math.Min(dt, tStop);
                    var s = Math.Min(rail.total, st.s0 + st.v0 * tt - 0.5 * st.a * tt * tt);
                    var v = Math.Max(0, st.v0 - st.a * tt);
                    if (v > 0.05) moving = true;
                    var off = PursuitStyles.SideAt(
                        Js.Truthy(n) ? plan.units[(int)Js.Num(car.id.Slice(5))] : plan.runner,
                        s
                    );
                    Place(car, rail, s, v, off.side, off.lean);
                    // They do not stop neatly: each ends up a bit sideways, the runner most of all.
                    var done = 1 - v / st.v0;
                    var skew = (n == 0 ? 0.5 : 0.22) * (Js.Truthy(n % 2) ? -1 : 1) * done * done;
                    car.yaw += skew;
                    var side = (n == 0 ? 0.9 : 0.7) * (Js.Truthy(n % 2) ? 1 : -1) * done * done;
                    car.pos.x += V8.Cos(car.yaw) * side;
                    car.pos.z -= V8.Sin(car.yaw) * side;
                }
            );
            if (!moving) Finish(world, p, line);
        }

        /// <summary>What goes on in his scene: the radio, the bump, the grass, the indicator.</summary>
        internal static void Scene(World world, Pursuit p, Plan plan, List<Vehicle> line, double tau)
        {
            var say1 = plan.cues.say1;
            var say2 = plan.cues.say2;
            var hit = plan.cues.hit;
            var hitSpeed = plan.cues.hitSpeed;
            var blink = plan.cues.blink;
            var runner = line.At(0);
            var first = line.At(1);
            if (p.phase == "chase" && plan.style != "plain")
            {
                if (tau >= say1 && Once(p, 6)) Say(world, p, $"{plan.style}1", 0);
                if (tau >= say2 && Once(p, 7)) Say(world, p, $"{plan.style}2", 0);
            }
            if (runner != null && blink != null)
            {
                if (tau >= blink[0] && tau < blink[1]) runner.blink = 1;
                else runner.blink = null;
            }
            if (runner != null && plan.grass != null)
            {
                var s = runner.rail ?? 0;
                foreach (var c in line.Each()) c.mud = null;
                if (s > plan.grass[0] && s < plan.grass[1]) runner.mud = true;
                var f = first?.rail ?? 0;
                if (first != null && f > plan.grass[0] && f < plan.grass[1]) first.mud = true;
            }
            if (hit != null && runner != null && first != null && tau >= hit.Value && Once(p, 8))
            {
                // Into the front of the first car, tail first.
                var z = VehicleRules.CAR_HALF.z;
                var at = new Vec3 {
                    x = runner.pos.x - V8.Sin(runner.yaw) * z,
                    y = 0,
                    z = runner.pos.z - V8.Cos(runner.yaw) * z,
                };
                CarDents.Bend(runner, 0.2, -z, 0.85);
                CarDents.Bend(first, -0.25, z, 1);
                p.ram = new PursuitRam { x = at.x, z = at.z, t = world.t, into = first.id };
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "rammed",
                        id = runner.id,
                        into = first.id,
                        pos = at,
                        speed = hitSpeed ?? 9,
                    }
                );
            }
        }

        /// <summary>The cars behind brake to a stop short of `upTo` metres along the road, a gap apart, in a line.</summary>
        internal static PursuitStop BrakeLine(World world, List<Vehicle> line, double upTo)
        {
            // Each car stops a gap behind the one in front, however fast it was going.
            var ahead = upTo - 3 + PursuitStyles.STOP_GAP;
            return new PursuitStop {
                at = world.t,
                cars = line.Map(
                    (car, n) =>
                    {
                        var s0 = car.rail ?? 0;
                        var v0 = Math.Max(car.speed, 0.1);
                        if (n == 0) return new PursuitStopCars { s0 = s0, v0 = v0, a = RIM_BRAKE };
                        var room = Math.Max(0.5, ahead - PursuitStyles.STOP_GAP - s0);
                        var a = Math.Max(3, v0 * v0 / (2 * room));
                        ahead = s0 + v0 * v0 / (2 * a);
                        return new PursuitStopCars { s0 = s0, v0 = v0, a = a };
                    }
                ),
            };
        }

        /// <summary>
        /// The runner with nothing left to steer with: on its rims along the road until a building is in
        /// reach, then off the road and into it. Returns false once it has stopped for good.
        /// </summary>
        internal static bool RunAtWall(World world, Pursuit p, Vehicle car, Rail rail)
        {
            if (p.crash == null)
            {
                p.crash = PursuitCrash.PlanCrash(world, p, car);
                if (p.crash == null)
                {
                    // Nothing to hit yet: it grinds on down the road, slowing.
                    var v = Math.Max(RIM_COAST, car.speed - 5 * Types.DT);
                    var s = Math.Min(rail.total, (car.rail ?? 0) + v * Types.DT);
                    Place(car, rail, s, s >= rail.total ? 0 : v);
                    return s < rail.total;
                }
            }
            var pose = PursuitCrash.CrashPose(p.crash, world.t - p.crash.t0);
            car.pos.x = pose.x;
            car.pos.z = pose.z;
            car.yaw = pose.yaw;
            car.speed = pose.done ? 0 : pose.speed;
            if (!pose.done) return true;
            p.crashed = true;
            CarDents.Bend(car, 0, VehicleRules.CAR_HALF.z, 1);
            var target = PursuitCrash.CrashTargets(world.level).Find(t => t.id == p.crash.target);
            (world.crashes ??= new List<WorldCrashes>()).Add(
                new WorldCrashes { target = target.id, at = new XZ(target.at), yaw = car.yaw, t = world.t }
            );
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "crash",
                    id = car.id,
                    target = target.id,
                    name = target.name,
                    pos = new Vec3 { x = target.at.x, y = 0, z = target.at.z },
                    yaw = car.yaw,
                    speed = pose.speed,
                }
            );
            var lines = PursuitLines.PURSUIT_LINES["crashed"]["Unit 14"];
            var text = (target.line ?? lines[(int)PursuitLines.Pick(
                p.seed,
                12,
                lines.Count
            )]).Replace1("{name}", target.name);
            world.events.Add(new SimEvent { t = world.t, type = "radio", text = text, from = "UNIT 14" });
            return false;
        }

        internal static void Finish(World world, Pursuit p, List<Vehicle> line)
        {
            var outcome = p.phase == "spiked" ? "spiked" : "missed";
            p.phase = "over";
            p.outcome = outcome;
            p.overAt = world.t;
            var runner = line.At(0);
            if (runner != null) p.endedAt = new Vec3 { x = runner.pos.x, y = 0, z = runner.pos.z };
            foreach (var car in line)
            {
                car.speed = 0;
                car.siren = false;
            }
            if (outcome == "spiked") Say(world, p, "stopped", PursuitLines.Pick(p.seed, 11, p.units.Count));
            world.events.Add(
                new SimEvent { t = world.t, type = "pursuit", phase = "over", point = p.point, outcome = outcome }
            );
        }

        /// <summary>For the HUD: where to lay the strip and how long is left, while a pursuit is on its way.</summary>
        public static PursuitInfoResult PursuitInfo(World world)
        {
            var p = world.pursuit;
            var point = p != null ? PursuitRail.SpikePoints(world.level).Find(x => x.id == p.point) : null;
            if (p == null || point == null) return null;
            return new PursuitInfoResult {
                at = new Vec3 { x = point.at.x, y = 0, z = point.at.z },
                name = point.name,
                left = Math.Max(0, p.hitAt - world.t),
                phase = p.phase,
            };
        }
    }
}
