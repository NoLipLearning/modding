// From packages/sim/src/critters.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Critter
    {
        public double id;
        public double y;
        public double yaw;
        /// <summary>Ground speed and sideways throw (m/s), and how fast it is going up while it is thrown.</summary>
        public double vx;
        public double vz;
        public double? vy;
        public string st;
        /// <summary>When this state started, and when it is up for a change.</summary>
        public double at;
        public double until;
        /// <summary>Where it is off to (idle ones potter about; a leaping one is aimed).</summary>
        public double tx;
        public double tz;
        public double hp;
        public double size;
        /// <summary>One of the old males with no tail left.</summary>
        public bool? big;
        /// <summary>Shot to pieces.</summary>
        public bool? burst;
        /// <summary>How many legs it can't put any weight on.</summary>
        public double? lame;
        /// <summary>Fresh from the taser: all over the place until then.</summary>
        public double? dizzy;
        /// <summary>Waits this long before it goes in to bite again.</summary>
        public double biteAt;
        /// <summary>Which way round it circles.</summary>
        public double side;
        /// <summary>Hanging on to this officer's chest, all over the camera (`cling`), and when it next has a nibble.</summary>
        public double? on;
        public double? nibble;
        /// <summary>Pushed up against something: going round it until then.</summary>
        public double? round;
    }

    public sealed partial class Critters
    {
        public double rng;
        public double next;
        public List<Critter> list;
        /// <summary>Still out in the woods.</summary>
        public double waiting;
        public double total;
        public double killed;
        public List<double> killedBy;
        public bool flood;
        public double floodAt;
        public double spawnAt;
        public double wave;
        /// <summary>Kibble on the ground: they can't help themselves.</summary>
        public CrittersFood food;
        public double foodAt;
        /// <summary>The siren only works once.</summary>
        public bool? spooked;
        /// <summary>Nobody gets bitten twice in the same second.</summary>
        public List<double> bitten;
        public double bites;
        /// <summary>When each officer last took something out of the car.</summary>
        public List<double> supplyAt;
        public bool? cleared;
        /// <summary>One may hang on to somebody from then on.</summary>
        public double? clingAt;
        /// <summary>They were let be and went home.</summary>
        public bool? left;
        /// <summary>When the last of them is out of sight, after they were sent home.</summary>
        public double? goneAt;
    }

    public sealed partial class CrittersFood
    {
        public double x;
        public double z;
        public double until;
    }

    public sealed partial class Cling
    {
        public double more;
        public double up;
        public double most;
        /// <summary>The first one tries this long after they come, then this long after the last one (shared by the crew).</summary>
        public double first;
        public double every;
        public double lasts;
        public double bite;
        public double biteEvery;
        public double reach;
        /// <summary>In front of his middle, and off the ground.</summary>
        public double @out;
        public double y;
    }

    public sealed partial class Drawn2
    {
        public double tick;
        public FrameCritters frame;
        public string dead;
    }

    public static class CrittersRules
    {
        internal const double WALK = 0.8;

        internal static readonly List<double> RUN = new List<double> { 3.3, 4.7 };

        /// <summary>How close one has to be to jump, how long it crouches first (the tell), and how long it is in the air.</summary>
        internal const double LEAP_FROM = 1.7;

        internal const double WINDUP_S = 0.42;

        internal const double LEAP_S = 0.38;

        /// <summary>A leap lands if the officer is still this close to where it was aimed.</summary>
        internal const double REACH = 0.62;

        /// <summary>It comes down this far short of the middle of them: on them, not in them.</summary>
        internal const double SHORT = 0.45;

        /// <summary>Its middle, its head and its behind.</summary>
        internal static List<Long> BodyOf(Critter c) =>
            new List<Long> {
                new Long { far = 0, r = 0.17 * c.size },
                new Long { far = 0.27 * c.size, r = 0.11 * c.size },
                new Long { far = -0.24 * c.size, r = 0.11 * c.size },
            };

        internal static readonly List<double> BITE = new List<double> { 1.5, 2.8 };

        /// <summary>Below this much health the bites are half as bad: a chance to get to the car.</summary>
        internal const double LAST_LEGS = 35;

        internal const double BITE_GAP_S = 1.1;

        internal static readonly List<double> REST = new List<double> { 1.4, 3 };

        /// <summary>This many go for one officer at a time; the rest circle this far out.</summary>
        internal const double ATTACKERS = 3;

        internal static readonly List<double> RING = new List<double> { 2.4, 4.2 };

        /// <summary>What a round does by where it goes in: any of them drops one through the head, a leg or a tail doesn't.</summary>
        internal static readonly Table<double?> HURTS = new Table<double?> {
            ["head"] = 4,
            ["body"] = 1,
            ["leg"] = 0.5,
            ["tail"] = 0.5,
        };

        /// <summary>Knocked flat and still alive: this long before it finds its feet (seconds).</summary>
        /// <summary>How long one staggers about after the taser.</summary>
        internal const double DIZZY_S = 2.6;

        /// <summary>Off a car and on the ground: this long before it gets up.</summary>
        internal const double OFF_CAR_S = 0.8;

        internal static readonly Table<double?> DOWN_S = new Table<double?> {
            ["gun"] = 0.7,
            ["shotgun"] = 1,
            ["rifle"] = 1,
            ["beanbag"] = 1.7,
            ["taser"] = 2.2,
            ["punch"] = 1.1,
            ["car"] = 1.8,
        };

        /// <summary>How hard each thing throws it along the ground, and up (m/s).</summary>
        internal static readonly Table<List<double>> THROW = new Table<List<double>> {
            ["gun"] = new List<double> { 3, 1.4 },
            ["shotgun"] = new List<double> { 6.5, 2.8 },
            ["rifle"] = new List<double> { 5, 2.2 },
            ["beanbag"] = new List<double> { 5, 2.2 },
            ["taser"] = new List<double> { 0.4, 0.4 },
            ["punch"] = new List<double> { 4, 2 },
            ["car"] = new List<double> { 0, 0 },
        };

        /// <summary>A shotgun this close, or a car this fast (m/s), leaves nothing to fall over.</summary>
        internal const double BURST_M = 6;

        internal const double BURST_CAR = 13;

        /// <summary>Each bad leg takes this off its speed.</summary>
        internal const double LAME = 0.62;

        internal const double FOOD_S = 6;

        internal const double FOOD_EVERY = 17;

        /// <summary>The patrol car has ammunition and bandages for as long as this lasts.</summary>
        internal const double CAR_REACH = 3.5;

        internal const double SUPPLY_EVERY = 1.5;

        internal const double BANDAGE_HP = 3;

        /// <summary>
        /// With two officers or more (Eric, Dec 26: harder with more of you, and you need each other). Every officer past
        /// the first brings `more` of them, `up` more at once. And now and then one that lands doesn't let go: it hangs on
        /// the front of him, right over the camera, until somebody else pulls it off (F, or anything that hits it). Left
        /// to itself it drops off after `lasts`. The picture has room for 162 raccoons (`raccoonView.ts`): 96 and 3 x 22.
        /// </summary>
        public static readonly Cling CLING = new Cling {
            more = 22,
            up = 8,
            most = 70,
            first = 9,
            every = 13,
            lasts = 11,
            bite = 1,
            biteEvery = 1.6,
            reach = 2.4,
            @out = 0.48,
            y = 0.68,
        };

        public const string CRITTER_TAG = "critter:";

        public static double CritterIndex(string tag) =>
            tag.Starts(CRITTER_TAG) ? Js.Num(tag.Slice(CRITTER_TAG.Length)) : -1;

        public static bool Alive(Critter c) => c.st != "dead";

        public static double CrittersUp(World w) => (w.critters?.list ?? new List<Critter>()).FindAll(Alive).Count;

        /// <summary>How many are still to be dealt with.</summary>
        public static double CrittersLeft(World w) =>
            w.critters != null && w.critters.cleared != true ? w.critters.total - w.critters.killed : 0;

        internal static Critter Make(Critters k, Rng rng, double x, double z, double t, bool big)
        {
            var c = new Critter {
                id = k.next++,
                x = x,
                y = 0,
                z = z,
                yaw = rng.Range(-Math.PI, Math.PI),
                vx = 0,
                vz = 0,
                st = "idle",
                at = t,
                until = t + rng.Range(0, 3),
                tx = x,
                tz = z,
                hp = big ? 4 : 1,
                size = big ? 1.55 : rng.Range(0.82, 1.15),
                big = big ? true : (bool?)null,
                biteAt = 0,
                side = rng.Next() < 0.5 ? 1 : -1,
            };
            k.list.Add(c);
            return c;
        }

        /// <summary>Puts the call's raccoons round the yard, and the officer's own car (with its trunk) in the drive.</summary>
        public static void PlaceCritters(World world)
        {
            var def = world.incident.critters;
            if (def == null) return;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x4acc0017), 0));
            var k = new Critters {
                rng = 0,
                next = 0,
                list = new List<Critter>(),
                waiting = 0,
                total = def.count,
                killed = 0,
                killedBy = new List<double>(),
                flood = false,
                floodAt = 0,
                spawnAt = 0,
                wave = 0,
                foodAt = 0,
                bitten = new List<double>(),
                bites = 0,
                supplyAt = new List<double>(),
            };
            world.critters = k;
            foreach (var s in def.spots.Each())
            {
                for (int i = 0; i < s.n; i++)
                {
                    var a = rng.Range(0, Math.PI * 2);
                    var r = Math.Sqrt(rng.Next()) * s.r;
                    var c = Make(k, rng, s.x + V8.Cos(a) * r, s.z + V8.Sin(a) * r, 0, k.next < (def.big ?? 0));
                    Settle(world, c);
                }
            }
            k.waiting = Math.Max(0, def.count - k.list.Count);
            k.rng = rng.State();
            var at = Points.PointAt(world, "patrolCar");
            if (at != null && !world.cars.Exists(c => c.id == "unit"))
                world.cars.Add(
                    new Vehicle(VehicleRules.NewCar("unit", new Vec3(at) { y = 0 }, def.carYaw ?? 0)) { suv = true }
                );
        }

        /// <summary>Out of walls, trees and cars, and inside the map.</summary>
        internal static bool Settle(World world, Critter c)
        {
            return AnimalRoom.OffThings(world, c, c.yaw, BodyOf(c), c.y > 0.05 ? c.y : 0);
        }

        internal static void Go(Critter c, string st, double t, double dur = 0)
        {
            c.st = st;
            c.at = t;
            c.until = t + dur;
        }

        /// <summary>They have had enough of being looked at.</summary>
        public static void StartFlood(World world)
        {
            var k = world.critters;
            if (k == null || k.flood || k.left == true) return;
            k.flood = true;
            k.floodAt = world.t;
            var more = (CrewRules.CrewSize(world) - 1) * CLING.more;
            if (more > 0)
            {
                k.total += more;
                k.waiting += more;
                k.clingAt = world.t + CLING.first;
            }
            k.spawnAt = world.t + 5;
            k.foodAt = world.t + 14;
            k.wave = 1;
            StopCar.Raise(world, "flood");
            world.events.Add(new SimEvent { t = world.t, type = "critterWave", n = 1d, left = CrittersLeft(world) });
        }

        internal static void Turn(Critter c, double x, double z, double rate)
        {
            var want = V8.Atan2(x - c.x, z - c.z);
            var d = want - c.yaw;
            d = V8.Atan2(V8.Sin(d), V8.Cos(d));
            c.yaw += Math.Max(-rate * Types.DT, Math.Min(rate * Types.DT, d));
        }

        /// <summary>One step toward a point. True when it is there.</summary>
        internal static bool Head(World world, Critter c, double x, double z, double speed)
        {
            var dx = x - c.x;
            var dz = z - c.z;
            var d = V8.Hypot(dx, dz);
            if (Js.Truthy(c.dizzy) && world.t < c.dizzy.Value)
            {
                // Off to one side, then the other, and never quite where it meant to go.
                var a = V8.Sin((world.t + c.id) * 4.6) * 1.25;
                (dx, dz) = (dx * V8.Cos(a) - dz * V8.Sin(a), dz * V8.Cos(a) + dx * V8.Sin(a));
                speed *= 0.38;
            }
            else c.dizzy = null;
            if (Js.Truthy(c.lame)) speed *= Math.Max(0.3, V8.Pow(LAME, c.lame.Value));
            if (d < 0.12)
            {
                c.vx = c.vz = 0;
                return true;
            }
            dx /= d;
            dz /= d;
            if (Js.Truthy(c.round) && world.t < c.round.Value)
                (dx, dz) = (dx * 0.25 - dz * c.side, dz * 0.25 + dx * c.side);
            c.vx = dx * speed;
            c.vz = dz * speed;
            Turn(c, c.x + dx, c.z + dz, 11);
            var step = Math.Min(d, speed * Types.DT);
            c.x += dx * step;
            c.z += dz * step;
            // Up against a wall or a tree: along it for a moment, then have another go.
            // The other way each time, and a bit further, or one in a corner would stay in it for good.
            if (Settle(world, c) && !(Js.Truthy(c.round) && world.t < c.round.Value))
            {
                c.side = c.side == 1 ? -1 : 1;
                c.round = world.t + 0.6 + c.id % 5 * 0.25;
            }
            return false;
        }

        internal static bool Fair(Officer o) => o.alive && o.away != true;

        internal static double Nearest(World world, Critter c)
        {
            double best = -1;
            var bestD = double.PositiveInfinity;
            world.officers.ForAll(
                (o, i) =>
                {
                    if (!Fair(o)) return;
                    var d = V8.Hypot(o.pos.x - c.x, o.pos.z - c.z);
                    if (d < bestD)
                    {
                        bestD = d;
                        best = i;
                    }
                }
            );
            return best;
        }

        internal static void Bite(World world, Critters k, Rng rng, Critter c, double oi, double? hurts = null)
        {
            var o = world.officers[(int)oi];
            k.bitten.Put(oi, world.t);
            k.bites += 1;
            o.hp -= (hurts ?? rng.Range(BITE[0], BITE[1]) * (c.big == true ? 1.6 : 1)) * (o.hp < LAST_LEGS ? 0.5 : 1);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "critterBite",
                    hp = o.hp,
                    at = new XZ { x = Js.Round(c.x * 100) / 100, z = Js.Round(c.z * 100) / 100 },
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            if (o.hp <= 0 && o.alive) OfficerDown.OfficerFalls(world, o);
        }

        /// <summary>The one hanging on to this officer.</summary>
        public static Critter Clinging(World w, double oi) => w.critters?.list.Find(c => c.st == "cling" && c.on == oi);

        /// <summary>It landed on him: does it hang on? Never on somebody with nobody to pull it off him.</summary>
        internal static bool HangsOn(World world, Critters k, double oi)
        {
            if (k.clingAt == null || world.t < k.clingAt.Value || Clinging(world, oi) != null) return false;
            var o = world.officers[(int)oi];
            var free = CrewRules.OnDuty(world).FindAll(
                x => x != o
                && Clinging(world, world.officers.IndexOf(x)) == null
            );
            return o.ai == null && o.alive && o.seated != true && free.Count > 0;
        }

        /// <summary>On the front of him, wherever he goes, having a nibble.</summary>
        internal static void Cling(World world, Critters k, Rng rng, Critter c)
        {
            var o = world.officers.At(c.on.Value);
            if (o == null || !o.alive || o.away == true || o.seated == true || world.t >= c.until)
            {
                DropOff(world, c);
                return;
            }
            c.x = o.pos.x - V8.Sin(o.yaw) * CLING.@out;
            c.z = o.pos.z - V8.Cos(o.yaw) * CLING.@out;
            c.y = CLING.y;
            c.yaw = o.yaw;
            c.vx = c.vz = 0;
            if (world.t < (c.nibble ?? 0)) return;
            c.nibble = world.t + CLING.biteEvery;
            Bite(world, k, rng, c, c.on.Value, CLING.bite);
        }

        /// <summary>Off him and onto the ground, away from him.</summary>
        internal static void DropOff(World world, Critter c)
        {
            c.vx = V8.Sin(c.yaw) * -2;
            c.vz = V8.Cos(c.yaw) * -2;
            c.vy = 1;
            c.on = null;
            Go(c, "down", world.t, DOWN_S["punch"] ?? 0);
        }

        /// <summary>Somebody else's raccoon that this officer can get hold of.</summary>
        public static Critter OnMate(World w)
        {
            double me = w.officers.IndexOf(w.officer);
            if (!w.officer.alive || w.officer.seated == true) return null;
            return w.critters?.list.Find(
                c =>
                {
                    var o = c.st == "cling" && c.on != me ? w.officers.At(c.on.Value) : null;
                    return o != null
                    && V8.Hypot(o.pos.x - w.officer.pos.x, o.pos.z - w.officer.pos.z) < CLING.reach;
                }
            );
        }

        /// <summary>F: pulls it off him and throws it.</summary>
        public static bool PullOff(World world)
        {
            var c = OnMate(world);
            if (c == null) return false;
            var who = c.on.Value;
            HurtCritter(world, c.id, "punch", new Vec3 { x = -V8.Sin(c.yaw), y = 0.6, z = -V8.Cos(c.yaw) });
            world.events.Add(
                Js.Make(new SimEvent { t = world.t, type = "critterOff", who = who }, o1 =>
                {
                    o1.Assign(TagOf(world));
                })
            );
            return true;
        }

        internal static Tag TagOf(World w)
        {
            double oi = w.officers.IndexOf(w.officer);
            return oi > 0 ? new Tag { oi = oi } : new Tag();
        }

        /// <summary>Somebody hurt one. `dir` throws it; `oi` is who; `part` is where, and `far` how far off the gun was.</summary>
        public static void HurtCritter(
            World world,
            double id,
            string by,
            Vec3 dir,
            Vec3 p = null,
            double dmg = 1,
            double? oiGiven = null,
            string part = "body",
            double far = 0
        )
        {
            double oi = oiGiven ?? Math.Max(0d, world.officers.IndexOf(world.officer));
            var k = world.critters;
            var c = k?.list.Find(x => x.id == id);
            if (k == null || c == null || c.burst == true) return;
            var body = !Alive(c);
            var round = by == "gun" || by == "shotgun" || by == "rifle";
            var where = AnimalShape.PartKind(part);
            // The taser and a beanbag flatten it, however small. They never finish it off.
            var mild = by == "taser" || by == "beanbag";
            if (!body) c.hp = Math.Max(mild ? Math.Min(c.hp, 1) : -99, c.hp - dmg * (round ? HURTS[where] : 1).Value);
            var dead = !body && c.hp <= 1e-6;
            var burst = dead && (by == "shotgun" && far < BURST_M || by == "car" && far > BURST_CAR);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "critterHit",
                    n = id,
                    by = by,
                    dead = dead,
                    p = p ?? new Vec3 { x = c.x, y = 0.2 * c.size, z = c.z },
                    dir = new Vec3 { x = dir.x, y = dir.y, z = dir.z },
                    size = c.size,
                    part = part,
                    burst = burst ? true : (bool?)null,
                    body = body ? true : (bool?)null,
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            var part2 = by == "car"
                ? Js.Values<double?>(AnimalToss.CarThrow(far)).ConvertAll(x1 => x1.Value)
                : THROW[by];
            var push = part2[0];
            var up = part2[1];
            // It keeps some of the way it was going. The rest of the same shell adds nothing to that.
            var share = body ? (world.t - c.at < 0.05 ? 0 : 0.6) : 1;
            if (Js.Truthy(share))
            {
                c.vx = c.vx * 0.4 + dir.x * push * share;
                c.vz = c.vz * 0.4 + dir.z * push * share;
                c.vy = up * share;
            }
            if (body) return;
            c.on = null;
            if (dead)
            {
                Go(c, "dead", world.t);
                if (burst) c.burst = true;
                k.killed += 1;
                k.killedBy.Put(oi, (k.killedBy.At(oi) ?? 0) + 1);
            }
            else
            {
                c.tx = c.x + dir.x * 4;
                c.tz = c.z + dir.z * 4;
                if (round && where == "leg") c.lame = Math.Min(3, (c.lame ?? 0) + 1);
                // Clipped on the tail it only bolts. Anything else takes it off its feet for a moment.
                if (round && where == "tail") Go(c, "flee", world.t, 0.8);
                else Go(c, "down", world.t, DOWN_S[by] ?? 0);
                if (by == "taser") c.dizzy = c.until;
            }
            StartFlood(world);
        }

        /// <summary>Everything in front of the officer inside a cone: fists, a shove, and the pepper spray.</summary>
        public static List<Critter> CrittersInFront(World world, Officer o, double reach, double cone)
        {
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            return (world.critters?.list ?? new List<Critter>()).FindAll(
                c =>
                {
                    if (!Alive(c) || c.st == "cling" && world.officers.At(c.on.Value) == o) return false;
                    var dx = c.x - o.pos.x;
                    var dz = c.z - o.pos.z;
                    var d = V8.Hypot(dx, dz);
                    return d <= reach
                    && (d < 0.3
                    || (dx * fx + dz * fz) / d >= V8.Cos(cone));
                }
            ).SortJs((a, b) => V8.Hypot(a.x - o.pos.x, a.z - o.pos.z) - V8.Hypot(b.x - o.pos.x, b.z - o.pos.z));
        }

        /// <summary>Pepper spray or a shove: they back off for a while, and hold it against you.</summary>
        public static void ScareCritters(World world, List<Critter> list, XZ from, double dur)
        {
            foreach (var c in list.Each())
            {
                if (c.st == "down") continue;
                if (c.st == "cling")
                {
                    DropOff(world, c);
                    continue;
                }
                var d = Js.Or(V8.Hypot(c.x - from.x, c.z - from.z), 1);
                c.tx = c.x + (c.x - from.x) / d * 9;
                c.tz = c.z + (c.z - from.z) / d * 9;
                Go(c, "flee", world.t, dur);
            }
            if (list.Count != 0) StartFlood(world);
        }

        /// <summary>Food on the ground: every one that isn't already in the air goes for it.</summary>
        public static void DropKibble(World world, double x, double z)
        {
            var k = world.critters;
            if (k == null) return;
            k.food = new CrittersFood { x = x, z = z, until = world.t + FOOD_S };
            world.events.Add(new SimEvent { t = world.t, type = "critterFood", at = new Vec3 { x = x, y = 0, z = z } });
        }

        public static void UpdateCritters(World world)
        {
            var k = world.critters;
            var def = world.incident.critters;
            if (k == null || def == null) return;
            var rng = RngRules.CreateRng(0);
            rng.SetState(k.rng);
            var flags = world.mission.flags;
            if (flags.Contains("flood") && !k.flood) StartFlood(world);
            if (flags.Contains("kibble") && k.food == null && !k.flood)
            {
                var d = world.driver.pos;
                DropKibble(world, d.x + V8.Sin(world.driver.yaw) * 3, d.z + V8.Cos(world.driver.yaw) * 3);
                flags.Splice(flags.IndexOf("kibble"), 1);
            }
            // Nobody is feeding them any more, so they go home. It really does work.
            if (flags.Contains("goHome") && !k.flood && k.left != true)
            {
                k.left = true;
                k.goneAt = world.t + 45;
                foreach (var c in k.list.Each())
                {
                    if (!Alive(c) || c.st == "down") continue;
                    var w = Way(def.from, c);
                    c.tx = w.x;
                    c.tz = w.z;
                    Go(c, "flee", world.t + rng.Range(0, 5), 60);
                }
            }
            if (Js.Truthy(k.goneAt) && world.t > k.goneAt.Value)
            {
                k.goneAt = null;
                StopCar.Raise(world, "raccoonsLeft");
            }
            if (k.food != null && world.t > k.food.until) k.food = null;
            if (k.flood && k.cleared != true)
            {
                Flood(world, k, rng);
                Supply(world, k);
            }
            var attackers = world.officers.ConvertAll(_1 => 0d);
            foreach (var c in k.list.Each())
                if (c.st == "wind" || c.st == "leap") attackers[(int)Nearest(world, c)] += 1;
            foreach (var c in k.list.Each()) if (Alive(c) && c.st != "down") Think(world, k, rng, c, attackers);
            for (int i = 0; i < 2; i++) Shuffle(k);
            // Round people's legs, and whoever was pushed about is not pushed into a wall.
            var people = AnimalRoom.OnTheirFeet(world);
            foreach (var c in k.list.Each())
            {
                if (!Alive(c) || c.st == "leap" || c.st == "cling" || c.st == "down") continue;
                AnimalRoom.OffPeople(people, c, c.yaw, BodyOf(c));
                Settle(world, c);
            }
            RunOver(world, k);
            foreach (var c in k.list.Each())
            {
                if (c.st != "dead" && c.st != "down") continue;
                Thrown(world, c);
                if (c.st != "down" || world.t < c.until || Js.Truthy(c.y)) continue;
                Go(c, "flee", world.t, Js.Truthy(c.dizzy) ? DIZZY_S : 0.7);
                if (Js.Truthy(c.dizzy)) c.dizzy = world.t + DIZZY_S;
            }
            if (k.flood && k.cleared != true && k.killed >= k.total)
            {
                k.cleared = true;
                StopCar.Raise(world, "raccoonsDone");
                world.events.Add(
                    new SimEvent { t = world.t, type = "crittersCleared", killed = k.killed, bites = k.bites }
                );
            }
            k.rng = rng.State();
        }

        /// <summary>Through the air, down, and along the ground to a stop: the dead stay there, the others get up.</summary>
        internal static void Thrown(World world, Critter c)
        {
            if (!Js.Truthy(c.vx) && !Js.Truthy(c.vz) && !Js.Truthy(c.vy) && !Js.Truthy(c.y)) return;
            var b = new Loose { x = c.x, y = c.y, z = c.z, vx = c.vx, vy = c.vy ?? 0, vz = c.vz };
            var on = AnimalToss.Toss(world, b);
            c.Assign(b);
            if (!Js.Truthy(c.y)) c.vy = null;
            Settle(world, c);
            // It finds its feet once it is off the car.
            if (on && c.st == "down") c.until = Math.Max(c.until, world.t + OFF_CAR_S);
        }

        internal static XZ Way(List<XZ> from, XZ c) =>
            new List<XZ>(from).SortJs((a, b) => V8.Hypot(a.x - c.x, a.z - c.z) - V8.Hypot(b.x - c.x, b.z - c.z))[0];

        /// <summary>More of them out of the woods, and now and then a handful of kibble from the old lady.</summary>
        internal static void Flood(World world, Critters k, Rng rng)
        {
            var def = world.incident.critters;
            var upTo = Math.Min(Math.Max(def.up, CLING.most), def.up + (CrewRules.CrewSize(world) - 1) * CLING.up);
            if (k.waiting > 0 && world.t >= k.spawnAt)
            {
                var n = Math.Min(Math.Min(upTo - k.list.FindAll(Alive).Count, k.waiting), 6);
                if (n > 0)
                {
                    var gate = rng.Pick(def.from);
                    for (int i = 0; i < n; i++)
                    {
                        var c = Make(k, rng, gate.x + rng.Range(-2, 2), gate.z + rng.Range(-2, 2), world.t, false);
                        Settle(world, c);
                        Go(c, "rush", world.t);
                    }
                    k.waiting -= n;
                }
                k.spawnAt = world.t + 1.6;
            }
            // Every third of the way through, word gets round.
            var part = 1 + Math.Min(2, Math.Floor(3 * k.killed / k.total));
            if (part > k.wave && k.killed < k.total)
            {
                k.wave = part;
                world.events.Add(
                    new SimEvent { t = world.t, type = "critterWave", n = part, left = CrittersLeft(world) }
                );
            }
            var d = world.driver;
            if (world.t >= k.foodAt && d.hp > 0 && (d.state == "standing" || d.state == "hands_up"))
            {
                k.foodAt = world.t + FOOD_EVERY;
                var a = rng.Range(0, Math.PI * 2);
                var b = world.level.bounds;
                var x = Math.Max(b.minX + 2, Math.Min(b.maxX - 2, d.pos.x + V8.Sin(a) * 6));
                var z = Math.Max(b.minZ + 2, Math.Min(b.maxZ - 2, d.pos.z + V8.Cos(a) * 6));
                DropKibble(world, x, z);
            }
            if (k.spooked != true && world.cars.Exists(c => c.siren))
            {
                k.spooked = true;
                foreach (var c in k.list.Each())
                {
                    if (!Alive(c) || c.st == "down" || c.st == "cling") continue;
                    var w = Way(def.from, c);
                    c.tx = w.x;
                    c.tz = w.z;
                    Go(c, "flee", world.t, rng.Range(2.5, 4.5));
                }
            }
        }

        /// <summary>Beside your own car: the belt is filled up and the bites get a bandage, a little at a time.</summary>
        internal static void Supply(World world, Critters k)
        {
            var car = world.cars.Find(c => c.id == "unit");
            if (car == null) return;
            var eq = world.equipment;
            world.officers.ForAll(
                (o, i) =>
                {
                    if (!Fair(o) || o.seated == true || o.ai != null || world.t < (k.supplyAt.At(i) ?? 0)) return;
                    if (V8.Hypot(o.pos.x - car.pos.x, o.pos.z - car.pos.z) > CAR_REACH) return;
                    var gun = o.longGun != null ? LongGuns.FreshGun(o.longGun.id, eq) : null;
                    var heal = o.hp < 100;
                    if (o.mags >= eq.pistol.mags && !(gun != null && o.longGun.spare < gun.spare) && !heal) return;
                    k.supplyAt.Put(i, world.t + SUPPLY_EVERY);
                    o.mags = Math.Max(o.mags, eq.pistol.mags);
                    if (gun != null) o.longGun.spare = Math.Max(o.longGun.spare, gun.spare);
                    if (heal) o.hp = Math.Min(100, o.hp + BANDAGE_HP);
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "critterSupply",
                            heal = heal ? true : (bool?)null,
                            oi = i > 0 ? i : (double?)null,
                        }
                    );
                }
            );
        }

        internal static void Think(World world, Critters k, Rng rng, Critter c, List<double> attackers)
        {
            var t = world.t;
            if (c.st == "cling")
            {
                Cling(world, k, rng, c);
                return;
            }
            if (c.st == "flee")
            {
                if (t < c.at) return;
                Head(world, c, c.tx, c.tz, 4.2);
                if (t >= c.until) Go(c, k.flood ? "rush" : "idle", t, rng.Range(0.5, 2));
                return;
            }
            if (c.st == "leap")
            {
                // In the air: it goes where it was aimed, so stepping aside works.
                var left = Math.Max(Types.DT, c.until - t);
                var f = 1 - left / LEAP_S;
                c.vx = (c.tx - c.x) / left;
                c.vz = (c.tz - c.z) / left;
                c.x += c.vx * Types.DT;
                c.z += c.vz * Types.DT;
                c.y = V8.Sin(Math.Min(1, f) * Math.PI) * 0.75;
                Settle(world, c);
                if (t < c.until - 1e-6) return;
                c.y = 0;
                var oi = Nearest(world, c);
                var o = world.officers.At(oi);
                if (o != null
                    && o.seated != true
                    && V8.Hypot(o.pos.x - c.x - V8.Sin(c.yaw) * SHORT, o.pos.z - c.z - V8.Cos(c.yaw) * SHORT) < REACH
                    && t - (k.bitten.At(oi) ?? -9) >= BITE_GAP_S)
                {
                    Bite(world, k, rng, c, oi);
                    if (o.alive && HangsOn(world, k, oi))
                    {
                        k.clingAt = t + CLING.every;
                        c.on = oi;
                        c.nibble = t + CLING.biteEvery;
                        Go(c, "cling", t, CLING.lasts);
                        world.events.Add(new SimEvent { t = t, type = "critterOn", oi = oi > 0 ? oi : (double?)null });
                        Cling(world, k, rng, c);
                        return;
                    }
                }
                c.biteAt = t + rng.Range(REST[0], REST[1]);
                Go(c, "rush", t);
                return;
            }
            if (k.food != null && c.st != "wind")
            {
                var d = V8.Hypot(k.food.x - c.x, k.food.z - c.z);
                if (d < 13)
                {
                    if (d > 0.7 + c.id % 7 * 0.2)
                    {
                        if (c.st != "rush") Go(c, "rush", t);
                        Head(world, c, k.food.x, k.food.z, k.flood ? 4.4 : 2.6);
                    }
                    else
                    {
                        if (c.st != "eat") Go(c, "eat", t);
                        c.vx = c.vz = 0;
                        Turn(c, k.food.x, k.food.z, 6);
                    }
                    return;
                }
            }
            if (c.st == "eat") Go(c, k.flood ? "rush" : "idle", t, 1);
            if (!k.flood)
            {
                Potter(world, rng, c);
                return;
            }
            // The ones sitting about join in over the first few seconds, nearest the front first.
            if (c.st == "idle" || c.st == "beg")
            {
                if (t < k.floodAt + 0.4 + c.id % 12 * 0.45) return;
                Go(c, "rush", t);
            }
            var oi1 = Nearest(world, c);
            var o1 = world.officers.At(oi1);
            if (o1 == null)
            {
                Potter(world, rng, c);
                return;
            }
            var dx = o1.pos.x - c.x;
            var dz = o1.pos.z - c.z;
            var d1 = V8.Hypot(dx, dz);
            if (c.st == "wind")
            {
                Turn(c, o1.pos.x, o1.pos.z, 9);
                c.vx = c.vz = 0;
                if (t < c.until) return;
                var @short = Math.Min(1, SHORT / Js.Or(d1, 1));
                c.tx = o1.pos.x - dx * @short;
                c.tz = o1.pos.z - dz * @short;
                if (d1 > LEAP_FROM + 0.9)
                {
                    Go(c, "rush", t);
                    return;
                }
                Go(c, "leap", t, LEAP_S);
                return;
            }
            var mine = t >= c.biteAt && (attackers[(int)oi1] < ATTACKERS || d1 < 1);
            if (mine && d1 < LEAP_FROM && o1.seated != true)
            {
                attackers[(int)oi1] += 1;
                Go(c, "wind", t, WINDUP_S);
                return;
            }
            var speed = RUN[0] + (RUN[1] - RUN[0]) * (c.id * 37 % 10) * 0.1;
            if (mine || d1 > RING[1] + 2)
            {
                Head(world, c, o1.pos.x, o1.pos.z, speed);
                return;
            }
            // Circling, waiting for a turn.
            var ring = RING[0] + c.id * 13 % 10 * 0.1 * (RING[1] - RING[0]);
            var a = V8.Atan2(-dx, -dz) + c.side * 0.5;
            Head(world, c, o1.pos.x + V8.Sin(a) * ring, o1.pos.z + V8.Cos(a) * ring, speed * 0.7);
        }

        /// <summary>Before it all goes wrong: nosing about, sitting up, and following whoever has the kibble.</summary>
        internal static void Potter(World world, Rng rng, Critter c)
        {
            var t = world.t;
            var d = world.driver.pos;
            // One in four belongs to the old lady: it keeps after her wherever she goes.
            var hers = c.id % 4 == 0 && world.driver.hp > 0;
            // Nobody gets stood on: they shuffle out from under feet.
            foreach (var o in world.officers.Each())
            {
                var gap = V8.Hypot(o.pos.x - c.x, o.pos.z - c.z);
                if (gap < 1.1 && gap > 0.01)
                {
                    Head(world, c, c.x + (c.x - o.pos.x) / gap * 2, c.z + (c.z - o.pos.z) / gap * 2, 1.7);
                    return;
                }
            }
            if (hers)
            {
                var a = c.id * 2.4;
                var r = 1.4 + c.id % 5 * 0.35;
                var x = d.x + V8.Sin(a) * r;
                var z = d.z + V8.Cos(a) * r;
                if (V8.Hypot(x - c.x, z - c.z) > (c.st == "beg" ? 1.2 : 0.3))
                {
                    if (c.st != "idle") Go(c, "idle", t, 1);
                    Head(world, c, x, z, V8.Hypot(x - c.x, z - c.z) > 3 ? 2.6 : 1.2);
                }
                else
                {
                    if (c.st != "beg") Go(c, "beg", t);
                    c.vx = c.vz = 0;
                    Turn(c, d.x, d.z, 5);
                }
                return;
            }
            if (t >= c.until)
            {
                var roll = rng.Next();
                if (roll < 0.25) Go(c, "beg", t, rng.Range(1.5, 4));
                else
                {
                    Go(c, "idle", t, rng.Range(2, 6));
                    var a = rng.Range(0, Math.PI * 2);
                    c.tx = c.x + (roll < 0.6 ? V8.Sin(a) * rng.Range(0.4, 1.8) : 0);
                    c.tz = c.z + (roll < 0.6 ? V8.Cos(a) * rng.Range(0.4, 1.8) : 0);
                }
            }
            if (c.st == "idle") Head(world, c, c.tx, c.tz, WALK);
            else c.vx = c.vz = 0;
        }

        /// <summary>They push past each other instead of standing in the same spot.</summary>
        internal static void Shuffle(Critters k)
        {
            var up = k.list.FindAll(c => Alive(c) && c.st != "leap" && c.st != "cling" && c.st != "down");
            for (int i = 0; i < up.Count; i++)
            {
                for (int j = i + 1; j < up.Count; j++)
                {
                    var a = up[i];
                    var b = up[j];
                    var dx = b.x - a.x;
                    var dz = b.z - a.z;
                    var min = 0.24 * (a.size + b.size);
                    if (Math.Abs(dx) > min || Math.Abs(dz) > min) continue;
                    var d = V8.Hypot(dx, dz);
                    if (d >= min) continue;
                    var s = (min - d) / 2 * 0.7;
                    var nx = d > 1e-5 ? dx / d : V8.Sin(a.id);
                    var nz = d > 1e-5 ? dz / d : V8.Cos(a.id);
                    a.x -= nx * s;
                    a.z -= nz * s;
                    b.x += nx * s;
                    b.z += nz * s;
                }
            }
        }

        internal static void RunOver(World world, Critters k)
        {
            foreach (var car in world.cars.Each())
            {
                if (Math.Abs(car.speed) < 2) continue;
                var s = V8.Sin(car.yaw);
                var cs = V8.Cos(car.yaw);
                var at = Js.Sign(car.speed);
                foreach (var c in k.list.Each())
                {
                    // One thrown clear is not hit twice by the same car.
                    if (!Alive(c) || c.st == "cling" || c.st == "down" && world.t - c.at < 0.6) continue;
                    var dx = c.x - car.pos.x;
                    var dz = c.z - car.pos.z;
                    if (Math.Abs(dx * cs - dz * s) > 1.05 || Math.Abs(dx * s + dz * cs) > 2.6) continue;
                    // Under the car or up on it: only the bumper can hit one that is down (it came up through the hood).
                    if (c.st == "down" && (c.y > 0.3 || (dx * s + dz * cs) * at < 2)) continue;
                    HurtCritter(
                        world,
                        c.id,
                        "car",
                        new Vec3 { x = s * at, y = 0.3, z = cs * at },
                        null,
                        9,
                        Math.Max(0, car.seats.At(0) ?? 0),
                        "body",
                        Math.Abs(car.speed)
                    );
                }
            }
        }

        /// <summary>What the picture needs: seven numbers each (id, x, y, z, yaw, what it is doing, size).</summary>
        public const double CRITTER_STRIDE = 7;

        public static readonly Table<double?> CRITTER_POSE = new Table<double?> {
            ["sit"] = 0,
            ["walk"] = 1,
            ["run"] = 2,
            ["beg"] = 3,
            ["wind"] = 4,
            ["leap"] = 5,
            ["eat"] = 6,
            ["dead"] = 7,
            ["burst"] = 8,
            ["down"] = 9,
            ["cling"] = 10,
        };

        internal static double PoseOf(Critter c)
        {
            if (c.st == "dead") return (c.burst == true ? CRITTER_POSE["burst"] : CRITTER_POSE["dead"]).Value;
            if (c.st == "down") return CRITTER_POSE["down"].Value;
            if (c.st == "cling") return CRITTER_POSE["cling"].Value + (c.on ?? 0);
            if (c.st == "beg" || c.st == "wind" || c.st == "leap" || c.st == "eat") return CRITTER_POSE[c.st].Value;
            var v = V8.Hypot(c.vx, c.vz);
            return (v > 2 ? CRITTER_POSE["run"] : v > 0.15 ? CRITTER_POSE["walk"] : CRITTER_POSE["sit"]).Value;
        }

        internal static double Cm(double v) => Js.Round(v * 100) / 100;

        internal static readonly WeakMap<Critters, Drawn2> drawn = new WeakMap<Critters, Drawn2>();

        /// <summary>
        /// Up to a hundred of them would make the recording enormous, so the list is made ten times a second
        /// and shared by the frames in between, and the dead who have stopped moving are one list kept as it is.
        /// </summary>
        public static FrameCritters CritterFrame(World world)
        {
            var k = world.critters;
            if (k == null) return null;
            var was = drawn.Get(k);
            if (was != null && world.tick - was.tick < 3 && world.tick >= was.tick) return was.frame;
            var up = new List<double>();
            var down = new List<Critter>();
            double sum = 0;
            foreach (var c in k.list.Each())
            {
                if (c.st == "dead" && !Js.Truthy(c.vx) && !Js.Truthy(c.vz) && !Js.Truthy(c.y))
                {
                    down.Add(c);
                    sum += (c.id + 1) * (c.x * 3 + c.z);
                }
                else up.AddAll(Pack(c));
            }
            // One that is shot again as it lies there gets up out of the list and comes back somewhere else in it.
            var lying = $"{Js.Str(down.Count)} {Js.Str(sum)}";
            var dead = was != null && was.dead == lying ? was.frame.dead : down.FlatMap(Pack);
            var frame = new FrameCritters { up = up, dead = dead };
            drawn.Set(k, new Drawn2 { tick = world.tick, frame = frame, dead = lying });
            return frame;
        }

        internal static List<double> Pack(Critter c) =>
            new List<double> {
                c.id,
                Cm(c.x),
                Cm(c.y),
                Cm(c.z),
                Cm(c.yaw),
                PoseOf(c),
                Cm(c.size) * (c.big == true ? -1 : 1),
            };
    }
}
