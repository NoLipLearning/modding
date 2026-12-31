// From packages/sim/src/spikes.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LayPreviewResult
    {
        public Vec3 a;
        public Vec3 b;
    }

    public static class Spikes
    {
        /// <summary>
        /// Spike strips and tyres (trunk and spikes plan, step K2). A patrol car carries two strips at its
        /// rear. An officer takes one, throws it out across the road in front of them, and can pick it up
        /// again. Any car whose wheel rolls over a strip gets that tyre flattened: traffic limps to the kerb,
        /// and a patrol car is held to walking pace until fleet services gets round to it.
        ///
        /// No dice anywhere in here, so laying a strip never shifts what else happens on a seed.
        /// </summary>
        public const double STRIPS_PER_CAR = 2;

        /// <summary>How far the strip reaches across the road once thrown (m), and how far in front it starts.</summary>
        public const double STRIP_LEN = 7.5;

        internal const double STRIP_START = 0.7;

        /// <summary>Where you stand to reach the strips: behind the car, in its own frame.</summary>
        public static readonly XZ TRUNK = new XZ { x = 0, z = -2.95 };

        // Generous: the whole back of the car counts, not one spot behind the bumper (playtest, Dec 7).
        public const double TRUNK_REACH = 1.9;

        /// <summary>Seconds the trunk lid stays up after someone opens it (the model and the other player see it).</summary>
        public const double TRUNK_OPEN_S = 3.5;

        /// <summary>How close to a laid strip you must be to pick it up (m).</summary>
        public const double STRIP_REACH = 1.3;

        /// <summary>Seconds before fleet services puts new tyres on a patrol car somebody is driving.</summary>
        public const double FLEET_S = 45;

        // Keep the tyre pop and short slowdown without turning the chase route into a car park.
        internal const double CIVILIAN_LIMP_S = 3;

        /// <summary>Wheels in the car's own frame, in bit order: front left, front right, rear left, rear right.</summary>
        public static readonly List<XZ> WHEELS = new List<XZ> {
            new XZ { x = 0.8, z = 1.45 },
            new XZ { x = -0.8, z = 1.45 },
            new XZ { x = 0.8, z = -1.45 },
            new XZ { x = -0.8, z = -1.45 },
        };

        public const string FLAT_RADIO = "Unit 12, fleet services advises that tyres work best with air in them. Stand by.";

        public const string FIXED_RADIO = "Unit 12, fleet services has changed your tyres. It took four men and a form. Try to keep these ones.";

        internal static double OfficerIndex(World w) => w.officers.IndexOf(w.officer);

        internal static bool OnFoot(Officer o) => o.alive && o.seated != true;

        internal static List<Strip> Strips(World w) => w.strips ??= new List<Strip>();

        /// <summary>Strips left in a car (patrol cars start with two; anything else has none).</summary>
        public static double StripsIn(Vehicle car) =>
            car.strips ?? (car.police && car.ambulance != true ? STRIPS_PER_CAR : 0);

        /// <summary>The parked patrol car whose rear the acting officer is standing at, if any.</summary>
        public static Vehicle TrunkCar(World world, Officer o = null)
        {
            o ??= world.officer;
            if (!OnFoot(o)) return null;
            Vehicle best = null;
            var bestD = TRUNK_REACH;
            foreach (var car in world.cars.Each())
            {
                if (!car.police || car.ambulance == true || car.rail != null || Math.Abs(car.speed) > 0.5) continue;
                var p = VehicleRules.CarPoint(car, TRUNK);
                var d = V8.Hypot(p.x - o.pos.x, p.z - o.pos.z);
                if (d < bestD)
                {
                    best = car;
                    bestD = d;
                }
            }
            return best;
        }

        /// <summary>Takes a strip out of a car. False when it has none left or the officer already carries one.</summary>
        public static bool TakeStrip(World world, Vehicle car)
        {
            var o = world.officer;
            if (o.strip == true || StripsIn(car) <= 0) return false;
            car.strips = StripsIn(car) - 1;
            car.trunkAt = world.t;
            o.strip = true;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "stripTaken", from = "car" }, o1 =>
                {
                    o1.Assign(OiOf(world));
                })
            );
            return true;
        }

        /// <summary>Puts the carried strip back in a car.</summary>
        public static bool StowStrip(World world, Vehicle car)
        {
            var o = world.officer;
            if (o.strip != true) return false;
            car.strips = StripsIn(car) + 1;
            car.trunkAt = world.t;
            o.strip = null;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "stripStowed" }, o1 =>
                {
                    o1.Assign(OiOf(world));
                })
            );
            return true;
        }

        internal static Tag OiOf(World w) => OfficerIndex(w) > 0 ? new Tag { oi = OfficerIndex(w) } : new Tag();

        /// <summary>Where the strip would land if this officer threw it now (the ghost outline draws this).</summary>
        public static LayPreviewResult LayPreview(IStandUpWas o)
        {
            // An officer faces (-sin yaw, -cos yaw).
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            return new LayPreviewResult {
                a = new Vec3 { x = o.pos.x + fx * STRIP_START, y = 0, z = o.pos.z + fz * STRIP_START },
                b = new Vec3 {
                    x = o.pos.x + fx * (STRIP_START + STRIP_LEN),
                    y = 0,
                    z = o.pos.z + fz * (STRIP_START + STRIP_LEN),
                },
            };
        }

        /// <summary>
        /// The outline to draw for officer `oi`: where their strip will land when they press use, or null
        /// when they carry none or the key would do something else (put it back, get in the car).
        /// </summary>
        public static LayPreviewResult StripGhost(World world, double oi = 0)
        {
            var o = world.officers.At(oi) ?? world.officer;
            if (o.strip != true || !OnFoot(o) || TrunkCar(world, o) != null) return null;
            return LayPreview(o);
        }

        /// <summary>Throws the carried strip out in front of the acting officer.</summary>
        public static bool LayStrip(World world)
        {
            var o = world.officer;
            if (o.strip != true || !OnFoot(o)) return false;
            var part1 = LayPreview(o);
            var a = part1.a;
            var b = part1.b;
            o.strip = null;
            Strips(world).Add(
                new Strip {
                    a = new XZ { x = a.x, z = a.z },
                    b = new XZ { x = b.x, z = b.z },
                    by = OfficerIndex(world),
                    t = world.t,
                }
            );
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "stripLaid", a = a, b = b }, o2 =>
                {
                    o2.Assign(OiOf(world));
                })
            );
            return true;
        }

        /// <summary>Distance from a point to a strip.</summary>
        internal static double ToStrip(Strip s, XZ p)
        {
            var dx = s.b.x - s.a.x;
            var dz = s.b.z - s.a.z;
            var k = Math.Max(0, Math.Min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / Js.Or(dx * dx + dz * dz, 1)));
            return V8.Hypot(p.x - s.a.x - dx * k, p.z - s.a.z - dz * k);
        }

        /// <summary>The laid strip the acting officer can reach, or -1.</summary>
        public static double NearStrip(World world)
        {
            var o = world.officer;
            if (!OnFoot(o)) return -1;
            double best = -1;
            var bestD = STRIP_REACH;
            (world.strips ?? new List<Strip>()).ForAll(
                (s, i) =>
                {
                    var d = ToStrip(s, o.pos);
                    if (d < bestD)
                    {
                        best = i;
                        bestD = d;
                    }
                }
            );
            return best;
        }

        /// <summary>Picks a laid strip back up.</summary>
        public static bool PickUpStrip(World world, double i)
        {
            var o = world.officer;
            var s = world.strips?.At(i);
            if (s == null || o.strip == true) return false;
            world.strips.Splice(i, 1);
            o.strip = true;
            world.events.Add(
                Js.Make(new SimEvent {
                    t = world.t,
                    type = "stripTaken",
                    from = "road",
                    at = new Vec3 { x = s.a.x, y = 0, z = s.a.z },
                }, o1 =>
                {
                    o1.Assign(OiOf(world));
                })
            );
            return true;
        }

        /// <summary>What the use key does with strips right now, for the hint bar; null when nothing.</summary>
        public static string SpikeHint(World world)
        {
            var o = world.officer;
            if (!OnFoot(o)) return null;
            var car = TrunkCar(world);
            if (o.strip == true)
            {
                if (car != null) return "F  Put the spike strip back";
                // At a car door the key gets you in, strip and all.
                return VehicleRules.ReachableSeat(world) != null ? null : "F  Throw the spike strip across the road";
            }
            if (NearStrip(world) >= 0) return "F  Pick up the spike strip";
            if (car != null)
            {
                var n = StripsIn(car);
                if (n > 0) return $"F  Take a spike strip ({Js.Str(n)} left)";
                return TrunkOpen(world, car) ? null : "F  Open the trunk (no strips left)";
            }
            return null;
        }

        /// <summary>The use key, for strips. True when it did something.</summary>
        public static bool UseSpikes(World world)
        {
            var o = world.officer;
            if (!OnFoot(o)) return false;
            var car = TrunkCar(world);
            if (o.strip == true)
                return car != null
                    ? StowStrip(world, car)
                    : VehicleRules.ReachableSeat(world) != null ? false : LayStrip(world);
            var near = NearStrip(world);
            if (near >= 0) return PickUpStrip(world, near);
            if (car == null) return false;
            if (TakeStrip(world, car)) return true;
            // Nothing to take: the lid still comes up, so you can see it's down to cones and donuts.
            if (TrunkOpen(world, car)) return false;
            car.trunkAt = world.t;
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "trunkOpened" }, o1 =>
                {
                    o1.Assign(OiOf(world));
                })
            );
            return true;
        }

        /// <summary>Whether a car's trunk lid is up right now.</summary>
        public static bool TrunkOpen(World world, Vehicle car) =>
            car.trunkAt != null
            && world.t - car.trunkAt.Value < TRUNK_OPEN_S;

        /// <summary>Flattens the tyres of anything rolling over a strip, and sees to cars already on their rims.</summary>
        public static void UpdateSpikes(World world)
        {
            var laid = world.strips ?? new List<Strip>();
            foreach (var car in world.cars.Each())
            {
                if (laid.Count != 0 && Math.Abs(car.speed) > 0.2)
                {
                    // A wheel moves up to this far in a tick, so nothing skips over a strip at speed.
                    var reach = 0.14 + Math.Abs(car.speed) * Types.DT / 2;
                    double hit = 0;
                    var chase = world.pursuit;
                    var missionHit = false;
                    WHEELS.ForAll(
                        (wh, bit) =>
                        {
                            if (Js.Truthy(Js.And32(car.flats ?? 0, Js.Shl(1, bit)))) return;
                            var p = VehicleRules.CarPoint(car, wh);
                            foreach (var strip in laid.Each())
                            {
                                if (ToStrip(strip, p) >= reach) continue;
                                hit = Js.Or32(hit, Js.Shl(1, bit));
                                // A strip left behind after the call must not start a queue either.
                                if (chase != null
                                    && (chase.phase != "over"
                                    || strip.t >= chase.startedAt
                                    && strip.t <= (chase.overAt ?? -1)))
                                    missionHit = true;
                            }
                        }
                    );
                    if (Js.Truthy(hit))
                    {
                        var first = !Js.Truthy(car.flats);
                        car.flats = Js.Or32(car.flats ?? 0, hit);
                        world.events.Add(
                            new SimEvent {
                                t = world.t,
                                type = "spiked",
                                id = car.id,
                                tyres = car.flats,
                                pos = new Vec3(car.pos),
                                speed = Math.Abs(car.speed),
                                police = car.police ? true : (bool?)null,
                            }
                        );
                        if (first
                            && missionHit
                            && car.ai != null
                            && !car.police
                            && car.ambulance != true
                            && car.rail == null
                            && (car.ai.mode == "drive"
                            || car.ai.mode == "yield"))
                        {
                            car.flatT = 0;
                            car.ai.honkCool = CIVILIAN_LIMP_S;
                            world.events.Add(new SimEvent { t = world.t, type = "carHonk", id = car.id });
                        }
                        if (first && car.police && car.ai == null && car.ambulance != true && car.rail == null)
                            MissionRules.Radio(world, FLAT_RADIO);
                    }
                }
                // A civilian may be waiting for the convoy. Don't reinflate on top of the strip
                // and trigger a second hit when the rear wheels finally cross it.
                if (car.ai != null && car.flatT != null && Js.Truthy(car.flats))
                {
                    car.flatT += Types.DT;
                    if (car.flatT.Value >= CIVILIAN_LIMP_S && !laid.Exists(s => ToStrip(s, car.pos) < 2.1))
                    {
                        car.flats = null;
                        car.flatT = null;
                    }
                    continue;
                }
                if (!Js.Truthy(car.flats) || car.ai != null || car.ambulance == true || !car.police || car.rail != null)
                    continue;
                // The unit's own car: new tyres after a while, so a shift is never stuck at walking pace.
                car.flatT = (car.flatT ?? 0) + Types.DT;
                if (car.flatT.Value >= FLEET_S)
                {
                    car.flats = null;
                    car.flatT = null;
                    world.events.Add(new SimEvent { t = world.t, type = "tyresFixed", id = car.id });
                    MissionRules.Radio(world, FIXED_RADIO);
                }
            }
        }
    }
}
